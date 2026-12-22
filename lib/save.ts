import { createClient } from "@supabase/supabase-js";
import type { State } from "./game";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const sb = url && key ? createClient(url, key) : null;
const KEY = "planora-save";

async function userId() {
  if (!sb) return null;
  const { data } = await sb.auth.getSession();
  return data.session?.user.id ?? (await sb.auth.signInAnonymously()).data.user?.id ?? null;
}
export async function load(): Promise<State | null> {
  let local: State | null = null;
  try { local = JSON.parse(localStorage.getItem(KEY) || localStorage.getItem("koloni-save") || "null"); } catch {}
  try {
    const id = await userId();
    if (id) {
      const { data } = await sb!.from("saves").select("state").eq("user_id", id).maybeSingle();
      const cloud = data?.state as State | undefined;
      if (cloud && (!local || cloud.at > local.at)) return cloud;
    }
  } catch {}
  return local;
}
export const saveLocal = (s: State) => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch {} };
export async function saveCloud(s: State) {
  const id = await userId();
  if (id) await sb!.from("saves").upsert({ user_id: id, state: s, updated_at: new Date().toISOString() });
}
