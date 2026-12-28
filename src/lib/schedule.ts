import type { ItemRecurrence, Recurrence, ScheduleRule } from "./types";

/**
 * Motor de recorrência — espelha chk_private.task_is_due / item_is_due no Supabase.
 * Datas sempre no formato YYYY-MM-DD (dia local de Brasília).
 */
function parts(d: string) { return { y: Number(d.slice(0, 4)), m: Number(d.slice(5, 7)), day: Number(d.slice(8, 10)) }; }
function toUtc(d: string) { const p = parts(d); return Date.UTC(p.y, p.m - 1, p.day); }
export function dayOfWeek(d: string): number { return new Date(toUtc(d)).getUTCDay(); }
export function lastDayOfMonth(y: number, m: number): number { return new Date(Date.UTC(y, m, 0)).getUTCDate(); }
/** Segunda-feira da semana da data (semana ISO). */
export function mondayOf(d: string): number { const w = dayOfWeek(d); return toUtc(d) - ((w + 6) % 7) * 86400000; }

export function ruleIsDue(rule: ScheduleRule<Recurrence>, anchor: string | null, d: string): boolean {
  if (rule.recurrence !== "once" && anchor && d < anchor) return false;
  const w = dayOfWeek(d);
  const { y, m, day } = parts(d);
  switch (rule.recurrence) {
    case "daily": return true;
    case "weekdays": return w >= 1 && w <= 5;
    case "weekly_days":
    case "weekly": return rule.weekdays.includes(w);
    case "biweekly": {
      if (!rule.weekdays.includes(w)) return false;
      const weeks = Math.round((mondayOf(d) - mondayOf(anchor ?? d)) / (7 * 86400000));
      return ((weeks % 2) + 2) % 2 === 0;
    }
    case "monthly": return day === Math.min(rule.month_day ?? 1, lastDayOfMonth(y, m));
    case "yearly": return m === (rule.year_month ?? 1) && day === Math.min(rule.month_day ?? 1, lastDayOfMonth(y, m));
    case "once": return !!rule.once_date && d === rule.once_date;
    default: return false;
  }
}

export interface TemplateLike extends ScheduleRule<Recurrence> { start_date: string; end_date: string | null; active: boolean; }
export interface ItemLike extends ScheduleRule<ItemRecurrence> { start_date: string | null; active: boolean; }

/** Regra efetiva da tarefa ("inherit" = usa a do checklist). */
export function effectiveRule(t: TemplateLike, i: ItemLike): { rule: ScheduleRule<Recurrence>; anchor: string } {
  if (i.recurrence === "inherit") return { rule: t, anchor: t.start_date };
  return { rule: { ...i, recurrence: i.recurrence }, anchor: i.start_date ?? t.start_date };
}

export function itemIsDue(t: TemplateLike, i: ItemLike, d: string): boolean {
  if (!t.active || !i.active) return false;
  if (d < t.start_date || (t.end_date && d > t.end_date)) return false;
  const { rule, anchor } = effectiveRule(t, i);
  return ruleIsDue(rule, anchor, d);
}

/** Tarefas que caem na data — o checklist do dia só existe se esta lista não for vazia. */
export function dueItems<I extends ItemLike>(t: TemplateLike, items: I[], d: string): I[] {
  return items.filter((i) => itemIsDue(t, i, d));
}

/** Visibilidade para colaborador: tarefa da equipe toda (sem responsável) ou atribuída a ele. */
export function visibleTo(assigned: string[] | null | undefined, userId: string): boolean {
  return !assigned || assigned.length === 0 || assigned.includes(userId);
}

/** Próxima data (>= from) em que a tarefa cai, procurando até maxDays dias. */
export function nextOccurrence(t: TemplateLike, i: ItemLike, from: string, maxDays = 800): string | null {
  let ms = Date.UTC(Number(from.slice(0, 4)), Number(from.slice(5, 7)) - 1, Number(from.slice(8, 10)));
  for (let k = 0; k < maxDays; k++, ms += 86400000) {
    const d = new Date(ms).toISOString().slice(0, 10);
    if (itemIsDue(t, i, d)) return d;
  }
  return null;
}

/** Valida se a regra está completa; devolve a mensagem de erro ou null. */
export function ruleError(r: ScheduleRule<ItemRecurrence>): string | null {
  if ((r.recurrence === "weekly_days" || r.recurrence === "weekly" || r.recurrence === "biweekly") && !r.weekdays.length) return "selecione o(s) dia(s) da semana";
  if ((r.recurrence === "monthly" || r.recurrence === "yearly") && !r.month_day) return "informe o dia do mês";
  if (r.recurrence === "yearly" && !r.year_month) return "informe o mês";
  if (r.recurrence === "once" && !r.once_date) return "informe a data";
  return null;
}

/** Data e hora atuais em Brasília ("YYYY-MM-DD", "HH:MM"). */
export interface SpNow { date: string; time: string }

/**
 * Horário de liberação: a tarefa só pode ser marcada a partir de availableFrom no dia do checklist.
 * Dias anteriores (atrasadas) ficam liberados; dias futuros ficam bloqueados.
 */
export function isItemAvailable(runDate: string, availableFrom: string | null | undefined, now: SpNow): boolean {
  if (runDate < now.date) return true;
  if (runDate > now.date) return false;
  if (!availableFrom) return true;
  return now.time >= availableFrom.slice(0, 5);
}
