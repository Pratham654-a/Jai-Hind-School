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
