-- Dawr database schema (PostgreSQL 14+)
-- Run once:  psql "$DATABASE_URL" -f db/schema.sql
-- Idempotent: safe to re-run.


create table if not exists branches (
  id          serial primary key,
  name        text not null,
  code        text not null unique,
  address     text,
  timezone    text not null default 'Africa/Cairo',
  created_at  timestamptz not null default now()
);

do $$ begin
  create type user_role as enum ('STUDENT','EMPLOYEE','BRANCH_MANAGER','ADMIN');
exception when duplicate_object then null; end $$;

create table if not exists users (
  id            serial primary key,
  branch_id     int references branches(id) on delete set null,
  name          text not null,
  email         text not null unique,
  phone         text,
  password_hash text not null,
  role          user_role not null default 'STUDENT',
  is_active     boolean not null default true,
  created_at    timestamptz not null default now()
);

create table if not exists sessions (
  token_hash  text primary key,
  user_id     int not null references users(id) on delete cascade,
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null
);
create index if not exists sessions_user_idx on sessions (user_id);

create table if not exists services (
  id                    serial primary key,
  branch_id             int not null references branches(id) on delete cascade,
  name                  text not null,
  code                  text not null,
  description           text,
  avg_service_seconds   int not null default 240,
  aging_seconds         int not null default 300,
  no_show_grace_seconds int not null default 90,
  is_active             boolean not null default true,
  created_at            timestamptz not null default now(),
  unique (branch_id, code)
);

create table if not exists counters (
  id                serial primary key,
  branch_id         int not null references branches(id) on delete cascade,
  name              text not null,
  code              text not null,
  status            text not null default 'OFFLINE'
                    check (status in ('ONLINE','PAUSED','OFFLINE')),
  current_ticket_id bigint,
  current_user_id   int references users(id) on delete set null,
  last_heartbeat_at timestamptz,
  created_at        timestamptz not null default now(),
  unique (branch_id, code)
);

create table if not exists counter_services (
  counter_id int not null references counters(id) on delete cascade,
  service_id int not null references services(id) on delete cascade,
  primary key (counter_id, service_id)
);

-- One row per service per business day: the atomic number dispenser.
create table if not exists service_daily (
  service_id    int not null references services(id) on delete cascade,
  business_date date not null,
  last_number   int not null default 0,
  primary key (service_id, business_date)
);

create table if not exists tickets (
  id               bigserial primary key,
  branch_id        int not null references branches(id),
  service_id       int not null references services(id),
  business_date    date not null,
  number           int not null,
  code             text not null,
  token            text not null unique,
  status           text not null default 'WAITING'
                   check (status in ('WAITING','CALLED','SERVING','DONE','NO_SHOW','TRANSFERRED','CANCELLED')),
  priority         int not null default 0,
  priority_reason  text,
  source           text not null default 'MOBILE'
                   check (source in ('KIOSK','MOBILE','WEB','QR','TRANSFER')),
  guest_name       text,
  phone            text,
  user_id          int references users(id) on delete set null,
  counter_id       int references counters(id) on delete set null,
  called_by        int references users(id) on delete set null,
  parent_ticket_id bigint references tickets(id) on delete set null,
  recall_count     int not null default 0,
  created_at       timestamptz not null default now(),
  called_at        timestamptz,
  started_at       timestamptz,
  ended_at         timestamptz,
  wait_seconds     int,
  service_seconds  int,
  note             text,
  unique (service_id, business_date, number),
  unique (branch_id, business_date, code)
);

-- Queue scan: service + status + priority order, covered by one index.
create index if not exists tickets_queue_idx
  on tickets (service_id, status, priority desc, created_at asc);
create index if not exists tickets_counter_idx on tickets (counter_id, status);
create index if not exists tickets_branch_day_idx on tickets (branch_id, business_date, created_at desc);
create index if not exists tickets_created_idx on tickets (created_at desc);
create index if not exists tickets_phone_idx on tickets (phone) where phone is not null;

create table if not exists ticket_events (
  id          bigserial primary key,
  ticket_id   bigint references tickets(id) on delete cascade,
  branch_id   int not null,
  type        text not null,
  actor       text,
  payload     jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now()
);
create index if not exists ticket_events_ticket_idx on ticket_events (ticket_id, created_at);
create index if not exists ticket_events_branch_idx on ticket_events (branch_id, created_at desc);

-- Atomic per-service-per-day number allocation.
-- Two concurrent callers can never receive the same number: the row lock is
-- taken by the ON CONFLICT DO UPDATE itself.
create or replace function dawr_next_number(p_service_id int, p_date date)
returns int
language plpgsql
as $$
declare n int;
begin
  insert into service_daily (service_id, business_date, last_number)
  values (p_service_id, p_date, 1)
  on conflict (service_id, business_date)
    do update set last_number = service_daily.last_number + 1
  returning last_number into n;
  return n;
end $$;

-- Cairo business day (the queue resets at local midnight, not UTC).
create or replace function dawr_business_date(p_tz text default 'Africa/Cairo')
returns date
language sql stable
as $$ select (now() at time zone p_tz)::date $$;
