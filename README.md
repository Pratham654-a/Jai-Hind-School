# Jai-Hind-School

Original repository by Pratham Patil.

## Jai Hind Learning

A private, interactive school LMS demonstration for Maharashtra State Board learners in Classes 5–12. The platform uses Next.js App Router, React, TypeScript and Tailwind CSS. It runs with no subscriptions, accounts, database or API keys.

### Run locally

Use Node.js 22 or newer.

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

### Architecture and storage

- `app/` holds the landing page, demo profile selector, dashboard route and bounded tutor API. `components/` holds the shared themed shell, learning activities, insights and school workflows.
- `lib/catalog.ts` preserves the original lessons. `lib/curriculum.ts` organizes the material by class, subject, chapter and topic, with a distinct practice question and revision material per combination. `lib/school.ts` defines shared records and computes accuracy, rolling-week activity, streaks and targeted practice. Recommendations use up to three recent attempts per topic and prioritize recent misses. A correct retry on the topic clears its recommendation.
- Demo progress, activity, assignments, submissions, directory, preferences and chapter conversations use versioned browser storage. Original progress and planner keys remain readable. Older activity has no dated attempt history, so the original progress totals and historical chapter activity are preserved while the new charts and streaks begin with newly recorded events.
- The quiz answer keys and profiles are demo data. Roles are browser views, with no authentication or production access boundaries. Enter fictional data only. Clearing this site's browser data removes its demo state. The tutor also lets you clear one chapter conversation at a time.

### Tutor and optional services

The built-in tutor uses chapter context and deterministic hints, examples and numbered study steps. It provides Marathi and Hindi study guidance, including localized Class 8 equation steps. English example requests can still return original English lesson text. Shared navigation and selected workflows are translated. Full curriculum localization and full Board syllabus alignment remain incomplete. Mathematics has a distinct sample chapter per grade, and Science, English and Social Studies each have two difficulty bands.

To connect a local or other OpenAI-compatible model, copy `.env.example` to `.env.local` and configure the provider, base URL and model. Keep any optional provider key server-side. The tutor uses built-in mode by default. Selecting live mode sends the question, chapter context and up to three prior live exchanges for that chapter to the configured server. It applies bounded input, a timeout, basic personal-detail and unsafe-content screening, and an in-process live-request cap. These safeguards are demonstration-level and cannot detect all sensitive material or unsafe responses. Real student use would require authenticated access, verified guardian and school controls, stronger moderation, and data retention and access policies.

The optional Supabase migration and server-side client cover learner-owned progress and study goals with row-level security. Production authentication, school relationships and remote persistence remain future integration work. Interactive submissions belong to one fictional student. The teacher report also offers seeded activity for two additional fictional learners.

### Verify

```sh
npm run lint
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

Set `PLAYWRIGHT_CHROMIUM_EXECUTABLE` to use an installed Chromium binary. Playwright runs the original demo flows plus assignment submission, targeted practice, tutor privacy and persistence, school management workflows, theme persistence and automated axe checks in desktop and mobile Chromium.
