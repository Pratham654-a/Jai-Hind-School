import { cookies } from "next/headers";
import type { Role } from "./catalog";
import { createSchoolClient } from "./supabase";

export type SchoolProfile = { id: string; school_id: string; role: Role; display_name: string };

export async function schoolClient(writable = false) {
  const jar = await cookies();
  return createSchoolClient({
    getAll: () => jar.getAll(),
    setAll: entries => {
      if (writable) for (const { name, value, options } of entries) jar.set(name, value, options);
    },
  });
}

export async function getSchoolIdentity(writable = false) {
  const client = await schoolClient(writable);
  if (!client) return { status: "unconfigured" } as const;
  const { data, error } = await client.auth.getUser();
  if (error || !data.user) return { status: "signed-out" } as const;
  const { data: profile, error: profileError } = await client.from("school_profiles")
    .select("id, school_id, role, display_name").eq("id", data.user.id).maybeSingle<SchoolProfile>();
  if (profileError) return { status: "unavailable" } as const;
  if (!profile) return { status: "unprovisioned" } as const;
  return { status: "authenticated", client, profile } as const;
}
