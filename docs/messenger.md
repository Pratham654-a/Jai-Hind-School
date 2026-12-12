# Batch 9.2 school messenger

Apply migrations in order through 202612100007 only in an approved environment. Development tests use disposable PGlite fixtures in tests/community.test.ts. Run npm ci, npm test, npm run lint, npx tsc --noEmit and npm run build. No hosted credentials are required for the tests.

## Integration

Import messenger, watchMessenger, Room, Message and MessengerArgs from lib/messenger.ts. The helper posts JSON `{op,args}` to /api/messenger using the school session. All operations require authentication. Responses are private and uncached. Handle 400 for invalid inputs, 401 for sign-in, 403 for unavailable resources, 429 for throttling and 503 for temporary failures. The RPC repeats authorization for direct callers.

| Operation | Arguments | Response |
| --- | --- | --- |
| rooms | {} | Room[] with permissions, unread badges and generic in-app notifications |
| staff | {} | {room} for the school staff group |
| family | parent, student, staff profile UUIDs | {room} for that linked family and teacher or admin |
| history | room, optional before, q, pinned | Message[] newest first, up to 40, literal search up to 80 characters |
| send | room, nonce UUID, body (1–2000 characters), optional reply root ID and optional format + base64 data | {id,state:"sent"} |
| edit | room, id, body | {ok:true} |
| react | room, id, reaction (thanks, agree, question or null to clear) | {ok:true} |
| pin | room, id, value boolean | {ok:true} |
| seen, remove, report, resolve | room, id | {ok:true} |
| reports | {} | Oldest 100 unresolved reports for school administrators |
| preferences | room, notify and push booleans | {ok:true} |
| download | room, id | Attachment Blob, use the format from history |

Use UUID room keys and decimal string message IDs. Pass the last ID as before. Render plain text. Keep one nonce per logical send through retries. Show pending locally, sent after persistence, and failed on error. There are no recipient delivery claims or peer read receipts. Mark the newest visible message seen only after rendering. Persistent messages and a private monotonic watermark drive the notification inbox across sessions. Muting removes the notification while retaining badge counts. Push records opt-in intent only. There is no push transport, device registration or tested push delivery. Future lock-screen text should say “New school message” only.

Use watchMessenger with the authenticated browser Supabase client. On refresh reload rooms and replace active history, deduplicate by ID, invalidate stale pages after edits or removal, and clear inaccessible rooms. Honor AbortSignal before applying results. Dispose on logout or user change and clear local state. Rejoin refreshes immediately. Polling runs every 15 seconds while disconnected and every minute while subscribed. Only public.messenger_signals belongs in the Realtime publication for this feature. The migration registers it when supabase_realtime exists. Signals contain a room UUID and random revision. SELECT RLS checks live membership. Never publish private tables. Before rollout verify actual JWT refresh, reconnect, roster revocation and isolation with multiple local Supabase sessions. Unit tests exercise RLS and simulated reconnects separately.

## School controls

Use existing /api/community create and restrict actions for school, classroom/division, stream and subject rooms. Membership uses the same roster checks. Messenger history is separate from community discussions so anonymous questions stay on their existing protected path. Admins and assigned moderators can supervise group history. Students need an eligible teacher and unrestricted posting. Staff-only posting still permits fixed reactions and reports. Administrators create staff and family rooms. Staff membership follows school teacher and administrator roles. Family access requires a current parent link and either a teacher sharing the student's classroom or the named school administrator. No student participates in a family room. Reinstating membership restores history, so review roster changes before reusing rooms.

Authors edit their own messages where posting is allowed. Authors and moderators can remove messages. Replies survive with an unavailable root. Assigned moderators see report flags in history. School admins may review and resolve or remove an individually reported family message without reading the surrounding conversation. Review the queue daily, assign safeguarding leads, escalate urgent risks immediately through school procedures and provide an independent reporting route for complaints about moderators. The queue displays current text. Preserve prior versions and evidence under restricted access. Each account has 60 logged mutations per rolling hour. Read operations and preferences are outside this budget. Add gateway limits for download volume and abusive traffic.

## Files and retention

Staff may send one private bytea file per message up to 1 MiB. PDF, JPEG (jpg), PNG and UTF-8 plain text (txt) are supported. Download authorization runs on each request. Never inline files or cache them publicly. The allowlist, signature checks and selected active-content filters reject common mismatches and executable formats. They cannot detect every polyglot, embedded script, corrupt file, personal detail or malicious document. No antivirus, OCR, content disarm or malware scanning runs. Require staff review and an approved quarantine/scanning workflow before accepting untrusted material. Text checks are heuristic. Never include student contact data in messages or documents.

Removal clears live attachment bytes and hides the message. The restricted audit log retains previous text on edit and removal, actor, action, item and time. No automatic expiry is configured. Before production approve retention periods for messages, reports, revisions, attachments, preferences and backups. Assign access reviewers and implement scheduled purges respecting safeguarding holds and backup expiry. Audit access should be limited to authorized investigators. Do not log message bodies or base64 payloads in request telemetry.
