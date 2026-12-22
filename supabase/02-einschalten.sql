-- Schritt 2: Anmeldung verlangen. Bricht ab, solange niemand freigegeben ist oder sich noch niemand
-- erfolgreich angemeldet hat, damit ihr euch nicht aussperrt.
do $$
begin
  if exists (select 1 from public.trips t where not exists (
    select 1 from public.trip_members m join auth.users u on lower(u.email) = m.email
    where m.key_hash = t.key_hash and u.last_sign_in_at is not null))
  then raise exception 'Noch niemand aus der Liste hat sich erfolgreich angemeldet. Zuerst in der App unter Mehr → Reise & Darstellung → Anmeldung testen.'; end if;
  update public.trips set require_login = true;
end $$;
