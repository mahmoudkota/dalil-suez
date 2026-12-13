# دليل السويس — Suez city directory

Static site, Arabic RTL, mobile-first. Live: https://dalil-suez.surge.sh

## Build and deploy
    node test/run.js            # 21 logic checks (search, csv, wa numbers, slugs)
    node test/e2e.js            # 20 browser checks against dist/ (needs chrome)
    SITE_URL=https://dalil-suez.surge.sh node build.mjs
    npx surge dist dalil-suez.surge.sh

`build.mjs` reads `data/categories.json` and `data/businesses.json` and writes `dist/`.

## Importing the collected CSV
    node scripts/import-csv.mjs /path/to/file.csv
Prints rows read / kept / dropped, per-category counts and field fill, then rewrites
data/businesses.json. Rebuild and redeploy after it.

## Data
`data/businesses.json` holds one object per business with the same fields as the CSV
spec: name, cat, sub, address, area, phone, hours, website, facebook, instagram,
tiktok, desc, source, verified, plus featured / offer / demo.
The admin CSV importer accepts the 14 Arabic columns in the same order and merges on
name+area, so re-importing the same file never duplicates rows.

## Switching to Supabase
Credentials live in `.env` at the project root (real environment variables win over it):
    SUPABASE_URL=... SUPABASE_ANON_KEY=... SITE_URL=... MIN_BUSINESSES=210
`node build.mjs` reads them, flips `mode` to `supabase` in `data/config.js`, and
`src/store.js` then reads and writes through the REST API instead of the JSON file.

The build refuses to fall back silently. If the database fetch fails, returns no rows,
or returns fewer rows than `MIN_BUSINESSES`, the build throws and nothing is written
you can deploy. `ALLOW_BUNDLED=1` is the only way to build offline, and it prints
`source=bundled-offline`.

## Deploy
    scripts/deploy.sh
Builds from the database, refuses to publish unless the build printed
`source=supabase`, then pushes `dist/` to Surge. Never deploy a build you have not
seen say `source=supabase`. Run `supabase/schema.sql` in the project
first, create the admin user, and add its uuid to `public.admins`.
The anon key is safe in the page; the service_role key must never be.

## Admin
/admin.html signs in against Supabase auth (email + password, or the invite / recovery
link). There is no local password in this project and none is published: in a build
without a database the sign-in is refused outright ("قاعدة البيانات غير موصولة في هذه
النسخة"), and in a build with one it goes to Supabase and is checked there. The account's
password lives only in Supabase, never in this repository. The real lock-down is the RLS
policy set.

The owner's day-to-day review surface is a passwordless page at a long random path
(`data/admin-secret.json`, created locally, never committed): it lists new submissions
and the published listings and calls token-checked functions in the database.

## License
MIT. See `LICENSE`.
