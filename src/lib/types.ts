export type Role = "admin" | "colaborador";
export interface Profile { id: string; full_name: string; email: string; role: Role; active: boolean; created_at: string; }
export interface Team { id: string; name: string; description: string | null; color: string; active: boolean; created_at: string; }
export interface Member { team_id: string; user_id: string; is_leader: boolean; }
export type Recurrence = "daily" | "weekdays" | "weekly_days" | "weekly" | "biweekly" | "monthly" | "yearly" | "once";
export type ItemRecurrence = Recurrence | "inherit";
export type Priority = "baixa" | "media" | "alta" | "critica";
export type ItemStatus = "pending" | "done" | "issue" | "na";

/** Regra de agendamento (mesmos campos no modelo e na tarefa). */
export interface ScheduleRule<R extends string = Recurrence> {
  recurrence: R; weekdays: number[]; month_day: number | null; year_month: number | null; once_date: string | null;
}
export interface Template extends ScheduleRule {
  id: string; team_id: string; title: string; description: string | null; shift: string; due_time: string | null;
  start_date: string; end_date: string | null; active: boolean; created_at: string; available_from: string | null;
}
export interface TemplateItem extends ScheduleRule<ItemRecurrence> {
  id: string; template_id: string; position: number; title: string; description: string | null; required: boolean; requires_note: boolean;
  start_date: string | null; assigned_to: string[]; priority: Priority; due_time: string | null; instructions: string | null; active: boolean; available_from: string | null;
}
export type RunStatus = "pendente" | "em_andamento" | "concluido";
export interface Run {
  id: string; template_id: string; team_id: string; run_date: string; title: string; shift: string; due_time: string | null;
  status: RunStatus; total_items: number; done_items: number; required_items: number; required_done: number;
  issue_items: number; na_items: number; available_from: string | null;
  started_at: string | null; completed_at: string | null; completed_by: string | null;
}
export interface RunItem {
  id: string; run_id: string; template_item_id: string | null; position: number; title: string; description: string | null; required: boolean; requires_note: boolean;
  status: ItemStatus; checked: boolean; checked_at: string | null; checked_by: string | null; note: string | null;
  priority: Priority; due_time: string | null; instructions: string | null; assigned_to: string[]; available_from: string | null;
}
export type LogAction = "concluido" | "desmarcado" | "observacao" | "problema" | "nao_aplica";
export interface LogRow { id: number; run_item_id: string; run_id: string; user_id: string | null; action: LogAction; note: string | null; created_at: string; }
