/**
 * Create or reset the Supabase Auth admin user (`admin: true` app_metadata).
 * Usage: npx tsx scripts/setup-supabase-admin.ts [email] [password]
 */
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

function loadEnv() {
  try {
    const raw = readFileSync(".env", "utf8");
    for (const line of raw.split(/\r?\n/)) {
      const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
      if (m && !process.env[m[1]]) {
        process.env[m[1]] = m[2].replace(/^['"]|['"]$/g, "");
      }
    }
  } catch {
    // ignore missing .env
  }
}

loadEnv();

const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

if (!url || !serviceKey) {
  console.error(
    "Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in environment / .env",
  );
  process.exit(1);
}

const email = process.argv[2] || "admin@dit.in";
const password = process.argv[3] || "Admin@123";

async function main() {
  const supabase = createClient(url!, serviceKey!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: listData, error: listErr } =
    await supabase.auth.admin.listUsers({ perPage: 200 });
  if (listErr) throw listErr;

  const existing = listData.users.find(
    (u) => u.email?.toLowerCase() === email.toLowerCase(),
  );

  if (existing) {
    const { data, error } = await supabase.auth.admin.updateUserById(
      existing.id,
      {
        email,
        password,
        email_confirm: true,
        app_metadata: { ...(existing.app_metadata ?? {}), admin: true },
      },
    );
    if (error) throw error;
    console.log("Updated admin user:", data.user.id, data.user.email);
  } else {
    const { data, error } = await supabase.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      app_metadata: { admin: true },
    });
    if (error) throw error;
    console.log("Created admin user:", data.user.id, data.user.email);
  }
}

main().catch((err) => {
  console.error("Failed:", err);
  process.exit(1);
});
