import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronLeft, ChevronRight, Clock, RefreshCw } from "lucide-react";
import { supabase } from "../lib/supabase";
import { useTeams } from "../lib/data";
import type { Run } from "../lib/types";
import { addDays, displayStatus, fmtDate, fmtTime, pct, shiftOrder, todayStr } from "../lib/utils";
import { Badge, Empty, PageHeader, Progress, Spinner, TeamDot } from "../components/ui";

export default function Today() {
  const today = todayStr();
  const [date, setDate] = useState(today);
  const [team, setTeam] = useState("");
  const [runs, setRuns] = useState<Run[]>([]);
  const [loading, setLoading] = useState(true);
  const { teams } = useTeams();

  const load = useCallback(async (generate = false) => {
    setLoading(true);
    if (generate) await supabase.rpc("chk_generate_runs", { p_from: addDays(todayStr(), -7), p_to: todayStr() });
    const { data } = await supabase.from("chk_runs").select("*").eq("run_date", date).order("due_time", { nullsFirst: false });
    setRuns((data as Run[]) ?? []);
    setLoading(false);
  }, [date]);

  useEffect(() => { load(date === todayStr()); }, [date, load]);
  useEffect(() => {
    const onFocus = () => load(false);
    window.addEventListener("focus", onFocus);
    const t = setInterval(() => load(false), 60000);
    return () => { window.removeEventListener("focus", onFocus); clearInterval(t); };
  }, [load]);

  const filtered = useMemo(() => runs.filter((r) => !team || r.team_id === team)
    .sort((a, b) => shiftOrder(a.shift) - shiftOrder(b.shift) || (a.due_time ?? "99").localeCompare(b.due_time ?? "99")), [runs, team]);
  const totals = filtered.reduce((acc, r) => ({ d: acc.d + r.done_items, t: acc.t + r.total_items, c: acc.c + (r.status === "concluido" ? 1 : 0) }), { d: 0, t: 0, c: 0 });
  const groups = useMemo(() => {
    const m = new Map<string, Run[]>();
    for (const r of filtered) { if (!m.has(r.shift)) m.set(r.shift, []); m.get(r.shift)!.push(r); }
    return [...m.entries()];
  }, [filtered]);
  const teamOf = (id: string) => teams.find((t) => t.id === id);

  return (
    <div>
      <PageHeader title={date === today ? "Checklists de hoje" : "Checklists do dia"} subtitle={fmtDate(date, { weekday: "long", day: "2-digit", month: "long" })}
        action={<button className="btn btn-ghost px-3" onClick={() => load(date === today)} aria-label="Atualizar"><RefreshCw size={16} /></button>} />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="flex items-center rounded-xl border border-slate-300 bg-white">
          <button className="p-2.5" onClick={() => setDate(addDays(date, -1))} aria-label="Dia anterior"><ChevronLeft size={18} /></button>
          <input type="date" className="bg-transparent text-sm outline-none" value={date} max={today} onChange={(e) => e.target.value && setDate(e.target.value)} />
          <button className="p-2.5 disabled:opacity-30" disabled={date >= today} onClick={() => setDate(addDays(date, 1))} aria-label="Próximo dia"><ChevronRight size={18} /></button>
        </div>
        {date !== today && <button className="btn btn-ghost py-2" onClick={() => setDate(today)}>Hoje</button>}
        <select className="input w-auto" value={team} onChange={(e) => setTeam(e.target.value)}>
          <option value="">Todas as equipes</option>
          {teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
      </div>

      {filtered.length > 0 && (
        <div className="card mb-4">
          <div className="mb-2 flex items-end justify-between">
            <div><div className="text-xs font-semibold uppercase text-slate-500">Progresso do dia</div>
              <div className="text-2xl font-bold">{totals.d}/{totals.t} <span className="text-base font-semibold text-slate-500">— {pct(totals.d, totals.t)}%</span></div></div>
            <div className="text-right text-sm text-slate-600">{totals.c} de {filtered.length} checklists<br />concluídos</div>
          </div>
          <Progress done={totals.d} total={totals.t} />
        </div>
      )}

      {loading ? <Spinner /> : filtered.length === 0 ? (
        <Empty>Nenhum checklist programado para este dia{team ? " nesta equipe" : ""}.<br />Gestores criam os modelos em <b>Gestão → Modelos</b>.</Empty>
      ) : (
        <div className="space-y-5">
          {groups.map(([shift, list]) => (
            <section key={shift}>
              <h2 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">{shift}</h2>
              <div className="space-y-2">
                {list.map((r) => {
                  const st = displayStatus(r); const tm = teamOf(r.team_id);
                  return (
                    <Link key={r.id} to={"/execucao/" + r.id} className="card block transition hover:border-blue-300 active:scale-[.99]">
                      <div className="mb-1 flex items-start justify-between gap-2">
                        <div className="font-semibold text-slate-900">{r.title}</div><Badge status={st} />
                      </div>
                      <div className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                        {tm && <span className="flex items-center gap-1.5"><TeamDot color={tm.color} />{tm.name}</span>}
                        {r.due_time && <span className="flex items-center gap-1"><Clock size={12} />até {fmtTime(r.due_time)}</span>}
                      </div>
                      <div className="flex items-center gap-3"><Progress done={r.done_items} total={r.total_items} className="flex-1" />
                        <span className="text-xs font-semibold text-slate-600">{r.done_items}/{r.total_items} — {pct(r.done_items, r.total_items)}%</span></div>
                    </Link>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
