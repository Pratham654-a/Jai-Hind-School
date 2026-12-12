# Jai-Hind-School

## Batch 9.3 · School Messenger

Run `npm ci` and `npm run dev`, then open [the fictional Messenger](http://localhost:3000/demo/messenger). Switch between English, मराठी and हिन्दी. The demo keeps conversations in memory and resets on reload or language change. [Desktop](docs/screenshots/messenger-mr-desktop.png) and [mobile](docs/screenshots/messenger-mr-mobile.png) Marathi captures use fictional records.

Signed-in users can open **School Messenger** from the school workspace or community page. This requires the existing school configuration and migrations through `202612100007_messenger.sql`. Review the [Messenger guide](docs/messenger.md) before enabling live access. It covers verified membership, privacy, attachment limits, Realtime and polling, and rollout checks. Push delivery is unavailable.

Original repository by Pratham Patil.

## Jai Hind Learning

A private, interactive school LMS demonstration for Maharashtra State Board learners in Classes 5–12. The platform uses Next.js App Router, React, TypeScript and Tailwind CSS. It runs with no subscriptions, accounts, database or API keys.

### Run locally

Use Node.js 22 or newer.
In Windows PowerShell, use `npm.cmd` in place of `npm` in these commands.

```sh
npm ci
npm run dev
```

Open http://localhost:3000 and choose a fictional profile at `/demo`. For a production-style local preview, run `npm run build` and then `npm start`.

### Demo workflows

- **Student.** Enter a daily activity target, read sample lessons, review worked examples and revision notes, answer graded questions, follow adaptive practice suggestions, manage study goals and submit classroom assignments.
- **Teacher.** Manage class rosters, preview lesson quizzes, publish assignments with optional graded questions, inspect submissions, and review learner accuracy and weak topics.
- **Parent.** See a rolling seven-day report, subject accuracy charts, assignment status, study goals and practice recommendations for the fictional learner.
- **Administrator.** Add or remove fictional directory profiles and toggle class and subject availability for directory and assignment creation. Publish announcements and calendar events.
- **School life.** Announcements, a month-by-month calendar with assignment deadlines, a fictional class timetable and per-role read/unread notifications. Every role has an introductory tour. Appearance and interface language persist across role changes.

To try a cross-role workflow, publish a Class 8 quiz as the teacher, answer it as the student and inspect its status as the parent. To see adaptive practice, answer a curriculum quiz incorrectly and open **Progress → Recommended practice**.

### Demo architecture and storage

- `app/` holds the landing page, demo profile selector, dashboard route and bounded tutor API. `components/` holds the shared themed shell, learning activities, insights and school workflows.
- `lib/catalog.ts` preserves the original lessons. `lib/curriculum.ts` organizes the material by class, subject, chapter and topic, with a distinct practice question and revision material per combination. `lib/school.ts` defines shared records and computes accuracy, rolling-week activity, streaks and targeted practice. Recommendations use up to three recent attempts per topic and prioritize recent misses. A correct retry on the topic clears its recommendation.
- Demo progress, activity, assignments, submissions, directory, preferences and chapter conversations use versioned browser storage. Original progress and planner keys remain readable. Older activity has no dated attempt history, so the original progress totals and historical chapter activity are preserved while the new charts and streaks begin with newly recorded events.
- The quiz answer keys and profiles are demo data. Roles are browser views, with no authentication or production access boundaries. Enter fictional data only. Clearing this site's browser data removes its demo state. The tutor also lets you clear one chapter conversation at a time.

### Authenticated school workspace

The fictional `/demo` and `/dashboard/*` routes continue to use the browser. The separate `/school` workspace uses Supabase Auth and PostgreSQL. Demo identities and browser data are never promoted into school accounts. A Supabase user can sign in with email and password at `/sign-in`. The server verifies the session with Supabase Auth and looks up the role and school in `school_profiles`. Next.js uses HttpOnly, SameSite cookies and refreshes the session on school navigation. The app uses the publishable key and the signed-in user's token for data access. It requires no Supabase service-role key.

#### Batch 7 · Attendance and school administration

The authenticated workspace adds daily and subject-period attendance, correction history, absence notifications, configurable thresholds, leave approval with excused attendance, opaque QR student IDs, parent-linked emergency contacts, PTM booking and private notes, anonymous student feedback and safeguarding escalation, and administrator classroom metadata and audit views. Attendance exports are CSV and use keyset pagination under the signed-in user's RLS policies; only teachers and administrators can export. Parent-only and staff-only information remains scoped by database policies and functions. The parallel `/dashboard/*` versions are fictional browser demos, not production authorization boundaries.

The fourth migration adds these records without replacing the earlier migrations. PTM booking and rescheduling serialize on the teacher account and reject overlapping appointments. Parents cannot change or expose a staff-only meeting note. The default database tests exercise all four migrations in PostgreSQL through PGlite with synthetic authenticated roles and fictional school data.

| School role | Access |
| --- | --- |
| Student | Read assigned classroom material, submit an assignment once, record server-graded sample progress, and manage their own study plan. |
| Teacher | View assigned classrooms and enrolled students, publish assignments and quizzes to those classrooms, and review submissions and curriculum progress scoped to their classes. Staff can publish school-wide announcements. |
| Parent | See linked students' assignment submissions, curriculum progress, and study plans. Parent links grant no writes and show no classmates' results. |
| Administrator | Create classrooms, manage same-school classroom memberships and parent links, publish assignments and announcements, and see school-level tutor counts. Role provisioning stays with the trusted Supabase operator. |

The architecture audit found that the original migration covered only learner-owned progress and study goals, the role picker had no authenticated identity, and the earlier connected tutor used an in-process request counter. The authenticated workspace now derives roles from database profiles and uses transaction-backed quotas.

Apply the migrations in order. The original learner tables and rows are retained. The second migration adds tenant and role constraints, explicit table grants, RLS policies, and transactional functions for publishing, grading and quotas. Assignment answer keys and tutor counters live in a non-exposed schema. An assignment submission receives a grade on the server and an existing result is preserved on retry. The original sample curriculum is also distributed in the fictional demo, so its questions are practice material. Use teacher-authored quizzes for school assessments. The school view presents bounded lists and is intended for a small-school pilot or private demonstration. The timetable, calendar, achievements and onboarding remain available in the fictional demo.

#### Supabase setup

1. Start a local Supabase stack with Docker and a supported Supabase CLI, or use a Supabase project on the free tier. For a fresh local checkout run `supabase init`, then `supabase start` and `supabase migration up`. For an authorized hosted project, apply all files in `supabase/migrations/` in order using the SQL editor or a linked CLI with `supabase db push`. Review migration status before applying them to any existing project.
2. In Supabase Auth, enable email/password authentication and disable public sign-ups. Set the site URL to the intended app origin. For a private test, create confirmed **fictional** Auth accounts using the Auth dashboard or a trusted admin script. Issue passwords out of band. Do not put passwords or a service-role key into app code, browser storage, the repository, or chat.
3. As a trusted database operator, insert a school and provision each existing Auth user. Copy UUIDs from Auth → Users and replace placeholders. Role and school assignment are controlled by this trusted provisioning step. Unprovisioned Auth users have no school access.

   ```sql
   insert into public.schools (name) values ('Fictional School') returning id;
   insert into public.school_profiles (id, school_id, role, display_name) values
     ('<admin-auth-uuid>', '<school-uuid>', 'admin', 'Fictional Administrator'),
     ('<teacher-auth-uuid>', '<school-uuid>', 'teacher', 'Fictional Teacher'),
     ('<student-auth-uuid>', '<school-uuid>', 'student', 'Fictional Student'),
     ('<parent-auth-uuid>', '<school-uuid>', 'parent', 'Fictional Parent');
   ```

4. Copy `.env.example` to `.env.local` and set `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` from the project. Use the local API URL and local public key when running Supabase locally. Set `SCHOOL_APP_ORIGIN` to the exact browser-facing origin. Set `SCHOOL_COOKIE_SECURE=true` for HTTPS and use `false` only for local HTTP.
5. Sign in as the administrator at `/sign-in`. In **Classrooms and relationships**, create a class, assign the teacher and student, and link the parent. Verify the assignment and submission workflow in separate browser profiles. Remove access by revoking the relevant link or membership. A trusted operator can unprovision an account by removing its school profile or disabling its Auth user after reviewing data-retention requirements.

#### Connected tutor

Keep `TUTOR_PROVIDER=demo` for credential-free, chapter-aware guidance. To enable live mode set `TUTOR_PROVIDER=openai-compatible` (including compatible local models) or `anthropic`, plus `TUTOR_BASE_URL` and `TUTOR_MODEL`. Include the provider API prefix, such as `/v1`. Set `TUTOR_API_KEY` only when required; Anthropic requires one. Use HTTPS for remote providers. No subscription is needed to run the built-in tutor or use an available local model.

Live requests require a verified school session and an explicit opt-in. They send only the current question, up to three previous live questions, and the selected sample curriculum context. The adapters do not send account details or client-provided assistant messages. School conversations are kept in page memory. Demo chat remains browser-local and can be cleared. Basic multilingual input/output screening, prompt-injection checks, no tool execution, timeouts and response-length limits reduce risk. These safeguards are heuristic and require stronger moderation, review and a school-approved privacy policy before real student use.

PostgreSQL reserves up to ten live attempts per authenticated account per UTC hour, including attempts that fail upstream. The administrator sees seven days of school-wide totals. The app logs outcome categories without prompts, answers, secrets or student identifiers. On an ongoing installation, schedule a trusted retention job, for example deleting quota rows older than 30 days from `school_private.tutor_usage`. The public demo uses deterministic responses and cannot spend live quota.

### Verify

```sh
npm run lint
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

Set `PLAYWRIGHT_CHROMIUM_EXECUTABLE` to use an installed Chromium binary. Playwright runs the original demo flows plus assignment submission, targeted practice, tutor privacy and persistence, school management workflows, theme persistence and automated axe checks in desktop and mobile Chromium.

The default suite runs without external credentials. PGlite tests cover all six migrations with synthetic Auth roles, and browser tests cover desktop and mobile fictional workflows and axe checks. Provider tests use controlled mocks.

The Playwright web server explicitly clears Supabase and model-provider settings, so browser tests stay local even when a developer has a private `.env.local`. The PWA browser test checks the manifest, install guide, service-worker headers and offline navigation. It confirms the only service-worker cache entry is the generic `/offline.html` page; authenticated pages and API responses are network-only.

For the opt-in live school smoke test, provision a **disposable** school with linked teacher, student, parent and administrator accounts, plus an unrelated student in another school. Start the configured app. Set `TEST_SCHOOL_APP_URL` and each `TEST_SCHOOL_{TEACHER,STUDENT,PARENT,ADMIN,UNRELATED}_{EMAIL,PASSWORD}` pair in a private shell, then run `npm run test:live`. This intentionally creates fictional assignment, progress, plan and announcement records and checks that the unrelated account cannot read them. Keep live test credentials outside the repository.

For a deterministic connected-tutor smoke test against a local mock provider, set `TEST_SCHOOL_TUTOR_EXPECTED` to a known reply substring. The smoke test also verifies that anonymous callers are rejected and that a successful authenticated request appears in the administrator's usage report. Leave that variable unset when running against a school without a configured test LLM.

## Batch 4 · Maharashtra State Board streams and preparation

In the fictional demo, open **Curriculum** on the student dashboard. Choose an academic year, class, stream and school-permitted combination. Classes 5–10 use General. Classes 11–12 offer Science (including PCM, PCB and PCMB samples), Commerce and Arts. The demo administrator can change a combination's subjects, languages and electives or add a dated offering. The teacher's Curriculum and Assignment audience controls use assigned combinations and subjects. The parent can review the enrolled learner's subject results. The earlier general demo routes remain available before enrollment.

The curriculum follows board → academic year → class → stream → combination → subject → chapter → topic → lesson. The project includes class-specific General samples, representative subjects in each senior stream, chapter search, difficulty filters, bookmarks, and recommendations from the latest missed attempts. Class 10 includes SSC preparation and Class 12 includes HSC preparation. Mini mocks use one original practice question per enrolled subject, include revision notes, and report scores and attempt counts. Science practical planning, Commerce worked examples, and Arts long-answer exercises include model responses and a temporary self-practice draft. The tutor uses the validated chapter and topic rather than trusting user-provided curriculum text.

For the authenticated workspace, apply all checked-in migrations in order. As an administrator, create or select an existing classroom, enroll its student and teacher through classroom membership, then open **Stream curriculum**. Create a representative offering from a template or from scratch, and assign the teacher a subject from that offering. The student chooses from offerings at grades where they have classroom membership. A scoped assignment requires both the classroom and subject assignment. Parent reports require the existing parent–student relationship. PostgreSQL stores enrollment, teaching links, scoped assignments and plans, lesson attempts, bookmarks, and mini-mock results. Existing data remains in its original tables. Changing enrollment does not delete past activity.

Content and offering lists are original, representative, incomplete, and unverified against Maharashtra State Board syllabi and Jai Hind's actual offerings. Some senior samples are shared between Classes 11 and 12. Mini mocks do not follow the official paper pattern, and practical and writing drafts are self-assessed. The school workspace uses bounded lists. The library expands translated navigation and enrollment controls, while most samples remain in English. Connected tutor providers and hosted Supabase still require configuration and validation before use.

## Batch 5 · Private school communication

Open **School community and calendar** from the authenticated school workspace. The fourth migration preserves existing classroom IDs and adds a division label to the current roster. Administrators configure school, division, grade-and-stream, and subject channels under **Manage channels**. Division channels are available for Classes 5–12. Classes 11–12 can share a stream channel across divisions when the active academic year, grade, and stream match. Student access comes from enrollment and classroom membership. Staff access comes from teaching assignments. The model uses no gender fields, external invitations, or direct messages.

- Discussions support questions, threaded replies, staff-only channels, pinned threads, unread counts, scoped search, acknowledgements, and reports. Moderators can restrict posting, hide or restore messages, and resolve reports. Anonymous questions show an approved display name only in the authorized moderator view. Optional initials avatars are generated locally.
- The database keeps communication records and PDF bytes in a non-exposed schema. Authenticated RPCs enforce membership on every read, search, moderation action, and download. Communication does not expose a contact directory. The API verifies school sessions and rejects cross-site writes. Posting filters check for common contact-sharing and abusive patterns. The database limits successful write actions to 20 per account per UTC hour. The restricted admin audit feed shows action metadata without messages or files.
- Staff can attach approved calendar dates to announcements or publish separate items for homework, exams, practicals, holidays, events, and reminders. Only assignments already visible through school authorization appear in the calendar. Linked parents see relevant dates without other students' records.
- The resource library accepts staff-shared worksheet, notes, and study-material PDFs up to 1 MiB, organized by channel scope and chapter. Files are delivered privately as attachments. The current channel limit is 100 files.
- Staff can manually open WhatsApp sharing for published school-wide announcements. The app does not ask for recipient phone numbers, import chats, or send messages automatically. The Classroom Secretary extracts proposed dates from teacher-pasted text locally and requires review and approval. It uses ISO dates for unambiguous scheduling and sends nothing to an external model.

The credential-free **School community demo** is at `/demo/community`. Switch between the fictional Science students in Divisions A and B, the Commerce learner, the teacher, parent, and administrator. Preview changes reset on reload.

Before real school use, establish school-approved privacy and child-safety policies, retention and escalation procedures, authorized moderator training, and review existing records. Contact and abuse detection is heuristic. File signature checks are not malware scanning or document-content redaction, so staff must review PDFs before sharing. The feed is paged, and pinned posts sort within the loaded page. The secretary is a deterministic drafting aid, and WhatsApp delivery and hosted Supabase remain unverified.

## Batch 6 · Advanced Classroom Secretary

Open **Classroom Secretary** as a verified teacher in `/school`, or use the fictional role switcher at `/demo/secretary`. The demo stores changes in page memory. Switch to the student role to submit written homework, then to the teacher role to review the response and publish feedback, and to the parent role to read approved results. The Batch 5 community date helper remains available in its existing workspace.

- Choose a classroom and permitted subject, then type or dictate instructions. The English, Marathi and Hindi interface includes keyword-based action detection and an editable structured preview. Date extraction accepts ISO dates. Relative or ambiguous dates require teacher entry. The fictional demo can prompt for microphone access when browser dictation is available. Authenticated dictation is disabled. The browser may use its own speech service, and the application creates no audio recordings. Typed input works without speech recognition or microphone access.
- Save homework, quizzes, scheduled assignments, revision activities, announcements, lesson plans, reminders, parent summaries, and feedback for review. Approve or reject each saved proposal. Approved lesson plans stay in teacher history. Approved announcements and dated reminders go to an authorized community channel. Assignments use the existing assignment and calendar data. Scheduled homework becomes visible on its release date in India time, without a background worker. The editor flags visible same-day deadlines and offers the next clear weekday for review.
- Written homework uses the existing assignment/submission relation. Responses, optional grades, and feedback live in the private schema. Teachers can review completion counts, overdue work and rubrics. Parents get records for their verified linked learners. Weekly and monthly evidence summarizes due and completed work, available quiz and written marks, strengths, review topics and a suggested home activity. Parent summaries remain private until approved.
- Student revision plans prioritize missed attempts from the last 30 days in the current academic enrollment. Each recommendation shows missed and total attempts, a worked example and a practice prompt where the curriculum has a sample. These counts guide practice. They do not produce diagnoses, infer student characteristics or make consequential decisions.

Apply the additive `202612100006_advanced_classroom_secretary.sql` after Batch 5. It adds two nullable assignment columns, a replay-safe approval transaction, a private action audit, homework responses and an hourly per-teacher quota of 20 generation or proposal requests. New actions are available only through bounded RPCs or the signed-in same-origin endpoint. The existing assignment reader and submission boundary also enforce scheduling and written responses. The migration and module names are separate from attendance and administration. When integrating Batch 7, check migration order in the target database and review any concurrent changes to the shared school navigation or assignment authorization. This batch does not change attendance, leave, digital ID or administrator modules.

The default Secretary works without credentials. `SECRETARY_CONNECTED=true` optionally reuses the server-side tutor provider for curriculum-only lesson-plan drafting. Homework, quizzes and revision drafts use the built-in curriculum. Only validated sample curriculum and fixed action/language fields go to the provider. Teacher instructions, learner records, submissions and voice transcripts stay in the application. The provider uses the existing timeout. Strict structured output validation, allowlisted actions and deterministic fallback apply when the provider fails or returns unexpected content. Contact and injection filtering is pattern-based. Continue teacher review before publication. The curriculum is original and representative, with incomplete and unverified Maharashtra State Board coverage. Generated explanations can vary by language, and original curriculum excerpts remain in their source language.

To run the opt-in authenticated homework and parent-report check, use the disposable accounts described under verification and run `npm run test:secretary:live`. The teacher must be assigned to the learner's classroom, the learner must be eligible for the selected subject, and the parent must already be linked. The smoke test creates fictional records. Hosted Supabase, external LLM service accounts and real microphones require separate verification.

## Batch 8 · Integrated school operations

The authenticated school navigation now connects the curriculum, community, Secretary, attendance, leave, digital identity, family, PTM, safeguarding, and administrator workspaces. The fictional dashboards preserve the role switcher and the Batch 7 translations. Operational administration and community labels serve separate purposes. Set the same division label in both classroom forms for a demonstration. Classroom membership, rather than either display label, controls division access.

### Migration and deployment

- Use Node.js 22 or newer, `npm ci`, and `npm run build`. Run `npm start` on a local or authorized private network. A small pilot can use a Supabase free-tier project. Disable public sign-ups, restrict Auth redirects to the exact preview origin, and keep `school_private` out of the exposed schema list. Check backup and restore with disposable data before using persistent school storage.
- The integration branch orders learning, school backend, stream curriculum, community (`004`), attendance and administration (`005`), then Secretary (`006`). Batch 7 previously used version `004` on its independent branch. A database that has already applied Batch 7's original `004` needs an operator to reconcile its migration ledger and schema on a copy before applying this branch. Do not run a blind migration push or reset. A Batches 1–6 database missing `005` also needs that migration reviewed and applied as an older pending version.
- Use the server-only environment template. Set `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` from the disposable project. Use only a publishable or legacy anon key in the application. Set `SCHOOL_APP_ORIGIN` to the exact HTTPS origin without a trailing slash and keep `SCHOOL_COOKIE_SECURE=true`. Use `false` only for a loopback HTTP test.
- Keep `TUTOR_PROVIDER=demo` and `SECRETARY_CONNECTED=false` for a school demo. A local OpenAI-compatible mock can use the existing tutor settings for automated checks. Keep provider API keys server-side. Authenticated Secretary dictation is disabled in this release. Fictional-mode dictation can use the browser recognition service, so exercise typed input or the unavailable/denied fallback until privacy and device verification is complete.
- Keep attendance CSVs, QR verification tokens, emergency contacts, safeguarding records, and PTM notes inside their authorized contexts. QR codes are identifiers and confer no access. Review uploaded PDFs and keep records access and retention policies in place. PDF envelope checks do not scan for malware. Content filters require adult moderation, child-safety escalation procedures, and review in all supported languages.

### School demonstration checklist (six fictional accounts)

Create confirmed fictional Auth accounts with unique disposable passwords. Assign roles and links through the trusted provisioning flow above. Keep credentials out of Git and share them privately with the demo operator.

| Fixture | School and relationship |
| --- | --- |
| Fictional administrator | School A. Creates classrooms and links accounts. |
| Fictional teacher | School A, assigned to Class 8 Division A. |
| Fictional student | School A, Class 8 Division A. |
| Fictional parent | School A, linked only to the Division A student. |
| Fictional division learner | School A, Class 8 Division B. |
| Fictional other-school learner | School B, no links to School A. |

1. Sign in in separate browser profiles. As administrator, set up a classroom, issue a learner QR ID and configure a division community. Confirm the second-school learner cannot open School A records.
2. As teacher, mark attendance and make a correction, publish a PTM slot, verify the QR, and post a classroom update. As parent, view linked attendance, book a PTM slot, and confirm staff-only notes remain hidden.
3. As learner, complete a sample exercise and review practice recommendations. Open the community, check division membership, and post a fictional academic question. Use the separate `/demo/community` route for senior stream examples.
4. In the Secretary, draft homework, show that it stays private before approval, publish it, submit as the learner, then approve feedback and a progress summary. Open the parent workspace to review the result. Use `/demo/secretary` for credential-free language and input-fallback demonstrations.
5. Check desktop and mobile layouts, English/Marathi/Hindi controls, and keyboard navigation. Sign out between roles and clear fictional browser state on shared devices.

For live checks against a **disposable local** stack, use the five role credential pairs documented above and run `npm run test:live` and `npm run test:secretary:live`. For `npm run test:operations:live`, also set `TEST_BATCH8_ROOM` to the assigned Division A classroom UUID, `TEST_BATCH8_STUDENT` to the linked learner UUID and `TEST_BATCH8_OTHER_STUDENT` to the unlinked Division B learner UUID. The smoke test writes temporary attendance, QR and PTM records. Use a fresh test fixture for repeatable runs.

## Progressive Web App and offline privacy

The app exposes a web manifest at `/manifest.webmanifest`, branded 192px and 512px icons, and a service worker at `/sw.js`. Open `/install` for English, Marathi and Hindi installation steps. Installation requires HTTPS (localhost is suitable for local testing) and browser support; iOS installation is manual through Safari's **Share → Add to Home Screen** flow. The browser controls its own install prompt, so the prompt and final device installation still need manual verification on the school's supported phones and browsers.

The worker caches only a generic, language-inclusive offline screen. It makes page navigations network-only with `no-store`, never saves app HTML, authenticated pages, private records, API responses, credentials or user-specific state. Offline access to the learning workspace is intentionally unavailable; users must reconnect to view school data. Uninstalling or clearing site data removes the worker and its generic cache.

## Batch 9 · Final branding, SEO and Classroom Secretary

The landing page and footer credit **Pratham Patil** and link to `/about`, which describes the student-led initiative and its learning objectives without claiming school or board approval. The page notes that AI tools assisted parts of development; the existing acknowledgements in `DEVELOPMENT_LOG.md` remain intact.

The homepage uses the requested title, search description, Open Graph and canonical metadata, and `WebSite` structured data names Pratham Patil as creator. `/sitemap.xml` lists only public pages; `/robots.txt` excludes sign-in, school workspaces and APIs. API and authenticated school responses also carry `X-Robots-Tag: noindex`. These files prepare for a future public launch only: no indexing request was submitted and Vercel deployment protection was not changed.

The free built-in Classroom Secretary recognizes explicit ISO, day-first numeric and month-name deadlines, including English, Hindi and Marathi month names. It includes a real worked example and up to five practice prompts grounded in the selected or matched local curriculum sample. Mathematical multiple-choice keys are checked against the supported arithmetic and algebra patterns before use. If no verified sample is available, the draft says so instead of inventing curriculum content. Requests above five are capped; all proposals still require teacher review and approval, and existing deadline-conflict checks remain in place. The underlying representative curriculum and its translations remain incomplete and unverified against the official syllabus.

Batch 9 verification used fictional records and local mocks only; no hosted Supabase database, real student data, paid service, public indexing or deployment was used. GitHub Copilot CLI assisted with implementation, tests, and documentation. Checks passed: `npm.cmd test` (35/35), `npm.cmd run test:e2e -- --workers=1` (50/50 desktop/mobile cases), `npm.cmd run lint`, `npx.cmd tsc --noEmit --incremental false`, and `npm.cmd run build`. The Playwright suite validates SEO/crawler directives, the About page at desktop and mobile widths, PWA manifest icons/install guidance, offline cache boundaries, and existing role/privacy workflows. Physical-device installation, official curriculum review, hosted services and production readiness remain unverified.

## Batch 9.1 · Responsive learning workspace redesign

The original interface now uses an emerald, navy and neutral design system with clearer card hierarchy, stronger keyboard focus, and layouts tuned for narrow phones through desktop. Fictional role dashboards have responsive desktop sidebars and mobile bottom navigation with an accessible **More** menu. School-account pages also provide a compact mobile navigation bar; their existing Supabase session, role checks and RLS-backed queries remain unchanged.

Student, teacher, parent and administrator dashboards provide role-specific shortcuts, existing learning and operations views, and an attendance summary calculated from the fictional attendance records. Empty attendance remains explicit rather than defaulting to a percentage. Notification shortcuts open the existing school-life notification center; school messaging and resources link to the current roster-based community. Community discussions and anonymous questions stay separate from Messenger. Open School Messenger from the community page for roster-based chat. Student direct messages remain unavailable. Planned examination extensions, rewards, formal report cards and fee management are visibly labelled as not yet available.

The landing page keeps its original creator credit, About page, SEO metadata, PWA behavior and non-endorsement wording. Existing English, Marathi and Hindi navigation, fictional-versus-authenticated separation, and the service worker's generic offline-only cache boundary are preserved. No school records, database policies, credentials or hosted services were changed.

Verification passed: `npm.cmd test` (35/35), `npm.cmd run test:e2e -- --workers=1` (56/56 desktop/mobile tests), `npm.cmd run lint`, `npx.cmd tsc --noEmit --incremental false`, and `npm.cmd run build`. Browser coverage includes role navigation, dashboard accessibility, signed-out route protection, community privacy, and the private-cache boundary; PGlite exercises authorization policies with synthetic identities. Hosted Supabase/Auth, live school-account sessions, and device-specific installs were not tested.

## Private rehearsal and production boundary

For a private rehearsal, use fictional accounts and a private HTTPS origin. Configure only `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SCHOOL_APP_ORIGIN` and `SCHOOL_COOKIE_SECURE` for the application; do not add a service-role key. Disable public sign-ups, restrict Auth redirects, keep `school_private` outside exposed schemas, and set `TUTOR_PROVIDER=demo` and `SECRETARY_CONNECTED=false`. Keep credentials in the deployment's secret store, never in Git, logs, browser storage or demonstration material.

Before any real-student production use, obtain school and parent/guardian approvals, complete a school-led privacy and legal review, set retention/deletion and incident-response rules, train authorized moderators, establish safeguarding escalation and document-review procedures, validate backup/restore and account recovery, and test the exact hosted Auth/PostgREST configuration on an approved private staging copy. This repository's PGlite tests exercise the PostgreSQL migrations and RLS using synthetic claims, but they do not replace a live disposable Supabase Auth/PostgREST rehearsal. Do not apply migrations to an existing or hosted database without an operator reviewing its migration ledger and approving the change.
