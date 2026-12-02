import { randomUUID } from "node:crypto";
import type { Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import postgres from "postgres";
import { totp } from "./totp";

const DEFAULT_LOCAL_SUPABASE_URL = "http://127.0.0.1:54321";

export interface SignInAsAdminOptions {
  role: "staff" | "super_admin";
  supabaseUrl?: string;
  anonKey?: string;
  serviceRoleKey?: string;
  databaseUrl?: string;
  email?: string;
  password?: string;
  superAdminUserId?: string;
}

export interface SignedInAdminSession {
  userId: string;
  email: string;
  accessToken: string;
  totpSecret: string;
  cleanup(): Promise<void>;
}

/**
 * Checks whether local Supabase Auth is reachable on `supabaseUrl`.
 * @public
 */
export async function isLocalSupabaseAvailable(
  supabaseUrl = DEFAULT_LOCAL_SUPABASE_URL,
): Promise<boolean> {
  try {
    const res = await fetch(`${supabaseUrl.replace(/\/$/, "")}/auth/v1/health`, {
      signal: AbortSignal.timeout(1500),
    });
    // Reachable is not enough: the specs sign in with these keys, so skip when they are not exported.
    const { env } = await import("../../src/shared/config/env");
    return res.ok && Boolean(env.NEXT_PUBLIC_SUPABASE_ANON_KEY && env.SUPABASE_SERVICE_ROLE_KEY);
  } catch {
    return false;
  }
}

/** Derives the browser localStorage key Supabase JS uses for a project URL. */
function supabaseStorageKey(supabaseUrl: string): string {
  const host = new URL(supabaseUrl).hostname;
  const ref = host.split(".")[0] ?? "localhost";
  return `sb-${ref}-auth-token`;
}

/**
 * Creates a non-anonymous local Supabase user, registers it as a linked user (and
 * allowlists it for `staff`), enrols and verifies a TOTP factor at AAL2, stores the
 * session in the browser page, and opens the `__Host-os_admin` console cookie.
 * @public
 */
export async function signInAsAdmin(
  page: Page,
  options: SignInAsAdminOptions,
): Promise<SignedInAdminSession> {
  const { env } = await import("../../src/shared/config/env");

  const supabaseUrl =
    options.supabaseUrl ?? env.NEXT_PUBLIC_SUPABASE_URL ?? DEFAULT_LOCAL_SUPABASE_URL;
  const anonKey = options.anonKey ?? env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const serviceRoleKey = options.serviceRoleKey ?? env.SUPABASE_SERVICE_ROLE_KEY;
  const databaseUrl = options.databaseUrl ?? env.DATABASE_URL;

  if (!anonKey || !serviceRoleKey) {
    throw new Error(
      "signInAsAdmin requires NEXT_PUBLIC_SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY",
    );
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const userClient = createClient(supabaseUrl, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const email = options.email ?? `e2e-admin-${randomUUID().slice(0, 8)}@oddsketch.local`;
  const password = options.password ?? `Pass-${randomUUID()}!`;

  let userId: string;
  let createdNewUser = false;

  if (options.role === "super_admin") {
    const targetId = options.superAdminUserId ?? env.SUPER_ADMIN_USER_IDS[0];
    if (!targetId) {
      throw new Error("No SUPER_ADMIN_USER_IDS configured for super_admin E2E sign-in");
    }
    const existing = await adminClient.auth.admin.getUserById(targetId);
    if (existing.data.user) {
      if (existing.data.user.email && !existing.data.user.email.endsWith("@oddsketch.local")) {
        throw new Error(
          `Refusing to overwrite non-E2E super_admin user ${targetId} (${existing.data.user.email})`,
        );
      }
      userId = existing.data.user.id;
      // A run that died before cleanup leaves its verified factor behind. Every later sign-in is then
      // AAL1 with a verified factor, and enrolling a new one fails with "AAL2 required".
      const stale = await adminClient.auth.admin.mfa.listFactors({ userId });
      for (const factor of stale.data?.factors ?? []) {
        await adminClient.auth.admin.mfa.deleteFactor({ id: factor.id, userId });
      }
      const updated = await adminClient.auth.admin.updateUserById(userId, {
        email,
        password,
        email_confirm: true,
      });
      if (updated.error) throw updated.error;
    } else {
      const created = await adminClient.auth.admin.createUser({
        id: targetId,
        email,
        password,
        email_confirm: true,
        user_metadata: { full_name: "E2E Super Admin" },
      });
      if (created.error || !created.data.user) {
        throw created.error ?? new Error("Failed to create super_admin user");
      }
      userId = created.data.user.id;
      createdNewUser = true;
    }
  } else {
    const created = await adminClient.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: "E2E Staff Admin" },
    });
    if (created.error || !created.data.user) {
      throw created.error ?? new Error("Failed to create admin user");
    }
    userId = created.data.user.id;
    createdNewUser = true;
  }

  let insertedAllowlist = false;
  let enrolledFactorId: string | null = null;
  const rollback = async () => {
    if (insertedAllowlist) {
      const cleanSql = postgres(databaseUrl, { max: 1 });
      try {
        await cleanSql`delete from admin_allowlist where user_id = ${userId}::uuid`;
      } catch {
        // Best-effort cleanup; continue tearing down auth state.
      } finally {
        await cleanSql.end().catch(() => {});
      }
    }
    if (!createdNewUser && enrolledFactorId) {
      await adminClient.auth.admin.mfa
        .deleteFactor({ id: enrolledFactorId, userId })
        .catch(() => {});
    }
    if (createdNewUser) {
      await adminClient.auth.admin.deleteUser(userId).catch(() => {});
    }
  };

  const sql = postgres(databaseUrl, { max: 1 });
  try {
    // The e2e server runs on fixture ports, so nothing else creates this admin's player row.
    await sql`
      insert into players (id, handle)
      values (${userId}::uuid, ${`Admin ${userId.slice(0, 8)}`})
      on conflict (id) do nothing
    `;
    if (options.role === "staff") {
      const grantor = options.superAdminUserId ?? env.SUPER_ADMIN_USER_IDS[0] ?? userId;
      await sql`
        insert into admin_allowlist (user_id, role, granted_by)
        values (${userId}::uuid, 'staff', ${grantor}::uuid)
        on conflict (user_id) do nothing
      `;
      insertedAllowlist = true;
    }

    const signedIn = await userClient.auth.signInWithPassword({ email, password });
    if (signedIn.error || !signedIn.data.session) {
      throw signedIn.error ?? new Error("Failed to sign in admin user");
    }

    const enrolled = await userClient.auth.mfa.enroll({
      factorType: "totp",
      friendlyName: `e2e-${Date.now()}`,
    });
    if (enrolled.error || !enrolled.data?.totp?.secret) {
      throw enrolled.error ?? new Error("Failed to enrol TOTP factor");
    }
    const factorId = enrolled.data.id;
    enrolledFactorId = factorId;
    const totpSecret = enrolled.data.totp.secret;

    const challenged = await userClient.auth.mfa.challenge({ factorId });
    if (challenged.error || !challenged.data) {
      throw challenged.error ?? new Error("Failed to create TOTP challenge");
    }

    const verified = await userClient.auth.mfa.verify({
      factorId,
      challengeId: challenged.data.id,
      code: totp(totpSecret, Date.now()),
    });
    if (verified.error) {
      throw verified.error;
    }

    const { data: sessionData, error: sessionError } = await userClient.auth.getSession();
    if (sessionError || !sessionData.session) {
      throw sessionError ?? new Error("Failed to retrieve AAL2 session");
    }
    const session = sessionData.session;

    const storageKey = supabaseStorageKey(supabaseUrl);
    await page.addInitScript(
      ({ key, serialized }: { key: string; serialized: string }) => {
        window.localStorage.setItem(key, serialized);
      },
      { key: storageKey, serialized: JSON.stringify(session) },
    );

    // Open the app origin and mint the signed __Host-os_admin cookie.
    const sessionRes = await page.request.post("/api/admin/session", {
      headers: { Authorization: `Bearer ${session.access_token}` },
    });
    if (!sessionRes.ok()) {
      throw new Error(`POST /api/admin/session failed with status ${sessionRes.status()}`);
    }

    return {
      userId,
      email,
      accessToken: session.access_token,
      totpSecret,
      cleanup: rollback,
    };
  } catch (err) {
    await rollback();
    throw err;
  } finally {
    await sql.end();
  }
}

/**
 * Creates a linked (non-anonymous) non-admin user in local Supabase and injects its
 * session into `page` so gate tests can verify a linked non-admin still sees 404.
 * @public
 */
export async function signInAsLinkedPlayer(
  page: Page,
  options?: { supabaseUrl?: string; anonKey?: string; serviceRoleKey?: string },
): Promise<{ userId: string; accessToken: string; cleanup(): Promise<void> }> {
  const { env } = await import("../../src/shared/config/env");

  const supabaseUrl =
    options?.supabaseUrl ?? env.NEXT_PUBLIC_SUPABASE_URL ?? DEFAULT_LOCAL_SUPABASE_URL;
  const anonKey = options?.anonKey ?? env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const serviceRoleKey = options?.serviceRoleKey ?? env.SUPABASE_SERVICE_ROLE_KEY;

  if (!anonKey || !serviceRoleKey) {
    throw new Error(
      "signInAsLinkedPlayer requires NEXT_PUBLIC_SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY",
    );
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const userClient = createClient(supabaseUrl, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const email = `e2e-player-${randomUUID().slice(0, 8)}@oddsketch.local`;
  const password = `Pass-${randomUUID()}!`;

  const created = await adminClient.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: "E2E Linked Player" },
  });
  if (created.error || !created.data.user) {
    throw created.error ?? new Error("Failed to create linked player");
  }
  const userId = created.data.user.id;

  const signedIn = await userClient.auth.signInWithPassword({ email, password });
  if (signedIn.error || !signedIn.data.session) {
    await adminClient.auth.admin.deleteUser(userId);
    throw signedIn.error ?? new Error("Failed to sign in linked player");
  }

  const session = signedIn.data.session;
  const storageKey = supabaseStorageKey(supabaseUrl);
  await page.addInitScript(
    ({ key, serialized }: { key: string; serialized: string }) => {
      window.localStorage.setItem(key, serialized);
    },
    { key: storageKey, serialized: JSON.stringify(session) },
  );

  return {
    userId,
    accessToken: session.access_token,
    cleanup: async () => {
      await adminClient.auth.admin.deleteUser(userId);
    },
  };
}
