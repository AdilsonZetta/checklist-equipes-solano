import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { AlertTriangle, ArrowLeft, Ban, Lock, Pencil, RefreshCw, Check, ChevronDown, ChevronUp, Clock, HelpCircle, MessageSquare, RotateCcw, ScrollText, User } from "lucide-react";
import { useAuth } from "../auth";
import { errMsg, supabase } from "../lib/supabase";
import { useProfiles } from "../lib/data";
import type { ItemStatus, LogRow, Run, RunItem } from "../lib/types";
import { isItemAvailable, visibleTo } from "../lib/schedule";
import { useSpNow, displayStatus, fmtDate, fmtDateTime, fmtTime, itemLate, pct, todayStr } from "../lib/utils";
import { Badge, Chip, ErrorBox, ItemStatusBadge, PriorityBadge, Progress, Spinner } from "../components/ui";

type NoteMode = "note" | "issue" | "done";
const ACTION_TEXT: Record<LogRow["action"], string> = { concluido: "concluiu", desmarcado: "reabriu", observacao: "comentou em", problema: "marcou com problema", nao_aplica: "marcou N/A" };
const CARD: Record<ItemStatus, string> = { pending: "border-slate-200 bg-white", done: "border-emerald-200 bg-emerald-50/50", issue: "border-red-300 bg-red-50/60", na: "border-slate-200 bg-slate-50" };

export default function RunDetail() {
  const { id } = useParams();
  const [sp] = useSearchParams();
  const { session, isAdmin, leaderTeams } = useAuth();
  const uid = session?.user.id ?? "";
  const [run, setRun] = useState<Run | null>(null);
  const [items, setItems] = useState<RunItem[]>([]);
  const [log, setLog] = useState<LogRow[]>([]);
  const [showLog, setShowLog] = useState(false);
  const [note, setNote] = useState<{ id: string; mode: NoteMode } | null>(null);
  const [noteDraft, setNoteDraft] = useState("");
  const [help, setHelp] = useState<string | null>(null);
  const [who, setWho] = useState(sp.get("minhas") ? "me" : "");
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [syncMsg, setSyncMsg] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const { nameOf } = useProfiles();
  const now = useSpNow();

  const load = useCallback(async () => {
    if (!id) return;
    const [r, i, l] = await Promise.all([
      supabase.from("chk_runs").select("*").eq("id", id).maybeSingle(),
      supabase.from("chk_run_items").select("*").eq("run_id", id).order("position"),
      supabase.from("chk_run_item_log").select("*").eq("run_id", id).order("created_at", { ascending: false }),
    ]);
    setRun((r.data as Run) ?? null);
    setItems((i.data as RunItem[]) ?? []);
    setLog((l.data as LogRow[]) ?? []);
  }, [id]);
  useEffect(() => { load(); }, [load]);

  const manager = !!run && (isAdmin || leaderTeams.includes(run.team_id));
  const assignees = useMemo(() => [...new Set(items.flatMap((i) => i.assigned_to ?? []))], [items]);
  const shown = useMemo(() => items.filter((it) => {
    if (!manager) return visibleTo(it.assigned_to, uid);
    if (who === "me") return visibleTo(it.assigned_to, uid);
    if (who === "team") return !it.assigned_to?.length;
    if (who) return it.assigned_to?.includes(who);
    return true;
  }), [items, manager, who, uid]);

  async function setStatus(it: RunItem, status: ItemStatus, newNote?: string) {
    setErr(null);
    if (status !== "pending" && run && !isItemAvailable(run.run_date, it.available_from, now)) {
      setErr(it.available_from ? "Esta tarefa só fica disponível para marcação a partir das " + fmtTime(it.available_from) + "." : "Esta tarefa ainda não está disponível.");
      return;
    }
    if (status === "done" && it.requires_note && !(newNote ?? it.note)?.trim()) { setNote({ id: it.id, mode: "done" }); setNoteDraft(it.note ?? ""); return; }
    if (status === "issue" && !(newNote ?? "").trim()) { setNote({ id: it.id, mode: "issue" }); setNoteDraft(it.note ?? ""); return; }
    setBusy(it.id);
    const patch: Partial<RunItem> = { status };
    if (newNote !== undefined) patch.note = newNote.trim() || null;
    setItems((xs) => xs.map((x) => (x.id === it.id ? { ...x, ...patch } : x)));
    const { error } = await supabase.from("chk_run_items").update(patch).eq("id", it.id);
    if (error) setErr(errMsg(error)); else setNote(null);
    await load(); setBusy(null);
  }
  async function saveNoteOnly(it: RunItem) {
    setErr(null); setBusy(it.id);
    const { error } = await supabase.from("chk_run_items").update({ note: noteDraft.trim() || null }).eq("id", it.id);
    if (error) setErr(errMsg(error)); else setNote(null);
    await load(); setBusy(null);
  }

  async function syncToday() {
    if (!run) return;
    setErr(null); setSyncMsg(null); setSyncing(true);
    const { data, error } = await supabase.rpc("chk_sync_today_run", { p_template: run.template_id });
    if (error) setErr(errMsg(error));
    else {
      const r = data as { run_id: string | null; added: number; updated: number; removed: number };
      setSyncMsg(r.run_id ? "Checklist atualizado com o modelo: " + r.added + " nova(s), " + r.updated + " atualizada(s), " + r.removed + " removida(s). Tarefas já marcadas foram mantidas." : "Nenhuma tarefa do modelo cai hoje.");
      await load();
    }
    setSyncing(false);
  }

  if (!run) return <Spinner />;
  const st = displayStatus(run);
  const future = run.run_date > todayStr();
  const itemTitle = (rid: string) => items.find((x) => x.id === rid)?.title ?? "item";
  const sDone = shown.filter((i) => i.status !== "pending").length;

  return (
    <div className="mx-auto max-w-2xl">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <Link to="/hoje" className="inline-flex items-center gap-1 text-sm text-slate-600"><ArrowLeft size={16} />Voltar</Link>
        {manager && (
          <div className="flex flex-wrap gap-2">
            {run.run_date === todayStr() && <button onClick={syncToday} disabled={syncing} className="btn btn-ghost px-3 py-1.5 text-xs" title="Aplica neste checklist as últimas mudanças do modelo"><RefreshCw size={14} className={syncing ? "animate-spin" : ""} />Atualizar checklist de hoje</button>}
            <Link to={"/modelo/" + run.template_id + "?voltar=" + encodeURIComponent("/execucao/" + run.id)} className="btn btn-primary px-3 py-1.5 text-xs"><Pencil size={14} />Editar tarefas</Link>
          </div>
        )}
      </div>
      {syncMsg && <div className="mb-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">✓ {syncMsg}</div>}
      <div className="card mb-4">
        <div className="mb-1 flex items-start justify-between gap-2"><h1 className="text-lg font-bold">{run.title}</h1><Badge status={st} /></div>
        <div className="mb-3 flex flex-wrap gap-x-3 text-xs text-slate-500">
          <span>{fmtDate(run.run_date, { weekday: "long", day: "2-digit", month: "2-digit" })}</span><span>{run.shift}</span>
          {run.available_from && <span className="flex items-center gap-1"><Lock size={12} />disponível a partir das {fmtTime(run.available_from)}</span>}
          {run.due_time && <span className="flex items-center gap-1"><Clock size={12} />prazo {fmtTime(run.due_time)}</span>}
        </div>
        <div className="mb-1 flex justify-between text-sm font-semibold"><span>{sDone}/{shown.length} — {pct(sDone, shown.length)}%{shown.length !== items.length ? " (suas)" : ""}</span>
          {run.required_items > 0 && <span className="text-slate-500">obrigatórias {run.required_done}/{run.required_items}</span>}</div>
        <Progress done={sDone} total={shown.length} />
        <div className="mt-2 flex flex-wrap gap-x-4 text-xs">
          {run.issue_items > 0 && <span className="flex items-center gap-1 font-semibold text-red-600"><AlertTriangle size={12} />{run.issue_items} com problema</span>}
          {run.na_items > 0 && <span className="text-slate-500">{run.na_items} N/A</span>}
          {run.completed_at && <span className="text-emerald-700">Finalizado em {fmtDateTime(run.completed_at)} por {nameOf(run.completed_by)}</span>}
        </div>
      </div>
      {manager && assignees.length > 0 && (
        <div className="mb-3 flex items-center gap-2">
          <User size={16} className="text-slate-500" />
          <select className="input w-auto py-2" value={who} onChange={(e) => setWho(e.target.value)}>
            <option value="">Todas as tarefas</option><option value="me">Só as minhas</option><option value="team">Equipe toda (sem responsável)</option>
            {assignees.map((u) => <option key={u} value={u}>{nameOf(u)}</option>)}
          </select>
        </div>
      )}
      <ErrorBox msg={err} />
      {future && <div className="mb-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-800">Checklist de data futura — as tarefas poderão ser ticadas no dia.</div>}
      {shown.length === 0 && <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-500">Nenhuma tarefa para este filtro.</div>}
      <ul className="space-y-2">
        {shown.map((it) => {
          const locked = it.status === "pending" && !future && !isItemAvailable(run.run_date, it.available_from, now);
          const late = !locked && itemLate(run.run_date, it.status, it.due_time ?? run.due_time);
          const editing = note?.id === it.id;
          return (
          <li key={it.id} className={"rounded-2xl border p-3 shadow-sm transition " + (locked ? "border-dashed border-slate-300 bg-slate-50/80" : CARD[it.status]) + (late ? " ring-1 ring-red-200" : "")}>
            <div className="flex items-start gap-3">
              <button disabled={busy === it.id || future || locked} title={locked ? "Disponível às " + fmtTime(it.available_from) : undefined} onClick={() => setStatus(it, it.status === "done" ? "pending" : "done")} aria-label={it.status === "done" ? "Desmarcar" : "Concluir"}
                className={"flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border-2 transition active:scale-90 " +
                  (it.status === "done" ? "border-emerald-500 bg-emerald-500 text-white" : it.status === "issue" ? "border-red-500 bg-red-500 text-white" : it.status === "na" ? "border-slate-400 bg-slate-300 text-white" : locked ? "cursor-not-allowed border-slate-300 bg-slate-100 text-slate-400" : "border-slate-300 bg-white text-transparent hover:border-brand-500")}>
                {locked ? <Lock size={18} /> : it.status === "issue" ? <AlertTriangle size={20} strokeWidth={2.5} /> : it.status === "na" ? <Ban size={20} /> : <Check size={22} strokeWidth={3} />}
              </button>
              <div className="min-w-0 flex-1">
                <div className={"font-medium " + (it.status === "done" || it.status === "na" ? "text-slate-500 line-through" : locked ? "text-slate-500" : "text-slate-900")}>
                  {it.title}{it.required && <span className="ml-1 text-red-500" title="Obrigatória">*</span>}
                </div>
                <div className="mt-0.5 flex flex-wrap items-center gap-1">
                  {locked && <Chip className="bg-slate-800 text-white">🔒 Disponível às {fmtTime(it.available_from)}</Chip>}
                  <PriorityBadge p={it.priority} hideMedia />
                  {it.status !== "pending" && <ItemStatusBadge s={it.status} />}
                  {it.due_time && <Chip className={late ? "bg-red-100 text-red-700" : ""}><Clock size={11} />até {fmtTime(it.due_time)}</Chip>}
                  {!it.due_time && late && <Chip className="bg-red-100 text-red-700">Atrasada</Chip>}
                  {it.assigned_to?.length > 0 && <Chip className="bg-brand-50 text-brand-800"><User size={11} />{it.assigned_to.map((u) => (u === uid ? "Você" : nameOf(u).split(" ")[0])).join(", ")}</Chip>}
                </div>
                {it.description && <div className="mt-1 text-xs text-slate-500">{it.description}</div>}
                {it.instructions && (
                  <button onClick={() => setHelp(help === it.id ? null : it.id)} className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-brand-700">
                    <HelpCircle size={13} />Como fazer{help === it.id ? <ChevronUp size={13} /> : <ChevronDown size={13} />}</button>
                )}
                {help === it.id && <div className="mt-1 whitespace-pre-wrap rounded-lg bg-brand-50 p-2 text-xs text-slate-700">{it.instructions}</div>}
                {it.status !== "pending" && it.checked_at && <div className={"mt-1 text-xs " + (it.status === "issue" ? "text-red-700" : "text-emerald-700")}>{it.status === "issue" ? "⚠" : "✓"} {nameOf(it.checked_by)} · {fmtDateTime(it.checked_at)}</div>}
                {it.note && !editing && <div className={"mt-1 rounded-lg px-2 py-1 text-xs " + (it.status === "issue" ? "bg-red-100 text-red-800" : "bg-slate-100 text-slate-700")}>📝 {it.note}</div>}
                {it.requires_note && !it.note && it.status === "pending" && <div className="mt-1 text-[11px] font-medium text-amber-700">Exige observação</div>}
                {editing && (
                  <div className="mt-2 space-y-2">
                    {note!.mode === "issue" && <div className="text-xs font-semibold text-red-700">Descreva o problema / não conformidade encontrada:</div>}
                    <textarea className="input min-h-[70px]" placeholder={note!.mode === "issue" ? "Ex.: extintor vencido, porta com defeito..." : "Observação (ex.: valor do caixa, detalhe...)"} value={noteDraft} onChange={(e) => setNoteDraft(e.target.value)} autoFocus />
                    <div className="flex flex-wrap gap-2">
                      {note!.mode === "issue" && <button className="btn bg-red-600 py-2 text-white hover:bg-red-700" disabled={busy === it.id || future || locked || !noteDraft.trim()} onClick={() => setStatus(it, "issue", noteDraft)}>Registrar problema</button>}
                      {note!.mode !== "issue" && it.status !== "done" && <button className="btn btn-primary py-2" disabled={busy === it.id || future || locked || (it.requires_note && !noteDraft.trim())} onClick={() => setStatus(it, "done", noteDraft)}>Salvar e concluir</button>}
                      {note!.mode === "note" && <button className="btn btn-ghost py-2" disabled={busy === it.id} onClick={() => saveNoteOnly(it)}>Salvar observação</button>}
                      <button className="btn py-2 text-slate-500" onClick={() => setNote(null)}>Cancelar</button>
                    </div>
                  </div>
                )}
                {!editing && !future && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {locked ? (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500"><Lock size={12} />Concluir, Com problema e N/A liberam às {fmtTime(it.available_from)}</span>
                    ) : it.status === "pending" ? (<>
                      <button disabled={busy === it.id} onClick={() => setStatus(it, "issue")} className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 py-1 text-xs font-semibold text-red-700 hover:bg-red-50"><AlertTriangle size={13} />Com problema</button>
                      <button disabled={busy === it.id} onClick={() => setStatus(it, "na")} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-50"><Ban size={13} />N/A</button>
                    </>) : (
                      <button disabled={busy === it.id} onClick={() => setStatus(it, "pending")} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-50"><RotateCcw size={13} />Reabrir</button>
                    )}
                  </div>
                )}
              </div>
              {!editing && (
                <button onClick={() => { setNote({ id: it.id, mode: "note" }); setNoteDraft(it.note ?? ""); }} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700" aria-label="Observação"><MessageSquare size={18} /></button>
              )}
            </div>
          </li>); })}
      </ul>
      <button onClick={() => setShowLog((v) => !v)} className="mt-5 inline-flex items-center gap-2 text-sm font-medium text-brand-700"><ScrollText size={16} />{showLog ? "Ocultar" : "Ver"} trilha de auditoria ({log.length})</button>
      {showLog && (
        <ul className="mt-2 divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white text-sm">
          {log.length === 0 && <li className="p-3 text-slate-500">Nenhuma ação registrada ainda.</li>}
          {log.map((l) => (
            <li key={l.id} className="p-3">
              <span className="font-medium">{nameOf(l.user_id)}</span>{" "}{ACTION_TEXT[l.action]} <span className="font-medium">“{itemTitle(l.run_item_id)}”</span>
              <span className="text-slate-500"> · {fmtDateTime(l.created_at)}</span>
              {l.note && <div className="text-xs text-slate-600">📝 {l.note}</div>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
