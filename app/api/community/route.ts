import { getSchoolIdentity } from "@/lib/school-auth";
import { communityError, communityId, communityResponse, parseCommunityMutation } from "@/lib/community-http";

export async function GET(request: Request) {
  const identity = await getSchoolIdentity(true);
  if (identity.status !== "authenticated") return communityResponse({ error: "School sign-in required." }, 401);
  const { searchParams } = new URL(request.url);
  const section = searchParams.get("section");
  if (section === "calendar" || section === "audit") {
    const { data, error } = await identity.client.rpc(section === "calendar" ? "community_calendar" : "community_audit_log");
    return error ? communityError(error.code) : communityResponse(data);
  }
  const channel = searchParams.get("channel");
  if (!channel) {
    const { data, error } = await identity.client.rpc("community_groups");
    return error ? communityError(error.code) : communityResponse(data);
  }
  const before = searchParams.get("before");
  if (!communityId.test(channel) || (before && !/^20\d{2}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?(Z|\+00:00)$/.test(before))) return communityResponse({ error: "Invalid channel or page." }, 400);
  const { data, error } = await identity.client.rpc("community_feed", { p_channel: channel, p_search: (searchParams.get("q") ?? "").slice(0, 80), p_before: before });
  return error ? communityError(error.code) : communityResponse(data);
}

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (request.headers.get("sec-fetch-site") === "cross-site" ||
    (origin && origin !== (process.env.SCHOOL_APP_ORIGIN || new URL(request.url).origin))) {
    return communityResponse({ error: "Use the school workspace to make this change." }, 403);
  }
  const identity = await getSchoolIdentity(true);
  if (identity.status !== "authenticated") return communityResponse({ error: "School sign-in required." }, 401);
  const input = await parseCommunityMutation(request);
  if (!input) return communityResponse({ error: "Invalid request. Check for contact details, links, harmful language or an unsupported file." }, 400);
  const { data, error } = await identity.client.rpc("community_mutate", { p_action: input.action, p_payload: input.payload });
  return error ? communityError(error.code) : communityResponse(data);
}
