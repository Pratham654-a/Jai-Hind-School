import { tutorSafety, type TutorProvider, type TutorRequest } from "./tutor";

type Access = "granted" | "unauthenticated" | "forbidden" | "limited" | "unavailable";
type Outcome = "completed" | "blocked-input" | "blocked-output" | "limited" | "unauthenticated" | "forbidden" | "unavailable" | "provider-failed";

export async function runTutor({
  payload, demo, live, authorize, log,
}: {
  payload: TutorRequest; demo: TutorProvider; live?: TutorProvider;
  authorize: () => Promise<Access>; log: (outcome: Outcome) => void;
}) {
  const safe = tutorSafety(payload.question, payload.locale);
  if (safe) {
    if (payload.live) log("blocked-input");
    return Response.json(safe);
  }
  if (!payload.live) return Response.json(await demo.answer(payload));
  if (!live) return Response.json({ error: "The connected tutor is unavailable. Try built-in mode." }, { status: 503 });
  try {
    const access = await authorize();
    if (access !== "granted") {
      log(access);
      if (access === "limited") return Response.json({ error: "You reached the live tutor limit for this hour. Built-in mode remains available." },
        { status: 429, headers: { "Retry-After": String(3600 - Math.floor(Date.now() / 1000) % 3600) } });
      if (access === "forbidden") return Response.json({ error: "This chapter is outside your academic scope." }, { status: 403 });
      if (access === "unauthenticated") return Response.json({ error: "School sign-in is required for the connected tutor." }, { status: 401 });
      return Response.json({ error: "The connected tutor is temporarily unavailable." }, { status: 503 });
    }
  } catch {
    log("unavailable");
    return Response.json({ error: "The connected tutor is temporarily unavailable." }, { status: 503 });
  }
  try {
    const result = await live.answer(payload);
    log(result.mode === "safety" ? "blocked-output" : "completed");
    return Response.json(result);
  } catch {
    log("provider-failed");
    return Response.json({ error: "The configured tutor is temporarily unavailable. Try built-in mode." }, { status: 502 });
  }
}
