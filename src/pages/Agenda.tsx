import { useEffect, useMemo, useState } from "react";
import { Clock } from "lucide-react";
import { supabase } from "../lib/supabase";
import { useTeams } from "../lib/data";
import type { Template } from "../lib/types";
import { addDays, fmtDate, fmtTime, isDue, recurrenceText, shiftOrder, todayStr } from "../lib/utils";
import { Empty, PageHeader, Spinner, TeamDot } from "../components/ui";

export default function Agenda() {
  const [templates, setTemplates] = useState<Template[]>([]);
  const [loading, setLoading] = useState(true);
  const [team, setTeam] = useState("");
  const [days, setDays] = useState(14);
  const { teams } = useTeams();
  useEffect(() => {
    supabase.from("chk_templates").select("*").eq("active", true).then(({ data }) => { setTemplates((data as Template[]) ?? []); setLoading(false); });
  }, []);
  const activeTeamIds = new Set(teams.map((t) => t.id));
  const schedule = useMemo(() => {
    const out: { date: string; list: Template[] }[] = [];
    const start = addDays(todayStr(), 1);
    for (let i = 0; i < days; i++) {
      const d = addDays(start, i);
      const list = templates.filter((t) => activeTeamIds.has(t.team_id) && (!team || t.team_id === team) && isDue(t, d))
        .sort((a, b) => shiftOrder(a.shift) - shiftOrder(b.shift) || (a.due_time ?? "99").localeCompare(b.due_time ?? "99"));
      if (list.length) out.push({ date: d, list });
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [templates, team, days, teams]);
  const teamOf = (id: string) => teams.find((t) => t.id === id);

  return (
    <div>
      <PageHeader title="Agenda" subtitle="Próximos checklists programados" />
      <div className="mb-4 flex flex-wrap gap-2">
        <select className="input w-auto" value={team} onChange={(e) => setTeam(e.target.value)}>
          <option value="">Todas as equipes</option>
          {teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
        <select className="input w-auto" value={days} onChange={(e) => setDays(Number(e.target.value))}>
          <option value={7}>Próximos 7 dias</option><option value={14}>Próximos 14 dias</option><option value={31}>Próximos 31 dias</option>
        </select>
      </div>
      {loading ? <Spinner /> : schedule.length === 0 ? <Empty>Nenhum checklist programado no período.</Empty> : (
        <div className="space-y-4">
          {schedule.map(({ date, list }) => (
            <section key={date}>
              <h2 className="mb-2 text-sm font-bold capitalize text-slate-700">{fmtDate(date, { weekday: "long", day: "2-digit", month: "long" })}</h2>
              <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white">
                {list.map((t) => { const tm = teamOf(t.team_id); return (
                  <div key={t.id} className="flex items-center justify-between gap-3 p-3">
                    <div className="min-w-0">
                      <div className="truncate font-medium">{t.title}</div>
                      <div className="flex flex-wrap items-center gap-x-3 text-xs text-slate-500">
                        {tm && <span className="flex items-center gap-1.5"><TeamDot color={tm.color} />{tm.name}</span>}
                        <span>{t.shift}</span><span>{recurrenceText(t)}</span>
                      </div>
                    </div>
                    {t.due_time && <span className="flex shrink-0 items-center gap-1 text-xs font-semibold text-slate-600"><Clock size={12} />{fmtTime(t.due_time)}</span>}
                  </div>); })}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
