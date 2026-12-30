<picture>
  <source media="(prefers-color-scheme: dark)" srcset="brand/wordmark-dark.svg">
  <img src="brand/wordmark.svg" alt="keralam stack" height="72">
</picture>

**An open record of government technology, 2016 to 2026.**

What the Government of Keralam has built digitally, who built it, what it cost and what the public got: apps, portals, office systems, networks and equipment. Every fact links to its source, and what is unknown is marked as unknown.

This is an independent project, not a government website.

## What is here

| Path | What it holds |
|---|---|
| `data/initiatives.csv` | Portals, systems, networks, equipment and programmes, one row each |
| `data/apps.csv` | Mobile apps, one row each, with store figures |
| `data/money.csv` | Every public money figure, one row each, with its stage, year and source |
| `data/roles.csv` | Who built, supplies or runs what |
| `data/organisations.csv` | Builders, vendors and agencies |
| `data/events.csv` | Dated launches, sanctions, tenders, problems and audits |
| `data/departments.csv` | The department directory, and how far each has been searched |
| `data/sources.csv` | Every source for the tables above, with how it was read |
| `data/findings.json` | Gaps and overlaps, each tied to records and sources |
| `data/overlaps.json`, `data/history.csv` | Groups of similar apps, and dated app readings |
| `scripts/build.py` | Checks every table and the links between them, then writes the site's files and the database file |
| `site/` | The website: plain HTML, CSS and JavaScript, no build tools |
| `db/schema.sql` | The database for Postgres or Supabase. The build writes `seed.sql` next to it |
| `brand/` | Wordmark, icon and social image |
| `vercel.json` | Tells Vercel how to build and serve the site |
| `tests/test_site.py` | Opens the site in a browser and checks every page |

## Run it

The site's data files and the database file are not in the repo, because the build makes them. Build first:

    python3 scripts/build.py
    python3 -m http.server -d site 8000

Then open http://localhost:8000. The question box on the Ask page works only when the site is open in Claude. Elsewhere, its starter questions open the matching records.

## Put it online

Import the repository in Vercel and deploy. `vercel.json` holds the settings, so there is nothing to fill in. Every push to `main` then rebuilds the site. If a record breaks a rule, the build stops and the last good version stays online.

Any other static host works too: run the build, then serve the `site` folder.

## Use the database

    python3 scripts/build.py
    psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f db/schema.sql -f db/seed.sql

The schema turns on row level security with public read access, so it can sit behind a Next.js or other front end on Supabase. Edit the CSV files, not the database: the build script rewrites `seed.sql`.

## Add or correct a record

1. Add the source to `data/sources.csv` first. Set `read` to `Page`, `Part of page` or `Search extract`.
2. Edit the row. Leave unknown cells empty; never guess.
3. Put each amount in `data/money.csv` as its own row, with one stage. Set `counted` to `no` when a later figure replaced it, when it is part of another figure, or when it is disputed.
4. Give usage figures a date in `usage_asof`, and app figures a date in `figures_seen`.
5. Update `AS_OF` in `scripts/build.py`, then run it. It stops and lists the problems if a row breaks a rule.

## Rules the record follows

- An announcement is not a launch, and an allocation is not spending.
- Figures from different stages are never added together.
- Where political parties disagree, both sides are recorded and neither is judged.
- Central systems used in Kerala are marked, and kept apart from the state's own.
- "Current state not confirmed" means exactly that.

## Known limits

- Most sources for systems and money were read as search extracts, not in full. Open the source before quoting a figure.
- Many system records rest on one National Informatics Centre brochure whose figures are from 2023. It is also the reason that agency is credited as builder.
- Eight departments have not been searched yet. Information Kerala Mission's older systems, most local bodies, the e-tender site, Legislature replies and individual universities also need work.
- App downloads are Google Play minimums. Apple publishes none, and active users are not public.
- Purpose, similarity and the suggestions in the findings are judgements.

## Licence

MIT. See [LICENSE](LICENSE). Linked government documents, news reports and app listings belong to their own publishers.

---

An open-source project by [Sachin Raj](https://github.com/sachin-raj-m).
