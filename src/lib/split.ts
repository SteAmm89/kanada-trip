import type { Expense } from './types';

/** Saldo pro Person in Rappen/Cents: positiv = bekommt Geld. Restcents gehen reihum, die Summe bleibt exakt 0. */
export function balances(expenses: Expense[]): Record<string, number> {
  const b: Record<string, number> = {};
  for (const e of expenses) {
    const parts = [...new Set(e.parts)].sort();
    if (!parts.length || !Number.isSafeInteger(e.cents)) continue;
    b[e.payer] = (b[e.payer] ?? 0) + e.cents;
    const base = Math.floor(e.cents / parts.length);
    const rest = e.cents - base * parts.length;
    parts.forEach((p, i) => { b[p] = (b[p] ?? 0) - base - (i < rest ? 1 : 0); });
  }
  return b;
}
export type Transfer = { from: string; to: string; cents: number };
export function settle(b: Record<string, number>): Transfer[] {
  const sort = (sign: number) => Object.entries(b).filter(([, v]) => v * sign > 0)
    .map(([id, v]) => ({ id, v: Math.abs(v) })).sort((x, y) => y.v - x.v || x.id.localeCompare(y.id));
  const debt = sort(-1), credit = sort(1);
  const out: Transfer[] = [];
  for (let i = 0, j = 0; i < debt.length && j < credit.length;) {
    const cents = Math.min(debt[i].v, credit[j].v);
    out.push({ from: debt[i].id, to: credit[j].id, cents });
    debt[i].v -= cents; credit[j].v -= cents;
    if (!debt[i].v) i++;
    if (!credit[j].v) j++;
  }
  return out;
}
/** Akzeptiert 1234.5, 1'234.50, 12,50 und 1,234.50. */
export function parseAmount(text: string): number | undefined {
  let t = text.replace(/[\s'’$]/g, '');
  if (t.includes(',') && t.includes('.')) t = t.replaceAll(t.lastIndexOf(',') < t.lastIndexOf('.') ? ',' : '.', '');
  t = t.replace(',', '.');
  if (!/^\d+(\.\d{1,2})?$|^\.\d{1,2}$/.test(t)) return undefined;
  const c = Math.round(Number(t) * 100);
  return c > 0 && c < 1e9 ? c : undefined;
}
const nf = new Intl.NumberFormat('de-CH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const money = (cents: number) => nf.format(cents / 100);
