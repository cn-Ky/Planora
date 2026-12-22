"use client";
import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import * as G from "@/lib/game";
import { load, saveCloud, saveLocal } from "@/lib/save";

const Scene = dynamic(() => import("@/components/Scene"), { ssr: false });
const btn = "shrink-0 rounded-xl border border-white/15 bg-slate-900/80 px-3 py-2 text-left text-sm active:scale-95 transition disabled:opacity-40";
const TOOLS = ["move", "water", "sand", "soil", "rock", "forest", "city", "up", "down"] as const;
type Tool = (typeof TOOLS)[number];
const label = (t: Tool) => t === "move" ? "Döndür" : t === "up" ? "Yükselt" : t === "down" ? "Alçalt" : G.SURFACES.find((x) => x.id === t)!.name;
const mins = (ms: number) => `${Math.max(1, Math.ceil(ms / 60000))} dk`;

export default function Page() {
  const [s, setS] = useState<G.State | null>(null);
  const [ready, setReady] = useState(false);
  const [name, setName] = useState("");
  const [tool, setTool] = useState<Tool>("move");
  const [zoom, setZoom] = useState(0);
  const [brush, setBrush] = useState(0.12);
  const [panel, setPanel] = useState<"lab" | "tech" | null>(null);
  const pinch = useRef(0);
  const latest = useRef(s);
  latest.current = s;

  useEffect(() => {
    load().then((x) => { if (x) setS(G.advance(x, Date.now())); setReady(true); });
    const tick = setInterval(() => setS((p) => p && G.advance(p, Date.now())), 1000);
    const cloud = () => { if (latest.current) saveCloud(latest.current).catch(() => {}); };
    const sync = setInterval(cloud, 30_000);
    document.addEventListener("visibilitychange", cloud);
    return () => { clearInterval(tick); clearInterval(sync); document.removeEventListener("visibilitychange", cloud); };
  }, []);
  useEffect(() => { if (s) saveLocal(s); }, [s]);

  if (!ready) return <p className="p-8">Gezegen yükleniyor…</p>;
  if (!s) return (
    <main className="mx-auto flex h-full max-w-md flex-col justify-center gap-3 p-6">
      <h1 className="text-4xl font-bold">PLANORA</h1>
      <p>Çorak bir gezegenin var. Denizlerini, topraklarını ve uygarlığını sen yaratacaksın.</p>
      <input className={btn} value={name} maxLength={24} onChange={(e) => setName(e.target.value)} placeholder="Gezegeninin adı" />
      <button className={btn} disabled={!name.trim()} onClick={() => setS(G.newState(name.trim()))}>Gezegeni yarat</button>
    </main>
  );

  const change = (fn: (d: G.State) => void) => setS((p) => { if (!p) return p; const d = { ...p, stock: { ...p.stock }, el: { ...p.el } }; fn(d); return d; });

  const paint = (cells: number[]) => change((d) => {
    const mat = d.mat.split(""), high = d.high.split("");
    for (const i of cells) {
      if (tool === "up") {
        if (d.stock.rock >= 1 && high[i] < "9" && mat[i] !== "1") { high[i] = String(+high[i] + 1); d.stock.rock--; }
      } else if (tool === "down") {
        if (high[i] > "0") high[i] = String(+high[i] - 1);
      } else if (tool !== "move") {
        const code = String(G.SURFACES.findIndex((x) => x.id === tool));
        // orman yalnızca toprağa ekilir
        if (mat[i] !== code && d.stock[tool] >= 1 && (tool !== "forest" || mat[i] === "3")) { mat[i] = code; d.stock[tool]--; }
      }
    }
    d.mat = mat.join(""); d.high = high.join("");
  });

  const rate = G.rates(s);
  const touchGap = (t: React.TouchList) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
  const zoomBy = (v: number) => setZoom((z) => Math.min(1, Math.max(0, z + v)));

  return (
    <main className="relative h-[100dvh] w-full">
      <div className="h-full" onWheel={(e) => zoomBy(-e.deltaY / 1500)}
        onTouchStart={(e) => { if (e.touches.length === 2) pinch.current = touchGap(e.touches); }}
        onTouchMove={(e) => { if (e.touches.length !== 2) return; const g = touchGap(e.touches); zoomBy((g - pinch.current) / 400); pinch.current = g; }}>
        <Scene mat={s.mat} high={s.high} zoom={zoom} paint={tool !== "move"} onPaint={paint} brush={brush} />
      </div>
      <header className="absolute inset-x-0 top-0 p-3 pt-[max(.75rem,env(safe-area-inset-top))] text-center text-xs">
        <b className="text-base">{s.name}</b>
        <div className="mx-auto mt-1 grid max-w-xl grid-cols-6 gap-1">
          {(Object.keys(G.ELEMENTS) as G.El[]).map((k) => <div key={k} className="rounded-lg bg-black/40 p-1" title={G.ELEMENTS[k]}>{k}<br />{Math.floor(s.el[k])}</div>)}
          <div className="rounded-lg bg-black/40 p-1">Bilim<br />{Math.floor(s.science)}</div>
        </div>
      </header>
      <footer className="absolute inset-x-0 bottom-0 mx-auto max-w-2xl space-y-2 p-2 pb-[max(.5rem,env(safe-area-inset-bottom))]">
        {panel && (
          <section className="max-h-[40dvh] overflow-y-auto rounded-2xl bg-slate-950/95 p-3">
            {panel === "lab" && <>
              <p className="mb-2 text-sm">{s.job ? `Üretiliyor: ${label(s.job.mat)}, ${mins(s.job.doneAt - s.at)}` : "Elementlerden madde üret (200 birim)"}</p>
              <div className="grid grid-cols-2 gap-2">
                {(Object.keys(G.RECIPES) as G.Mat[]).map((m) => {
                  const r = G.RECIPES[m], use = Object.entries(r.use) as [G.El, number][];
                  const locked = !!r.tech && !s.tech.includes(r.tech);
                  return (
                    <button key={m} className={btn} disabled={locked || !!s.job || use.some(([k, v]) => s.el[k] < v)}
                      onClick={() => change((d) => { use.forEach(([k, v]) => (d.el[k] -= v)); d.job = { mat: m, doneAt: Date.now() + r.min * 60_000 }; })}>
                      <b>{label(m)}</b><br />{locked ? "Teknoloji gerekli" : `${use.map(([k, v]) => `${v} ${k}`).join(", ")}, ${r.min} dk`}
                    </button>
                  );
                })}
              </div>
            </>}
            {panel === "tech" && <div className="grid gap-2">
              {s.research && <p className="text-sm">Araştırma sürüyor: {mins(s.research.doneAt - s.at)}</p>}
              {G.TECHS.map((t) => {
                const done = s.tech.includes(t.id), locked = !!t.need && !s.tech.includes(t.need);
                return (
                  <button key={t.id} className={btn} disabled={done || locked || !!s.research || s.science < t.cost}
                    onClick={() => change((d) => { d.science -= t.cost; d.research = { id: t.id, doneAt: Date.now() + t.hours * G.H }; })}>
                    <b>{t.name}{done ? " (tamamlandı)" : ""}</b><br />{t.info}. {t.cost} bilim, {t.hours} saat
                  </button>
                );
              })}
              {s.log.map((l) => <p key={l} className="text-xs opacity-70">{l}</p>)}
            </div>}
          </section>
        )}
        <label className="flex items-center gap-2 text-xs">Uzaklaş
          <input className="flex-1" type="range" min={0} max={1} step={0.01} value={zoom} onChange={(e) => setZoom(+e.target.value)} />Yakınlaş</label>
        {tool !== "move" && <label className="flex items-center gap-2 text-xs">Fırça
          <input className="flex-1" type="range" min={0.05} max={0.35} step={0.01} value={brush} onChange={(e) => setBrush(+e.target.value)} />
          <span>Saatlik bilim {Math.round(rate.science)}</span></label>}
        <div className="flex gap-2 overflow-x-auto">
          <button className={btn} onClick={() => setPanel(panel === "lab" ? null : "lab")}>Laboratuvar</button>
          <button className={btn} onClick={() => setPanel(panel === "tech" ? null : "tech")}>Teknoloji</button>
          {TOOLS.map((t) => (
            <button key={t} className={`${btn} ${tool === t ? "!bg-amber-400 !text-black" : ""}`} onClick={() => { setTool(t); setPanel(null); }}>
              {label(t)}{t in s.stock ? ` ${s.stock[t as G.Mat]}` : ""}
            </button>
          ))}
        </div>
      </footer>
    </main>
  );
}
