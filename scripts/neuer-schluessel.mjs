// Wechselt den Reiseschlüssel: Alle Daten bleiben, der alte Link wird ungültig.
// Aufruf: npm run schluessel -- "ALTER_SCHLÜSSEL". Ausgabe nur im Terminal, das SQL enthält nur Hashes.
import { createHash, randomBytes } from 'node:crypto';

const sha = (s) => createHash('sha256').update(s).digest('hex');
const old = process.argv[2]?.replace(/^.*#k=/, '');
if (!old) { console.error('Bitte den bisherigen Schlüssel oder Link angeben.'); process.exit(1); }
const key = randomBytes(32).toString('base64url');
console.error(`Neuer Link (geheim, nicht committen): https://steamm89.github.io/kanada-trip/#k=${key}\n\nSQL für Supabase:`);
console.log(`begin;
insert into public.trips(key_hash, require_device) select '${sha(key)}', require_device from public.trips where key_hash = '${sha(old)}';
update public.docs set key_hash = '${sha(key)}' where key_hash = '${sha(old)}';
update public.trip_devices set key_hash = '${sha(key)}' where key_hash = '${sha(old)}';
delete from public.trips where key_hash = '${sha(old)}';
commit;`);
