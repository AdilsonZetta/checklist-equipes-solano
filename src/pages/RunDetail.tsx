import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Check, Clock, MessageSquare, ScrollText } from "lucide-react";
import { errMsg, supabase } from "../lib/supabase";
import { useProfiles } from "../lib/data";
import type { LogRow, Run, RunItem } from "../lib/types";
import { displayStatus, fmtDate, fmtDateTime, fmtTime, pct, todayStr } from "../lib/utils";
import { Badge, ErrorBox, Progress, Spinner } from "../components/ui";

export default function RunDetail() {
  const { id } = useParams();
  const [run, setRun] = useState<Run | null>(null);
  const [items, setItems] = useState<RunItem[]>([]);
  const [log, setLog] = useState<LogRow[]>([]);
  const [showLog, setShowLog] = useState(false);
  const [noteOpen, setNoteOpen] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const { nameOf } = useProfiles();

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

  async function toggle(it: RunItem, note?: string) {
    setErr(null);
    if (!it.checked && it.requires_note && !(note ?? it.note)?.trim()) { setNoteOpen(it.id); setNoteDraft(it.note ?? ""); setErr("Este item exige uma observação antes de ser concluído."); return; }
    setBusy(it.id);
    const patch: Partial<RunItem> = { checked: !it.checked };
    if (note !== undefined) patch.note = note;
    setItems((xs) => xs.map((x) => (x.id === it.id ? { ...x, ...patch } : x)));
    const { error } = await supabase.from("chk_run_items").update(patch).eq("id", it.id);
    if (error) setErr(errMsg(error));
    await load(); setBusy(null);
  }
  async function saveNote(it: RunItem, alsoCheck: boolean) {
    setErr(null); setBusy(it.id);
    const patch: Partial<RunItem> = { note: noteDraft.trim() || null };
    if (alsoCheck && !it.checked) patch.checked = true;
    const { error } = await supabase.from("chk_run_items").update(patch).eq("id", it.id);
    if (error) setErr(errMsg(error)); else setNoteOpen(null);
    await load(); setBusy(null);
  }

  if (!run) return <Spinner />;
  const st = displayStatus(run);
  const future = run.run_date > todayStr();
  const itemTitle = (rid: string) => items.find((x) => x.id === rid)?.title ?? "item";

  return (
    <div className="mx-auto max-w-2xl">
      <Link to="/hoje" className="mb-3 inline-flex items-center gap-1 text-sm text-slate-600"><ArrowLeft size={16} />Voltar</Link>
      <div className="card mb-4">
        <div className="mb-1 flex items-start justify-between gap-2"><h1 className="text-lg font-bold">{run.title}</h1><Badge status={st} /></div>
        <div className="mb-3 flex flex-wrap gap-x-3 text-xs text-slate-500">
          <span>{fmtDate(run.run_date, { weekday: "long", day: "2-digit", month: "2-digit" })}</span><span>{run.shift}</span>
          {run.due_time && <span className="flex items-center gap-1"><Clock size={12} />prazo {fmtTime(run.due_time)}</span>}
        </div>
        <div className="mb-1 flex justify-between text-sm font-semibold"><span>{run.done_items}/{run.total_items} — {pct(run.done_items, run.total_items)}%</span>
          {run.required_items > 0 && <span className="text-slate-500">obrigatórios {run.required_done}/{run.required_items}</span>}</div>
        <Progress done={run.done_items} total={run.total_items} />
        {run.completed_at && <p className="mt-2 text-xs text-emerald-700">Concluído em {fmtDateTime(run.completed_at)} por {nameOf(run.completed_by)}</p>}
      </div>
      <ErrorBox msg={err} />
      {future && <div className="mb-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-800">Checklist de data futura — os itens poderão ser ticados no dia.</div>}
      <ul className="space-y-2">
        {items.map((it) => (
          <li key={it.id} className={"rounded-2xl border bg-white p-3 shadow-sm transition " + (it.checked ? "border-emerald-200 bg-emerald-50/50" : "border-slate-200")}>
            <div className="flex items-start gap-3">
              <button disabled={busy === it.id || future} onClick={() => toggle(it)} aria-label={it.checked ? "Desmarcar" : "Ticar como concluída"}
                className={"flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border-2 transition active:scale-90 " + (it.checked ? "border-emerald-500 bg-emerald-500 text-white" : "border-slate-300 bg-white text-transparent hover:border-blue-500")}>
                <Check size={22} strokeWidth={3} />
              </button>
              <div className="min-w-0 flex-1">
                <div className={"font-medium " + (it.checked ? "text-slate-500 line-through" : "text-slate-900")}>
                  {it.title}{it.required && <span className="ml-1 text-red-500" title="Obrigatório">*</span>}
                </div>
                {it.description && <div className="text-xs text-slate-500">{it.description}</div>}
                {it.checked && it.checked_at && <div className="mt-1 text-xs text-emerald-700">✓ {nameOf(it.checked_by)} · {fmtDateTime(it.checked_at)}</div>}
                {it.note && noteOpen !== it.id && <div className="mt-1 rounded-lg bg-slate-100 px-2 py-1 text-xs text-slate-700">📝 {it.note}</div>}
                {it.requires_note && !it.note && <div className="mt-1 text-[11px] font-medium text-amber-700">Exige observação</div>}
                {noteOpen === it.id && (
                  <div className="mt-2 space-y-2">
                    <textarea className="input min-h-[70px]" placeholder="Observação (ex.: valor do caixa, problema encontrado...)" value={noteDraft} onChange={(e) => setNoteDraft(e.target.value)} autoFocus />
                    <div className="flex flex-wrap gap-2">
                      {!it.checked && <button className="btn btn-primary py-2" disabled={busy === it.id || future} onClick={() => saveNote(it, true)}>Salvar e concluir</button>}
                      <button className="btn btn-ghost py-2" disabled={busy === it.id} onClick={() => saveNote(it, false)}>Salvar observação</button>
                      <button className="btn py-2 text-slate-500" onClick={() => setNoteOpen(null)}>Cancelar</button>
                    </div>
                  </div>
                )}
              </div>
              {noteOpen !== it.id && (
                <button onClick={() => { setNoteOpen(it.id); setNoteDraft(it.note ?? ""); }} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700" aria-label="Observação"><MessageSquare size={18} /></button>
              )}
            </div>
          </li>
        ))}
      </ul>
      <button onClick={() => setShowLog((v) => !v)} className="mt-5 inline-flex items-center gap-2 text-sm font-medium text-blue-700"><ScrollText size={16} />{showLog ? "Ocultar" : "Ver"} trilha de auditoria ({log.length})</button>
      {showLog && (
        <ul className="mt-2 divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white text-sm">
          {log.length === 0 && <li className="p-3 text-slate-500">Nenhuma ação registrada ainda.</li>}
          {log.map((l) => (
            <li key={l.id} className="p-3">
              <span className="font-medium">{nameOf(l.user_id)}</span>{" "}
              {l.action === "concluido" ? "concluiu" : l.action === "desmarcado" ? "desmarcou" : "comentou em"} <span className="font-medium">“{itemTitle(l.run_item_id)}”</span>
              <span className="text-slate-500"> · {fmtDateTime(l.created_at)}</span>
              {l.note && <div className="text-xs text-slate-600">📝 {l.note}</div>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
