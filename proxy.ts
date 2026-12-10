import { NextResponse, type NextRequest } from "next/server";
import { createSchoolClient } from "@/lib/supabase";

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  const client = createSchoolClient({
    getAll: () => request.cookies.getAll(),
    setAll: (entries, headers) => {
      for (const { name, value } of entries) request.cookies.set(name, value);
      response = NextResponse.next({ request });
      for (const { name, value, options } of entries) response.cookies.set(name, value, options);
      if (headers) for (const [name, value] of Object.entries(headers)) response.headers.set(name, value);
    },
  });
  if (client) await client.auth.getUser();
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

export const config = { matcher: ["/school/:path*", "/sign-in"] };
