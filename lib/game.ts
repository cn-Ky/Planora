export const H = 3600_000;
export const EVENT_EVERY = 8 * H;
export type Res = { energy: number; mineral: number; food: number; science: number };
export const RES: Record<keyof Res, string> = { energy: "Enerji", mineral: "Maden", food: "Besin", science: "Bilim" };

export const BUILDINGS = {
  solar: { name: "Güneş santrali", info: "Enerji üretir", color: "#f2b134", mineral: 60, energy: 0, min: 5 },
  mine: { name: "Maden ocağı", info: "Maden çıkarır", color: "#b08968", mineral: 40, energy: 30, min: 8 },
  farm: { name: "Sera", info: "Besin yetiştirir", color: "#6fcf97", mineral: 50, energy: 20, min: 8 },
  lab: { name: "Laboratuvar", info: "Bilim üretir", color: "#56ccf2", mineral: 100, energy: 80, min: 20 },
  habitat: { name: "Yaşam kubbesi", info: "Nüfus kapasitesi +50", color: "#e0e6f0", mineral: 90, energy: 40, min: 15 },
  turret: { name: "Savunma kulesi", info: "Akıncılara karşı korur", color: "#eb5757", mineral: 150, energy: 100, min: 30 },
  shield: { name: "Kalkan jeneratörü", info: "Meteor ve güneş fırtınasını zayıflatır", color: "#bb6bd9", mineral: 180, energy: 160, min: 45 },
} as const;
export type Kind = keyof typeof BUILDINGS;

export const RACES = {
  terran: { name: "Terralılar", info: "Besin +%25", bonus: { food: 1.25 } },
  lith: { name: "Lithoidler", info: "Maden +%25", bonus: { mineral: 1.25 } },
  synth: { name: "Sentetikler", info: "Bilim +%25", bonus: { science: 1.25 } },
} as const;
export type Race = keyof typeof RACES;

export const TRAITS = {
  industry: { name: "Sanayi zekâsı", info: "Seviye başına üretim +%10" },
  biology: { name: "Üreme biyolojisi", info: "Seviye başına nüfus artışı +%20" },
  adapt: { name: "Uyum yeteneği", info: "Seviye başına afet hasarı -%8" },
} as const;
export type Trait = keyof typeof TRAITS;

export const EVENTS = {
  meteor: "Meteor yağmuru", storm: "Güneş fırtınası", quake: "Deprem", raid: "Akıncı saldırısı",
} as const;

export type Building = { kind: Kind; level: number; doneAt: number | null };
export type State = {
  name: string; race: Race; born: number; at: number; res: Res; pop: number;
  slots: (Building | null)[]; traits: Record<Trait, number>;
  research: { trait: Trait; doneAt: number } | null; log: { t: number; text: string }[];
};

export const newState = (name: string, race: Race): State => {
  const now = Date.now();
  return { name, race, born: now, at: now, pop: 20, slots: Array(24).fill(null),
    res: { energy: 200, mineral: 300, food: 200, science: 0 },
    traits: { industry: 0, biology: 0, adapt: 0 }, research: null, log: [] };
};

export const level = (s: State, k: Kind) =>
  s.slots.reduce((n, b) => n + (b?.kind === k ? (b.doneAt ? b.level - 1 : b.level) : 0), 0);
export const capacity = (s: State) => 50 + level(s, "habitat") * 50;

export function rates(s: State): Res {
  const m = 1 + s.traits.industry * 0.1;
  const b: Partial<Res> = RACES[s.race].bonus;
  const f = (k: keyof Res, v: number) => v * m * (b[k] ?? 1);
  return { energy: f("energy", 10 + level(s, "solar") * 40), mineral: f("mineral", 8 + level(s, "mine") * 30),
    food: f("food", 10 + level(s, "farm") * 30) - s.pop * 0.2, science: f("science", level(s, "lab") * 8) };
}

export function cost(kind: Kind, lv: number) {
  const d = BUILDINGS[kind], x = Math.pow(1.8, lv - 1);
  return { mineral: Math.round(d.mineral * x), energy: Math.round(d.energy * x), ms: d.min * 60_000 * Math.pow(2, lv - 1) };
}
export const researchCost = (lv: number) => ({ science: 40 * 2 ** lv, ms: (lv + 1) * 2 * H });

export function eventAt(s: State, i: number) {
  let x = (Math.floor(s.born / 1000) + i * 7919) % 2147483647;
  x = (x * 48271) % 2147483647;
  const kinds = Object.keys(EVENTS) as (keyof typeof EVENTS)[];
  return { kind: kinds[x % 4], power: Math.min(0.5, 0.1 + i * 0.01 + (x % 10) / 100), t: s.born + i * EVENT_EVERY };
}
export const nextEvent = (s: State, t: number) => eventAt(s, Math.floor((t - s.born) / EVENT_EVERY) + 1);

export function defense(s: State, kind: keyof typeof EVENTS) {
  const guard = kind === "raid" ? level(s, "turret") * 0.2 : kind === "quake" ? 0 : level(s, "shield") * 0.2;
  return Math.min(0.9, guard + s.traits.adapt * 0.08);
}

function produce(s: State, ms: number) {
  const r = rates(s), h = ms / H;
  (Object.keys(r) as (keyof Res)[]).forEach((k) => (s.res[k] = Math.max(0, s.res[k] + r[k] * h)));
  if (s.res.food > 0) s.pop = Math.min(capacity(s), s.pop + 2 * (1 + s.traits.biology * 0.2) * h);
  else s.pop = Math.max(5, s.pop - 3 * h);
}

/** Geçen süreyi olay sırasına göre işler. Çevrimdışı en fazla 3 gün hesaplanır. */
export function advance(prev: State, now: number): State {
  const s: State = structuredClone(prev);
  if (now - s.at > 72 * H) s.at = now - 72 * H;
  while (s.at < now) {
    const ev = nextEvent(s, s.at);
    const ends = s.slots.flatMap((b) => (b?.doneAt ? [b.doneAt] : []));
    if (s.research) ends.push(s.research.doneAt);
    const t = Math.max(s.at, Math.min(now, ev.t, ...ends));
    produce(s, t - s.at);
    s.at = t;
    s.slots.forEach((b) => { if (b?.doneAt && b.doneAt <= t) b.doneAt = null; });
    if (s.research && s.research.doneAt <= t) { s.traits[s.research.trait]++; s.research = null; }
    if (t === ev.t) {
      const hit = ev.power * (1 - defense(s, ev.kind));
      (["energy", "mineral", "food"] as const).forEach((k) => (s.res[k] *= 1 - hit));
      s.pop = Math.max(5, s.pop * (1 - hit / 2));
      let extra = "";
      const i = s.slots.findIndex((b) => b && !b.doneAt);
      if (hit > 0.25 && i >= 0) {
        const b = s.slots[i]!;
        extra = `, ${BUILDINGS[b.kind].name} hasar gördü`;
        if (b.level > 1) b.level--; else s.slots[i] = null;
      }
      s.log = [{ t, text: `${EVENTS[ev.kind]}: kayıp %${Math.round(hit * 100)}${extra}` }, ...s.log].slice(0, 20);
    }
  }
  return s;
}
