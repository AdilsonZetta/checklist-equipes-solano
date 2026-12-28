import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, ChevronLeft, ChevronRight, Clock, Lock, Pencil, RefreshCw, Unlock } from "lucide-react";
import { useAuth } from "../auth";
import { supabase } from "../lib/supabase";
import { useTeams } from "../lib/data";
import type { ItemStatus, Run } from "../lib/types";
import { isItemAvailable, visibleTo } from "../lib/schedule";
import { useSpNow, addDays, displayStatus, fmtDate, fmtTime, pct, shiftOrder, todayStr } from "../lib/utils";
import { Badge, Empty, PageHeader, Progress, Spinner, TeamDot } from "../components/ui";

type Lite = { run_id: string; status: ItemStatus; assigned_to: string[]; priority: string; available_from: string | null };
type View = Run & { vTotal: number; vDone: number; vIssues: number; vCritical: number; mine: number; vLocked: number; vPending: number; opensAt: string | null };

export default function Today() {
  const today = todayStr();
  const { session, isAdmin, leaderTeams } = useAuth();
  const uid = session?.user.id ?? "";
  const [date, setDate] = useState(today);
  const [team, setTeam] = useState("");
  const [onlyMine, setOnlyMine] = useState(false);
  const [runs, setRuns] = useState<Run[]>([]);
  const [items, setItems] = useState<Lite[]>([]);
  const [loading, setLoading] = useState(true);
  const { teams } = useTeams();
  const now = useSpNow();
  const canManage = useCallback((teamId: string) => isAdmin || leaderTeams.includes(teamId), [isAdmin, leaderTeams]);

  const load = useCallback(async (generate = false) => {
    setLoading(true);
    if (generate) await supabase.rpc("chk_generate_runs", { p_from: addDays(todayStr(), -7), p_to: todayStr() });
    const { data } = await supabase.from("chk_runs").select("*").eq("run_date", date).order("due_time", { nullsFirst: false });
    const rs = (data as Run[]) ?? [];
    setRuns(rs);
    if (rs.length) {
      const { data: its } = await supabase.from("chk_run_items").select("run_id,status,assigned_to,priority,available_from").in("run_id", rs.map((r) => r.id));
      setItems((its as Lite[]) ?? []);
    } else setItems([]);
    setLoading(false);
  }, [date]);

  useEffect(() => { load(date === todayStr()); }, [date, load]);
  useEffect(() => {
    const onFocus = () => load(false);
    window.addEventListener("focus", onFocus);
    const t = setInterval(() => load(false), 60000);
    return () => { window.removeEventListener("focus", onFocus); clearInterval(t); };
  }, [load]);

  const views = useMemo<View[]>(() => runs.filter((r) => !team || r.team_id === team).map((r) => {
    const all = items.filter((i) => i.run_id === r.id);
    const mgr = canManage(r.team_id) && !onlyMine;
    const vis = mgr ? all : all.filter((i) => visibleTo(i.assigned_to, uid));
    const lockedList = vis.filter((i) => i.status === "pending" && i.available_from && !isItemAvailable(r.run_date, i.available_from, now));
    return {
      ...r, vTotal: vis.length, vDone: vis.filter((i) => i.status !== "pending").length, vIssues: vis.filter((i) => i.status === "issue").length,
      vCritical: vis.filter((i) => i.status === "pending" && i.priority === "critica").length,
      mine: all.filter((i) => i.assigned_to?.includes(uid) && i.status === "pending").length,
      vPending: vis.filter((i) => i.status === "pending").length,
      vLocked: lockedList.length,
      opensAt: lockedList.map((i) => i.available_from!.slice(0, 5)).sort()[0] ?? null,
    };
  }).filter((r) => r.vTotal > 0)
    .sort((a, b) => shiftOrder(a.shift) - shiftOrder(b.shift) || (a.due_time ?? "99").localeCompare(b.due_time ?? "99")), [runs, items, team, onlyMine, uid, canManage, now]);
  const totals = views.reduce((acc, r) => ({ d: acc.d + r.vDone, t: acc.t + r.vTotal, c: acc.c + (r.vDone === r.vTotal ? 1 : 0), i: acc.i + r.vIssues }), { d: 0, t: 0, c: 0, i: 0 });
  const groups = useMemo(() => {
    const m = new Map<string, View[]>();
    for (const r of views) { if (!m.has(r.shift)) m.set(r.shift, []); m.get(r.shift)!.push(r); }
    return [...m.entries()];
  }, [views]);
  const teamOf = (id: string) => teams.find((t) => t.id === id);
  const isManagerSomewhere = isAdmin || leaderTeams.length > 0;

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
        {isManagerSomewhere && <label className="flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"><input type="checkbox" checked={onlyMine} onChange={(e) => setOnlyMine(e.target.checked)} />Só as minhas</label>}
      </div>

      {views.length > 0 && (
        <div className="card mb-4">
          <div className="mb-2 flex items-end justify-between">
            <div><div className="text-xs font-semibold uppercase text-slate-500">Progresso do dia</div>
              <div className="text-2xl font-bold">{totals.d}/{totals.t} <span className="text-base font-semibold text-slate-500">— {pct(totals.d, totals.t)}%</span></div></div>
            <div className="text-right text-sm text-slate-600">{totals.c} de {views.length} checklists<br />finalizados</div>
          </div>
          <Progress done={totals.d} total={totals.t} />
          {totals.i > 0 && <div className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-red-600"><AlertTriangle size={14} />{totals.i} tarefa(s) com problema hoje</div>}
        </div>
      )}

      {loading ? <Spinner /> : views.length === 0 ? (
        <Empty>Nenhuma tarefa programada para você neste dia{team ? " nesta equipe" : ""}.<br />Gestores criam os modelos em <b>Gestão → Modelos</b>.</Empty>
      ) : (
        <div className="space-y-5">
          {groups.map(([shift, list]) => (
            <section key={shift}>
              <h2 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">{shift}</h2>
              <div className="space-y-2">
                {list.map((r) => {
                  const st = displayStatus(r); const tm = teamOf(r.team_id);
                  return (
                    <div key={r.id} className="card p-0 transition hover:border-brand-300">
                    <Link to={"/execucao/" + r.id + (onlyMine ? "?minhas=1" : "")} className="block p-4 active:scale-[.99]">
                      <div className="mb-1 flex items-start justify-between gap-2">
                        <div className="font-semibold text-slate-900">{r.title}</div>
                        <div className="flex shrink-0 flex-col items-end gap-1">
                          {r.vLocked > 0 && r.vLocked === r.vPending
                            ? <span className="inline-flex items-center gap-1 rounded-full bg-slate-800 px-2.5 py-0.5 text-xs font-semibold text-white"><Lock size={12} />Abre às {r.opensAt}</span>
                            : <Badge status={st} />}
                        </div>
                      </div>
                      <div className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                        {tm && <span className="flex items-center gap-1.5"><TeamDot color={tm.color} />{tm.name}</span>}
                        {r.available_from && r.due_time ? <span className="flex items-center gap-1 font-semibold text-slate-600"><Clock size={12} />{fmtTime(r.available_from)} – {fmtTime(r.due_time)}</span>
                          : r.available_from ? <span className="flex items-center gap-1"><Unlock size={12} />Libera às {fmtTime(r.available_from)}</span>
                          : r.due_time && <span className="flex items-center gap-1"><Clock size={12} />até {fmtTime(r.due_time)}</span>}
                        {r.vLocked > 0 && r.vLocked < r.vPending && <span className="flex items-center gap-1 font-semibold text-slate-600"><Lock size={12} />{r.vLocked} liberam às {r.opensAt}+</span>}
                        {r.mine > 0 && <span className="font-semibold text-brand-700">{r.mine} atribuída(s) a você</span>}
                        {r.vCritical > 0 && <span className="font-semibold text-red-600">⚠ {r.vCritical} crítica(s) pendente(s)</span>}
                        {r.vIssues > 0 && <span className="flex items-center gap-1 font-semibold text-red-600"><AlertTriangle size={12} />{r.vIssues} com problema</span>}
                      </div>
                      <div className="flex items-center gap-3"><Progress done={r.vDone} total={r.vTotal} className="flex-1" />
                        <span className="text-xs font-semibold text-slate-600">{r.vDone}/{r.vTotal} — {pct(r.vDone, r.vTotal)}%</span></div>
                    </Link>
                    {canManage(r.team_id) && (
                      <div className="flex justify-end border-t border-brand-50 px-3 py-1.5">
                        <Link to={"/modelo/" + r.template_id + "?voltar=" + encodeURIComponent("/hoje")} className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-bold text-brand-700 hover:bg-brand-50"><Pencil size={13} />Editar tarefas</Link>
                      </div>
                    )}
                    </div>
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
