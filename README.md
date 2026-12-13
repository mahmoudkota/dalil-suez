# دليل السويس — Suez City Directory

An Arabic-first (RTL), mobile-first directory of local businesses in Suez, Egypt. Live at **https://dalil-suez.surge.sh** — installable as a PWA and usable offline for pages already visited.

The site answers one question for a resident: *who does this in Suez, and how do I reach them?* It lists shops, restaurants, clinics, workshops, venues and services by category and district, with phone, WhatsApp, address and social links, plus a submission form for business owners.

## What is in this repository

| Path | What it is |
| --- | --- |
| `build.mjs` | Static site generator. Reads `data/*.json` and, when configured, the hosted database, then writes `dist/`. |
| `src/` | The app: vanilla JS and CSS, no framework. `search.js` (Arabic-aware search), `store.js` (data access: bundled JSON or Supabase REST), `app.js` (rendering), `admin.js`, `pwa.js`, `sw.js`, `styles.css`. |
| `data/` | Categories, districts, category photos (Pexels, free licence), pinned rows, hidden rows. **No business rows are published here** — see *Data* below. |
| `supabase/` | `schema.sql` (tables, indexes and row-level-security policies for the hosted mode) and a storage/photo migration. |
| `scripts/` | CSV importer, colour-contrast checker, deploy script. |
| `test/` | `run.js` — logic checks for search, CSV parsing, WhatsApp number normalisation and slugs. `e2e.js` — browser checks against `dist/` (needs Chrome). |

## Build

```bash
npm install
node test/run.js
node build.mjs
```

The build needs two things that are deliberately **not** in the repository:

* a `.env` file at the project root with `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SITE_URL` and `MIN_BUSINESSES`;
* `data/admin-secret.json`.

Without them the build refuses to produce a database-backed site. `ALLOW_BUNDLED=1` is the only offline path, and it prints `source=bundled-offline` so a bundled build can never be deployed by accident. `scripts/deploy.sh` refuses to publish anything that did not print `source=supabase`.

The anon key is safe in the page; the `service_role` key must never be.

## Data

Business rows live in the owner's database and are not part of this repository, because they carry the phone numbers of real local businesses.

How the initial 200 rows were collected: from **Overture Maps** places data (CDLA-Permissive-2.0), cross-checked against **OpenStreetMap** (ODbL). 23 gold and jewellery shops were then added by hand. Nothing was invented: where a source had no opening hours, the field is empty rather than guessed.

Honest state of the data: names are mostly in Latin script, descriptions are generic, opening hours are missing for most rows, and about two dozen rows have no full street address. Cleaning that up is the next big job.

## What is rough

* Search runs client-side over a few hundred rows; it is fine at this size and will not scale past a few thousand.
* The admin page's static-preview login is a local gate only. Real access control is the RLS policy set in `supabase/schema.sql`.
* One maintainer, and the product is in Arabic.

## Licence

No licence has been chosen yet. Until one is added, the code is all rights reserved.
