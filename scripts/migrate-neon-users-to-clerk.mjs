#!/usr/bin/env node
/**
 * Migrates authorized Neon Auth users (admin, curator, director) to Clerk
 * via the Clerk Backend API, preserving original user IDs as external_id
 * and mapping roles to public_metadata.role.
 *
 * Excludes temporary and test accounts.
 * Usage:
 *   node --env-file=.env scripts/migrate-neon-users-to-clerk.mjs           # dry-run
 *   node --env-file=.env scripts/migrate-neon-users-to-clerk.mjs --execute # live import
 */
import { neon } from "@neondatabase/serverless";

const execute = process.argv.includes("--execute");
const dbUrl = process.env["DATABASE_URL"];
const clerkSecret = process.env["CLERK_SECRET_KEY"];

if (!dbUrl) {
  console.error("DATABASE_URL is required.");
  process.exit(1);
}

const sql = neon(dbUrl);
const users = await sql`
  SELECT id, email, name, role, "emailVerified", banned
  FROM neon_auth."user"
  WHERE LOWER(COALESCE(role, '')) IN ('admin', 'curator', 'director')
    AND email NOT LIKE 'temp.%'
    AND email NOT LIKE 'test%'
    AND (banned IS FALSE OR banned IS NULL)
  ORDER BY "createdAt" ASC
`;

console.log(`Found ${users.length} eligible privileged Neon Auth users (dryRun=${!execute}):`);
for (const u of users) {
  console.log(` - ${u.email} | role=${u.role} | external_id=${u.id}`);
}

if (!execute) {
  console.log("Dry-run complete. Re-run with --execute once CLERK_SECRET_KEY is configured.");
  process.exit(0);
}

if (!clerkSecret) {
  console.error("CLERK_SECRET_KEY is required for --execute.");
  process.exit(1);
}

for (const u of users) {
  const [firstName, ...rest] = (u.name || "").trim().split(/\s+/);
  const lastName = rest.join(" ");

  const res = await fetch("https://api.clerk.com/v1/users", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${clerkSecret}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      external_id: u.id,
      email_address: [u.email],
      first_name: firstName || undefined,
      last_name: lastName || undefined,
      skip_password_requirement: true,
      public_metadata: {
        role: String(u.role).toLowerCase(),
        migratedFrom: "neon_auth",
      },
    }),
  });

  const body = await res.json();
  if (!res.ok) {
    console.error(`Failed migrating ${u.email} (${res.status}):`, body?.errors || body);
  } else {
    console.log(`Migrated ${u.email} -> Clerk ID ${body.id} (external_id=${body.external_id})`);
  }
}
