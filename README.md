<p align="center">
  <a href="https://workpulse-lovat.vercel.app/demo"><img src="docs/banner.png" alt="WorkPulse: GPS and face-matched attendance, with HR in one place" width="100%"></a>
</p>

<p align="center">
  <a href="https://github.com/Maroofshaikh43/workpulse-hr/actions/workflows/checks.yml"><img alt="Checks" src="https://github.com/Maroofshaikh43/workpulse-hr/actions/workflows/checks.yml/badge.svg"></a>
  <img alt="React 18" src="https://img.shields.io/badge/React_18-20232A?logo=react&logoColor=61DAFB">
  <img alt="Vite" src="https://img.shields.io/badge/Vite-646CFF?logo=vite&logoColor=white">
  <img alt="Supabase" src="https://img.shields.io/badge/Supabase-3FCF8E?logo=supabase&logoColor=white">
  <img alt="PostgreSQL" src="https://img.shields.io/badge/PostgreSQL-4169E1?logo=postgresql&logoColor=white">
  <img alt="Vercel" src="https://img.shields.io/badge/Vercel-000000?logo=vercel&logoColor=white">
</p>

<h3 align="center">
  <a href="https://workpulse-lovat.vercel.app/demo">Try it as an admin</a>
  &nbsp;·&nbsp;
  <a href="https://workpulse-lovat.vercel.app/demo?view=employee">Try it as an employee</a>
</h3>

<p align="center">Both links open the app directly. No signup, and all demo data is made up.</p>

---

I built WorkPulse for small companies that track attendance in one place, leave in another and payroll somewhere else. Staff check in from their phone, and HR runs the rest from one dashboard.

| Who was here this week | Who wants time off |
| --- | --- |
| ![Analytics page with weekly attendance and departments](docs/analytics.png) | ![Leave approvals page](docs/leave.png) |

## What you can do with it

- 📍 **Check in with proof.** The app compares your location with the office, then matches a live selfie with your registered photo.
- 🗓️ **Handle leave.** Employees request it, and HR approves or rejects it.
- 📊 **See problems early.** Alerts point out missing reports, falling hours and people who have been away for two days.
- 💬 **Ask in plain English.** The AI assistant answers questions like "Who is absent today?" from the company's own data.
- 🧾 **Keep records together.** Salary slips, daily reports, assets and company announcements.

**Two minutes to spare?** Open the employee demo and request leave. Then switch to the admin view at the top and approve it.

## How a check-in works

```mermaid
flowchart LR
  A[Tap Verify GPS] --> B{Within the<br/>office radius?}
  B -- No --> X[Check-in refused]
  B -- Yes --> C[Take a live selfie]
  C --> D{Matches the<br/>registered face?}
  D -- No, 3 tries --> Y[Contact HR]
  D -- Yes --> E[Marked present or late]
  E --> F[Submit daily report]
  F --> G[Check out]
```

The face match uses [`face-api`](https://github.com/vladmandic/face-api) and runs in the browser, so selfies never leave the phone.

## How it is built

```mermaid
flowchart LR
  U[React app] -->|sign in, data, files| S[(Supabase<br/>Postgres, Auth, Storage)]
  U -->|question and login token| V[Vercel function]
  V -->|checks membership| S
  V -->|asks| N[Language model<br/>on NVIDIA's API]
```

**Privacy is enforced in the database, not only on the screen.**

- Postgres row level security keeps companies apart, and employees see only their own salary, attendance and leave.
- The database assigns roles during sign-up. The browser cannot ask for a higher one.
- ID proofs, face photos and salary slips sit in private storage and open through links that expire after five minutes.
- The AI endpoint answers only signed-in members of approved companies, and limits how often each person can ask.
- The demo runs entirely in your browser and never touches the real database.

The rules are in [`supabase/migrations`](supabase/migrations).

## Run it yourself

```bash
git clone https://github.com/Maroofshaikh43/workpulse-hr.git
cd workpulse-hr
npm install
npm run dev
```

The demo works straight away at `http://localhost:5173/demo`. For real accounts:

1. Create a Supabase project. Run `schema.sql`, then the file in `supabase/migrations`.
2. Create `.env.local`:

   ```
   VITE_SUPABASE_URL=
   VITE_SUPABASE_ANON_KEY=
   ```

3. On Vercel, also set `NVIDIA_API_KEY` for the assistant. To choose the models, set `NVIDIA_MODELS` to a comma-separated list.

## Tests

```bash
npm test        # run the tests
npm run check   # lint, test and build
```

The most useful ones are in [`tests/database.test.js`](tests/database.test.js). They load the real access rules into an in-memory Postgres, then try to break them: an employee making themselves admin, opening a colleague's ID, or approving their own leave. GitHub runs every check on each push to `main`.

## What I would improve next

- Move the face and location checks to a server. They run on the employee's device today, so a technical person could fake them.
- Count AI requests across all servers. The limit is currently per server instance.

---

<p align="center">
  Built by <strong>Maroof Shaikh</strong>, AI and automation engineer in Dubai.<br>
  <a href="https://www.linkedin.com/in/maroofshaikh43">LinkedIn</a> · <a href="https://github.com/Maroofshaikh43">GitHub</a>
</p>
