# S8 Attendance Tracker

A small web app that tallies class attendance **per subject, automatically**, for an S8 CSE B timetable. Each day's periods are counted once that day's classes end. You only mark the periods you missed.

Live site: <https://s8-attendance.vercel.app>

## What it does

- **Automatic tally.** After a day's last period (4:15 pm Mon–Thu, 12:30 pm Fri, India time) every period that took place is added to its subject's count. Weekends, holidays and exam weeks add nothing.
- **Per-subject percentages** in three windows, each with its own target:
  | Window | Target |
  | --- | --- |
  | Start of semester → 1st internal | 80% |
  | After the 1st internal → today | 80% |
  | Whole semester | 75% |
- **"Can I miss more?"** estimate of how many further periods you can skip and still meet the target.
- **My absences.** Everyone is present by default. Tap a period to mark it Absent, tap again for Duty leave (counts as attended), once more to clear.
- **Calculator.** No passphrase needed. Enter periods missed per subject and see the percentage against any target.
- **Admin.** One person (the class admin) can:
  - mark a whole day or only certain periods as a holiday
  - turn a built-in holiday back into a working day
  - make a day follow another weekday's timetable (make-up classes)
  - change the subject taught in a period
  - correct the held-period tally per subject and phase
  - move the semester and 1st-internal dates
  - publish the changes to the whole class

Counted subjects: Elective 5, Elective 6, Open Elective and Project (Mini Project and VAP periods count as Project). The Friday Activity hour is not counted.

## How it works

The tally is never stored. It is computed every time the page opens from three things: today's date, the weekly timetable and the holiday rules. That makes it impossible for it to drift out of sync, and it catches up automatically after days when nobody opened the site.

Only two kinds of data are stored (in Upstash Redis):

1. **Class settings**: admin changes (holidays, corrections, dates). Public to read, writable only with the admin passphrase.
2. **Personal absences**: saved under a hash of each student's own passphrase. A passphrase can read and write only its own absences and can never touch class settings.

If the server is unreachable, the site still works and keeps absences on the device.

## Tech

React 19, TypeScript, Vite, Vitest. Serverless API routes on Vercel. Upstash Redis (free tier) for storage.

```
api/                 Vercel functions (config.ts, me.ts, _lib/store.ts)
src/lib/data.ts      timetable, subjects, built-in holidays, defaults
src/lib/engine.ts    all attendance logic (pure functions)
src/lib/validate.ts  server-side checks on everything saved
src/components/      Dashboard, absences, calculator, admin screens
```

## Run it locally

Requires Node 22+ and [pnpm](https://pnpm.io).

```sh
pnpm install
pnpm dev        # http://localhost:5173
pnpm test
pnpm build
```

`pnpm dev` does not serve `/api`, so the site runs in local mode (absences saved in the browser, admin publishing unavailable). To run the API too, use `npx vercel dev` with the environment variables below.

## Deploy your own

1. Import the repo into Vercel (or run `npx vercel --prod`).
2. Add **Upstash for Redis** (free plan) from the project's Storage tab and connect it to the project. This adds `KV_REST_API_URL` and `KV_REST_API_TOKEN`.
3. Add an environment variable `ADMIN_PASSPHRASE` (at least 8 characters, long and private). Mark it sensitive.
4. Redeploy.

See [`.env.example`](.env.example) for the variables. Never commit real values.

## Adapting it to another class

Edit [`src/lib/data.ts`](src/lib/data.ts): the `TIMETABLE`, `SUBJECTS`, `DEFAULT_RULES` (built-in holidays) and `DEFAULT_CONFIG` (semester and internal dates). Targets are in `TARGETS`. Day-to-day changes such as shifted exams or declared holidays are made from the Admin tab and don't need a code change.

## Security notes

- The admin passphrase exists only as a server environment variable, is compared in constant time, and failed attempts are rate-limited per IP.
- Student passphrases are hashed before use as storage keys, but they act as passwords: anyone who knows one can edit that student's absences. Use long, unguessable ones (the site can suggest one).
- Every save is validated server-side: dates, period numbers, allowed values and payload size.

## License

[MIT](LICENSE)
