import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "./lib/supabase";
import type { Profile } from "./lib/types";

interface AuthCtx {
  session: Session | null;
  profile: Profile | null;
  leaderTeams: string[];
  memberTeams: string[];
  loading: boolean;
  isAdmin: boolean;
  isManager: boolean;
  refresh: () => Promise<void>;
  signOut: () => Promise<void>;
}
const Ctx = createContext<AuthCtx | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [leaderTeams, setLeaderTeams] = useState<string[]>([]);
  const [memberTeams, setMemberTeams] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const loadedFor = useRef<string | null>(null);

  const load = useCallback(async (s: Session | null) => {
    loadedFor.current = s?.user.id ?? null;
    if (!s) { setProfile(null); setLeaderTeams([]); setMemberTeams([]); setLoading(false); return; }
    const [{ data: p }, { data: m }] = await Promise.all([
      supabase.from("chk_profiles").select("*").eq("id", s.user.id).maybeSingle(),
      supabase.from("chk_team_members").select("team_id,is_leader").eq("user_id", s.user.id),
    ]);
    setProfile((p as Profile) ?? null);
    setMemberTeams((m ?? []).map((x) => x.team_id as string));
    setLeaderTeams((m ?? []).filter((x) => x.is_leader).map((x) => x.team_id as string));
    setLoading(false);
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); load(data.session); });
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      setSession(s);
      if (event === "SIGNED_IN" && s && loadedFor.current !== s.user.id) setLoading(true);
      if (event === "SIGNED_IN" || event === "SIGNED_OUT" || event === "USER_UPDATED") setTimeout(() => load(s), 0);
    });
    return () => sub.subscription.unsubscribe();
  }, [load]);

  const value: AuthCtx = {
    session, profile, leaderTeams, memberTeams, loading,
    isAdmin: profile?.role === "admin" && profile.active,
    isManager: (profile?.role === "admin" && profile.active) || leaderTeams.length > 0,
    refresh: () => load(session),
    signOut: async () => { await supabase.auth.signOut(); },
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useAuth fora do AuthProvider");
  return c;
}
