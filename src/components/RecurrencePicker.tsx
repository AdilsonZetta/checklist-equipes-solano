import type { ItemRecurrence, ScheduleRule } from "../lib/types";
import { ITEM_RECURRENCE_LABEL, MONTHS, RECURRENCE_LABEL, WEEKDAYS } from "../lib/utils";

/** Editor de recorrência usado no checklist (modelo) e em cada tarefa. */
export function RecurrencePicker<R extends ItemRecurrence>({ value, onChange, allowInherit = false, inheritHint }: {
  value: ScheduleRule<R>; onChange: (v: ScheduleRule<R>) => void; allowInherit?: boolean; inheritHint?: string;
}) {
  const r = value.recurrence as ItemRecurrence;
  const set = (p: Partial<ScheduleRule<R>>) => onChange({ ...value, ...p });
  const single = r === "weekly" || r === "biweekly";
  const toggleDay = (d: number) => {
    if (single) return set({ weekdays: [d] } as Partial<ScheduleRule<R>>);
    const w = value.weekdays ?? [];
    set({ weekdays: w.includes(d) ? w.filter((x) => x !== d) : [...w, d].sort() } as Partial<ScheduleRule<R>>);
  };
  const labels: Record<string, string> = allowInherit ? ITEM_RECURRENCE_LABEL : RECURRENCE_LABEL;
  return (
    <div className="space-y-2">
      <select className="input" value={r} onChange={(e) => {
        const nr = e.target.value as R;
        const patch: Partial<ScheduleRule<R>> = { recurrence: nr };
        if ((nr === "weekly" || nr === "biweekly") && value.weekdays.length > 1) patch.weekdays = value.weekdays.slice(0, 1);
        if ((nr === "monthly" || nr === "yearly") && !value.month_day) patch.month_day = 1;
        if (nr === "yearly" && !value.year_month) patch.year_month = 1;
        set(patch);
      }}>
        {Object.keys(labels).map((k) => <option key={k} value={k}>{labels[k]}</option>)}
      </select>
      {r === "inherit" && inheritHint && <p className="text-xs text-slate-500">Atual do checklist: <b>{inheritHint}</b></p>}
      {(r === "weekly_days" || r === "weekly" || r === "biweekly") && (
        <div>
          <div className="flex gap-1">{WEEKDAYS.map((d, i) => (
            <button type="button" key={d} onClick={() => toggleDay(i)}
              className={"flex-1 rounded-lg py-2 text-xs font-semibold " + ((value.weekdays ?? []).includes(i) ? "bg-brand-700 text-white" : "bg-slate-100 text-slate-700")}>{d}</button>
          ))}</div>
          {r === "biweekly" && <p className="mt-1 text-xs text-slate-500">Uma semana sim, outra não, contando a partir da semana da data de início.</p>}
        </div>
      )}
      {r === "monthly" && (
        <div>
          <div className="flex items-center gap-2 text-sm">Todo dia
            <input type="number" min={1} max={31} className="input w-20" value={value.month_day ?? 1}
              onChange={(e) => set({ month_day: Math.min(31, Math.max(1, Number(e.target.value) || 1)) } as Partial<ScheduleRule<R>>)} />do mês</div>
          <p className="mt-1 text-xs text-slate-500">Em meses mais curtos, usa o último dia do mês.</p>
        </div>
      )}
      {r === "yearly" && (
        <div className="flex items-center gap-2 text-sm">Todo dia
          <input type="number" min={1} max={31} className="input w-20" value={value.month_day ?? 1}
            onChange={(e) => set({ month_day: Math.min(31, Math.max(1, Number(e.target.value) || 1)) } as Partial<ScheduleRule<R>>)} />de
          <select className="input flex-1" value={value.year_month ?? 1} onChange={(e) => set({ year_month: Number(e.target.value) } as Partial<ScheduleRule<R>>)}>
            {MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
          </select>
        </div>
      )}
      {r === "once" && (
        <div className="flex items-center gap-2 text-sm">Somente em
          <input type="date" className="input flex-1" value={value.once_date ?? ""} onChange={(e) => set({ once_date: e.target.value || null } as Partial<ScheduleRule<R>>)} /></div>
      )}
    </div>
  );
}
