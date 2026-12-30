<picture>
  <source media="(prefers-color-scheme: dark)" srcset="brand/wordmark-dark.svg">
  <img src="brand/wordmark.svg" alt="keralam stack" height="72">
</picture>

**An open list of the mobile apps built by the Government of Keralam.**

What each app does, which department runs it, what it cost where that is public, its downloads and ratings on Google Play, its ratings on the App Store, who built it, and what users say. Each app links to its sources, and a missing figure is marked as missing.

The site has four parts: the list of apps with filters, a page for each app, a dashboard of the money by year and department, and a page for each department.

This is an independent project, not a government website.

## Contribute

You don't need to write code. The most useful help is a correction, a missing app, or a better source.

**Report something:** [open an issue](https://github.com/sachin-raj-m/keralam-stack/issues/new) with the name of the app, what is wrong or missing, and a link to a public source.

**Edit the data yourself:**

1. Fork the repository.
2. Add or edit a row in `data/apps.csv` or `data/apps-more.csv`. Every app needs a `source_url`. Leave unknown cells empty; never guess.
3. Give store figures a date in `figures_seen`.
4. Put a cost in `data/money.csv`, with its stage and its source from `data/sources.csv`.
5. Put App Store ratings in `data/app_store.csv`. Put reviews in `data/reviews.csv`, in your own words, with a link and no names.
6. Run `python3 scripts/build.py`. It lists the problems if a row breaks a rule.
7. Open a pull request that says what changed and why.

**Where help is needed most:** what an app cost, who built it, and departments not searched yet: Water Resources, Ports, Social Justice, Scheduled Castes Development, Scheduled Tribes Development, Personnel and Administrative Reforms, Parliamentary Affairs, and Environment.

Please use public sources only. Don't add personal details of private individuals, or documents that were not made public.

## The data

| File | What it holds |
|---|---|
| `data/apps.csv`, `data/apps-more.csv` | One row for each app, kept in two files |
| `data/money.csv` | Costs found, each with its stage, year and source, and whether it covers the app or the whole project |
| `data/budgets.csv` | What each department spent on and planned for digital work |
| `data/app_store.csv` | App Store ratings in India |
| `data/reviews.csv` | A few public reviews of each app, shortened in our own words |
| `data/details.csv` | Why an app was built, what it does, and how the builder was chosen |
| `data/roles.csv`, `data/organisations.csv` | Who built which app |
| `data/overlaps.json` | Apps that do similar jobs |
| `data/history.csv` | Older downloads and ratings, with dates |
| `data/departments.csv` | Departments, and whether each has been searched |
| `data/sources.csv` | Sources for costs and orders |

`data/apps.csv` also holds a few apps that were announced but not launched. The website leaves them out.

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

## Before you quote a figure

- Google Play shows only a minimum for downloads, such as "5 lakh+". Apple shows none, and active users are not public.
- A cost marked "whole project" covers much more than the app. An estimate or a budget is not money spent.
- A cost marked "shared budget" is an official budget line that names the app and also pays for other work. It is left out of every total.
- One app can have several figures for the same work, so rows in `data/money.csv` must not be added up. Totals on the site use one figure for each app: the firmest on record.
- A missing figure means none was found. It does not mean nobody uses the app.
- Whether an app is major, made for an event, or similar to another is a judgement.

## Licence

MIT. See [LICENSE](LICENSE). Linked documents, news reports and app listings belong to their own publishers.

---

An open-source project by [Sachin Raj](https://sachinraj.com).
