export type TutorEnvironment = Record<string, string | undefined>;
type ModelInput = { instructions: string; input: string };
interface ModelProvider {
  name: "openai-compatible" | "anthropic";
  complete(input: ModelInput): Promise<string>;
}

export function configuredProvider(environment: TutorEnvironment): ModelProvider | undefined {
  const { TUTOR_BASE_URL, TUTOR_MODEL, TUTOR_API_KEY, TUTOR_PROVIDER } = environment;
  if (!TUTOR_BASE_URL || !TUTOR_MODEL || (TUTOR_PROVIDER !== "openai-compatible" && TUTOR_PROVIDER !== "anthropic")) return;
  if (TUTOR_PROVIDER === "anthropic" && !TUTOR_API_KEY) return;
  let url: URL;
  try { url = new URL(TUTOR_BASE_URL); } catch { return; }
  const loopback = ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname);
  if (url.username || url.password || url.search || url.hash ||
    (url.protocol !== "https:" && !(loopback && url.protocol === "http:"))) return;
  const anthropic = TUTOR_PROVIDER === "anthropic";
  const endpoint = url.href.replace(/\/+$/, "") + (anthropic ? "/messages" : "/chat/completions");
  return {
    name: TUTOR_PROVIDER,
    async complete({ instructions, input }) {
      const response = await fetch(endpoint, {
        method: "POST", redirect: "error", signal: AbortSignal.timeout(12_000),
        headers: {
          "Content-Type": "application/json",
          ...(anthropic ? { "x-api-key": TUTOR_API_KEY!, "anthropic-version": "2023-06-01" } :
            TUTOR_API_KEY ? { Authorization: `Bearer ${TUTOR_API_KEY}` } : {}),
        },
        body: JSON.stringify(anthropic ? {
          model: TUTOR_MODEL, max_tokens: 350, system: instructions, messages: [{ role: "user", content: input }],
        } : {
          model: TUTOR_MODEL, max_tokens: 350, messages: [
            { role: "system", content: instructions }, { role: "user", content: input },
          ],
        }),
      });
      if (!response.ok) throw new Error("Tutor provider failed");
      const data = await response.json();
      const reply: unknown = anthropic
        ? (Array.isArray(data.content) ? data.content.filter((block: { type?: string }) => block?.type === "text").map((block: { text?: string }) => block.text).join("\n") : undefined)
        : data.choices?.[0]?.message?.content;
      if (typeof reply !== "string" || !reply.trim()) throw new Error("Tutor provider returned an empty reply");
      return reply.trim().slice(0, 2500);
    },
  };
}
