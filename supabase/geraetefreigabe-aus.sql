-- Notausgang, falls alle Geräte verloren sind: Der Link allein genügt wieder, alle Freigaben verfallen.
-- Danach in der App unter Mehr → Geräte neu einschalten.
begin;
update public.trips set require_device = false;
delete from public.trip_devices;
commit;
