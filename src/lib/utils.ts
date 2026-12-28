import type { Recurrence, Run, Template } from "./types";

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
export function dow(d: string): number { return new Date(d + "T12:00:00Z").getUTCDay(); }
export const WEEKDAYS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
export const WEEKDAYS_FULL = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];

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
  monthly: "Mensal",
};
export function recurrenceText(t: Pick<Template, "recurrence" | "weekdays" | "month_day">) {
  if (t.recurrence === "weekly_days") return t.weekdays.length ? t.weekdays.slice().sort().map((d) => WEEKDAYS[d]).join(", ") : "Nenhum dia";
  if (t.recurrence === "weekly") return "Semanal · " + (t.weekdays.length ? WEEKDAYS_FULL[t.weekdays[0]] : "—");
  if (t.recurrence === "monthly") return "Mensal · dia " + (t.month_day ?? 1);
  return RECURRENCE_LABEL[t.recurrence];
}
export function isDue(t: Pick<Template, "recurrence" | "weekdays" | "month_day" | "start_date" | "active">, d: string): boolean {
  if (!t.active || d < t.start_date) return false;
  const w = dow(d);
  switch (t.recurrence) {
    case "daily": return true;
    case "weekdays": return w >= 1 && w <= 5;
    case "weekly_days":
    case "weekly": return t.weekdays.includes(w);
    case "monthly": {
      const day = Number(d.slice(8, 10));
      const dt = new Date(d + "T12:00:00Z");
      const last = new Date(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth() + 1, 0)).getUTCDate();
      return day === Math.min(t.month_day ?? 1, last);
    }
  }
}

export type DisplayStatus = "Pendente" | "Em andamento" | "Concluído" | "Atrasado";
export function displayStatus(r: Pick<Run, "status" | "run_date" | "due_time">): DisplayStatus {
  if (r.status === "concluido") return "Concluído";
  const today = todayStr();
  if (r.run_date < today) return "Atrasado";
  if (r.run_date === today && r.due_time && nowTimeStr() > r.due_time.slice(0, 5)) return "Atrasado";
  return r.status === "em_andamento" ? "Em andamento" : "Pendente";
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
