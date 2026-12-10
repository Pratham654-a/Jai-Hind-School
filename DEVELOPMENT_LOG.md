# Jai Hind Learning development log

Batches 1–3 were implemented on `feat/jai-hind-learning` for the Jai-Hind-School repository. The project uses original sample content and fictional profiles. No batch required paid services or a public deployment.

## Batch 1 · Learning prototype · `986b1a7`

- Built a responsive landing page, fictional demo sign-in, and student, teacher, and parent dashboards.
- Added Classes 5–12 and four sample subjects, chapter lessons, worked examples, quizzes, progress tracking, a study planner, and a built-in tutor.
- Prepared English, Marathi, and Hindi navigation, an initial Supabase migration for learner-owned progress and plans, and a server-side OpenAI-compatible adapter.
- Verified lint, the production build, 5 Node tests, and 6 desktop and mobile Playwright tests. The browser suite included automated accessibility checks.
- Used browser storage for the demo. The external model adapter was exercised with a mocked response.

## Batch 2 · Interactive school demo · `6209bb5`

- Redesigned the interface with new branding and illustrations, responsive layouts, light and dark modes, and onboarding for four fictional roles.
- Structured the curriculum by class, subject, chapter, and topic. Added revision notes, targeted practice based on recent misses, daily goals, streaks, achievements, and subject reports.
- Added teacher rosters and quiz authoring, student assignment submissions, parent reports, an administrator directory, school announcements, an academic calendar, timetables, and notifications.
- Added chapter-specific tutor history, suggested questions, multilingual study guidance, and basic input and output safeguards.
- Verified lint, the production build, 9 Node tests, and 16 desktop and mobile Playwright tests. Automated accessibility scans covered selected light and dark screens. Seven routes fit a 320-pixel viewport without horizontal overflow.
- Verified the interactive school workflows using fictional browser-local records. The external tutor adapter still used a mocked provider.

## Batch 3 · Authenticated backend and tutor · `df8ef73`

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

The pre-push audit found no Gitleaks matches in tracked files or reachable history. Secret-bearing dotenv files are ignored and the blank-value configuration template is tracked. The audit identified a personal email in author and committer metadata on the three unpublished batch commits. The remote backup is on hold pending a decision about that metadata. The address itself is omitted from this log.
