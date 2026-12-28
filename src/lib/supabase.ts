import { createClient } from "@supabase/supabase-js";

// Apenas URL e chave PUBLICÁVEL (segura para o navegador; o acesso é controlado por RLS).
export const SUPABASE_URL = "https://ijjhtfryawtjoxvprjix.supabase.co";
export const SUPABASE_PUBLISHABLE_KEY = "sb_publishable__aAPYxNia_oR_AMoV1WXgQ_hGirta0o";

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, storageKey: "chk-equipes-auth" },
});

export function errMsg(e: unknown): string {
  if (!e) return "Erro desconhecido";
  const m = (e as { message?: string }).message ?? String(e);
  if (/Invalid login credentials/i.test(m)) return "E-mail ou senha incorretos.";
  return m;
}
