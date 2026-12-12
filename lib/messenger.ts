import type { SupabaseClient } from "@supabase/supabase-js";

export type Reaction = "thanks" | "agree" | "question";
export type Format = "pdf" | "jpg" | "png" | "txt";
export interface Room {
  id: string;
  name: string;
  kind: "school" | "division" | "stream" | "subject" | "family" | "staff";
  moderator: boolean;
  writable: boolean;
  unread: number;
  notify: boolean;
  push: boolean;
  notification: string | null;
}
export interface Message {
  id: string;
  sent: string;
  edited: string | null;
  reply: string | null;
  author: string | null;
  mine: boolean;
  body: string;
  format: Format | null;
  pinned: boolean;
  reported: boolean;
  reactions: Partial<Record<Reaction, number>>;
  reaction: Reaction | null;
}
type Target = { room: string; id: string };
export type MessengerArgs = {
  rooms: Record<string, never>;
  reports: Record<string, never>;
  staff: Record<string, never>;
  family: { parent: string; student: string; staff: string };
  history: { room: string; before?: string; q?: string; pinned?: boolean };
  send: { room: string; nonce: string; body: string; reply?: string } &
    ({ format: Format; data: string } | { format?: never; data?: never });
  preferences: { room: string; notify: boolean; push: boolean };
  edit: Target & { body: string };
  pin: Target & { value: boolean };
  react: Target & { reaction: Reaction | null };
} & Record<"remove" | "seen" | "download" | "report" | "resolve", Target>;

type Result<K> = K extends "rooms" ? Room[] : K extends "history" ? Message[] :
  K extends "reports" ? (Target & { body: string; reported: string })[] :
  K extends "send" ? { id: string; state: "sent" } :
  K extends "staff" | "family" ? { room: string } :
  K extends "download" ? Blob : { ok: true };

export async function messenger<K extends keyof MessengerArgs>(op: K, args: MessengerArgs[K]): Promise<Result<K>> {
  const response = await fetch("/api/messenger", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ op, args }),
    cache: "no-store",
  });
  if (!response.ok) throw new Error(`Messenger request failed (${response.status})`);
  return op === "download" ? response.blob() as Promise<Result<K>> : response.json();
}

// Use the signed-in browser client. Refresh authoritative snapshots on every join.
export function watchMessenger(client: SupabaseClient, refresh: (signal: AbortSignal) => Promise<void>,
  onError: (error: unknown) => void) {
  const controller = new AbortController();
  const { signal } = controller;
  let busy = false, pending = false;
  async function sync() {
    if (signal.aborted) return;
    if (busy) { pending = true; return; }
    busy = true;
    try { await refresh(signal); }
    catch (error) { if (!signal.aborted) onError(error); }
    finally {
      busy = false;
      if (pending) { pending = false; void sync(); }
    }
  }
  let timer = setInterval(sync, 15000);
  void sync();
  const channel = client.channel("messenger-" + crypto.randomUUID())
    .on("postgres_changes", { event: "*", schema: "public", table: "messenger_signals" }, sync)
    .subscribe(status => {
      if (signal.aborted) return;
      clearInterval(timer);
      timer = setInterval(sync, status === "SUBSCRIBED" ? 60000 : 15000);
      if (status === "SUBSCRIBED") void sync();
    });
  return () => {
    controller.abort();
    clearInterval(timer);
    void client.removeChannel(channel);
  };
}
