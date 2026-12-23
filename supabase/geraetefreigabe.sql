-- Gerätefreigabe einrichten. Mehrfach ausführbar. Ausgeschaltet (require_device = false) ändert sich nichts;
-- eingeschaltet wird in der App unter Mehr → Geräte.
begin;

alter table public.trips add column if not exists require_device boolean not null default false;

create table if not exists public.trip_devices (
  key_hash text not null references public.trips(key_hash) on delete cascade,
  id uuid not null default gen_random_uuid(),
  secret_hash text not null,
  name text not null check (length(name) between 1 and 40),
  status text not null default 'pending' check (status in ('pending', 'ok', 'blocked')),
  code int not null,
  created_at timestamptz not null default now(),
  last_seen timestamptz not null default now(),
  primary key (key_hash, id),
  unique (key_hash, secret_hash)
);
alter table public.trip_devices enable row level security;
revoke all on public.trip_devices from public, anon, authenticated;

-- Neuer Parameter d (Gerätegeheimnis). Ältere App-Versionen rufen weiter mit k und changes auf.
drop function if exists public.trip_sync(text, jsonb);
create or replace function public.trip_sync(k text, changes jsonb default '[]'::jsonb, d text default null)
 returns jsonb
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare h text := encode(sha256(convert_to(k,'UTF8')),'hex'); c jsonb; need boolean; dev uuid; seen timestamptz;
begin
  select t.require_device into need from public.trips t where t.key_hash = h;
  if not found then
    raise exception 'unknown trip';
  end if;
  if need then
    select v.id, v.last_seen into dev, seen from public.trip_devices v
      where v.key_hash = h and v.secret_hash = encode(sha256(convert_to(d,'UTF8')),'hex') and v.status = 'ok';
    if dev is null then raise exception 'device required'; end if;
    if seen < now() - interval '10 minutes' then
      update public.trip_devices v set last_seen = now() where v.key_hash = h and v.id = dev;
    end if;
  end if;
  if jsonb_array_length(changes) > 500 then raise exception 'too many'; end if;
  for c in select * from jsonb_array_elements(changes) loop
    if (select count(*) from public.docs x where x.key_hash = h) >= 3000 then raise exception 'full'; end if;
    insert into public.docs(key_hash,id,data,updated_at)
    values (h, c->>'id', c->'data', (c->>'updated_at')::bigint)
    on conflict (key_hash,id) do update set data = excluded.data, updated_at = excluded.updated_at
    where public.docs.updated_at < excluded.updated_at;
  end loop;
  return coalesce((select jsonb_agg(jsonb_build_object('id',x.id,'data',x.data,'updated_at',x.updated_at))
                   from public.docs x where x.key_hash = h), '[]'::jsonb);
end $function$;

-- a: state (Zustand), join (anfragen), enable (einschalten), approve/block (Gerät t), leave (eigenes Gerät austragen)
-- Antwort: {on, me: new|pending|ok|blocked, code, list}. Die Liste sehen nur freigegebene Geräte.
create or replace function public.trip_device(k text, d text, a text default 'state', n text default null, t uuid default null)
 returns jsonb
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare h text := encode(sha256(convert_to(k,'UTF8')),'hex'); s text := encode(sha256(convert_to(d,'UTF8')),'hex');
  need boolean; my public.trip_devices; nm text := left(btrim(n), 40);
begin
  if d is null or d !~ '^[A-Za-z0-9_-]{43}$' then raise exception 'bad device'; end if;
  if a in ('join', 'enable') then
    -- Sperre: gleichzeitige Anfragen erhalten verschiedene Nummern, Einschalten gelingt nur einmal.
    select x.require_device into need from public.trips x where x.key_hash = h for update;
  else
    select x.require_device into need from public.trips x where x.key_hash = h;
  end if;
  if not found then raise exception 'unknown trip'; end if;
  select * into my from public.trip_devices v where v.key_hash = h and v.secret_hash = s;

  if a = 'enable' then
    if need then raise exception 'already on'; end if;
    if coalesce(nm, '') = '' then raise exception 'name missing'; end if;
    delete from public.trip_devices v where v.key_hash = h;
    insert into public.trip_devices(key_hash, secret_hash, name, status, code) values (h, s, nm, 'ok', 0) returning * into my;
    update public.trips x set require_device = true where x.key_hash = h;
    need := true;
  elsif a = 'leave' then
    delete from public.trip_devices v where v.key_hash = h and v.secret_hash = s and v.status <> 'blocked';
    return jsonb_build_object('on', need, 'me', 'new');
  elsif need and a = 'join' and my.id is null then
    if coalesce(nm, '') = '' then raise exception 'name missing'; end if;
    delete from public.trip_devices v where v.key_hash = h and v.status = 'pending' and v.last_seen < now() - interval '1 day';
    if (select count(*) from public.trip_devices v where v.key_hash = h and v.status = 'pending') >= 20 then raise exception 'too many devices'; end if;
    insert into public.trip_devices(key_hash, secret_hash, name, code)
    select h, s, nm, c from generate_series(100, 999) c
      where not exists (select 1 from public.trip_devices v where v.key_hash = h and v.status = 'pending' and v.code = c)
      order by random() limit 1
    returning * into my;
  elsif need and a in ('approve', 'block') then
    if my.status is distinct from 'ok' then raise exception 'device required'; end if;
    -- Das eigene Gerät lässt sich nicht sperren, so bleibt immer eines übrig.
    if t = my.id then raise exception 'own device'; end if;
    update public.trip_devices v set status = case a when 'approve' then 'ok' else 'blocked' end where v.key_hash = h and v.id = t;
  end if;

  if not need then return jsonb_build_object('on', false, 'me', 'new'); end if;
  if my.id is null then return jsonb_build_object('on', true, 'me', 'new'); end if;
  if my.last_seen < now() - interval '10 minutes' then
    update public.trip_devices v set last_seen = now() where v.key_hash = h and v.id = my.id;
  end if;
  return jsonb_build_object('on', true, 'me', my.status)
    || case my.status
      when 'pending' then jsonb_build_object('code', my.code)
      when 'ok' then jsonb_build_object('list', (select jsonb_agg(jsonb_build_object('id', v.id, 'name', v.name, 'status', v.status, 'code', v.code,
          'seen', floor(extract(epoch from v.last_seen) * 1000), 'mine', v.id = my.id) order by v.created_at)
        from public.trip_devices v where v.key_hash = h))
      else '{}'::jsonb end;
end $function$;

revoke all on function public.trip_sync(text, jsonb, text), public.trip_device(text, text, text, text, uuid) from public;
grant execute on function public.trip_sync(text, jsonb, text), public.trip_device(text, text, text, text, uuid) to anon, authenticated, service_role;
notify pgrst, 'reload schema';
commit;
