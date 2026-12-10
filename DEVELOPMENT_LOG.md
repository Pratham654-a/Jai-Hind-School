# Jai Hind Learning development log

Batches 1–3 were implemented on `feat/jai-hind-learning` for the Jai-Hind-School repository. The project uses original sample content and fictional profiles. No batch required paid services or a public deployment.

## Batch 1 · Learning prototype · `6b71bb3`

- Built a responsive landing page, fictional demo sign-in, and student, teacher, and parent dashboards.
- Added Classes 5–12 and four sample subjects, chapter lessons, worked examples, quizzes, progress tracking, a study planner, and a built-in tutor.
- Prepared English, Marathi, and Hindi navigation, an initial Supabase migration for learner-owned progress and plans, and a server-side OpenAI-compatible adapter.
- Verified lint, the production build, 5 Node tests, and 6 desktop and mobile Playwright tests. The browser suite included automated accessibility checks.
- Used browser storage for the demo. The external model adapter was exercised with a mocked response.

## Batch 2 · Interactive school demo · `9794ad8`

- Redesigned the interface with new branding and illustrations, responsive layouts, light and dark modes, and onboarding for four fictional roles.
- Structured the curriculum by class, subject, chapter, and topic. Added revision notes, targeted practice based on recent misses, daily goals, streaks, achievements, and subject reports.
- Added teacher rosters and quiz authoring, student assignment submissions, parent reports, an administrator directory, school announcements, an academic calendar, timetables, and notifications.
- Added chapter-specific tutor history, suggested questions, multilingual study guidance, and basic input and output safeguards.
- Verified lint, the production build, 9 Node tests, and 16 desktop and mobile Playwright tests. Automated accessibility scans covered selected light and dark screens. Seven routes fit a 320-pixel viewport without horizontal overflow.
- Verified the interactive school workflows using fictional browser-local records. The external tutor adapter still used a mocked provider.

## Batch 3 · Authenticated backend and tutor · `8002223`

- Audited the original browser-only role picker and learner-owned migration. Kept the demo intact and added a separate authenticated `/school` workspace.
- Added Supabase Auth with HttpOnly cookies, database-assigned roles, school-scoped row-level security, teacher–class membership, and parent–student links.
- Added persistent classrooms, assignments, quizzes, submissions, progress, study plans, and announcements. Quiz keys stay server-side, and repeat submissions preserve the original grade. The second migration preserves original learner records.
- Added OpenAI-compatible and Anthropic adapters, curriculum grounding, heuristic safety and privacy filters, and explicit live-mode opt-in. PostgreSQL reserves up to ten live requests per account per UTC hour. Administrators can review aggregate usage without seeing conversations.
- Verified lint, the production build, 18 Node and database checks, and 18 desktop and mobile Playwright tests. Original tests stayed unchanged. Accessibility scans passed on the tested demo, sign-in, and authenticated screens.
- Separately ran browser smoke tests with five fictional accounts across two schools against local Supabase Auth, PostgREST, and PostgreSQL. Verified sessions, persistence, grading, cross-school isolation, and sign-out. The connected tutor and usage report were exercised end to end against a local mock LLM endpoint.

## Architecture decisions and limits

| Area | Decision and evidence |
| --- | --- |
| Application | Next.js App Router, React, TypeScript, and Tailwind CSS support the public landing, fictional demo, and authenticated school workspaces. |
| Demo and school data | Demo data stays in the browser. Supabase Auth and PostgreSQL govern school accounts and records. Demo identities never become school accounts. |
| Data authorization | Trusted operators provision roles. Database grants, constraints, RLS, and transactional functions enforce relationship scope and server-side grading. SQL tests use PostgreSQL through PGlite with synthetic claims. The separate local smoke test uses actual Auth and PostgREST services. |
| Tutor | The built-in tutor runs without credentials. Provider adapters receive bounded, curriculum-grounded requests. Provider tests use mocks. Hosted Supabase and third-party LLM accounts were not tested. |
| Curriculum and privacy | Syllabus and translation coverage remain partial. Tutor safeguards are heuristic. Real student use requires stronger moderation, documented retention and access controls, and school privacy review. |

## AI-assisted development

Codex assisted with implementation, tests, SQL and authorization review, troubleshooting, and documentation. The application illustrations were AI-generated. Verification results above come from the stated local checks or mock integrations. They are not evidence of hosted deployment or production readiness.

## Backup status

The pre-push audit found no Gitleaks matches in tracked files or reachable history. Secret-bearing dotenv files are ignored and the blank-value configuration template is tracked. The audit identified a personal email in author and committer metadata on the three unpublished batch commits. The three unpublished batch commits were subsequently rewritten with the approved GitHub no-reply address, checked for identical trees and messages, and pushed. The address itself is omitted from this log.


## Batch 4 · Streams, enrollment, and exam preparation

- Added a Maharashtra State Board academic hierarchy with dated offerings, class-specific General samples, and Science, Commerce and Arts combinations. PCM, PCB and PCMB are representative presets. Administrators can configure stream subjects, languages and electives.
- Enrollment now drives the student subject library, assignment audience, study plans and tutor context. Teachers receive subject-specific scopes, and parents see results for linked learners. Chapter search, topic navigation, difficulty filters, bookmarks and recommendations are available in the curriculum library.
- Added original SSC and HSC mini mocks with revision notes, score history and attempt counts. Added Science practical planning, Commerce worked practice and Arts long-answer exercises with self-assessed drafts.
- Added a third migration for dated combinations, enrollment, teacher scopes, lesson attempts, bookmarks, mocks, and scoped assignments and plans. It retains legacy data and uses the existing school, classroom and parent relationships. Exam marking and subject permissions are enforced in the database.
- Codex assisted with the sample content, interface, migration, authorization tests, browser verification and documentation. The samples are representative, incomplete and unverified against the official syllabus or Jai Hind's offerings. Several senior topics are shared across classes. Mock format and marking are original, and translations cover selected controls and content.
- Lint, the production build, 21 Node/PostgreSQL checks, and 24 desktop and mobile Playwright tests passed. The original tests stayed unchanged. The browser suite included accessibility checks on the enrollment screen. The existing authenticated smoke suite passed locally after applying the third migration, with a mock LLM endpoint.
- A separate authenticated stream smoke test passed against local Supabase Auth, PostgREST, and PostgreSQL using fictional accounts. It covered administrator configuration of an offering, enrollment, teacher subject restrictions, cross-school assignment isolation, bookmarks, parent results, and allowed and denied tutor requests. Live-mode responses came from a local mock provider. Hosted Supabase and external LLMs were not tested.

## Batch 7 · Attendance and school administration · `feat/batch7-attendance`

- Preserved the existing Batch 7 demo and authenticated implementation. Added server-backed daily and period attendance, correction auditing, absence notifications, configurable thresholds, leave approval with excused attendance, QR identity issue/rotation/verification, parent emergency contacts, PTM scheduling and private notes, anonymous student feedback/safeguarding review, classroom metadata and admin audit views.
- Fixed PTM private-note authorization: parents cannot replace a staff-only note or change its visibility; the RPC serializes updates on the appointment and RLS still hides staff-only notes. Direct table writes/deletes remain unavailable to authenticated clients.
- Made PTM bookings and rescheduling serialize on the teacher row, reject overlapping appointments, and enforce a partial unique index for active appointments with identical start times. Added authenticated parent/staff rescheduling controls.
- Attendance forms now initialize each student's status and note from the selected classroom/date/session. Matching ignores period fields for daily records, and changing the selected session refreshes the form from its saved rows.
- Replaced the export's fixed row limits with ordered keyset pagination for attendance, profile names and classrooms. The route retains staff-only role checks, the signed-in Supabase client/RLS, CSV formula-cell sanitization, and private/no-store response headers; no silent export row cap remains.
- Added helper and PGlite regression coverage for attendance draft selection, correction preservation, all-page export behavior and failure handling, PTM note read/write denial, concurrent booking, overlap-safe rescheduling, role permissions, and cross-school isolation. Fixtures use fictional school profiles and synthetic Auth claims; no real student data or secrets were accessed.
- GitHub Copilot CLI assisted with implementation, migration and RLS review, regression tests, local verification and documentation.
- Verified `npm test` (29 tests, 0 failures), `npm run lint`, `tsc --noEmit --incremental false`, `npm run build`, and `npm run test:e2e` (30 desktop/mobile tests passed, including axe accessibility scans). Playwright Chromium was installed because it was not present initially. The Playwright suite exercises the fictional `/dashboard/*` flows, not a live authenticated Supabase `/school` session; PGlite is the authenticated-role database integration coverage. Hosted Supabase/Auth and the opt-in `npm run test:live` smoke suite were not run.
- Limitations: attendance and other server-rendered workspace lists remain bounded outside the CSV export; the app is not a production student-record system without school privacy/legal review, retention policy, operational monitoring and hosted-service validation. QR cards intentionally contain opaque verification tokens; staff verification remains same-school and audit logged.

### Batch 8 integration requirements

- Add a new additive migration after Batch 7; preserve deployed schema, prior migrations and school records.
- Put persistent functionality in the authenticated `/school` workspace, enforcing authorization in database functions, grants and RLS rather than relying on demo role views or UI hiding.
- Add PGlite tests for administrator, teacher, parent, student, anonymous/unprovisioned and cross-school cases, including negative read/write assertions, before integrating the UI.
- Add desktop and mobile Playwright coverage and axe checks. Use disposable local Supabase Auth/PostgREST and fictional accounts for live authenticated tests; clearly distinguish those from PGlite and browser-demo tests.
- Paginate large reads and exports, apply RLS throughout, mark sensitive responses private/no-store, and keep logs free of credentials and student content.
- Re-run unit/database, lint, no-emit TypeScript, production build and browser/accessibility suites. Record infrastructure-blocked checks accurately; do not treat demo or PGlite coverage as a live hosted-service test.
