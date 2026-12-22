export const TAGS = [
  { id: 'indoor', label: 'Indoor', icon: '🏠' },
  { id: 'outdoor', label: 'Outdoor', icon: '❄️' },
  { id: 'essen', label: 'Essen', icon: '🍽️' },
  { id: 'kultur', label: 'Kultur', icon: '🎭' },
  { id: 'budget', label: 'Budget', icon: '💰' },
];
export const CATS: Record<string, { label: string; icon: string }> = {
  aktivitaet: { label: 'Aktivität', icon: '⛸️' },
  essen: { label: 'Essen', icon: '🍽️' },
  kultur: { label: 'Kultur', icon: '🎭' },
  sport: { label: 'Sport', icon: '🏒' },
  familie: { label: 'Familie/Fest', icon: '🎄' },
  fahrt: { label: 'Fahrt', icon: '🚗' },
  anderes: { label: 'Anderes', icon: '📌' },
};
export const KINDS: Record<string, { label: string; icon: string }> = {
  unterkunft: { label: 'Unterkunft', icon: '🛏️' },
  flug: { label: 'Flug', icon: '✈️' },
  mietwagen: { label: 'Mietwagen', icon: '🚙' },
  zug: { label: 'Zug/Bus', icon: '🚆' },
  ticket: { label: 'Ticket', icon: '🎟️' },
  sonstiges: { label: 'Sonstiges', icon: '🧾' },
};
export const iconFor = (cat: string) => (CATS[cat] ?? KINDS[cat] ?? CATS.anderes).icon;
export const PACK_CATS = ['Kleidung', 'Schuhe & Zubehör', 'Dokumente & Geld', 'Technik', 'Gesundheit', 'Auto & Unterwegs', 'Sonstiges'];
