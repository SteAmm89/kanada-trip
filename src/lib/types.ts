export type Place = { name?: string; address?: string; lat?: number; lng?: number; approx?: boolean };
type Base = { deleted?: boolean };

export type Cfg = Base & { type: 'cfg'; title: string; tz: string };
export type Stage = Base & { type: 'stage'; name: string; from: string; to: string; lat: number; lng: number };
export type Ev = Base & {
  type: 'event'; title: string; date: string; start?: string; end?: string; doors?: string;
  cat: string; place?: Place; note?: string; ideaId?: string; url?: string;
};
export type Booking = Base & {
  type: 'booking'; kind: string; title: string; place?: Place;
  inDate?: string; inTime?: string; outDate?: string; outTime?: string;
  ref?: string; phone?: string; url?: string; note?: string;
};
export type Idea = Base & {
  type: 'idea'; title: string; desc?: string; stage: string; tags: string[]; place?: Place; url?: string; src?: 'ki' | 'eigen';
};
export type Member = Base & { type: 'member'; name: string };
export type Vote = Base & { type: 'vote'; target: string; member: string; v: number };
export type Expense = Base & {
  type: 'expense'; title: string; cents: number; payer: string; parts: string[]; date: string; settle?: boolean;
};
export type Pack = Base & { type: 'pack'; title: string; cat: string };
export type PackCheck = Base & { type: 'packcheck'; member: string; done: Record<string, boolean> };
export type Note = Base & { type: 'note'; text: string };

export type Data = Cfg | Stage | Ev | Booking | Idea | Member | Vote | Expense | Pack | PackCheck | Note;
export type OfType<T extends Data['type']> = Extract<Data, { type: T }>;
export type WithId<T> = T & { id: string };
/** u = lokaler Änderungsstempel, s = zuletzt vom Server bestätigter Stempel. u > s heisst «noch nicht synchronisiert». */
export type Rec = { data: Data; u: number; s: number };
export type Docs = Record<string, Rec>;
export type Remote = { id: string; data: Data; updated_at: number };
