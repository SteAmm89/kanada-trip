-- Ausgangslage wie in der echten Datenbank vor der Gerätefreigabe.
create role anon; create role authenticated; create role service_role;
create table public.trips(key_hash text primary key);
create table public.docs(key_hash text not null references public.trips(key_hash), id text not null check (length(id) <= 80),
  data jsonb not null check (pg_column_size(data) <= 20000), updated_at bigint not null, seq bigserial, primary key(key_hash,id));
alter table public.trips enable row level security; alter table public.docs enable row level security;
create function public.trip_sync(k text, changes jsonb default '[]') returns jsonb language sql as $$ select '[]'::jsonb $$;
insert into trips values (encode(sha256('geheim'),'hex')), (encode(sha256('andere'),'hex'));
