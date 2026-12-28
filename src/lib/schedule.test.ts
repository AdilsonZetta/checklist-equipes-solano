import { describe, expect, it } from "vitest";
import { dueItems, isItemAvailable, itemIsDue, ruleIsDue, visibleTo, type ItemLike, type TemplateLike } from "./schedule";
import type { Recurrence, ScheduleRule } from "./types";

const rule = (recurrence: Recurrence, p: Partial<ScheduleRule> = {}): ScheduleRule => ({ recurrence, weekdays: [], month_day: null, year_month: null, once_date: null, ...p });
const tpl = (p: Partial<TemplateLike> = {}): TemplateLike => ({ ...rule("daily"), start_date: "2026-01-01", end_date: null, active: true, ...p });
const item = (p: Partial<ItemLike> = {}): ItemLike => ({ recurrence: "inherit", weekdays: [], month_day: null, year_month: null, once_date: null, start_date: null, active: true, ...p });
const days = (from: string, n: number) => Array.from({ length: n }, (_, i) => { const d = new Date(from + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + i); return d.toISOString().slice(0, 10); });
const firing = (r: ScheduleRule, from: string, n: number, anchor: string | null = null) => days(from, n).filter((d) => ruleIsDue(r, anchor, d));

describe("ruleIsDue", () => {
  it("diária: todos os dias", () => { expect(firing(rule("daily"), "2026-12-28", 10)).toHaveLength(10); });
  it("dias úteis: segunda a sexta", () => {
    expect(firing(rule("weekdays"), "2026-12-28", 7)).toEqual(["2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01"]);
  });
  it("dias específicos: seg e qua", () => {
    expect(firing(rule("weekly_days", { weekdays: [1, 3] }), "2026-12-28", 14)).toEqual(["2026-12-28", "2026-12-30", "2027-01-04", "2027-01-06"]);
  });
  it("semanal: toda segunda", () => {
    expect(firing(rule("weekly", { weekdays: [1] }), "2026-12-28", 21)).toEqual(["2026-12-28", "2027-01-04", "2027-01-11"]);
  });
  it("quinzenal: segunda sim, segunda não, ancorado na data de início", () => {
    expect(firing(rule("biweekly", { weekdays: [1] }), "2026-12-28", 50, "2026-12-28")).toEqual(["2026-12-28", "2027-01-11", "2027-01-25", "2027-02-08"]);
    // âncora no meio da semana (qua 30/12): mesma semana ISO vale
    expect(firing(rule("biweekly", { weekdays: [5] }), "2026-12-28", 30, "2026-12-30")).toEqual(["2027-01-01", "2027-01-15"]);
  });
  it("não dispara antes da data de início", () => {
    expect(firing(rule("daily"), "2026-12-25", 5, "2026-12-28")).toEqual(["2026-12-28", "2026-12-29"]);
  });
  it("mensal: dia 31 cai no último dia dos meses curtos", () => {
    expect(firing(rule("monthly", { month_day: 31 }), "2027-01-01", 120)).toEqual(["2027-01-31", "2027-02-28", "2027-03-31", "2027-04-30"]);
    expect(firing(rule("monthly", { month_day: 15 }), "2027-01-01", 60)).toEqual(["2027-01-15", "2027-02-15"]);
  });
  it("anual: dia e mês específicos", () => {
    expect(firing(rule("yearly", { month_day: 28, year_month: 12 }), "2026-01-01", 800)).toEqual(["2026-12-28", "2027-12-28"]);
    expect(firing(rule("yearly", { month_day: 15, year_month: 1 }), "2026-12-01", 400)).toEqual(["2027-01-15"]);
  });
  it("anual 29/02 vira 28/02 em ano não bissexto", () => {
    expect(firing(rule("yearly", { month_day: 29, year_month: 2 }), "2027-02-01", 40)).toEqual(["2027-02-28"]);
    expect(firing(rule("yearly", { month_day: 29, year_month: 2 }), "2028-02-01", 40)).toEqual(["2028-02-29"]);
  });
  it("única: só na data", () => {
    expect(firing(rule("once", { once_date: "2027-01-05" }), "2026-12-28", 30)).toEqual(["2027-01-05"]);
    expect(ruleIsDue(rule("once", { once_date: "2026-12-20" }), "2026-12-28", "2026-12-20")).toBe(true);
  });
});

describe("tarefas com recorrência própria (override)", () => {
  const t = tpl({ start_date: "2026-12-01" });
  const items = [
    ...[1, 2, 3, 4, 5].map((n) => ({ ...item(), id: "d" + n })),
    { ...item({ recurrence: "weekly", weekdays: [1] }), id: "seg" },
    { ...item({ recurrence: "yearly", month_day: 28, year_month: 12 }), id: "anual" },
  ];
  it("5 diárias todo dia; semanal só na segunda; anual só em 28/12", () => {
    expect(dueItems(t, items, "2026-12-28").map((i) => i.id)).toEqual(["d1", "d2", "d3", "d4", "d5", "seg", "anual"]);
    expect(dueItems(t, items, "2026-12-29").map((i) => i.id)).toEqual(["d1", "d2", "d3", "d4", "d5"]);
    expect(dueItems(t, items, "2027-01-04").map((i) => i.id)).toEqual(["d1", "d2", "d3", "d4", "d5", "seg"]);
  });
  it("modelo só com tarefas especiais não gera checklist vazio", () => {
    const only = [{ ...item({ recurrence: "yearly", month_day: 15, year_month: 6 }), id: "x" }];
    expect(dueItems(t, only, "2026-12-28")).toHaveLength(0);
    expect(dueItems(t, only, "2027-06-15")).toHaveLength(1);
  });
  it("herda a recorrência do checklist (semanal de sexta)", () => {
    const tw = tpl({ ...rule("weekly", { weekdays: [5] }), start_date: "2026-12-01" });
    expect(itemIsDue(tw, item(), "2027-01-01")).toBe(true);
    expect(itemIsDue(tw, item(), "2026-12-31")).toBe(false);
    expect(itemIsDue(tw, item({ recurrence: "daily" }), "2026-12-31")).toBe(true);
  });
  it("tarefa pausada, checklist pausado, fora do período", () => {
    expect(itemIsDue(t, item({ active: false }), "2026-12-28")).toBe(false);
    expect(itemIsDue(tpl({ active: false }), item(), "2026-12-28")).toBe(false);
    expect(itemIsDue(tpl({ start_date: "2027-01-01" }), item(), "2026-12-28")).toBe(false);
    expect(itemIsDue(tpl({ end_date: "2026-12-27" }), item(), "2026-12-28")).toBe(false);
  });
  it("quinzenal na tarefa usa a data de início própria", () => {
    const it2 = item({ recurrence: "biweekly", weekdays: [1], start_date: "2027-01-04" });
    expect(days("2026-12-28", 30).filter((d) => itemIsDue(t, it2, d))).toEqual(["2027-01-04", "2027-01-18"]);
  });
});

describe("responsável", () => {
  it("sem responsável = equipe toda; com responsável = só a pessoa", () => {
    expect(visibleTo([], "u1")).toBe(true);
    expect(visibleTo(null, "u1")).toBe(true);
    expect(visibleTo(["u1", "u2"], "u2")).toBe(true);
    expect(visibleTo(["u1"], "u2")).toBe(false);
  });
});

describe("horário de liberação (isItemAvailable)", () => {
  const now = { date: "2026-12-28", time: "14:30" };
  it("dia anterior: sempre liberada (tarefa atrasada pode ser concluída)", () => {
    expect(isItemAvailable("2026-12-27", "20:30", now)).toBe(true);
    expect(isItemAvailable("2026-12-27", null, now)).toBe(true);
  });
  it("hoje antes do horário: bloqueada", () => {
    expect(isItemAvailable("2026-12-28", "20:30", now)).toBe(false);
    expect(isItemAvailable("2026-12-28", "14:31:00", now)).toBe(false);
  });
  it("hoje no minuto exato e depois: liberada", () => {
    expect(isItemAvailable("2026-12-28", "14:30:00", now)).toBe(true);
    expect(isItemAvailable("2026-12-28", "08:00", now)).toBe(true);
    expect(isItemAvailable("2026-12-28", "20:30", { date: "2026-12-28", time: "20:30" })).toBe(true);
  });
  it("hoje sem horário: liberada", () => { expect(isItemAvailable("2026-12-28", null, now)).toBe(true); });
  it("dia futuro: bloqueada", () => {
    expect(isItemAvailable("2026-12-29", null, now)).toBe(false);
    expect(isItemAvailable("2026-12-29", "00:00", now)).toBe(false);
  });
});
