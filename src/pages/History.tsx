import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Download } from "lucide-react";
import { supabase } from "../lib/supabase";
import { useProfiles, useTeams } from "../lib/data";
import type { Run } from "../lib/types";
import { addDays, displayStatus, fmtDate, fmtDateTime, pct, todayStr, type DisplayStatus } from "../lib/utils";
import { Badge, Empty, PageHeader, Spinner, TeamDot } from "../components/ui";

export default function History() {
  const today = todayStr();
  const [from, setFrom] = useState(addDays(today, -6));
  const [to, setTo] = useState(today);
  const [team, setTeam] = useState("");
  const [status, setStatus] = useState<"" | DisplayStatus>("");
  const [runs, setRuns] = useState<Run[]>([]);
  const [loading, setLoading] = useState(true);
  const { teams } = useTeams(true);
  const { nameOf } = useProfiles();

  useEffect(() => {
    (async () => {
      setLoading(true);
      let q = supabase.from("chk_runs").select("*").gte("run_date", from).lte("run_date", to).order("run_date", { ascending: false }).limit(1000);
      if (team) q = q.eq("team_id", team);
      const { data } = await q;
      setRuns((data as Run[]) ?? []);
      setLoading(false);
    })();
  }, [from, to, team]);

  const list = runs.filter((r) => !status || displayStatus(r) === status);
  const teamOf = (id: string) => teams.find((t) => t.id === id);

  function exportCsv() {
    const rows = [["Data", "Equipe", "Checklist", "Turno", "Status", "Itens concluídos", "Total de itens", "%", "Concluído em", "Concluído por"]];
    for (const r of list) rows.push([r.run_date, teamOf(r.team_id)?.name ?? "", r.title, r.shift, displayStatus(r), String(r.done_items), String(r.total_items), String(pct(r.done_items, r.total_items)), fmtDateTime(r.completed_at), r.completed_by ? nameOf(r.completed_by) : ""]);
    const csv = rows.map((r) => r.map((c) => '"' + c.replace(/"/g, '""') + '"').join(";")).join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" }));
    a.download = "historico-checklists-" + from + "-a-" + to + ".csv"; a.click();
  }

  return (
    <div>
      <PageHeader title="Histórico" subtitle="Checklists executados e auditoria"
        action={<button className="btn btn-ghost" onClick={exportCsv} disabled={!list.length}><Download size={16} />CSV</button>} />
      <div className="card mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div><label className="label">De</label><input type="date" className="input" value={from} max={to} onChange={(e) => e.target.value && setFrom(e.target.value)} /></div>
        <div><label className="label">Até</label><input type="date" className="input" value={to} min={from} max={today} onChange={(e) => e.target.value && setTo(e.target.value)} /></div>
        <div><label className="label">Equipe</label><select className="input" value={team} onChange={(e) => setTeam(e.target.value)}><option value="">Todas</option>{teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></div>
        <div><label className="label">Status</label><select className="input" value={status} onChange={(e) => setStatus(e.target.value as DisplayStatus | "")}><option value="">Todos</option>{(["Pendente", "Em andamento", "Concluído", "Atrasado"] as const).map((s) => <option key={s}>{s}</option>)}</select></div>
      </div>
      {loading ? <Spinner /> : list.length === 0 ? <Empty>Nenhum registro com esses filtros.</Empty> : (
        <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white">
          {list.map((r) => { const tm = teamOf(r.team_id); return (
            <Link key={r.id} to={"/execucao/" + r.id} className="flex items-center justify-between gap-3 p-3 hover:bg-slate-50">
              <div className="min-w-0">
                <div className="truncate font-medium">{r.title}</div>
                <div className="flex flex-wrap items-center gap-x-3 text-xs text-slate-500">
                  <span className="capitalize">{fmtDate(r.run_date)}</span>
                  {tm && <span className="flex items-center gap-1.5"><TeamDot color={tm.color} />{tm.name}</span>}
                  <span>{r.done_items}/{r.total_items} — {pct(r.done_items, r.total_items)}%</span>
                  {r.completed_at && <span>✓ {nameOf(r.completed_by)} {fmtDateTime(r.completed_at)}</span>}
                </div>
              </div>
              <Badge status={displayStatus(r)} />
            </Link>); })}
        </div>
      )}
    </div>
  );
}
