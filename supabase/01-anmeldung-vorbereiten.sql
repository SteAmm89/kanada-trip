-- Schritt 1: Anmeldung mit Mail-Code vorbereiten. Ändert für die Nutzer noch nichts (require_login = false).
-- Mehrfach ausführbar. Keine echten Mailadressen in dieses Repository schreiben.
begin;

alter table public.trips add column if not exists require_login boolean not null default false;

-- Wer darf hinein? Entfernen wirkt bei der nächsten Synchronisation.
create table if not exists public.trip_members (
  key_hash text not null references public.trips(key_hash) on update cascade on delete cascade,
  email text not null check (email = lower(btrim(email)) and email like '%_@_%'),
  primary key (key_hash, email)
);
alter table public.trip_members enable row level security;
revoke all on public.trip_members from public, anon, authenticated;

create or replace function public.trip_sync(k text, changes jsonb default '[]'::jsonb)
 returns jsonb
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare h text := encode(sha256(convert_to(k,'UTF8')),'hex'); c jsonb; need boolean;
begin
  select t.require_login into need from public.trips t where t.key_hash = h;
  if not found then
    raise exception 'unknown trip';
  end if;
  if need then
    -- Nur Sitzungen aus einem Mail-Code zählen. Ein Passwort, das jemand Fremdes
    -- für eine freigegebene Adresse gesetzt hat, genügt damit nicht.
    if auth.uid() is null or not coalesce(auth.jwt()->'amr' @> '[{"method":"otp"}]'::jsonb, false) then
      raise exception 'login required';
    end if;
    -- Adresse aus der Datenbank statt aus dem Token: gilt sofort, auch wenn sie geändert wurde.
    if not exists (
      select 1 from auth.users u join public.trip_members m on m.email = lower(u.email)
      where u.id = auth.uid() and u.email_confirmed_at is not null and m.key_hash = h
    ) then
      raise exception 'not a member';
    end if;
  end if;
  if jsonb_array_length(changes) > 500 then raise exception 'too many'; end if;
  for c in select * from jsonb_array_elements(changes) loop
    if (select count(*) from public.docs d where d.key_hash = h) >= 3000 then raise exception 'full'; end if;
    insert into public.docs(key_hash,id,data,updated_at)
    values (h, c->>'id', c->'data', (c->>'updated_at')::bigint)
    on conflict (key_hash,id) do update set data = excluded.data, updated_at = excluded.updated_at
    where public.docs.updated_at < excluded.updated_at;
  end loop;
  return coalesce((select jsonb_agg(jsonb_build_object('id',d.id,'data',d.data,'updated_at',d.updated_at))
                   from public.docs d where d.key_hash = h), '[]'::jsonb);
end $function$;

-- Auth-Hook «Before User Created»: Fremde Adressen erhalten weder Konto noch Mail.
create or replace function public.nur_mitreisende(event jsonb)
 returns jsonb
 language sql
 stable
 security definer
 set search_path to ''
as $function$
  select case when exists (select 1 from public.trip_members m where m.email = lower(event->'user'->>'email'))
    then '{}'::jsonb
    else '{"error":{"http_code":403,"message":"not a member"}}'::jsonb end;
$function$;
revoke all on function public.nur_mitreisende(jsonb) from public, anon, authenticated;
grant execute on function public.nur_mitreisende(jsonb) to supabase_auth_admin;

commit;
