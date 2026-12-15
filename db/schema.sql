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
  constraint valid_species check (species in (
    'tiger', 'leopard', 'asian_elephant', 'gaur', 'sloth_bear', 'dhole',
    'sambar', 'chital', 'wild_boar', 'mugger_crocodile', 'king_cobra', 'indian_peafowl'
  )),
  constraint valid_hazard check (hazard in (
    'flash_flood', 'flood', 'erosion_landslide', 'earthquake'
  )),
  constraint animal_fields check ((species is not null) = (type <> 'disaster')),
  constraint crop_damage_fields check (
    case when type = 'crop_damage' then
      crop is not null and crop <> '' and
      area_acres is not null and area_acres > 0 and area_acres <> 'NaN'::numeric
    else crop is null and area_acres is null end
  ),
  constraint disaster_fields check (
    (hazard is not null) = (type = 'disaster') and
    (cardinality(affected_zones) > 0) = (type = 'disaster')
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

create table if not exists staff (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (char_length(name) between 1 and 60),
  totp_secret text not null,          -- base32, 20 random bytes
  last_step  bigint,                  -- last TOTP step used; stops a code being used twice
  created_at timestamptz not null default now()
);
create unique index if not exists staff_name_key on staff (lower(name));

create table if not exists sign_in_attempts (
  id       bigserial primary key,
  name_key text not null,             -- lower(trim(name)) as typed, even if no such staff
  ip       text not null,
  ok       boolean not null,
  at       timestamptz not null default now()
);
create index if not exists sign_in_attempts_name_idx on sign_in_attempts (name_key, at);
create index if not exists sign_in_attempts_ip_idx on sign_in_attempts (ip, at);
