# Jai-Hind-School
This is my first Git Repository.
<br>
Author- Pratham Patil

## Jai Hind Learning

A Next.js demo for Maharashtra State Board learners in Classes 5–12. The demo uses fictional profiles and original sample material. Mathematics has a distinct sample for each class. Science, English and Social Studies each have two difficulty bands. This is a sample catalog and has not been mapped to the full Board syllabus.

### Run locally

Use Node.js 22 or newer.

```sh
npm ci
npm run dev
```

Open http://localhost:3000. Choose a fictional student, teacher or parent on `/demo`. Activity is stored in the current browser. The teacher and parent views display the fictional student's activity from that browser. The language picker switches shared navigation labels across English, Marathi and Hindi. Sample lessons and most screen content are currently in English.

### Verify

```sh
npm run lint
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

Set `PLAYWRIGHT_CHROMIUM_EXECUTABLE` to use an installed Chromium binary.

### Optional services

- **Tutor.** The default server route uses local sample lessons and needs no account, key or model. Copy `.env.example` to `.env.local` and use `TUTOR_PROVIDER=openai-compatible` with the base URL and model of your local or hosted server. The optional provider API key is read on the server. When enabled, the configured provider receives the question and sample chapter context. The demo route has no real authentication or rate limiting, so put those controls in place before enabling a billable provider in a shared deployment.
- **Supabase.** The migration adds learner-owned progress and study goals with row-level security. The server-side factory uses a publishable key and a caller's authenticated access token. Real authentication, cloud persistence and role relationships are future integration work. The default demo requires no Supabase project.
