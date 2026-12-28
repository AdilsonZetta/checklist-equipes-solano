import { useEffect, useMemo, useState } from "react";
import { CalendarClock, Clock, User } from "lucide-react";
import { useAuth } from "../auth";
import { supabase } from "../lib/supabase";
import { useProfiles, useTeams } from "../lib/data";
import type { Template, TemplateItem } from "../lib/types";
import { dueItems, visibleTo } from "../lib/schedule";
import { addDays, fmtDate, fmtTime, isSpecialRecurrence, recurrenceText, shiftOrder, todayStr } from "../lib/utils";
import { Chip, Empty, PageHeader, PriorityBadge, Spinner, TeamDot } from "../components/ui";

const RANGES: [number, string][] = [[1, "Só este dia"], [7, "7 dias"], [14, "14 dias"], [31, "31 dias"], [90, "3 meses"], [365, "12 meses"]];

export default function Agenda() {
  const today = todayStr();
  const { session, isAdmin, leaderTeams } = useAuth();
  const uid = session?.user.id ?? "";
  const [templates, setTemplates] = useState<Template[]>([]);
  const [items, setItems] = useState<TemplateItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [team, setTeam] = useState("");
  const [start, setStart] = useState(addDays(today, 1));
  const [days, setDays] = useState(14);
  const [onlySpecial, setOnlySpecial] = useState(false);
  const { teams } = useTeams();
  const { nameOf } = useProfiles();
  useEffect(() => {
    (async () => {
      const { data } = await supabase.from("chk_templates").select("*").eq("active", true);
      const ts = (data as Template[]) ?? [];
      setTemplates(ts);
      if (ts.length) {
        const { data: its } = await supabase.from("chk_template_items").select("*").in("template_id", ts.map((t) => t.id)).eq("active", true).order("position");
        setItems((its as TemplateItem[]) ?? []);
      }
      setLoading(false);
    })();
  }, []);
  const schedule = useMemo(() => {
    const activeTeamIds = new Set(teams.map((t) => t.id));
    const byTpl = new Map<string, TemplateItem[]>();
    for (const i of items) { if (!byTpl.has(i.template_id)) byTpl.set(i.template_id, []); byTpl.get(i.template_id)!.push(i); }
    const out: { date: string; list: { t: Template; tasks: TemplateItem[] }[] }[] = [];
    for (let k = 0; k < days; k++) {
      const d = addDays(start, k);
      const list = templates.filter((t) => activeTeamIds.has(t.team_id) && (!team || t.team_id === team)).map((t) => {
        const mgr = isAdmin || leaderTeams.includes(t.team_id);
        let tasks = dueItems(t, byTpl.get(t.id) ?? [], d).filter((i) => mgr || visibleTo(i.assigned_to, uid));
        if (onlySpecial) tasks = tasks.filter((i) => isSpecialRecurrence(i.recurrence === "inherit" ? t.recurrence : i.recurrence));
        return { t, tasks };
      }).filter((x) => x.tasks.length > 0)
        .sort((a, b) => shiftOrder(a.t.shift) - shiftOrder(b.t.shift) || (a.t.due_time ?? "99").localeCompare(b.t.due_time ?? "99"));
      if (list.length) out.push({ date: d, list });
    }
    return out;
  }, [templates, items, team, days, start, onlySpecial, teams, isAdmin, leaderTeams, uid]);
  const teamOf = (id: string) => teams.find((t) => t.id === id);

  return (
    <div>
      <PageHeader title="Agenda" subtitle="Prévia exata das tarefas que vão aparecer em cada dia" />
      <div className="card mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div><label className="label">A partir de</label><input type="date" className="input" value={start} min={today} onChange={(e) => e.target.value && setStart(e.target.value)} /></div>
        <div><label className="label">Período</label>
          <select className="input" value={days} onChange={(e) => { const n = Number(e.target.value); setDays(n); if (n >= 90) setOnlySpecial(true); }}>
            {RANGES.map(([n, l]) => <option key={n} value={n}>{l}</option>)}
          </select></div>
        <div><label className="label">Equipe</label>
          <select className="input" value={team} onChange={(e) => setTeam(e.target.value)}>
            <option value="">Todas</option>{teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select></div>
        <label className="flex items-end gap-2 pb-2.5 text-sm"><input type="checkbox" checked={onlySpecial} onChange={(e) => setOnlySpecial(e.target.checked)} />Só quinzenais, mensais, anuais e únicas</label>
      </div>
      {loading ? <Spinner /> : schedule.length === 0 ? <Empty>Nenhuma tarefa programada no período.</Empty> : (
        <div className="space-y-4">
          {schedule.map(({ date, list }) => (
            <section key={date}>
              <h2 className="mb-2 text-sm font-bold capitalize text-slate-700">{fmtDate(date, { weekday: "long", day: "2-digit", month: "long", ...(days > 31 ? { year: "numeric" } : {}) })}</h2>
              <div className="space-y-2">
                {list.map(({ t, tasks }) => { const tm = teamOf(t.team_id); return (
                  <div key={t.id} className="rounded-2xl border border-slate-200 bg-white">
                    <div className="flex items-center justify-between gap-3 border-b border-slate-100 p-3">
                      <div className="min-w-0">
                        <div className="truncate font-semibold">{t.title}</div>
                        <div className="flex flex-wrap items-center gap-x-3 text-xs text-slate-500">
                          {tm && <span className="flex items-center gap-1.5"><TeamDot color={tm.color} />{tm.name}</span>}
                          <span>{t.shift}</span><span>{tasks.length} tarefa(s)</span>
                        </div>
                      </div>
                      {t.due_time && <span className="flex shrink-0 items-center gap-1 text-xs font-semibold text-slate-600"><Clock size={12} />{fmtTime(t.due_time)}</span>}
                    </div>
                    <ul className="divide-y divide-slate-50">
                      {tasks.map((i) => (
                        <li key={i.id} className="flex flex-wrap items-center gap-1.5 px-3 py-2 text-sm">
                          <span className="mr-1">{i.title}</span>
                          <PriorityBadge p={i.priority} hideMedia />
                          {i.recurrence !== "inherit" && <Chip className="bg-orange-100 text-orange-800"><CalendarClock size={11} />{recurrenceText(i)}</Chip>}
                          {i.due_time && <Chip><Clock size={11} />{fmtTime(i.due_time)}</Chip>}
                          {i.assigned_to?.length > 0 && <Chip className="bg-brand-50 text-brand-800"><User size={11} />{i.assigned_to.map((u) => nameOf(u).split(" ")[0]).join(", ")}</Chip>}
                        </li>
                      ))}
                    </ul>
                  </div>); })}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
