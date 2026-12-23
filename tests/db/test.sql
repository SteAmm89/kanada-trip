\set ON_ERROR_STOP on
create function public.g(x text) returns text language sql as $$ select rpad(x, 43, '0') $$;
create function public.err(name text, want text, q text) returns void language plpgsql as $$
declare got text := 'ok';
begin
  begin execute q; exception when others then got := sqlerrm; end;
  if got is distinct from want then raise exception 'FEHLER %: % statt %', name, got, want; end if;
  raise notice 'ok  %', name;
end $$;
create function public.eq(name text, got text, want text) returns void language plpgsql as $$
begin if got is distinct from want then raise exception 'FEHLER %: % statt %', name, got, want; end if; raise notice 'ok  %', name; end $$;
create function public.geraet(nm text) returns uuid language sql security definer as $$ select id from public.trip_devices where name = nm $$;

set role anon;
\echo '--- ausgeschaltet: alles wie bisher'
select err('alte App liest und schreibt','ok',$$select trip_sync(k => 'geheim', changes => '[{"id":"a","data":{"x":1},"updated_at":5}]')$$);
select err('neue App mit Gerät','ok',$$select trip_sync(k => 'geheim', changes => '[]', d => g('stefan'))$$);
select err('falscher Schlüssel','unknown trip',$$select trip_sync('falsch')$$);
select eq('Zustand aus', trip_device('geheim', g('stefan'))::text, '{"me": "new", "on": false}');
select eq('Anfrage im Aus-Zustand legt nichts an', trip_device('geheim', g('x'),'join','X')->>'me', 'new');
select err('Einschalten ohne Name','name missing',$$select trip_device('geheim', g('stefan'),'enable','  ')$$);
select err('ungültiges Gerät','bad device',$$select trip_device('geheim','kurz','enable','X')$$);
select err('fremder Schlüssel schaltet nicht ein','unknown trip',$$select trip_device('falsch', g('stefan'),'enable','X')$$);
select eq('Einschalten', trip_device('geheim', g('stefan'),'enable','Stefan')->>'me', 'ok');

\echo '--- eingeschaltet'
select err('zweites Einschalten','already on',$$select trip_device('geheim', g('boese'),'enable','Böse')$$);
select err('Link allein (alte App)','device required',$$select trip_sync(k => 'geheim', changes => '[{"id":"b","data":{},"updated_at":9}]')$$);
select err('Link mit fremdem Gerät','device required',$$select trip_sync('geheim','[]', g('boese'))$$);
select err('leeres Gerät','device required',$$select trip_sync('geheim','[]','')$$);
select err('erstes Gerät schreibt','ok',$$select trip_sync('geheim','[{"id":"a","data":{"x":2},"updated_at":6}]', g('stefan'))$$);
select err('andere Reise unberührt','ok',$$select trip_sync('andere')$$);
select eq('unbekanntes Gerät sieht keine Liste', trip_device('geheim', g('beat'))::text, '{"me": "new", "on": true}');
select eq('Beat fragt an', trip_device('geheim', g('beat'),'join',' Beat ')->>'me', 'pending');
select eq('wartendes Gerät sieht nur die eigene Nummer', (select string_agg(key, ',' order by key) from jsonb_object_keys(trip_device('geheim', g('beat'))) key), 'code,me,on');
select err('wartendes Gerät liest nicht','device required',$$select trip_sync('geheim','[]', g('beat'))$$);
select err('wartendes Gerät gibt sich nicht selbst frei','device required',$$select trip_device('geheim', g('beat'),'approve',null,geraet('Beat'))$$);
select err('Unbekannte geben nicht frei','device required',$$select trip_device('geheim', g('boese'),'approve',null,geraet('Beat'))$$);
select eq('beide sehen dieselbe Nummer', (select x->>'code' from jsonb_array_elements(trip_device('geheim', g('stefan'))->'list') x where x->>'name'='Beat'), trip_device('geheim', g('beat'))->>'code');
select eq('nochmals anfragen ändert nichts', trip_device('geheim', g('beat'),'join','Anders')->>'code', trip_device('geheim', g('beat'))->>'code');
select eq('Liste verrät keine Geheimnisse', (trip_device('geheim', g('stefan'))::text ~ 'secret|hash')::text, 'false');
select err('Freigeben','ok',$$select trip_device('geheim', g('stefan'),'approve',null,geraet('Beat'))$$);
select err('Beat liest','ok',$$select trip_sync('geheim','[]', g('beat'))$$);
select err('eigenes Gerät nicht sperrbar','own device',$$select trip_device('geheim', g('stefan'),'block',null,geraet('Stefan'))$$);
select err('Sperren','ok',$$select trip_device('geheim', g('stefan'),'block',null,geraet('Beat'))$$);
select err('gesperrt sofort draussen','device required',$$select trip_sync('geheim','[]', g('beat'))$$);
select eq('gesperrt bleibt gesperrt', trip_device('geheim', g('beat'),'join','Beat')->>'me', 'blocked');
select eq('gesperrt kann sich nicht austragen und neu anfragen', (select trip_device('geheim', g('beat'),'leave')->>'on') || (trip_device('geheim', g('beat'))->>'me'), 'trueblocked');
select err('Tabellen für die App unlesbar','permission denied for table trip_devices','select * from public.trip_devices');
select err('20 Anfragen','ok',$$select trip_device('geheim', g('n'||i||'x'),'join','N'||i) from generate_series(1,20) i$$);
select err('weitere Anfrage abgewiesen','too many devices',$$select trip_device('geheim', g('n21x'),'join','N21')$$);
reset role;
select eq('Nummern sind eindeutig', count(distinct code)::text, '20') from trip_devices where status = 'pending';
update trip_devices set last_seen = now() - interval '2 days' where status = 'pending';
set role anon;
select eq('alte Anfragen verfallen', trip_device('geheim', g('n21x'),'join','N21')->>'me', 'pending');
select eq('Austragen', trip_device('geheim', g('n21x'),'leave')->>'me', 'new');
reset role;
select eq('Daten korrekt', string_agg(id||(data->>'x'), ','), 'a2') from docs;
select eq('Geräte', string_agg(name||status, ',' order by name), 'Beatblocked,Stefanok') from trip_devices;
