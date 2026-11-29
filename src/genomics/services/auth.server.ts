import { neon } from "@neondatabase/serverless";
import { clerkClient } from "@clerk/tanstack-react-start/server";

function getSql() {
  const url = process.env["DATABASE_URL"];
  if (!url) throw new Error("DATABASE_URL is not configured.");
  return neon(url);
}

export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string | null;
  role: string | null;
  sessionToken: string;
  authProvider?: "clerk" | "neon_auth";
  mfaVerified?: boolean;
}

/**
 * Validates a session token directly against Neon Auth tables (neon_auth.session & neon_auth.user).
 * Ensures server-side verification without trusting client-side claims or localStorage.
 */
export async function validateSessionToken(token: string): Promise<AuthenticatedUser | null> {
  if (!token || typeof token !== "string" || token.trim().length === 0) {
    return null;
  }

  const sql = getSql();

  try {
    const rows = await sql`
      SELECT 
        u.id,
        u.email,
        u.name,
        u.role,
        u.banned,
        s.token,
        s."expiresAt"
      FROM neon_auth.session s
      JOIN neon_auth."user" u ON s."userId" = u.id
      WHERE s.token = ${token.trim()}
        AND s."expiresAt" > NOW()
        AND (u.banned IS FALSE OR u.banned IS NULL)
      LIMIT 1
    `;

    if (!rows || rows.length === 0) {
      return null;
    }

    const row = rows[0] as {
      id: string;
      email: string;
      name: string | null;
      role: string | null;
      token: string;
    };

    return {
      id: row.id,
      email: row.email,
      name: row.name,
      role: row.role,
      sessionToken: row.token,
    };
  } catch (err) {
    console.error("Error validating session token against Neon Auth:", err);
    return null;
  }
}

/**
 * Extracts a session token from HTTP Request headers (Authorization Bearer or Cookie).
 */
export function extractTokenFromRequest(request: Request): string | null {
  // 1. Authorization: Bearer <token>
  const authHeader = request.headers.get("authorization") || request.headers.get("Authorization");
  if (authHeader && authHeader.toLowerCase().startsWith("bearer ")) {
    const token = authHeader.slice(7).trim();
    if (token) return token;
  }

  // 2. Cookie header parsing
  const cookieHeader = request.headers.get("cookie") || request.headers.get("Cookie");
  if (cookieHeader) {
    const cookies = cookieHeader.split(";").map((c) => c.trim());
    for (const cookie of cookies) {
      const [key, ...rest] = cookie.split("=");
      const val = rest.join("=");
      if (
        key === "neon_auth_token" ||
        key === "neon_session" ||
        key === "auth_token" ||
        key === "__session" ||
        key === "session_token"
      ) {
        if (val) return decodeURIComponent(val);
      }
    }
  }

  // 3. Custom header
  const customHeader = request.headers.get("x-neon-session-token");
  if (customHeader) return customHeader.trim();

  return null;
}

export type GenomicsRole = "admin" | "curator" | "director";

/**
 * Defense-in-depth CSRF check for state-changing requests.
 * If a browser Origin header is present, verify its host matches the request host.
 */
export function assertSameOriginIfBrowser(request: Request): void {
  const origin = request.headers.get("origin");
  if (!origin) return;
  try {
    const originHost = new URL(origin).host;
    const reqHost = new URL(request.url).host;
    if (originHost !== reqHost) {
      throw new Response(
        JSON.stringify({
          error: "CSRF_FORBIDDEN",
          message: "Cross-origin state-changing request rejected.",
        }),
        { status: 403, headers: { "Content-Type": "application/json" } }
      );
    }
  } catch (err) {
    if (err instanceof Response) throw err;
    throw new Response(
      JSON.stringify({ error: "CSRF_FORBIDDEN", message: "Invalid Origin header." }),
      { status: 403, headers: { "Content-Type": "application/json" } }
    );
  }
}

function isJwtToken(token: string | null): boolean {
  if (!token) return false;
  const parts = token.split(".");
  return parts.length === 3 && token.startsWith("eyJ");
}

function mapClerkRole(
  publicMetadata: Record<string, unknown> | undefined,
  orgRole?: string | null
): string | null {
  const metaRole =
    typeof publicMetadata?.["role"] === "string"
      ? publicMetadata["role"].toLowerCase().trim()
      : null;
  if (metaRole) return metaRole;

  if (orgRole === "org:admin") return "admin";
  if (orgRole === "org:curator") return "curator";
  if (orgRole === "org:director") return "director";
  return null;
}

/**
 * Verifies a Clerk session via @clerk/tanstack-react-start/server.
 * Enforces server-side RBAC (publicMetadata.role or orgRole) and MFA for privileged users.
 * Preserves existing Neon Auth user IDs via Clerk externalId.
 */
export async function validateClerkSession(
  request: Request,
  allowedRoles: GenomicsRole[] = ["admin", "curator", "director"]
): Promise<AuthenticatedUser | null> {
  const secretKey = process.env["CLERK_SECRET_KEY"];
  const publishableKey =
    process.env["VITE_CLERK_PUBLISHABLE_KEY"] ||
    process.env["NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY"] ||
    process.env["CLERK_PUBLISHABLE_KEY"];
  if (!secretKey) return null;

  const client = clerkClient();
  const requestState = await client.authenticateRequest(request, {
    secretKey,
    ...(publishableKey ? { publishableKey } : {}),
  });

  if (!requestState.isAuthenticated) {
    throw new Response(
      JSON.stringify({
        error: "INVALID_SESSION",
        message: "Clerk session token is invalid or expired.",
      }),
      { status: 401, headers: { "Content-Type": "application/json" } }
    );
  }

  const authObj = requestState.toAuth();
  if (!authObj?.userId) {
    throw new Response(
      JSON.stringify({ error: "UNAUTHORIZED", message: "No Clerk user associated with session." }),
      { status: 401, headers: { "Content-Type": "application/json" } }
    );
  }

  if (authObj.sessionId) {
    const liveSession = await client.sessions.getSession(authObj.sessionId).catch(() => null);
    if (!liveSession || liveSession.status !== "active") {
      throw new Response(
        JSON.stringify({
          error: "INVALID_SESSION",
          message: "Clerk session has been revoked or is no longer active.",
        }),
        { status: 401, headers: { "Content-Type": "application/json" } }
      );
    }
  }

  const clerkUser = await client.users.getUser(authObj.userId);
  if (clerkUser.banned || clerkUser.locked) {
    throw new Response(
      JSON.stringify({ error: "INVALID_SESSION", message: "User account is suspended or locked." }),
      { status: 401, headers: { "Content-Type": "application/json" } }
    );
  }

  const role = mapClerkRole(clerkUser.publicMetadata, authObj.orgRole);
  if (!role || !allowedRoles.includes(role as GenomicsRole)) {
    throw new Response(
      JSON.stringify({
        error: "FORBIDDEN",
        message: `Access denied. Invitation-only workspace requires role: ${allowedRoles.join(" or ")}, but user role is '${role || "none"}'.`,
      }),
      { status: 403, headers: { "Content-Type": "application/json" } }
    );
  }

  // Enforce MFA for privileged users: require enrolled 2FA (twoFactorEnabled) AND verified 2FA in session (fva[1] !== -1)
  const claims = (authObj.sessionClaims || {}) as Record<string, unknown>;
  const fva = Array.isArray(claims["fva"]) ? (claims["fva"] as number[]) : null;
  const mfaVerifiedInSession =
    Boolean(clerkUser.twoFactorEnabled) &&
    (fva ? fva[1] !== undefined && fva[1] !== -1 : true);
  const enforceMfa = process.env["CLERK_ENFORCE_MFA"] !== "false";

  if (enforceMfa && !mfaVerifiedInSession) {
    throw new Response(
      JSON.stringify({
        error: "MFA_REQUIRED",
        message: "Multi-factor authentication (MFA) is required for privileged genomics workspace access.",
      }),
      { status: 403, headers: { "Content-Type": "application/json" } }
    );
  }

  const primaryEmail =
    clerkUser.emailAddresses.find((e) => e.id === clerkUser.primaryEmailAddressId)?.emailAddress ||
    clerkUser.emailAddresses[0]?.emailAddress ||
    "";
  const fullName = [clerkUser.firstName, clerkUser.lastName].filter(Boolean).join(" ").trim() || null;

  return {
    id: clerkUser.externalId || clerkUser.id,
    email: primaryEmail,
    name: fullName,
    role,
    sessionToken: authObj.sessionId || "clerk_session",
    authProvider: "clerk",
    mfaVerified: mfaVerifiedInSession,
  };
}

/**
 * Verifies that the incoming request has a valid authenticated session from an authorized user
 * with explicit server-verified roles (admin, curator, or director).
 * Supports dual-provider verification (Clerk primary when configured, Neon Auth fallback during cutover).
 * Email-domain heuristics (e.g. @akahelix.com) are strictly prohibited.
 */
export async function assertAdminSession(
  request: Request,
  allowedRoles: GenomicsRole[] = ["admin", "curator", "director"]
): Promise<AuthenticatedUser> {
  const clerkConfigured = Boolean(process.env["CLERK_SECRET_KEY"]);
  const allowNeonFallback = process.env["CLERK_ALLOW_NEON_FALLBACK"] === "true";

  // 1. When Clerk is configured, enforce Clerk authentication as the primary provider.
  //    Neon Auth fallback cannot bypass Clerk MFA, invitation-only access, or session revocation.
  if (clerkConfigured) {
    const authHeader = request.headers.get("authorization") || request.headers.get("Authorization");
    const bearerToken =
      authHeader && authHeader.toLowerCase().startsWith("bearer ")
        ? authHeader.slice(7).trim()
        : null;
    const cookieHeader = request.headers.get("cookie") || request.headers.get("Cookie") || "";
    const hasClerkCookie = cookieHeader.includes("__session=");

    if (isJwtToken(bearerToken) || hasClerkCookie || !allowNeonFallback) {
      const clerkUser = await validateClerkSession(request, allowedRoles);
      if (clerkUser) return clerkUser;
    }

    if (process.env["CLERK_ENFORCE_MFA"] !== "false") {
      throw new Response(
        JSON.stringify({
          error: "CLERK_AUTH_REQUIRED",
          message: "Clerk authentication with MFA is required for privileged genomics workspace access.",
        }),
        { status: 401, headers: { "Content-Type": "application/json" } }
      );
    }
  }

  // 2. Fallback to Neon Auth session validation (preserved until Clerk migration is fully cut over)
  const token = extractTokenFromRequest(request);
  if (!token) {
    throw new Response(
      JSON.stringify({
        error: "UNAUTHORIZED",
        message: "Authentication required. No valid session token provided.",
      }),
      { status: 401, headers: { "Content-Type": "application/json" } }
    );
  }

  const user = await validateSessionToken(token);
  if (!user) {
    throw new Response(
      JSON.stringify({
        error: "INVALID_SESSION",
        message: "Session token is invalid, expired, or user account is inactive.",
      }),
      { status: 401, headers: { "Content-Type": "application/json" } }
    );
  }

  // Strict role verification: Role MUST be explicitly assigned in the database
  const userRole = (user.role || "").toLowerCase() as GenomicsRole;
  const hasRequiredRole = allowedRoles.includes(userRole);

  if (!hasRequiredRole) {
    throw new Response(
      JSON.stringify({
        error: "FORBIDDEN",
        message: `Access denied. Insufficient administrative privileges. Required role: ${allowedRoles.join(" or ")}, but user role is '${user.role || "none"}'.`,
      }),
      { status: 403, headers: { "Content-Type": "application/json" } }
    );
  }

  return { ...user, authProvider: "neon_auth" };
}
