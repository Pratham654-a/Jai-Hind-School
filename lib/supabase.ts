import { createServerClient, type CookieOptions } from "@supabase/ssr";

export function supabaseConfig() {
  const { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } = process.env;
  if (!SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY) return null;
  if (SUPABASE_PUBLISHABLE_KEY.startsWith("sb_secret_")) return null;
  const parts = SUPABASE_PUBLISHABLE_KEY.split(".");
  if (parts.length === 3) {
    try {
      const claims = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
      if (claims.role !== "anon") return null;
    } catch { return null; }
  }
  try {
    const url = new URL(SUPABASE_URL);
    const loopback = ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname);
    if (url.username || url.password || url.search || url.hash ||
      (url.protocol !== "https:" && !(loopback && url.protocol === "http:"))) return null;
  } catch { return null; }
  return { url: SUPABASE_URL, key: SUPABASE_PUBLISHABLE_KEY };
}

type Cookies = {
  getAll: () => { name: string; value: string }[];
  setAll: (entries: { name: string; value: string; options: CookieOptions }[], headers?: Record<string, string>) => void;
};

export function createSchoolClient(cookies: Cookies) {
  const config = supabaseConfig();
  if (!config) return null;
  return createServerClient(config.url, config.key, {
    cookies,
    cookieOptions: {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      secure: process.env.SCHOOL_COOKIE_SECURE !== "false",
    },
  });
}
