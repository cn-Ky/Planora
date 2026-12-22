export const H = 3600_000;
export const METEOR_EVERY = 12 * H;

export const ELEMENTS = { H: "Hidrojen", O: "Oksijen", Si: "Silisyum", C: "Karbon", Fe: "Demir" } as const;
export type El = keyof typeof ELEMENTS;

// Dizideki sıra, kayıttaki yüzey kodudur
export const SURFACES = [
  { id: "bare", name: "Çorak", color: "#6f665f" },
  { id: "water", name: "Su", color: "#1f6f9f" },
  { id: "sand", name: "Kum", color: "#d8bf82" },
  { id: "soil", name: "Toprak", color: "#7a5236" },
  { id: "rock", name: "Kaya", color: "#9a9ca3" },
  { id: "forest", name: "Orman", color: "#3f7d44" },
  { id: "city", name: "Şehir", color: "#c9ced8" },
] as const;
export type Mat = "water" | "sand" | "soil" | "rock" | "forest" | "city";

export const RECIPES: Record<Mat, { use: Partial<Record<El, number>>; min: number; tech?: string }> = {
  water: { use: { H: 40, O: 20 }, min: 5 },
  sand: { use: { Si: 20, O: 40 }, min: 5 },
  rock: { use: { Si: 30, O: 30, Fe: 10 }, min: 10 },
  soil: { use: { Si: 20, C: 30, O: 20 }, min: 20, tech: "chem" },
  forest: { use: { C: 60, H: 40, O: 40 }, min: 45, tech: "life" },
  city: { use: { Fe: 80, Si: 60, C: 30 }, min: 90, tech: "city" },
};
export const BATCH = 200;

export const TECHS = [
  { id: "drill", name: "Derin sondaj", info: "Element çıkarımı 2 katına çıkar", cost: 100, hours: 1, need: "" },
  { id: "chem", name: "Kimya", info: "Toprak üretimi açılır", cost: 150, hours: 2, need: "" },
  { id: "life", name: "Biyoloji", info: "Orman üretimi açılır (toprağa ekilir)", cost: 400, hours: 6, need: "chem" },
  { id: "metal", name: "Metalurji", info: "Bilim kazancı 2 katına çıkar", cost: 500, hours: 8, need: "drill" },
  { id: "city", name: "Şehircilik", info: "Şehir üretimi açılır", cost: 900, hours: 12, need: "life" },
  { id: "shield", name: "Gezegen kalkanı", info: "Meteorları engeller", cost: 1500, hours: 24, need: "metal" },
];

export const N = 40; // küp-küre çözünürlüğü
export const CELLS = 6 * (N + 1) * (N + 1);

export type State = {
  name: string; born: number; at: number; el: Record<El, number>; science: number;
  stock: Record<Mat, number>; mat: string; high: string; tech: string[];
  research: { id: string; doneAt: number } | null; job: { mat: Mat; doneAt: number } | null; log: string[];
};

export const newState = (name: string): State => ({
  name, born: Date.now(), at: Date.now(), science: 0,
  el: { H: 200, O: 250, Si: 150, C: 100, Fe: 60 },
  stock: { water: 1500, sand: 500, rock: 300, soil: 0, forest: 0, city: 0 },
  mat: "0".repeat(CELLS), high: "4".repeat(CELLS), tech: [], research: null, job: null, log: [],
});

export function rates(s: State) {
  const count = (c: string) => s.mat.split(c).length - 1;
  const x = s.tech.includes("drill") ? 2 : 1;
  return {
    el: { H: 60 * x, O: 80 * x, Si: 50 * x, C: 30 * x, Fe: 20 * x },
    science: (20 + count("1") / 200 + count("5") / 50 + count("6") / 10) * (s.tech.includes("metal") ? 2 : 1),
  };
}

export function advance(prev: State, now: number): State {
  const s = structuredClone(prev);
  const h = Math.min(now - s.at, 72 * H) / H, r = rates(s);
  (Object.keys(r.el) as El[]).forEach((k) => (s.el[k] += r.el[k] * h));
  s.science += r.science * h;
  if (s.job && s.job.doneAt <= now) { s.stock[s.job.mat] += BATCH; s.job = null; }
  if (s.research && s.research.doneAt <= now) { s.tech.push(s.research.id); s.research = null; }
  const last = Math.floor((s.at - s.born) / METEOR_EVERY), cur = Math.floor((now - s.born) / METEOR_EVERY);
  for (let i = Math.max(last + 1, cur - 5); i <= cur; i++) {
    if (s.tech.includes("shield")) break;
    const c = (Math.floor(s.born / 1000) + i * 7919) % CELLS;
    const side = N + 1, face = Math.floor(c / (side * side));
    const mat = s.mat.split(""), high = s.high.split("");
    for (let k = face * side * side; k < (face + 1) * side * side; k++) {
      const d = Math.hypot((k % side) - (c % side), Math.floor(k / side) % side - Math.floor(c / side) % side);
      if (d < 4) { mat[k] = "0"; high[k] = d < 2.5 ? "1" : "5"; }
    }
    s.mat = mat.join(""); s.high = high.join("");
    s.log.unshift(`${new Date(s.born + i * METEOR_EVERY).toLocaleString("tr-TR")}: meteor krater açtı`);
  }
  s.log = s.log.slice(0, 15);
  s.at = now;
  return s;
}
