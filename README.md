# Family Apps — Foundation

Private, single-owner family PWA built with Vue 3, TypeScript, Vite, Bootstrap 5 and Supabase.

## Architecture decisions
- One Supabase Auth account owns one household.
- `family_members` are household profiles, not login accounts.
- Every module-owned row carries `family_id`.
- All browser database access uses the Supabase Data API and RLS.
- SQL changes are versioned in `supabase/migrations/` and can be pasted into Supabase Dashboard > SQL Editor.
- No Supabase CLI is required for the office workflow.

## 1. Create the frontend
This archive contains a starter shell. From this directory:

```bash
npm install
cp .env.example .env.local
npm run dev
```

Fill `.env.local` with the Supabase Project URL and Publishable key.

## 2. Apply the database migration
1. Open `supabase/migrations/001_initial_schema.sql`.
2. Copy its contents into Supabase Dashboard > SQL Editor.
3. Run it once.
4. Create the owner account in Supabase Authentication.
5. Start the app and sign in.
6. Complete the first-run household setup from the app (the setup screen will be added in the next implementation step).

The migration creates the core, recipe, and workout tables, indexes, timestamp triggers, and owner-only RLS policies. It does not insert a family row because the owner must be authenticated to create it.

## 3. GitHub Pages
Set `VITE_BASE_PATH` to `/REPOSITORY_NAME/` in the GitHub Actions repository variables, or update `vite.config.ts`.
For a user/organization Pages site or a custom domain at the root, use `/`.

In GitHub:
- Settings > Pages > Build and deployment > Source: GitHub Actions.
- Push to `main`; `.github/workflows/deploy.yml` builds and deploys `dist/`.

## 4. Security
- Only use the Supabase Publishable key in the browser.
- Never put `service_role` or Secret keys in `.env`, source code, GitHub Actions frontend build variables, or the PWA.
- RLS is enabled on all app tables.
- This is a single-owner design, not multi-tenant membership authorization.
- A publishable key is public by design; RLS is the actual data boundary.

## 5. Current scope
Included schema: family core, recipe, exercise library, workout plans and workout sessions.
Future migrations: family calendar, shopping list, household tasks, finance, memories.

## 6. Offline behavior
The initial PWA caches the app shell only. It does not yet queue database writes offline. Offline mutation/sync will be implemented separately with explicit conflict handling.
