export type Role = "admin" | "colaborador";
export interface Profile { id: string; full_name: string; email: string; role: Role; active: boolean; created_at: string; }
export interface Team { id: string; name: string; description: string | null; color: string; active: boolean; created_at: string; }
export interface Member { team_id: string; user_id: string; is_leader: boolean; }
export type Recurrence = "daily" | "weekdays" | "weekly_days" | "weekly" | "monthly";
export interface Template {
  id: string; team_id: string; title: string; description: string | null; shift: string; due_time: string | null;
  recurrence: Recurrence; weekdays: number[]; month_day: number | null; start_date: string; active: boolean; created_at: string;
}
export interface TemplateItem { id: string; template_id: string; position: number; title: string; description: string | null; required: boolean; requires_note: boolean; }
export type RunStatus = "pendente" | "em_andamento" | "concluido";
export interface Run {
  id: string; template_id: string; team_id: string; run_date: string; title: string; shift: string; due_time: string | null;
  status: RunStatus; total_items: number; done_items: number; required_items: number; required_done: number;
  started_at: string | null; completed_at: string | null; completed_by: string | null;
}
export interface RunItem {
  id: string; run_id: string; position: number; title: string; description: string | null; required: boolean; requires_note: boolean;
  checked: boolean; checked_at: string | null; checked_by: string | null; note: string | null;
}
export interface LogRow { id: number; run_item_id: string; run_id: string; user_id: string | null; action: "concluido" | "desmarcado" | "observacao"; note: string | null; created_at: string; }
