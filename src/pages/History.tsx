import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, Download, ListChecks } from "lucide-react";
import { supabase } from "../lib/supabase";
import { useProfiles, useTeams } from "../lib/data";
import type { Run, RunItem } from "../lib/types";
import { ITEM_STATUS_LABEL, PRIORITY_LABEL, addDays, displayStatus, downloadCsv, fmtDate, fmtDateTime, fmtTime, pct, todayStr, type DisplayStatus } from "../lib/utils";
import { Badge, Empty, PageHeader, Spinner, TeamDot } from "../components/ui";

export default function History() {
  const today = todayStr();
  const [from, setFrom] = useState(addDays(today, -6));
  const [to, setTo] = useState(today);
  const [team, setTeam] = useState("");
  const [status, setStatus] = useState<"" | DisplayStatus | "Com problema">("");
  const [exporting, setExporting] = useState(false);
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

  const list = runs.filter((r) => !status || (status === "Com problema" ? r.issue_items > 0 : displayStatus(r) === status));
  const teamOf = (id: string) => teams.find((t) => t.id === id);

  function exportCsv() {
    const rows = [["Data", "Equipe", "Checklist", "Turno", "Status", "Tarefas resolvidas", "Total de tarefas", "%", "Com problema", "N/A", "Finalizado em", "Finalizado por"]];
    for (const r of list) rows.push([r.run_date, teamOf(r.team_id)?.name ?? "", r.title, r.shift, displayStatus(r), String(r.done_items), String(r.total_items), String(pct(r.done_items, r.total_items)), String(r.issue_items ?? 0), String(r.na_items ?? 0), fmtDateTime(r.completed_at), r.completed_by ? nameOf(r.completed_by) : ""]);
    downloadCsv("historico-checklists-" + from + "-a-" + to + ".csv", rows);
  }
  async function exportItemsCsv() {
    setExporting(true);
    const rows = [["Data", "Equipe", "Checklist", "Tarefa", "Prioridade", "Status", "Obrigatória", "Horário limite", "Responsável(is)", "Marcado por", "Marcado em", "Observação"]];
    const byId = new Map(list.map((r) => [r.id, r]));
    const ids = list.map((r) => r.id);
    for (let k = 0; k < ids.length; k += 150) {
      const { data } = await supabase.from("chk_run_items").select("*").in("run_id", ids.slice(k, k + 150)).order("position");
      for (const it of (data as RunItem[]) ?? []) {
        const r = byId.get(it.run_id)!;
        rows.push([r.run_date, teamOf(r.team_id)?.name ?? "", r.title, it.title, PRIORITY_LABEL[it.priority], ITEM_STATUS_LABEL[it.status], it.required ? "Sim" : "Não",
          fmtTime(it.due_time ?? r.due_time), (it.assigned_to ?? []).map((u) => nameOf(u)).join(", ") || "Equipe toda", it.checked_by ? nameOf(it.checked_by) : "", fmtDateTime(it.checked_at), it.note ?? ""]);
      }
    }
    rows.splice(1, rows.length - 1, ...rows.slice(1).sort((a, b) => b[0].localeCompare(a[0])));
    downloadCsv("tarefas-checklists-" + from + "-a-" + to + ".csv", rows);
    setExporting(false);
  }

  return (
    <div>
      <PageHeader title="Histórico" subtitle="Checklists executados e auditoria"
        action={<div className="flex gap-2"><button className="btn btn-ghost px-3" onClick={exportCsv} disabled={!list.length} title="CSV por checklist"><Download size={16} />CSV</button>
          <button className="btn btn-ghost px-3" onClick={exportItemsCsv} disabled={!list.length || exporting} title="CSV com cada tarefa (status, problema, observação)"><ListChecks size={16} />{exporting ? "..." : "Tarefas"}</button></div>} />
      <div className="card mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div><label className="label">De</label><input type="date" className="input" value={from} max={to} onChange={(e) => e.target.value && setFrom(e.target.value)} /></div>
        <div><label className="label">Até</label><input type="date" className="input" value={to} min={from} max={today} onChange={(e) => e.target.value && setTo(e.target.value)} /></div>
        <div><label className="label">Equipe</label><select className="input" value={team} onChange={(e) => setTeam(e.target.value)}><option value="">Todas</option>{teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></div>
        <div><label className="label">Status</label><select className="input" value={status} onChange={(e) => setStatus(e.target.value as DisplayStatus | "Com problema" | "")}><option value="">Todos</option>{(["Pendente", "Em andamento", "Concluído", "Atrasado", "Com problema"] as const).map((s) => <option key={s}>{s}</option>)}</select></div>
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
                  {r.issue_items > 0 && <span className="flex items-center gap-1 font-semibold text-red-600"><AlertTriangle size={12} />{r.issue_items} com problema</span>}
                  {r.na_items > 0 && <span>{r.na_items} N/A</span>}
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
