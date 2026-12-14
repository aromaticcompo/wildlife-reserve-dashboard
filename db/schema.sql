-- Idempotent: safe to run on every deploy.

do $$ begin
  create type report_type as enum ('sighting', 'conflict', 'crop_damage', 'disaster');
exception when duplicate_object then null; end $$;
do $$ begin
  create type severity as enum ('low', 'medium', 'high', 'critical');
exception when duplicate_object then null; end $$;
do $$ begin
  create type report_status as enum ('new', 'acknowledged', 'responding', 'resolved');
exception when duplicate_object then null; end $$;
do $$ begin
  create type report_source as enum ('ranger', 'villager_call', 'camera_trap', 'alert_system');
exception when duplicate_object then null; end $$;

create table if not exists reports (
  id              uuid primary key default gen_random_uuid(),
  type            report_type   not null,
  species         text,
  crop            text,
  area_acres      numeric(8, 2),
  hazard          text,
  affected_zones  text[]        not null default '{}',
  village         text,
  zone            text          not null,
  lng             double precision not null check (lng between -180 and 180),
  lat             double precision not null check (lat between -90 and 90),
  severity        severity      not null,
  status          report_status not null default 'new',
  source          report_source not null,
  summary         text          not null default '',
  reported_at     timestamptz   not null default now(),
  updated_at      timestamptz   not null default now(),
  created_by_id   text,
  created_by_name text,
  constraint crop_damage_fields check (
    type <> 'crop_damage' or (crop is not null and species is not null)
  ),
  constraint disaster_fields check (type <> 'disaster' or hazard is not null),
  constraint animal_fields check (
    type not in ('sighting', 'conflict') or species is not null
  )
);

create index if not exists reports_reported_at_idx on reports (reported_at desc);
create index if not exists reports_status_idx on reports (status);
create index if not exists reports_village_idx on reports (village);

-- One row per status a report has been in, oldest first; the detail panel's timeline.
create table if not exists report_events (
  id         uuid primary key default gen_random_uuid(),
  report_id  uuid          not null references reports (id) on delete cascade,
  status     report_status not null,
  at         timestamptz   not null default now(),
  by_id      text,
  by_name    text,
  note       text
);

create index if not exists report_events_report_idx on report_events (report_id, at);
