-- Keralam Stack. Works on Postgres 13 or later, and on Supabase.
-- Load this file, then db/seed.sql (written by scripts/build.py).

create table departments (
  id text primary key, name text not null unique, sector text not null, bodies text, coverage text not null
);
create table sources (                      -- government orders, audits, tenders, plans, news
  id text primary key, title text not null, publisher text, kind text not null,
  published text,                           -- YYYY, YYYY-MM or YYYY-MM-DD; null when the date was not shown
  read text not null check (read in ('Page', 'Part of page', 'Search extract')),
  url text not null
);
create table organisations (                -- builders, vendors and agencies
  id text primary key, name text not null unique, type text not null, detail text
);
create table initiatives (
  id text primary key, name text not null, name_ml text, kind text not null, function text not null,
  department_id text not null references departments, agency text, audience text, purpose text, problem text, replaced text,
  status text not null, status_asof text, start_year int, start_basis text, origin text not null, funding text, website text, tech text,
  uses_ai boolean not null default false, usage text, usage_asof text, ran text,
  verification text not null, evidence text, evidence_url text, source_url text, note text
);
create table app_figures (                  -- only for mobile apps
  initiative_id text primary key references initiatives, type text, type_reason text, task text, store_status text, signal text,
  downloads bigint, installs_est bigint, installs_30d bigint, installs_30d_seen text, rating numeric(3,2) check (rating between 1 and 5), reviews bigint,
  last_updated date, figures_seen text, ios text, publisher text, package text
);
create table app_readings (                 -- dated readings, to show change over time
  initiative_id text not null references initiatives, seen text not null, measure text not null, value numeric not null, source text
);
create table initiative_sources (initiative_id text references initiatives, source_id text references sources, primary key (initiative_id, source_id));
create table related_initiatives (initiative_id text references initiatives, related_id text references initiatives, primary key (initiative_id, related_id));
create table roles (                        -- who built, supplies or runs what
  initiative_id text not null references initiatives, org_id text not null references organisations, role text not null, source_id text references sources,
  primary key (initiative_id, org_id, role)
);
create table money (                        -- one row per public figure; never add rows from different stages
  id text primary key, initiative_id text references initiatives, department_id text references departments, body text,
  stage text not null, covers text not null, nature text not null, amount_inr bigint not null check (amount_inr > 0), fy text not null,
  payer text, payee text, evidence text not null,
  counted boolean not null,                 -- false when a figure was replaced, is part of another one, or is disputed
  note text, check (initiative_id is not null or (body is not null and department_id is not null))
);
create table money_sources (money_id text references money, source_id text references sources, primary key (money_id, source_id));
create table events (
  id bigint generated always as identity primary key, happened text not null, initiative_id text references initiatives, department_id text references departments,
  type text not null, text text not null, source_id text references sources
);
create table findings (id text primary key, theme text not null, basis text not null, title text not null, text text not null, idea text);
create table finding_initiatives (finding_id text references findings, initiative_id text references initiatives, primary key (finding_id, initiative_id));
create table finding_sources (finding_id text references findings, source_id text references sources, primary key (finding_id, source_id));
create table overlap_groups (id text primary key, name text not null, strength text not null, finding text not null);
create table overlap_apps (group_id text references overlap_groups, initiative_id text references initiatives, primary key (group_id, initiative_id));

create index on initiatives (department_id);
create index on roles (org_id);
create index on money (initiative_id);
create index on events (happened);

-- Totals within one stage only, using the figures that count.
create view money_by_stage as
  select stage, count(distinct initiative_id) as initiatives, sum(amount_inr) as amount_inr
  from money where counted and initiative_id is not null group by stage;

-- Supabase: everyone may read, nobody may write without the service key.
do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname = current_schema() and tablename in
    ('departments','sources','organisations','initiatives','app_figures','app_readings','initiative_sources','related_initiatives','roles','money','money_sources','events','findings','finding_initiatives','finding_sources','overlap_groups','overlap_apps')
  loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy "public read" on %I for select using (true)', t);
  end loop;
end $$;
