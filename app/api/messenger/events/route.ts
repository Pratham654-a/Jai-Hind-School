import { getSchoolIdentity } from "@/lib/school-auth";
import { watchMessenger } from "@/lib/messenger";

export async function GET(request: Request) {
  if (request.headers.get("sec-fetch-site") === "cross-site") return new Response(null, { status: 403 });
  const identity = await getSchoolIdentity(true);
  if (identity.status !== "authenticated") return new Response(null, { status: 401 });
  const { client } = identity;
  const { data } = await client.auth.getSession();
  if (!data.session) return new Response(null, { status: 401 });
  await client.realtime.setAuth(data.session.access_token);
  let cleanup: () => void;
  const stream = new ReadableStream({
    start(controller) {
      const event = new TextEncoder().encode("data: refresh\n\n");
      const stop = watchMessenger(client, async () => controller.enqueue(event), () => cleanup());
      const timer = setTimeout(() => { cleanup(); controller.close(); }, 50000);
      cleanup = () => {
        clearTimeout(timer);
        stop();
        request.signal.removeEventListener("abort", cleanup);
      };
      request.signal.addEventListener("abort", cleanup, { once: true });
    },
    cancel() { cleanup(); },
  });
  return new Response(stream, { headers: {
    "Content-Type": "text/event-stream", "Cache-Control": "private, no-store, no-transform",
    "X-Accel-Buffering": "no",
  } });
}