import { useCallback, useEffect, useState } from "react";
import { supabase } from "./supabase";
import type { Profile, Team } from "./types";

export function useTeams(includeInactive = false) {
  const [teams, setTeams] = useState<Team[]>([]);
  const [loading, setLoading] = useState(true);
  const load = useCallback(async () => {
    let q = supabase.from("chk_teams").select("*").order("name");
    if (!includeInactive) q = q.eq("active", true);
    const { data } = await q;
    setTeams((data as Team[]) ?? []);
    setLoading(false);
  }, [includeInactive]);
  useEffect(() => { load(); }, [load]);
  return { teams, loading, reload: load };
}

export function useProfiles() {
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const load = useCallback(async () => {
    const { data } = await supabase.from("chk_profiles").select("*").order("full_name");
    setProfiles((data as Profile[]) ?? []);
  }, []);
  useEffect(() => { load(); }, [load]);
  const nameOf = (id: string | null) => (id ? profiles.find((p) => p.id === id)?.full_name || "Usuário" : "—");
  return { profiles, reload: load, nameOf };
}
