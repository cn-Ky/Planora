"use client";
import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import * as G from "@/lib/game";
import { load, saveCloud, saveLocal } from "@/lib/save";

const Scene = dynamic(() => import("@/components/Scene"), { ssr: false });
const btn = "rounded-xl border border-white/15 bg-white/10 p-3 text-left active:scale-95 transition disabled:opacity-40";
const left = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 3600)} sa ${Math.floor((s % 3600) / 60)} dk ${s % 60} sn`;
};

export default function Page() {
  const [s, setS] = useState<G.State | null>(null);
  const [ready, setReady] = useState(false);
  const [name, setName] = useState("");
  const [sel, setSel] = useState<number | null>(null);
  const [panel, setPanel] = useState<"race" | "log" | null>(null);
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
      <p>Irkını seç, gezegenini kur ve hayatta tut.</p>
      <input className={btn} value={name} maxLength={24} onChange={(e) => setName(e.target.value)} placeholder="Irkının adı" />
      {(Object.keys(G.RACES) as G.Race[]).map((r) => (
        <button key={r} className={btn} disabled={!name.trim()} onClick={() => setS(G.newState(name.trim(), r))}>
          <b>{G.RACES[r].name}</b><br />{G.RACES[r].info}
        </button>
      ))}
    </main>
  );

  const change = (fn: (d: G.State) => void) => setS((p) => { if (!p) return p; const d = structuredClone(G.advance(p, Date.now())); fn(d); return d; });
  const build = (i: number, kind: G.Kind) => change((d) => {
    const cur = d.slots[i], lv = (cur?.level ?? 0) + 1, c = G.cost(kind, lv);
    if (cur?.doneAt || d.res.mineral < c.mineral || d.res.energy < c.energy) return;
    if (d.slots.filter((b) => b?.doneAt).length >= 2) return;
    d.res.mineral -= c.mineral; d.res.energy -= c.energy;
    d.slots[i] = { kind, level: lv, doneAt: d.at + c.ms };
  });
  const ev = G.nextEvent(s, s.at), rate = G.rates(s), busy = s.slots.filter((b) => b?.doneAt).length;
  const b = sel === null ? null : s.slots[sel];
  const option = (k: G.Kind) => {
    const c = G.cost(k, (b?.level ?? 0) + 1);
    return (
      <button key={k} className={btn} disabled={busy >= 2 || s.res.mineral < c.mineral || s.res.energy < c.energy} onClick={() => build(sel!, k)}>
        <b>{b ? "Yükselt" : G.BUILDINGS[k].name}</b>
        <div className="text-xs opacity-80">{G.BUILDINGS[k].info}<br />{c.mineral} maden, {c.energy} enerji, {c.ms / 60000} dk</div>
      </button>
    );
  };

  return (
    <main className="relative h-[100dvh] w-full">
      <Scene state={s} selected={sel} onSelect={(i) => { setSel(i); setPanel(null); }} danger={ev.t - s.at < G.H / 2} />
      <header className="absolute inset-x-0 top-0 space-y-2 p-3 pt-[max(.75rem,env(safe-area-inset-top))]">
        <div className="grid grid-cols-4 gap-1 text-center text-xs sm:mx-auto sm:max-w-xl">
          {(Object.keys(G.RES) as (keyof G.Res)[]).map((k) => (
            <div key={k} className="rounded-lg bg-black/40 p-1.5">{G.RES[k]}<div className="text-base font-bold">{Math.floor(s.res[k])}</div>{rate[k] >= 0 ? "+" : ""}{Math.round(rate[k])}/sa</div>
          ))}
        </div>
        <p className="text-center text-xs">{s.name}: {Math.floor(s.pop)}/{G.capacity(s)} nüfus, {busy}/2 inşaat</p>
        <p className={`mx-auto w-fit rounded-full px-3 py-1 text-xs ${ev.t - s.at < G.H / 2 ? "animate-pulse bg-red-600" : "bg-black/40"}`}>
          {G.EVENTS[ev.kind]}: {left(ev.t - s.at)}, savunma %{Math.round(G.defense(s, ev.kind) * 100)}
        </p>
      </header>
      <nav className="absolute inset-x-0 bottom-0 flex justify-center gap-2 p-3 pb-[max(.75rem,env(safe-area-inset-bottom))]">
        <button className={btn} onClick={() => { setPanel("race"); setSel(null); }}>Irkını geliştir</button>
        <button className={btn} onClick={() => { setPanel("log"); setSel(null); }}>Olay günlüğü</button>
      </nav>
      <AnimatePresence>
        {(sel !== null || panel) && (
          <motion.section initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }} transition={{ type: "spring", damping: 28, stiffness: 260 }}
            className="absolute inset-x-0 bottom-0 z-10 mx-auto max-h-[55%] max-w-xl overflow-y-auto rounded-t-3xl bg-slate-900/95 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
            <button className="float-right p-2" onClick={() => { setSel(null); setPanel(null); }}>Kapat</button>
            {sel !== null && <>
              <h2 className="mb-3 text-lg font-bold">{b ? `${G.BUILDINGS[b.kind].name}, seviye ${b.level}` : "Boş arazi"}</h2>
              {b?.doneAt ? <p>İnşaat sürüyor: {left(b.doneAt - s.at)}</p> :
                <div className="grid grid-cols-2 gap-2">{b ? option(b.kind) : (Object.keys(G.BUILDINGS) as G.Kind[]).map(option)}</div>}
            </>}
            {panel === "race" && <>
              <h2 className="mb-3 text-lg font-bold">{G.RACES[s.race].name}</h2>
              {s.research && <p className="mb-2">{G.TRAITS[s.research.trait].name} araştırılıyor: {left(s.research.doneAt - s.at)}</p>}
              <div className="grid gap-2">
                {(Object.keys(G.TRAITS) as G.Trait[]).map((t) => {
                  const c = G.researchCost(s.traits[t]);
                  return (
                    <button key={t} className={btn} disabled={!!s.research || s.res.science < c.science || s.traits[t] >= 5}
                      onClick={() => change((d) => { if (d.research || d.res.science < c.science) return; d.res.science -= c.science; d.research = { trait: t, doneAt: d.at + c.ms }; })}>
                      <b>{G.TRAITS[t].name}, seviye {s.traits[t]}/5</b>
                      <div className="text-xs">{G.TRAITS[t].info}. {c.science} bilim, {c.ms / G.H} saat</div>
                    </button>
                  );
                })}
              </div>
            </>}
            {panel === "log" && <>
              <h2 className="mb-3 text-lg font-bold">Olay günlüğü</h2>
              {s.log.length ? s.log.map((l) => <p key={l.t} className="border-t border-white/10 py-2 text-sm">{new Date(l.t).toLocaleString("tr-TR")}<br />{l.text}</p>) : <p>Henüz olay yok. İlk tehdit gelmeden savunmanı hazırla.</p>}
            </>}
          </motion.section>
        )}
      </AnimatePresence>
    </main>
  );
}
