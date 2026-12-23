# WorkPulse

Attendance and HR software for small companies. Staff check in with GPS and a face match, and HR runs leave, payroll slips, reports and assets from one dashboard.

**[Open the live site](https://workpulse-lovat.vercel.app)** and press **Try demo**. There is no signup, and all demo data is made up.

## What it does

- **Verified check-in:** compares the phone's location with the office, then matches a live selfie with the registered photo. The face match runs in the browser with `face-api`.
- **Roles:** employees, HR, company admins and a platform admin each get their own screens and permissions.
- **HR tools:** leave requests and approvals, salary slips, daily reports, assets, broadcasts and analytics.
- **AI assistant:** answers questions such as "Who is absent today?" from the company's own data.

## How it is built

| Part | Technology |
| --- | --- |
| Web app | React 18, Vite, React Router, Recharts |
| Data, sign-in and files | Supabase (Postgres, Auth, Storage) |
| AI endpoint | Vercel function calling models on NVIDIA's API |

## Security

- Postgres row level security separates companies and roles. Employees see only their own salary, attendance and leave.
- The database assigns roles during registration, so the browser cannot ask for a higher one.
- ID proofs, face photos and salary slips are in private storage and open through links that expire after five minutes.
- The AI endpoint accepts only signed-in members of approved companies and limits how often each person can ask.
- The demo runs on made-up data in the visitor's browser and never contacts the database.

### Known limits

- Location and face checks run on the employee's device, so a technical person could fake them. Moving the match to a server would fix this.
- The AI rate limit is counted per server instance, not globally.

## Run it yourself

1. Install the packages with `npm install`.
2. In a new Supabase project, run `schema.sql`, then the file in `supabase/migrations`.
3. Add these to `.env.local`:

   ```
   VITE_SUPABASE_URL=
   VITE_SUPABASE_ANON_KEY=
   ```

4. Start the app with `npm run dev`. The demo works even without step 2 or 3.

On Vercel, also set `NVIDIA_API_KEY`. `NVIDIA_MODELS` is optional: a comma-separated list of models to try in order.
