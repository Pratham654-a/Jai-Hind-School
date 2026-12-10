import { getSchoolIdentity } from "@/lib/school-auth";
import { communityError, communityId, communityResponse } from "@/lib/community-http";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const identity = await getSchoolIdentity(true);
  if (identity.status !== "authenticated") return communityResponse({ error: "School sign-in required." }, 401);
  const { id } = await params;
  if (!communityId.test(id)) return communityResponse({ error: "Invalid resource." }, 400);
  const { data, error } = await identity.client.rpc("community_download", { p_resource: id });
  if (error || typeof data !== "string") return communityError(error?.code);
  return new Response(new Uint8Array(Buffer.from(data, "base64")), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": 'attachment; filename="school-resource.pdf"',
      "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "sandbox; default-src 'none'" },
  });
}
