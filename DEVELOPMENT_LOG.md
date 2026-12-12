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

## Batch 5 · Privacy-first school communications

- Reused classroom memberships as division rosters and added configurable labels. New school-wide, division, stream and subject channels derive membership from authenticated school, classroom and academic records. Stream groups span divisions with the same grade, stream and academic year.
- Added threaded academic discussions, staff announcements and posting controls, unread counts, search, pins, acknowledgements, reporting and a moderator queue. Raw records and author IDs stay in a private database schema. Classmates get an anonymous label and authorized moderators get the approved display name.
- Added private chapter-tagged PDF resources, an approved calendar with scoped assignment dates, manual WhatsApp share links for school-wide announcements, and a local Classroom Secretary with teacher approval. The fourth migration preserves existing data. Codex assisted with implementation, test design, debugging and documentation.
- A local PostgreSQL/Supabase Auth/PostgREST HTTP smoke test verified authenticated roster access, protected authors, moderation, parent calendar scope, contact safeguards, and denied cross-school file access with fictional accounts. Hosted services and WhatsApp delivery were not tested.
- Contact and abuse detection covers common patterns. Staff still need document review, moderation procedures, and school-approved retention and child-safety policies. PDF checks validate the file envelope and size. The demo keeps changes in page memory.
- Final verification passed lint, the production build, 23 Node/PostgreSQL checks and 30 Playwright desktop and mobile tests, including automated accessibility scans. The existing authenticated regression suite passed against the local services with a mock LLM endpoint. Its fictional assessment suffix now uses alphanumeric characters to avoid resembling a phone number.

## Batch 6 · Advanced Classroom Secretary

- Added an authenticated teacher review workspace and a credential-free fictional demo. Teachers can draft, edit, confirm, reject, and inspect audit history for homework, quizzes, scheduled assignments, revision activities, announcements, lesson plans, reminders, parent communications, and homework feedback.
- Added written homework, approved rubrics and feedback, completion and overdue status, verified parent visibility, evidence-based weekly and monthly summaries, and explainable student revision recommendations. Existing assignment and community calendar workflows supply the publication destinations. Scheduled work becomes visible at the start of its release date in India time.
- Added English, Marathi and Hindi instruction detection and interface copy, browser dictation with editable text fallback, and a curriculum-only optional provider mode. The local engine remains available without service credentials. Synthesized suggestions and structured output require review. Codex assisted with implementation, SQL, UI, multilingual controls, tests and documentation.
- Added migration `202612100006_advanced_classroom_secretary.sql`, with private audit/work tables, transactional publication, database-backed draft quotas and release gates. Reviewed the separation from Batch 7 attendance and administration. Future integration should compare migration order, school navigation and any concurrent changes to assignment authorization. Attendance, leave and digital ID are outside this batch.
- Baseline verification passed 23 Node/PostgreSQL checks and 30 desktop and mobile browser tests. Final checks passed 25 Node/PostgreSQL tests, TypeScript, lint and the production build. PostgreSQL tests exercised approval, rejection, scheduled visibility, written submissions, parent and school isolation, calendar publication and quotas. Provider tests used controlled mocks.
- Applied the migration to disposable local Supabase services. The first authenticated HTTP smoke reached draft persistence and found an action-detection error that was fixed and covered by a test. Docker storage became read-only during the final rerun and the database could not restart. A complete final authenticated smoke and hosted services remain unverified. The environment also prevented writes to the original checkout, so the staged tree was copied to a writable isolated checkout for final browser verification and delivery.
- Final production browser run passed all 38 desktop and mobile tests, including automated accessibility scans, English/Marathi workflows, dictation fallback, approved feedback, and parent review.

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


## Batch 8 · Integration and demonstration readiness

- Integrated the verified Batch 6 and Batch 7 branch tips, retaining both histories. Resolved shared dashboard, school stylesheet and documentation conflicts. Kept the original Batch 5 migration version and assigned Batch 7 the free `005` version on this integration branch. The Batch 7 database suite now runs against all six migrations.
- Preserved existing role dashboards and translations, added direct school links to family and ID tools, and added an accessible loading status. Authenticated dictation stays disabled pending privacy and device validation. The fictional demo preserves the fallback workflow.
- Codex assisted with conflict resolution, testing, temporary local fixture provisioning, security review and documentation. GitHub Copilot assisted with the original Batch 7 work. Six fictional accounts were provisioned on disposable, loopback-only Supabase Auth and PostgREST backed by native PostgreSQL. No real student records or paid providers were used.
- The standard authenticated school smoke, Classroom Secretary smoke and new operations smoke passed. Checks covered verified dashboards, cookies, persisted school records, Secretary approval and homework feedback, linked parent reports, attendance, QR privacy, PTM booking and cross-school denials. The connected tutor used a loopback mock. Hosted services, an external model, a physical QR scan, and real microphone capture remain unverified.
- Deployment remains pending an approved private staging rehearsal, migration ledger review for any Batch 7-only database, and school approval of retention, adult moderation, safeguarding escalation and document review procedures. The original staged checkout was preserved.
- Final checks passed 33 unit/database tests, 44 desktop/mobile Playwright tests including axe, ESLint, no-emit TypeScript, and the production build. A concurrent browser run had one axe test time out. The unchanged suite passed serially. Live community checks also confirmed division boundaries and cross-school denial.
- Native PostgreSQL accepted a fresh six-migration installation and a separate Batch 6 upgrade rehearsal preserved a fictional classroom label, written assignment and its access helper. The renamed Batch 7 migration SQL is byte-identical to the source branch. Production dependency advisories and tracked secret scans returned no findings. Tracked email-like strings used example domains and generated test artifacts stayed outside Git.

## Final demonstration-readiness pass · `feat/final-demo-readiness`

- Replaced the offline Classroom Secretary's instruction-echo drafts with structured homework, quizzes, announcements, revision activities, lesson plans, reminders, scheduled assignments and feedback in English, Marathi and Hindi. Teacher approval remains mandatory. Parent summaries are generated only from the authenticated `secretary_evidence` RPC or fictional workspace records, and show no grade or achievement where evidence is absent. External providers remain opt-in and disabled by default.
- Added a React-node Markdown subset for academic content; HTML-like input is rendered as text rather than injected markup. Changed zero-record attendance from a misleading 100% to an explicit no-records state across student, family, teacher and administrator summaries and charts.
- Added a web manifest, branded icons, installation instructions and a service worker that caches only a generic offline screen. Page navigations remain network-only; private routes, academic data, API responses, credentials and per-user content are not cached. Added a browser regression check for the cache boundary.
- Updated the demo checklist, private rehearsal configuration and privacy/deployment boundary in the README. Playwright's local server now clears Supabase and model-provider settings so browser tests cannot inherit private `.env.local` configuration. Updated the admin no-attendance regression selector after confirming the role-labeled class control.
- GitHub Copilot CLI assisted with implementation, tests, security-boundary review and documentation. No real student data or external AI provider was used for this pass.
- Final local checks passed: `npm.cmd test` (34/34 unit and PGlite migration/RLS tests), `npm.cmd run test:e2e -- --workers=1` (48/48 desktop/mobile tests, including axe accessibility and PWA/offline checks), `npm.cmd run lint`, `npx.cmd tsc --noEmit --incremental false`, and `npm.cmd run build`.
- Live Auth/PostgREST rehearsals and hosted-service checks were not run. Docker, Podman, Supabase CLI and `psql` are unavailable in this environment; PGlite verifies SQL behavior with synthetic claims but does not replace live Supabase Auth/PostgREST integration. No hosted staging configuration or database was changed. PWA installation prompts and offline behavior still require manual verification on the school's supported devices and browsers.
- The result is suitable only for a controlled private demonstration using fictional accounts and data, after the school approves the rehearsal environment. It is not production-ready for real student records. Production requires school and guardian approvals, privacy/legal and safeguarding review, retention and incident-response procedures, hosted authorization rehearsal, operational readiness, and verified backups/account recovery.

## Batch 9 · Final branding, SEO and Classroom Secretary · `feat/batch9-final-branding`

- Added visible “Built by Pratham Patil” attribution on the landing hero and footer, plus a responsive `/about` page describing the student-led initiative, its learning goals, incomplete sample-curriculum scope, and lack of school/board endorsement. Preserved and extended the AI-assisted development acknowledgement.
- Set the requested homepage title, description, canonical URL, Open Graph and Twitter metadata, and `WebSite` structured data naming Pratham Patil as creator. Added public-only `/sitemap.xml` entries and `/robots.txt` exclusions for sign-in, authenticated school pages and APIs. School pages and API responses include `X-Robots-Tag: noindex`; deployment protection was not changed and no indexing request was submitted.
- Improved the free, local Classroom Secretary with ISO, day-first numeric and month-name date parsing (English, Hindi and Marathi), including explicit deadline cues. Drafts use existing classroom curriculum examples and checked practice answers, support requested practice counts up to five, clearly flag topics without a verified sample, and keep teacher review, approval and deadline conflict checks. The local homework, quiz and revision drafts do not call a paid or connected provider.
- Rechecked the existing PWA manifest, PNG icon dimensions, installation guidance and service-worker behavior. The worker continues to cache only `/offline.html`; authenticated pages, private records and APIs are not saved for offline use.
- GitHub Copilot CLI assisted with implementation, regression tests and documentation. Tests use fictional records and local browser runs only; no hosted Supabase database, real personal data, paid API, Vercel deployment or public indexing was used.
- Verification passed: `npm.cmd test` (35/35 unit and PGlite tests), `npm.cmd run test:e2e -- --workers=1` (50/50 desktop/mobile tests, including axe, PWA and SEO/crawler checks), `npm.cmd run lint`, `npx.cmd tsc --noEmit --incremental false`, and `npm.cmd run build`.
- Remaining limits: curriculum samples and translations are partial and not verified against the official syllabus; automated topic/date recognition is bounded and deterministic; physical-device installation, hosted services, school approval, and production privacy/safeguarding readiness remain unverified.

## Batch 9.1 · Responsive learning workspace redesign · `feat/batch9-1-ui-redesign`

- Applied a consistent emerald, navy and neutral palette, refreshed surface hierarchy, focus states, and mobile/desktop spacing without adding dependencies or changing the PWA/service-worker cache policy.
- Added role-specific desktop sidebar and mobile bottom navigation with an accessible More menu, notification-center shortcut, direct school messaging/resource access, and profile/About navigation. Added a mobile navigation bar to the authenticated workspace while preserving existing authentication and role-specific data access.
- Reworked fictional dashboard overviews with role-based shortcuts, subject cards, genuine demo attendance summaries, and explicit empty states. Future examination extensions, rewards, formal parent report cards, and fee management are visibly labelled planned. Existing learning, attendance, assignment, school, safeguarding, family and community flows remain available.
- Refined the original landing and roster-based community layouts. Preserved Marathi/Hindi support, creator attribution, About and AI acknowledgements, SEO/PWA behavior, privacy protections, private records, moderation, and the prohibition on unrestricted student direct messages. Real-time messaging remains reserved for Batch 9.2.
- Updated README guidance and added desktop/mobile Playwright regressions for role navigation, dashboard empty/data states, planned-feature labels, notification navigation, overflow and axe accessibility.
- Verification passed: `npm.cmd test` (35/35 unit and PGlite checks), `npm.cmd run test:e2e -- --workers=1` (56/56 desktop/mobile tests, including axe), `npm.cmd run lint`, `npx.cmd tsc --noEmit --incremental false`, and `npm.cmd run build`. Existing browser tests cover signed-out school-route protection, community contact/privacy rules, and the service worker's offline-only cache; database authorization tests use synthetic claims.
- Hosted Supabase/Auth, live school-account sessions, device installation, and external services were not tested. No database or production deployment was changed.
- No hosted Supabase project, real learner data, paid service, deployment, or unrequested configuration files were accessed or changed.

## Batch 9.3 · School Messenger integration · 12 December 2026

- Combined verified UI commit f135c0e and Messenger commit 9e02afc on a separate integration branch from baseline f12d936.
- Added mobile and desktop chat, multilingual controls, school and family access, notifications, staff files, report handling and fictional Marathi captures. The server keeps the school session in HttpOnly cookies and streams refresh signals. The browser also polls for authorized snapshots.
- Added contact privacy and message interaction tests, signed-out and cross-site checks, and database assertions for school and division isolation, deleted downloads, family restrictions and notification settings.
- Passed 37 unit and PGlite tests, 60 desktop/mobile Playwright tests with Axe, ESLint, TypeScript and the production build. Fixed accessible names for count buttons. An initial dark dashboard contrast failure did not reproduce in isolation or in the full rerun.
- No hosted access or deployment. Authenticated end-to-end sessions, actual Realtime transport, load, malware scanning and push delivery remain unverified or unavailable. See [Messenger documentation](docs/messenger.md) for rollout requirements.
