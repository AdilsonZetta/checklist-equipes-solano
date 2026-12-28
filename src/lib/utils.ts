import type { ItemRecurrence, ItemStatus, Priority, Recurrence, Run, ScheduleRule } from "./types";
import { useEffect, useState } from "react";
import { dayOfWeek, type SpNow } from "./schedule";

const TZ = "America/Sao_Paulo";

export function todayStr(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}
export function nowTimeStr(): string {
  return new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date());
}
export function addDays(d: string, n: number): string {
  const dt = new Date(d + "T12:00:00Z");
  dt.setUTCDate(dt.getUTCDate() + n);
  return dt.toISOString().slice(0, 10);
}
export const dow = dayOfWeek;
export const WEEKDAYS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
export const WEEKDAYS_FULL = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
export const MONTHS = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];

export function fmtDate(d: string, opts: Intl.DateTimeFormatOptions = { weekday: "short", day: "2-digit", month: "2-digit" }) {
  return new Date(d + "T12:00:00Z").toLocaleDateString("pt-BR", { ...opts, timeZone: "UTC" });
}
export function fmtDateTime(iso: string | null) {
  if (!iso) return "";
  return new Date(iso).toLocaleString("pt-BR", { timeZone: TZ, day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
}
export function fmtTime(t: string | null) { return t ? t.slice(0, 5) : ""; }

export const RECURRENCE_LABEL: Record<Recurrence, string> = {
  daily: "Diária",
  weekdays: "Dias úteis (Seg–Sex)",
  weekly_days: "Dias específicos da semana",
  weekly: "Semanal",
  biweekly: "Quinzenal (a cada 2 semanas)",
  monthly: "Mensal (dia do mês)",
  yearly: "Anual (dia e mês)",
  once: "Única / avulsa (data específica)",
};
export const ITEM_RECURRENCE_LABEL: Record<ItemRecurrence, string> = { inherit: "Igual ao checklist", ...RECURRENCE_LABEL };

export function recurrenceText(t: ScheduleRule<ItemRecurrence>): string {
  const wd = t.weekdays ?? [];
  switch (t.recurrence) {
    case "inherit": return "Igual ao checklist";
    case "weekly_days": return wd.length ? wd.slice().sort().map((d) => WEEKDAYS[d]).join(", ") : "Nenhum dia";
    case "weekly": return "Semanal · " + (wd.length ? wd.slice().sort().map((d) => WEEKDAYS_FULL[d]).join(", ") : "—");
    case "biweekly": return "Quinzenal · " + (wd.length ? wd.slice().sort().map((d) => WEEKDAYS_FULL[d]).join(", ") : "—");
    case "monthly": return "Mensal · dia " + (t.month_day ?? 1);
    case "yearly": return "Anual · " + String(t.month_day ?? 1).padStart(2, "0") + " de " + MONTHS[(t.year_month ?? 1) - 1];
    case "once": return "Única · " + (t.once_date ? fmtDate(t.once_date, { day: "2-digit", month: "2-digit", year: "numeric" }) : "—");
    default: return RECURRENCE_LABEL[t.recurrence];
  }
}
/** Recorrência que não é "todo dia" — destaque visual na agenda. */
export function isSpecialRecurrence(r: ItemRecurrence) { return r === "biweekly" || r === "monthly" || r === "yearly" || r === "once"; }

export const PRIORITY_LABEL: Record<Priority, string> = { baixa: "Baixa", media: "Média", alta: "Alta", critica: "Crítica" };
export const PRIORITY_STYLE: Record<Priority, string> = {
  baixa: "bg-slate-100 text-slate-600",
  media: "bg-sky-100 text-sky-800",
  alta: "bg-orange-100 text-orange-800",
  critica: "bg-red-600 text-white",
};
export const PRIORITY_ORDER: Record<Priority, number> = { critica: 0, alta: 1, media: 2, baixa: 3 };

export const ITEM_STATUS_LABEL: Record<ItemStatus, string> = { pending: "Pendente", done: "Concluída", issue: "Com problema", na: "N/A" };
export const ITEM_STATUS_STYLE: Record<ItemStatus, string> = {
  pending: "bg-slate-100 text-slate-700",
  done: "bg-emerald-100 text-emerald-800",
  issue: "bg-red-100 text-red-700",
  na: "bg-slate-200 text-slate-600",
};

export type DisplayStatus = "Pendente" | "Em andamento" | "Concluído" | "Atrasado";
export function displayStatus(r: Pick<Run, "status" | "run_date" | "due_time">): DisplayStatus {
  if (r.status === "concluido") return "Concluído";
  const today = todayStr();
  if (r.run_date < today) return "Atrasado";
  if (r.run_date === today && r.due_time && nowTimeStr() > r.due_time.slice(0, 5)) return "Atrasado";
  return r.status === "em_andamento" ? "Em andamento" : "Pendente";
}
/** Tarefa pendente cujo horário limite próprio já passou. */
export function itemLate(runDate: string, status: ItemStatus, due: string | null): boolean {
  if (status !== "pending") return false;
  const today = todayStr();
  if (runDate < today) return true;
  return runDate === today && !!due && nowTimeStr() > due.slice(0, 5);
}
export const STATUS_STYLE: Record<DisplayStatus, string> = {
  "Pendente": "bg-slate-100 text-slate-700",
  "Em andamento": "bg-amber-100 text-amber-800",
  "Concluído": "bg-emerald-100 text-emerald-800",
  "Atrasado": "bg-red-100 text-red-700",
};
export function pct(done: number, total: number) { return total ? Math.round((done / total) * 100) : 0; }

export const SHIFTS = ["Abertura", "Manhã", "Tarde", "Noite", "Fechamento", "Geral"];
export function shiftOrder(s: string) { const i = SHIFTS.indexOf(s); return i === -1 ? 99 : i; }

export function downloadCsv(name: string, rows: string[][]) {
  const csv = rows.map((r) => r.map((c) => '"' + String(c ?? "").replace(/"/g, '""') + '"').join(";")).join("\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" }));
  a.download = name; a.click();
}

export function nowSp(): SpNow { return { date: todayStr(), time: nowTimeStr() }; }
/** Relógio de Brasília que se atualiza sozinho (padrão: a cada 30 s) para liberar tarefas no minuto certo. */
export function useSpNow(intervalMs = 30000): SpNow {
  const [now, setNow] = useState<SpNow>(nowSp);
  useEffect(() => {
    const tick = () => setNow((p) => { const n = nowSp(); return n.date === p.date && n.time === p.time ? p : n; });
    const t = setInterval(tick, intervalMs);
    const onVis = () => tick();
    document.addEventListener("visibilitychange", onVis);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", onVis); };
  }, [intervalMs]);
  return now;
}
