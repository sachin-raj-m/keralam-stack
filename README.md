<picture>
  <source media="(prefers-color-scheme: dark)" srcset="brand/wordmark-dark.svg">
  <img src="brand/wordmark.svg" alt="keralam stack" height="72">
</picture>

**An open record of government technology in Keralam, 2016 to 2026.**

What the Government of Keralam has built digitally, who built it, what it cost and what the public got: apps, portals, office systems, networks and equipment. Every fact links to its source, and what is unknown is marked as unknown.

This is an independent project, not a government website.

## What you can do with it

- Look up a department and see its digital projects
- Compare initiatives, and see where they overlap
- Follow public money by stage, from announcement to spending
- See who built or runs each system
- Download the data and use it in your own work

## Contribute

You don't need to write code. The most useful help is a correction, a missing project, or a better source.

**Report something:** [open an issue](https://github.com/sachin-raj-m/keralam-stack/issues/new) with the name of the project, what is wrong or missing, and a link to a public source.

**Edit the data yourself:**

1. Fork the repository.
2. Add your source to `data/sources.csv` first. Set `read` to `Page`, `Part of page` or `Search extract`, whichever is true.
3. Add or edit the row. Leave unknown cells empty; never guess.
4. Put each amount in `data/money.csv` as its own row, with one stage. Set `counted` to `no` when a later figure replaced it, when it is part of another figure, or when it is disputed.
5. Give usage figures a date in `usage_asof`, and app figures a date in `figures_seen`.
6. Run `python3 scripts/build.py`. It lists the problems if a row breaks a rule.
7. Open a pull request that says what changed and why.

**Where help is needed most:**

- Opening sources that were read only as search extracts, and confirming the figures
- Departments not searched yet: Water Resources, Ports, Social Justice, Scheduled Castes Development, Scheduled Tribes Development, Personnel and Administrative Reforms, Parliamentary Affairs, and Environment
- Municipalities and panchayats, tenders, Legislature replies and universities
- Costs: most projects have no public figure recorded here

Please use public sources only. Don't add personal details of private individuals, or documents that were not made public.

## Rules the record follows

- An announcement is not a launch, and an allocation is not spending.
- Figures from different stages are never added together.
- Where political parties disagree, both sides are recorded and neither is judged.
- Central systems used in Kerala are marked, and kept apart from the state's own.
- "Current state not confirmed" means exactly that.

## The data

| File | What it holds |
|---|---|
| `data/initiatives.csv` | Portals, systems, networks, equipment and programmes |
| `data/apps.csv` | Mobile apps, with store figures |
| `data/money.csv` | Every public money figure, with its stage, year and source |
| `data/roles.csv` | Who built, supplies or runs what |
| `data/organisations.csv` | Builders, vendors and agencies |
| `data/events.csv` | Dated launches, sanctions, tenders, problems and audits |
| `data/departments.csv` | The department directory, and how far each has been searched |
| `data/sources.csv` | Every source for the tables above, with how it was read |
| `data/findings.json` | Gaps and overlaps, each tied to records and sources |
| `data/overlaps.json` | Groups of similar apps |
| `data/history.csv` | Dated app readings |

## Run it on your computer

You need Python 3.9 or later, and nothing else.

    python3 scripts/build.py
    python3 -m http.server -d site 8000

Then open http://localhost:8000. The site is plain HTML, CSS and JavaScript in `site/`.

To test a change to the site:

    pip install playwright && playwright install chromium
    python3 tests/test_site.py

To load the data into a Postgres database, run the build, then:

    psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f db/schema.sql -f db/seed.sql

## Known limits

- Most sources for systems and money were read as search extracts, not in full. Open the source before quoting a figure.
- Many system records rest on one National Informatics Centre brochure whose figures are from 2023. It is also the reason that agency is credited as builder.
- App downloads are Google Play minimums. Apple publishes none, and active users are not public.
- Purpose, similarity and the suggestions in the findings are judgements.

## Licence

MIT. See [LICENSE](LICENSE). Linked government documents, news reports and app listings belong to their own publishers.

---

An open-source project by [Sachin Raj](https://github.com/sachin-raj-m).
