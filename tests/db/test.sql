\set ON_ERROR_STOP on
create function public.t(name text, want text, claims text, k text default 'geheim', ch text default '[]') returns void language plpgsql as $$
declare got text;
begin
  perform set_config('request.jwt.claims', coalesce(claims,''), true);
  begin perform public.trip_sync(k, ch::jsonb); got := 'ok'; exception when others then got := sqlerrm; end;
  if got is distinct from want then raise exception 'FEHLER %: % statt %', name, got, want; end if;
  raise notice 'ok  %', name;
end $$;
create function public.c(id int, method text default 'otp') returns text language sql as
  $$ select format('{"sub":"00000000-0000-0000-0000-00000000000%s","email":"anna@example.test","amr":[{"method":"%s","timestamp":1}]}', id, method) $$;
insert into trips(key_hash) values (encode(sha256('geheim'),'hex')), (encode(sha256('andere'),'hex'));
insert into auth.users values
 ('00000000-0000-0000-0000-000000000001','Anna@example.test',now(),null),
 ('00000000-0000-0000-0000-000000000002','fremd@example.test',now(),now()),
 ('00000000-0000-0000-0000-000000000003','anna@example.test',null,null);

\echo '--- Schalter aus: alles wie bisher'
set role anon;
select t('ohne Anmeldung','ok',null);
select t('schreiben ohne Anmeldung','ok',null,'geheim','[{"id":"a","data":{"x":1},"updated_at":5}]');
select t('falscher Schlüssel','unknown trip',null,'falsch');
reset role;
do $$ begin
  begin execute pg_read_file(current_setting('t.datei')); exception when others then
    if sqlerrm not like 'Noch niemand%' then raise; end if; raise notice 'ok  Einschalten ohne geprüfte Anmeldung verweigert'; return; end;
  raise exception 'FEHLER: Einschalten hätte scheitern müssen';
end $$;
insert into trip_members select key_hash, 'anna@example.test' from trips where key_hash = encode(sha256('geheim'),'hex');
update trips set require_login = true;

\echo '--- Schalter an'
set role anon;
select t('Link allein genügt nicht','login required',null);
select t('Schreiben mit Link allein','login required',null,'geheim','[{"id":"b","data":{},"updated_at":9}]');
select t('falscher Schlüssel verrät nichts','unknown trip',null,'falsch');
set role authenticated;
select t('Mitglied mit Code','ok',c(1));
select t('Mitglied schreibt','ok',c(1),'geheim','[{"id":"a","data":{"x":2},"updated_at":6}]');
select t('Mitglied ohne Link','unknown trip',c(1),'falsch');
select t('Mitglied in fremder Reise','not a member',c(1),'andere');
select t('Passwort-Sitzung','login required',c(1,'password'));
select t('Token ohne amr','login required','{"sub":"00000000-0000-0000-0000-000000000001"}');
select t('Fremder, Token nennt Mitgliedsadresse','not a member',c(2));
select t('unbestätigte Adresse','not a member',c(3));
select t('gelöschtes Konto','not a member',c(9));
reset role;
do $$ begin
  if (select count(*) from docs) <> 1 or (select data->>'x' from docs) <> '2' then raise exception 'FEHLER: Daten falsch'; end if;
  if nur_mitreisende('{"user":{"email":"ANNA@example.test"}}') <> '{}' then raise exception 'FEHLER: Hook sperrt Mitglied'; end if;
  if nur_mitreisende('{"user":{"email":"x@example.test"}}')->'error' is null then raise exception 'FEHLER: Hook lässt Fremde zu'; end if;
  if nur_mitreisende('{"user":{"email":""}}')->'error' is null or nur_mitreisende('{}')->'error' is null then raise exception 'FEHLER: Hook ohne Adresse'; end if;
  if has_function_privilege('anon','nur_mitreisende(jsonb)','execute') or has_function_privilege('authenticated','nur_mitreisende(jsonb)','execute')
    or not has_function_privilege('supabase_auth_admin','nur_mitreisende(jsonb)','execute') then raise exception 'FEHLER: Hook-Rechte'; end if;
  if has_table_privilege('authenticated','trip_members','select') or has_table_privilege('anon','trip_members','insert') then raise exception 'FEHLER: Liste lesbar'; end if;
  raise notice 'ok  Hook, Rechte, Daten';
end $$;
delete from trip_members where email = 'anna@example.test';
set role authenticated;
select t('entfernte Person sofort draussen','not a member',c(1));
reset role;
