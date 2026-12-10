import { getTutor, parseTutorRequest } from "@/lib/tutor";

export async function POST(request: Request) {
  const payload = parseTutorRequest(await request.json().catch(() => null));
  if (!payload) return Response.json({ error: "Choose a class and subject and enter a question of up to 1,000 characters." }, { status: 400 });

  try {
    return Response.json(await getTutor().answer(payload));
  } catch {
    return Response.json({ error: "The configured tutor is temporarily unavailable." }, { status: 502 });
  }
}
