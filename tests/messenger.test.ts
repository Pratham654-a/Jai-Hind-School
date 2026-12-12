import test from "node:test";
import assert from "node:assert/strict";
import type { SupabaseClient } from "@supabase/supabase-js";
import { watchMessenger } from "../lib/messenger";

test("rejoin reconciles missed events, bursts coalesce and polling survives disconnect", async t => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  let change!: () => void;
  let status!: (state: string) => void;
  let removed = false;
  const channel = {
    on(_: string, filter: { table: string }, callback: typeof change) {
      assert.equal(filter.table, "messenger_signals");
      change = callback;
      return this;
    },
    subscribe(callback: typeof status) { status = callback; return this; },
  };
  const client = { channel: () => channel, removeChannel() { removed = true; } };
  let calls = 0;
  const stop = watchMessenger(client as unknown as SupabaseClient, async () => { calls++; }, error => assert.fail(String(error)));
  change();
  change();
  await new Promise<void>(resolve => setImmediate(resolve));
  assert.equal(calls, 2);
  status("CHANNEL_ERROR");
  t.mock.timers.tick(15000);
  assert.equal(calls, 3);
  await Promise.resolve();
  status("SUBSCRIBED");
  assert.equal(calls, 4);
  stop();
  status("SUBSCRIBED");
  t.mock.timers.tick(60000);
  assert.ok(removed);
  assert.equal(calls, 4);
});
