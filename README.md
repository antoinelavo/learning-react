# IBMaster

[IBMaster](https://www.ibmaster.net) is a Korean site for finding IB and SAT tutors and hagwons, with a blog, chat, and paid teacher listings.

It is built with Next.js 15, React 19, Tailwind CSS and Supabase, and hosted on Vercel.

## Running it locally

1. Install dependencies:

   ```bash
   npm ci
   ```

2. Create `.env.local` in the repository root. These are required to start and build:

   ```
   NEXT_PUBLIC_SUPABASE_URL=
   NEXT_PUBLIC_SUPABASE_ANON_KEY=
   RESEND_API_KEY=
   ```

   Some features (admin routes, uploads, payments, email) need more variables. See `CLAUDE.md`.

3. Start the dev server and open [http://localhost:3000](http://localhost:3000):

   ```bash
   npm run dev
   ```

## Checking a change

```bash
npm run build
```

There are no tests or lint setup, so the production build is the only check.

## More

Architecture notes and project rules are in [`CLAUDE.md`](CLAUDE.md).
