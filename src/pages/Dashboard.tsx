import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle } from "lucide-react";
import { supabase } from "../lib/supabase";
import { useProfiles, useTeams } from "../lib/data";
import type { Run, RunItem } from "../lib/types";
import { addDays, displayStatus, fmtDate, fmtDateTime, pct, todayStr } from "../lib/utils";
import { Empty, PageHeader, PriorityBadge, Progress, Spinner, TeamDot } from "../components/ui";

type Issue = Pick<RunItem, "id" | "run_id" | "title" | "note" | "checked_by" | "checked_at" | "priority">;

export default function Dashboard() {
  const today = todayStr();
  const [range, setRange] = useState(7);
  const [runs, setRuns] = useState<Run[]>([]);
  const [missed, setMissed] = useState<{ title: string; count: number }[]>([]);
  const [issues, setIssues] = useState<Issue[]>([]);
  const [loading, setLoading] = useState(true);
  const { teams } = useTeams();
  const { nameOf } = useProfiles();
  const from = addDays(today, -(range - 1));

  useEffect(() => {
    (async () => {
      setLoading(true);
      await supabase.rpc("chk_generate_runs", { p_from: from, p_to: today });
      const { data } = await supabase.from("chk_runs").select("*").gte("run_date", from).lte("run_date", today).order("run_date", { ascending: false }).limit(2000);
      const rs = (data as Run[]) ?? [];
      setRuns(rs);
      const pastIds = rs.filter((r) => r.run_date < today && r.status !== "concluido").map((r) => r.id).slice(0, 300);
      if (pastIds.length) {
        const { data: items } = await supabase.from("chk_run_items").select("title,checked,run_id").in("run_id", pastIds).eq("status", "pending");
        const m = new Map<string, number>();
        for (const it of (items as Pick<RunItem, "title">[]) ?? []) m.set(it.title, (m.get(it.title) ?? 0) + 1);
        setMissed([...m.entries()].map(([title, count]) => ({ title, count })).sort((a, b) => b.count - a.count).slice(0, 8));
      } else setMissed([]);
      const issueRunIds = rs.filter((r) => r.issue_items > 0).map((r) => r.id).slice(0, 300);
      if (issueRunIds.length) {
        const { data: its } = await supabase.from("chk_run_items").select("id,run_id,title,note,checked_by,checked_at,priority").in("run_id", issueRunIds).eq("status", "issue").order("checked_at", { ascending: false }).limit(100);
        setIssues((its as Issue[]) ?? []);
      } else setIssues([]);
      setLoading(false);
    })();
  }, [from, today]);

  const byTeam = useMemo(() => teams.map((t) => {
    const rs = runs.filter((r) => r.team_id === t.id);
    const done = rs.filter((r) => r.status === "concluido").length;
    const late = rs.filter((r) => displayStatus(r) === "Atrasado").length;
    const items = rs.reduce((a, r) => a + r.total_items, 0), itemsDone = rs.reduce((a, r) => a + r.done_items, 0);
    const issues = rs.reduce((a, r) => a + (r.issue_items ?? 0), 0);
    return { team: t, total: rs.length, done, late, items, itemsDone, issues };
  }).filter((x) => x.total > 0), [runs, teams]);

  const days = useMemo(() => {
    const out: { date: string; total: number; done: number }[] = [];
    for (let i = 0; i < range; i++) {
      const d = addDays(today, -i); const rs = runs.filter((r) => r.run_date === d);
      out.push({ date: d, total: rs.length, done: rs.filter((r) => r.status === "concluido").length });
    }
    return out;
  }, [runs, range, today]);

  const total = runs.length, done = runs.filter((r) => r.status === "concluido").length;
  const late = runs.filter((r) => displayStatus(r) === "Atrasado").length;
  const todayRuns = runs.filter((r) => r.run_date === today);
  const issueCount = runs.reduce((a, r) => a + (r.issue_items ?? 0), 0);
  const naCount = runs.reduce((a, r) => a + (r.na_items ?? 0), 0);
  const runOf = (id: string) => runs.find((r) => r.id === id);
  const teamOf = (id: string | undefined) => teams.find((t) => t.id === id);

  return (
    <div>
      <PageHeader title="Painel do gestor" subtitle="Taxa de conformidade por equipe" />
      <div className="mb-4 flex gap-2">
        {[1, 7, 30].map((n) => <button key={n} onClick={() => setRange(n)} className={"btn py-2 " + (range === n ? "btn-primary" : "btn-ghost")}>{n === 1 ? "Hoje" : n + " dias"}</button>)}
      </div>
      {loading ? <Spinner /> : total === 0 ? <Empty>Sem checklists no período.</Empty> : (
        <>
          <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
            <Kpi label="Conformidade" value={pct(done, total) + "%"} tone="blue" />
            <Kpi label="Concluídos" value={done + "/" + total} tone="green" />
            <Kpi label="Atrasados" value={String(late)} tone="red" />
            <Kpi label="Não conformidades" value={String(issueCount)} tone="red" hint={naCount ? naCount + " N/A" : undefined} />
            <Kpi label="Hoje" value={todayRuns.filter((r) => r.status === "concluido").length + "/" + todayRuns.length} tone="slate" />
          </div>
          <div className={"card mb-6 " + (issues.length ? "border-red-200" : "")}>
            <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-700"><AlertTriangle size={16} className={issues.length ? "text-red-600" : "text-slate-400"} />Não conformidades / problemas ({issueCount})</h2>
            {issues.length === 0 ? <p className="text-sm text-slate-500">Nenhum problema registrado no período. 🎉</p> : (
              <ul className="divide-y divide-slate-100">
                {issues.map((i) => { const r = runOf(i.run_id); const tm = teamOf(r?.team_id); return (
                  <li key={i.id}>
                    <Link to={"/execucao/" + i.run_id} className="block py-2 hover:bg-slate-50">
                      <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-slate-900">{i.title}<PriorityBadge p={i.priority} hideMedia /></div>
                      {i.note && <div className="mt-0.5 rounded-lg bg-red-50 px-2 py-1 text-xs text-red-800">📝 {i.note}</div>}
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-3 text-xs text-slate-500">
                        {r && <span className="capitalize">{fmtDate(r.run_date)}</span>}
                        {tm && <span className="flex items-center gap-1.5"><TeamDot color={tm.color} />{tm.name}</span>}
                        {r && <span>{r.title}</span>}
                        <span>{nameOf(i.checked_by)} · {fmtDateTime(i.checked_at)}</span>
                      </div>
                    </Link>
                  </li>); })}
              </ul>
            )}
          </div>
          <h2 className="mb-2 text-sm font-bold text-slate-700">Por equipe</h2>
          <div className="mb-6 space-y-2">
            {byTeam.map((x) => (
              <div key={x.team.id} className="card">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-semibold"><TeamDot color={x.team.color} />{x.team.name}</div>
                  <div className="text-lg font-bold">{pct(x.done, x.total)}%</div>
                </div>
                <Progress done={x.done} total={x.total} />
                <div className="mt-2 flex flex-wrap gap-x-4 text-xs text-slate-500">
                  <span>{x.done}/{x.total} checklists concluídos</span><span>{x.itemsDone}/{x.items} itens ({pct(x.itemsDone, x.items)}%)</span>
                  {x.late > 0 && <span className="font-semibold text-red-600">{x.late} atrasado(s)</span>}
                  {x.issues > 0 && <span className="font-semibold text-red-600">{x.issues} problema(s)</span>}
                </div>
              </div>
            ))}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {range > 1 && (
              <div className="card">
                <h2 className="mb-3 text-sm font-bold text-slate-700">Conformidade diária</h2>
                <div className="space-y-2">
                  {days.filter((d) => d.total > 0).map((d) => (
                    <div key={d.date} className="flex items-center gap-3 text-sm">
                      <span className="w-20 shrink-0 capitalize text-slate-600">{fmtDate(d.date)}</span>
                      <Progress done={d.done} total={d.total} className="flex-1" />
                      <span className="w-16 shrink-0 text-right font-semibold">{pct(d.done, d.total)}%</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
            <div className="card">
              <h2 className="mb-3 text-sm font-bold text-slate-700">Tarefas mais deixadas para trás</h2>
              {missed.length === 0 ? <p className="text-sm text-slate-500">Nenhuma tarefa pendente em dias anteriores. 🎉</p> : (
                <ul className="space-y-1.5 text-sm">{missed.map((m) => <li key={m.title} className="flex justify-between gap-2"><span>{m.title}</span><span className="font-semibold text-red-600">{m.count}×</span></li>)}</ul>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function Kpi({ label, value, tone, hint }: { label: string; value: string; tone: "blue" | "green" | "red" | "slate"; hint?: string }) {
  const c = { blue: "text-brand-700", green: "text-emerald-700", red: "text-red-600", slate: "text-slate-800" }[tone];
  return <div className="card"><div className="text-xs font-semibold uppercase text-slate-500">{label}</div><div className={"text-2xl font-bold " + c}>{value}</div>{hint && <div className="text-[11px] text-slate-500">{hint}</div>}</div>;
}
