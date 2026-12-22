-- Nachbau der Teile von Supabase, die trip_sync braucht. Tabellen wie in der echten Datenbank.
create role anon; create role authenticated; create role supabase_auth_admin;
create schema auth; grant usage on schema auth to anon, authenticated;
create table auth.users(id uuid primary key, email text, email_confirmed_at timestamptz, last_sign_in_at timestamptz);
create function auth.jwt() returns jsonb language sql stable as $$ select nullif(current_setting('request.jwt.claims', true),'')::jsonb $$;
create function auth.uid() returns uuid language sql stable as $$ select (auth.jwt()->>'sub')::uuid $$;
create table public.trips(key_hash text primary key);
create table public.docs(key_hash text not null references public.trips(key_hash), id text not null check (length(id) <= 80),
  data jsonb not null check (pg_column_size(data) <= 20000), updated_at bigint not null, seq bigserial, primary key(key_hash,id));
alter table public.trips enable row level security; alter table public.docs enable row level security;
revoke create on schema public from public;
