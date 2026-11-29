import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";
import crypto from "crypto";
import { neon } from "@neondatabase/serverless";
import { assertAdminSession, assertSameOriginIfBrowser } from "../services/auth.server";
import { isR2Configured } from "../services/storage/r2.server";

if (!process.env["DATABASE_URL"]) {
  try {
    const envPath = path.resolve(process.cwd(), ".env");
    if (fs.existsSync(envPath)) {
      const envContent = fs.readFileSync(envPath, "utf-8");
      for (const line of envContent.split("\n")) {
        const match = line.match(/^\s*([\w.-]+)\s*=\s*(.*)?\s*$/);
        if (match && match[1]) {
          const key = match[1];
          let value = (match[2] || "").trim();
          if (value.startsWith('"') && value.endsWith('"')) value = value.slice(1, -1);
          if (value.startsWith("'") && value.endsWith("'")) value = value.slice(1, -1);
          process.env[key] = value;
        }
      }
    }
  } catch {}
}

describe("P0 — Authentication Migration, RBAC, CSRF, and Secret Isolation", () => {
  const sql = neon(process.env["DATABASE_URL"]!);

  it("rejects unauthenticated requests to protected scientist workspace APIs with 401", async () => {
    const req = new Request("http://localhost:8080/api/genomics?action=admin_overview");
    await expect(assertAdminSession(req)).rejects.toMatchObject({ status: 401 });
  });

  it("blocks role escalation (non-privileged 'user' role rejected with 403)", async () => {
    const [regularUser] = await sql`
      SELECT id, email, role FROM neon_auth."user" WHERE LOWER(COALESCE(role, 'user')) = 'user' LIMIT 1
    `;
    expect(regularUser).toBeDefined();

    const tempToken = "p0_test_user_" + crypto.randomBytes(12).toString("hex");
    await sql`
      INSERT INTO neon_auth.session (id, "expiresAt", token, "createdAt", "updatedAt", "userId")
      VALUES (${crypto.randomUUID()}, NOW() + INTERVAL '5 minutes', ${tempToken}, NOW(), NOW(), ${(regularUser as any).id})
    `;

    const prevClerkSecret = process.env["CLERK_SECRET_KEY"];
    delete process.env["CLERK_SECRET_KEY"];
    try {
      const req = new Request("http://localhost:8080/api/genomics?action=admin_overview", {
        headers: { Authorization: `Bearer ${tempToken}` },
      });
      await expect(assertAdminSession(req)).rejects.toMatchObject({ status: 403 });
    } finally {
      if (prevClerkSecret !== undefined) process.env["CLERK_SECRET_KEY"] = prevClerkSecret;
      await sql`DELETE FROM neon_auth.session WHERE token = ${tempToken}`;
    }
  });

  it("blocks Neon Auth fallback from bypassing Clerk when CLERK_SECRET_KEY is configured", async () => {
    if (!process.env["CLERK_SECRET_KEY"]) return;
    const [adminUser] = await sql`
      SELECT id FROM neon_auth."user" WHERE LOWER(COALESCE(role, '')) = 'admin' LIMIT 1
    `;
    expect(adminUser).toBeDefined();

    const tempToken = "p0_test_bypass_" + crypto.randomBytes(12).toString("hex");
    await sql`
      INSERT INTO neon_auth.session (id, "expiresAt", token, "createdAt", "updatedAt", "userId")
      VALUES (${crypto.randomUUID()}, NOW() + INTERVAL '5 minutes', ${tempToken}, NOW(), NOW(), ${(adminUser as any).id})
    `;

    try {
      const req = new Request("http://localhost:8080/api/genomics?action=admin_overview", {
        headers: { Authorization: `Bearer ${tempToken}` },
      });
      await expect(assertAdminSession(req)).rejects.toMatchObject({ status: 401 });
    } finally {
      await sql`DELETE FROM neon_auth.session WHERE token = ${tempToken}`;
    }
  });

  it("rejects expired session tokens with 401", async () => {
    const [adminUser] = await sql`
      SELECT id FROM neon_auth."user" WHERE LOWER(COALESCE(role, '')) = 'admin' LIMIT 1
    `;
    expect(adminUser).toBeDefined();

    const expiredToken = "p0_expired_" + crypto.randomBytes(12).toString("hex");
    await sql`
      INSERT INTO neon_auth.session (id, "expiresAt", token, "createdAt", "updatedAt", "userId")
      VALUES (${crypto.randomUUID()}, NOW() - INTERVAL '5 minutes', ${expiredToken}, NOW(), NOW(), ${(adminUser as any).id})
    `;

    try {
      const req = new Request("http://localhost:8080/api/genomics?action=admin_overview", {
        headers: { Authorization: `Bearer ${expiredToken}` },
      });
      await expect(assertAdminSession(req)).rejects.toMatchObject({ status: 401 });
    } finally {
      await sql`DELETE FROM neon_auth.session WHERE token = ${expiredToken}`;
    }
  });

  it("enforces CSRF protection on cross-origin state-changing requests", () => {
    const crossOriginReq = new Request("http://localhost:8080/api/genomics", {
      method: "POST",
      headers: { Origin: "https://attacker.example.com" },
    });
    expect(() => assertSameOriginIfBrowser(crossOriginReq)).toThrow();

    const sameOriginReq = new Request("http://localhost:8080/api/genomics", {
      method: "POST",
      headers: { Origin: "http://localhost:8080" },
    });
    expect(() => assertSameOriginIfBrowser(sameOriginReq)).not.toThrow();
  });

  it("verifies R2 configuration is available server-side", () => {
    expect(isR2Configured()).toBe(true);
  });
});
