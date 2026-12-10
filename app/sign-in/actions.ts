"use server";

import { redirect } from "next/navigation";
import { schoolClient } from "@/lib/school-auth";

export async function signIn(data: FormData) {
  const client = await schoolClient(true);
  if (!client) redirect("/sign-in?status=unconfigured");
  const email = String(data.get("email") ?? "").trim();
  const password = String(data.get("password") ?? "");
  if (!email || email.length > 254 || !password || password.length > 256) redirect("/sign-in?status=invalid");
  const { error } = await client.auth.signInWithPassword({ email, password });
  if (error) redirect("/sign-in?status=invalid");
  redirect("/school");
}

export async function signOut() {
  const client = await schoolClient(true);
  if (client) {
    const { error } = await client.auth.signOut({ scope: "local" });
    if (error) redirect("/school?status=sign-out-error");
  }
  redirect("/sign-in");
}
