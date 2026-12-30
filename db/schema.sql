-- Keralam Stack: mobile apps of the Government of Keralam. Works on Postgres 13 or later.
-- Load this file, then db/seed.sql (written by scripts/build.py).

create table departments (
  id text primary key, name text not null unique, sector text not null, bodies text, coverage text not null
);
create table sources (
  id text primary key, title text not null, publisher text, kind text not null,
  published text,                           -- YYYY, YYYY-MM or YYYY-MM-DD; null when the date was not shown
  read text not null check (read in ('Page', 'Part of page', 'Search extract')),
  url text not null
);
create table organisations (                -- the bodies and companies that built the apps
  id text primary key, name text not null unique, type text not null, detail text
);
create table apps (
  id text primary key, name text not null, type text not null, type_reason text, purpose text, function text not null, task text, audience text,
  department_id text not null references departments, agency text, publisher text, package text, ios text,
  status text not null, signal text not null,
  downloads bigint,                         -- the minimum that Google Play shows
  installs_est bigint, installs_30d bigint, installs_30d_seen text, -- estimates by independent trackers
  rating numeric(3,2) check (rating between 1 and 5), reviews bigint,
  launched text, launch_year int, last_updated date, figures_seen text,
  verification text not null, evidence text, evidence_url text, source_url text not null, note text
);
create table app_readings (                 -- dated readings, to show change over time
  app_id text not null references apps, seen text not null, measure text not null, value numeric not null, source text
);
create table app_store (                    -- Apple's store in India; it does not publish downloads
  app_id text primary key references apps, rating numeric(2,1), ratings int, url text not null, seen text not null
);
create table reviews (                      -- a few public reviews, in our own words
  id bigint generated always as identity primary key, app_id text not null references apps, store text not null, date text, view text not null, topic text, says text not null, url text not null
);
create table details (                      -- why an app was built, what it does, and how the builder was chosen
  app_id text primary key references apps, why text, features text, chosen text, url text not null
);
create table roles (
  app_id text not null references apps, org_id text not null references organisations, role text not null, source_id text references sources,
  primary key (app_id, org_id, role)
);
create table money (                        -- one row per public figure; never add rows from different stages
  id text primary key, app_id text not null references apps,
  scope text not null,                      -- the app itself, the whole project, or a shared budget that also pays for other things
  stage text not null, covers text not null, nature text not null, amount_inr bigint not null check (amount_inr > 0), fy text not null,
  payer text, payee text, evidence text not null,
  counted boolean not null,                 -- false when a figure was replaced, is part of another one, or is disputed
  note text
);
create table budgets (                      -- budget lines that name an app and also pay for other work, in rupees; empty means not found
  id text primary key, department_id text not null references departments, line text not null, body text not null,
  spent_2223 bigint, allotted_2324 bigint, spent_2324 bigint, allotted_2425 bigint, spent_2425 bigint, allotted_2526 bigint, revised_2526 bigint
);
create table budget_sources (budget_id text references budgets, source_id text references sources, primary key (budget_id, source_id));
create table budget_apps (budget_id text references budgets, app_id text references apps, primary key (budget_id, app_id));
create table money_sources (money_id text references money, source_id text references sources, primary key (money_id, source_id));
create table money_shared (money_id text references money, app_id text references apps, primary key (money_id, app_id)); -- other apps in the same project
create table overlap_groups (id text primary key, name text not null, strength text not null, finding text not null);
create table overlap_apps (group_id text references overlap_groups, app_id text references apps, primary key (group_id, app_id));

create index on apps (department_id);
create index on roles (org_id);
create index on money (app_id);

-- Row level security: everyone may read, nobody may write without an owner's key.
do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname = current_schema() and tablename in
    ('departments','sources','organisations','apps','app_store','reviews','details','money_shared','budgets','budget_sources','budget_apps','app_readings','roles','money','money_sources','overlap_groups','overlap_apps')
  loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy "public read" on %I for select using (true)', t);
  end loop;
end $$;
