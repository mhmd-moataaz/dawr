-- Destructive: drops every Dawr object. Used by scripts/db-init.ts --reset
drop table if exists ticket_events cascade;
drop table if exists tickets cascade;
drop table if exists service_daily cascade;
drop table if exists counter_services cascade;
drop table if exists counters cascade;
drop table if exists services cascade;
drop table if exists sessions cascade;
drop table if exists users cascade;
drop table if exists branches cascade;
drop type if exists user_role;
drop function if exists dawr_next_number(int, date);
drop function if exists dawr_business_date(text);
