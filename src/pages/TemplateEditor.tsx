import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ArrowDown, ArrowLeft, ArrowUp, CalendarClock, Check, Clock, Copy, Pause, Pencil, Play, Plus, RefreshCw, Trash2, User, Wand2 } from "lucide-react";
import { useAuth } from "../auth";
import { errMsg, supabase } from "../lib/supabase";
import { useProfiles, useTeams } from "../lib/data";
import type { ItemRecurrence, Priority, Recurrence, ScheduleRule, Template, TemplateItem } from "../lib/types";
import { PRIORITY_LABEL, PRIORITY_STYLE, SHIFTS, fmtDate, fmtTime, isSpecialRecurrence, recurrenceText, todayStr } from "../lib/utils";
import { nextOccurrence, ruleError, type TemplateLike } from "../lib/schedule";
import { Chip, ErrorBox, PageHeader, PriorityBadge, Spinner } from "../components/ui";
import { RecurrencePicker } from "../components/RecurrencePicker";

type ItemDraft = ScheduleRule<ItemRecurrence> & {
  key: string; id?: string; title: string; description: string; required: boolean; requires_note: boolean;
  start_date: string | null; assigned_to: string[]; priority: Priority; due_time: string | null; instructions: string; active: boolean; available_from: string | null;
};
let seq = 0;
const newItem = (title = "", p: Partial<ItemDraft> = {}): ItemDraft => ({
  key: "n" + ++seq, title, description: "", required: true, requires_note: false, recurrence: "inherit", weekdays: [], month_day: null,
  year_month: null, once_date: null, start_date: null, assigned_to: [], priority: "media", due_time: null, instructions: "", active: true, available_from: null, ...p,
});
const PRESETS: { name: string; shift: string; due: string; items: string[] }[] = [
  { name: "Abertura da loja", shift: "Abertura", due: "09:00", items: ["Desativar alarme e conferir portas", "Ligar luzes, ar-condicionado e equipamentos", "Conferir fundo de caixa", "Verificar limpeza do salão e banheiros", "Conferir estoque de itens críticos", "Abrir sistema / PDV"] },
  { name: "Fechamento", shift: "Fechamento", due: "22:00", items: ["Fechar caixa e conferir valores", "Desligar equipamentos e luzes", "Guardar produtos perecíveis", "Trancar portas e ativar alarme"] },
  { name: "Limpeza diária", shift: "Manhã", due: "11:00", items: ["Varrer e passar pano no piso", "Higienizar banheiros", "Repor papel, sabonete e álcool em gel", "Limpar vidros e balcões", "Esvaziar lixeiras"] },
  { name: "Segurança semanal", shift: "Geral", due: "", items: ["Testar extintores (validade e lacre)", "Verificar saídas de emergência desobstruídas", "Testar iluminação de emergência", "Conferir câmeras de segurança"] },
];
const PRIORITIES: Priority[] = ["baixa", "media", "alta", "critica"];

export default function TemplateEditor() {
  const { id } = useParams();
  const isNew = id === "novo";
  const [sp] = useSearchParams();
  const nav = useNavigate();
  const { isAdmin, leaderTeams } = useAuth();
  const { teams } = useTeams();
  const { nameOf } = useProfiles();
  const manageable = teams.filter((t) => isAdmin || leaderTeams.includes(t.id));
  const [t, setT] = useState<Partial<Template>>({ recurrence: "daily", weekdays: [], month_day: null, year_month: null, once_date: null, shift: "Abertura", active: true, team_id: sp.get("equipe") ?? "", start_date: todayStr(), end_date: null });
  const [items, setItems] = useState<ItemDraft[]>([]);
  const [origIds, setOrigIds] = useState<string[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  const [quick, setQuick] = useState("");
  const [members, setMembers] = useState<string[]>([]);
  const [loading, setLoading] = useState(!isNew);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [customShift, setCustomShift] = useState(false);
  const [syncToday, setSyncToday] = useState(true);
  const back = sp.get("voltar");
  const today = todayStr();

  useEffect(() => {
    if (isNew) return;
    (async () => {
      const [{ data: tp }, { data: its }] = await Promise.all([
        supabase.from("chk_templates").select("*").eq("id", id!).maybeSingle(),
        supabase.from("chk_template_items").select("*").eq("template_id", id!).order("position"),
      ]);
      if (tp) { setT(tp as Template); setCustomShift(!SHIFTS.includes((tp as Template).shift)); }
      const list = (its as TemplateItem[]) ?? [];
      setItems(list.map((i) => ({ ...i, key: i.id, description: i.description ?? "", instructions: i.instructions ?? "", weekdays: i.weekdays ?? [], assigned_to: i.assigned_to ?? [] })));
      setOrigIds(list.map((i) => i.id));
      setLoading(false);
    })();
  }, [id, isNew]);
  useEffect(() => { if (isNew && !t.team_id && manageable.length) setT((x) => ({ ...x, team_id: manageable[0].id })); }, [manageable, isNew, t.team_id]);
  useEffect(() => {
    if (!t.team_id) return;
    supabase.from("chk_team_members").select("user_id").eq("team_id", t.team_id).then(({ data }) => setMembers((data ?? []).map((m) => m.user_id as string)));
  }, [t.team_id]);

  const tplLike: TemplateLike = useMemo(() => ({
    recurrence: (t.recurrence ?? "daily") as Recurrence, weekdays: t.weekdays ?? [], month_day: t.month_day ?? null, year_month: t.year_month ?? null,
    once_date: t.once_date ?? null, start_date: t.start_date || today, end_date: t.end_date ?? null, active: true,
  }), [t, today]);
  const dueToday = items.filter((i) => i.title.trim() && nextOccurrence(tplLike, i, today, 1) === today).length;

  const upd = (key: string, p: Partial<ItemDraft>) => setItems((xs) => xs.map((x) => (x.key === key ? { ...x, ...p } : x)));
  const move = (i: number, d: number) => setItems((xs) => { const ys = [...xs]; const j = i + d; if (j < 0 || j >= ys.length) return xs; [ys[i], ys[j]] = [ys[j], ys[i]]; return ys; });
  function addQuick() {
    const titles = quick.split("\n").map((s) => s.trim()).filter(Boolean);
    if (!titles.length) return;
    setItems((xs) => [...xs, ...titles.map((x) => newItem(x))]); setQuick("");
  }
  function applyPreset(p: typeof PRESETS[number]) {
    setT((x) => ({ ...x, title: x.title || p.name, shift: p.shift, due_time: p.due || null, ...(p.name.includes("semanal") ? { recurrence: "weekly" as Recurrence, weekdays: [1] } : {}) }));
    setItems((xs) => [...xs, ...p.items.map((title) => newItem(title, { requires_note: /caixa/i.test(title) }))]);
  }

  async function save(duplicate = false) {
    setErr(null);
    const clean = items.filter((i) => i.title.trim());
    if (!t.title?.trim()) return setErr("Informe o nome do checklist.");
    if (!t.team_id) return setErr("Selecione a equipe.");
    if (!clean.length) return setErr("Adicione pelo menos uma tarefa.");
    const tErr = ruleError(tplLike); if (tErr) return setErr("Recorrência do checklist: " + tErr + ".");
    if (t.end_date && t.end_date < (t.start_date || today)) return setErr("A data de término precisa ser depois do início.");
    for (const [n, i] of clean.entries()) { const e = ruleError(i); if (e) { setOpen(i.key); return setErr("Tarefa " + (n + 1) + " (" + i.title.trim() + "): " + e + "."); } }
    setSaving(true);
    try {
      const rec = tplLike.recurrence;
      const payload = {
        team_id: t.team_id, title: (duplicate ? t.title + " (cópia)" : t.title).trim(), description: t.description || null, shift: t.shift?.trim() || "Geral",
        due_time: t.due_time || null, available_from: t.available_from || null, recurrence: rec,
        weekdays: rec === "weekly_days" || rec === "weekly" || rec === "biweekly" ? tplLike.weekdays : [],
        month_day: rec === "monthly" || rec === "yearly" ? tplLike.month_day ?? 1 : null, year_month: rec === "yearly" ? tplLike.year_month ?? 1 : null,
        once_date: rec === "once" ? tplLike.once_date : null, start_date: t.start_date || today, end_date: t.end_date || null, active: t.active ?? true,
      };
      let tid = isNew || duplicate ? null : id!;
      if (tid) {
        const { error } = await supabase.from("chk_templates").update(payload).eq("id", tid); if (error) throw error;
      } else {
        const { data, error } = await supabase.from("chk_templates").insert(payload).select("id").single(); if (error) throw error; tid = data.id as string;
      }
      const row = (i: ItemDraft, pos: number) => {
        const r = i.recurrence;
        return {
          position: pos + 1, title: i.title.trim(), description: i.description.trim() || null, required: i.required, requires_note: i.requires_note,
          recurrence: r, weekdays: r === "weekly_days" || r === "weekly" || r === "biweekly" ? i.weekdays : [],
          month_day: r === "monthly" || r === "yearly" ? i.month_day ?? 1 : null, year_month: r === "yearly" ? i.year_month ?? 1 : null,
          once_date: r === "once" ? i.once_date : null, start_date: r === "inherit" || r === "once" ? null : i.start_date || null,
          assigned_to: i.assigned_to.filter((u) => members.includes(u)), priority: i.priority, due_time: i.due_time || null,
          instructions: i.instructions.trim() || null, active: i.active, available_from: i.available_from || null,
        };
      };
      if (!duplicate && !isNew) {
        const keep = clean.filter((i) => i.id).map((i) => i.id!);
        const removed = origIds.filter((x) => !keep.includes(x));
        if (removed.length) { const { error } = await supabase.from("chk_template_items").delete().in("id", removed); if (error) throw error; }
        for (const [pos, i] of clean.entries()) {
          if (!i.id) continue;
          const { error } = await supabase.from("chk_template_items").update(row(i, pos)).eq("id", i.id);
          if (error) throw error;
        }
      }
      const toInsert = clean.map((i, pos) => ({ i, pos })).filter(({ i }) => duplicate || isNew || !i.id).map(({ i, pos }) => ({ template_id: tid, ...row(i, pos) }));
      if (toInsert.length) { const { error } = await supabase.from("chk_template_items").insert(toInsert); if (error) throw error; }
      let flash = duplicate ? "Modelo duplicado." : "Modelo salvo.";
      if (syncToday && !duplicate) {
        const { data: s, error: se } = await supabase.rpc("chk_sync_today_run", { p_template: tid });
        if (se) flash += " Não foi possível atualizar o checklist de hoje: " + errMsg(se);
        else {
          const r = s as { run_id: string | null; created: boolean; added: number; updated: number; removed: number };
          if (r.run_id) {
            const parts = [r.added && r.added + " nova(s)", r.updated && r.updated + " atualizada(s)", r.removed && r.removed + " removida(s)"].filter(Boolean);
            flash += r.created ? " Checklist de hoje criado." : " Checklist de hoje atualizado" + (parts.length ? " (" + parts.join(", ") + ")" : "") + " — tarefas já marcadas foram mantidas.";
          } else if (r.removed) flash += " Nenhuma tarefa cai hoje — checklist de hoje removido.";
          else flash += " Nenhuma tarefa deste modelo cai hoje.";
        }
      }
      nav(back && back.startsWith("/") ? back : "/gestao?aba=modelos", { state: { flash } });
    } catch (e) { setErr(errMsg(e)); } finally { setSaving(false); }
  }
  async function remove() {
    if (!confirm("Excluir este modelo? O histórico de execuções dele também será apagado. Para manter o histórico, prefira pausar (desmarcar 'Ativo').")) return;
    const { error } = await supabase.from("chk_templates").delete().eq("id", id!);
    if (error) setErr(errMsg(error)); else nav("/gestao?aba=modelos");
  }

  if (loading) return <Spinner />;
  return (
    <div className="mx-auto max-w-2xl">
      <Link to={back && back.startsWith("/") ? back : "/gestao?aba=modelos"} className="mb-3 inline-flex items-center gap-1 text-sm text-slate-600"><ArrowLeft size={16} />{back ? "Voltar" : "Modelos"}</Link>
      <PageHeader title={isNew ? "Novo modelo de checklist" : "Editar modelo"} subtitle={isNew ? undefined : "As mudanças valem para os próximos dias e, ao salvar, também atualizam o checklist de hoje (tarefas já marcadas são mantidas)."} />
      <ErrorBox msg={err} />
      <div className="card mb-4 space-y-3">
        <div><label className="label">Nome do checklist</label><input className="input" value={t.title ?? ""} onChange={(e) => setT({ ...t, title: e.target.value })} placeholder="Ex.: Abertura da loja" /></div>
        <div><label className="label">Descrição / instruções (opcional)</label><textarea className="input" rows={2} value={t.description ?? ""} onChange={(e) => setT({ ...t, description: e.target.value })} /></div>
        <div><label className="label">Equipe</label><select className="input" value={t.team_id ?? ""} onChange={(e) => setT({ ...t, team_id: e.target.value })}>{manageable.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></div>
        <div className="grid grid-cols-2 gap-3">
          <div><label className="label">Disponível a partir das</label><input type="time" className="input" value={t.available_from?.slice(0, 5) ?? ""} onChange={(e) => setT({ ...t, available_from: e.target.value || null })} /></div>
          <div><label className="label">Horário limite (até)</label><input type="time" className="input" value={t.due_time?.slice(0, 5) ?? ""} onChange={(e) => setT({ ...t, due_time: e.target.value || null })} /></div>
        </div>
        <p className="-mt-1 text-xs text-slate-500">Antes do horário de liberação ninguém consegue marcar as tarefas (ex.: fechamento só a partir das 20:30). Vazio = liberado o dia todo.</p>
        <div><label className="label">Turno / horário</label>
          <div className="flex flex-wrap gap-1.5">
            {SHIFTS.map((s) => <button type="button" key={s} onClick={() => { setCustomShift(false); setT({ ...t, shift: s }); }} className={"rounded-full px-3 py-1.5 text-sm font-medium " + (!customShift && t.shift === s ? "bg-brand-700 text-white" : "bg-slate-100 text-slate-700")}>{s}</button>)}
            <button type="button" onClick={() => setCustomShift(true)} className={"rounded-full px-3 py-1.5 text-sm font-medium " + (customShift ? "bg-brand-700 text-white" : "bg-slate-100 text-slate-700")}>Outro...</button>
          </div>
          {customShift && <input className="input mt-2" placeholder="Nome do turno" value={t.shift ?? ""} onChange={(e) => setT({ ...t, shift: e.target.value })} />}
        </div>
        <div><label className="label">Recorrência padrão das tarefas</label>
          <RecurrencePicker value={tplLike} onChange={(v) => setT({ ...t, ...v })} />
        </div>
        <div className="grid grid-cols-3 gap-3">
          <div><label className="label">Começa em</label><input type="date" className="input" value={t.start_date ?? today} onChange={(e) => setT({ ...t, start_date: e.target.value })} /></div>
          <div><label className="label">Termina em</label><input type="date" className="input" value={t.end_date ?? ""} min={t.start_date ?? today} onChange={(e) => setT({ ...t, end_date: e.target.value || null })} /></div>
          <label className="flex items-end gap-2 pb-2.5 text-sm"><input type="checkbox" checked={t.active ?? true} onChange={(e) => setT({ ...t, active: e.target.checked })} />Ativo</label>
        </div>
      </div>

      <div className="mb-2 flex items-end justify-between gap-2">
        <h2 className="font-bold">Tarefas ({items.length})</h2>
        {items.length > 0 && <span className="text-xs text-slate-500">{dueToday} tarefa(s) caem hoje</span>}
      </div>
      <p className="mb-3 text-xs text-slate-500">Cada tarefa segue a recorrência do checklist, mas pode ter a sua própria (semanal, anual, única...), responsável, prioridade, horário e instruções — é só tocar em <b>Editar</b> na tarefa. No dia, cada pessoa vê só as tarefas programadas para aquela data.</p>
      {isNew && items.length === 0 && (
        <div className="card mb-3">
          <div className="mb-2 flex items-center gap-2 text-sm font-semibold"><Wand2 size={16} className="text-brand-700" />Começar com uma sugestão</div>
          <div className="flex flex-wrap gap-2">{PRESETS.map((p) => <button key={p.name} type="button" onClick={() => applyPreset(p)} className="rounded-full bg-brand-50 px-3 py-1.5 text-sm font-medium text-brand-800 hover:bg-brand-100">{p.name}</button>)}</div>
        </div>
      )}
      <div className="space-y-2">
        {items.map((it, i) => {
          const isOpen = open === it.key;
          const next = it.recurrence !== "inherit" && isSpecialRecurrence(it.recurrence) ? nextOccurrence(tplLike, { ...it, active: true }, today) : null;
          return (
            <div key={it.key} className={"card p-3 " + (it.active ? "" : "opacity-70") + (isOpen ? " border-brand-300 ring-2 ring-brand-50" : "")}>
              <div className="flex items-start gap-2">
                <span className="mt-2.5 w-5 shrink-0 text-right text-xs font-bold text-slate-400">{i + 1}</span>
                <div className="min-w-0 flex-1">
                  <input className="input font-medium" value={it.title} onChange={(e) => upd(it.key, { title: e.target.value })} placeholder="O que deve ser feito" aria-label={"Título da tarefa " + (i + 1)} />
                  {it.description && !isOpen && <div className="mt-1 text-xs text-slate-500">{it.description}</div>}
                  <div className="mt-1.5 flex flex-wrap items-center gap-1">
                    <Chip className={it.recurrence === "inherit" ? "" : "bg-orange-100 text-orange-800"}><CalendarClock size={11} />{it.recurrence === "inherit" ? recurrenceText(tplLike) : recurrenceText(it)}</Chip>
                    <PriorityBadge p={it.priority} hideMedia />
                    {it.assigned_to.length > 0 && <Chip className="bg-brand-50 text-brand-800"><User size={11} />{it.assigned_to.map((u) => nameOf(u).split(" ")[0]).join(", ")}</Chip>}
                    {it.available_from && <Chip className="bg-slate-800 text-white">🔒 a partir de {fmtTime(it.available_from)}</Chip>}
                    {it.due_time && <Chip><Clock size={11} />até {fmtTime(it.due_time)}</Chip>}
                    {!it.required && <Chip>Opcional</Chip>}
                    {it.requires_note && <Chip>Exige obs.</Chip>}
                    {!it.active && <Chip className="bg-amber-100 text-amber-800"><Pause size={11} />Pausada</Chip>}
                    {next && <Chip className="bg-emerald-50 text-emerald-800">Próxima: {fmtDate(next, { day: "2-digit", month: "2-digit", year: "numeric" })}</Chip>}
                  </div>
                </div>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-2">
                <button type="button" onClick={() => setOpen(isOpen ? null : it.key)}
                  className={"inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold " + (isOpen ? "bg-brand-700 text-white" : "bg-brand-50 text-brand-700 hover:bg-brand-100")}>
                  {isOpen ? <><Check size={14} />Fechar edição</> : <><Pencil size={14} />Editar</>}</button>
                <button type="button" onClick={() => upd(it.key, { active: !it.active })} className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100">
                  {it.active ? <><Pause size={13} />Pausar</> : <><Play size={13} />Reativar</>}</button>
                <span className="flex-1" />
                <button type="button" className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 disabled:opacity-30" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Subir" title="Subir"><ArrowUp size={16} /></button>
                <button type="button" className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 disabled:opacity-30" disabled={i === items.length - 1} onClick={() => move(i, 1)} aria-label="Descer" title="Descer"><ArrowDown size={16} /></button>
                <button type="button" className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50"
                  onClick={() => { if (!it.id || confirm("Excluir a tarefa \"" + (it.title || "sem título") + "\"? O histórico dos dias anteriores é mantido.")) setItems((xs) => xs.filter((x) => x.key !== it.key)); }}><Trash2 size={13} />Excluir</button>
              </div>
              {isOpen && (
                <div className="mt-3 space-y-4 border-t border-slate-100 pt-3">
                  <div className="text-xs font-bold uppercase tracking-wide text-brand-700">Configurações avançadas da tarefa</div>
                  <div><label className="label">Quando aparece</label>
                    <RecurrencePicker allowInherit value={it} inheritHint={recurrenceText(tplLike)} onChange={(v) => upd(it.key, v)} />
                    {it.recurrence !== "inherit" && it.recurrence !== "once" && (
                      <div className="mt-2 flex items-center gap-2 text-sm">A partir de
                        <input type="date" className="input flex-1" value={it.start_date ?? ""} onChange={(e) => upd(it.key, { start_date: e.target.value || null })} />
                        <span className="text-xs text-slate-400">(vazio = início do checklist)</span></div>
                    )}
                  </div>
                  <div><label className="label">Responsável</label>
                    <div className="flex flex-wrap gap-1.5">
                      <button type="button" onClick={() => upd(it.key, { assigned_to: [] })} className={"rounded-full px-3 py-1.5 text-xs font-semibold " + (it.assigned_to.length === 0 ? "bg-brand-700 text-white" : "bg-slate-100 text-slate-700")}>Equipe toda</button>
                      {members.map((u) => { const on = it.assigned_to.includes(u); return (
                        <button type="button" key={u} onClick={() => upd(it.key, { assigned_to: on ? it.assigned_to.filter((x) => x !== u) : [...it.assigned_to, u] })}
                          className={"rounded-full px-3 py-1.5 text-xs font-semibold " + (on ? "bg-brand-700 text-white" : "bg-slate-100 text-slate-700")}>{nameOf(u)}</button>); })}
                    </div>
                    {members.length === 0 && <p className="mt-1 text-xs text-slate-500">Adicione pessoas à equipe em Gestão → Equipes para atribuir tarefas.</p>}
                    <p className="mt-1 text-xs text-slate-500">Com responsável, só ele(s) e os gestores veem a tarefa no dia.</p>
                  </div>
                  <div><label className="label">Prioridade</label>
                    <div className="grid grid-cols-4 gap-1">{PRIORITIES.map((p) => (
                      <button type="button" key={p} onClick={() => upd(it.key, { priority: p })}
                        className={"rounded-lg py-2 text-xs font-bold " + (it.priority === p ? PRIORITY_STYLE[p] + " ring-2 ring-offset-1 ring-slate-400" : "bg-slate-50 text-slate-500")}>{PRIORITY_LABEL[p]}</button>
                    ))}</div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div><label className="label">Disponível a partir das</label><input type="time" className="input" value={it.available_from?.slice(0, 5) ?? ""} onChange={(e) => upd(it.key, { available_from: e.target.value || null })} />
                      <p className="mt-1 text-[11px] text-slate-500">Vazio = igual ao checklist{t.available_from ? " (" + fmtTime(t.available_from) + ")" : " (liberado o dia todo)"}.</p></div>
                    <div><label className="label">Horário limite próprio</label><input type="time" className="input" value={it.due_time?.slice(0, 5) ?? ""} onChange={(e) => upd(it.key, { due_time: e.target.value || null })} />
                      <p className="mt-1 text-[11px] text-slate-500">Vazio = prazo do checklist{t.due_time ? " (" + fmtTime(t.due_time) + ")" : ""}.</p></div>
                  </div>
                  <div><label className="label">Detalhe curto</label><input className="input" value={it.description} onChange={(e) => upd(it.key, { description: e.target.value })} placeholder="Ex.: usar produto X" /></div>
<div><label className="label">Instruções / ajuda (passo a passo)</label>
                    <textarea className="input" rows={3} maxLength={4000} value={it.instructions} onChange={(e) => upd(it.key, { instructions: e.target.value })} placeholder="Explique como executar. Aparece em um botão 'Como fazer' na hora de ticar." /></div>
                  <div className="grid grid-cols-1 gap-2 text-sm sm:grid-cols-3">
                    <label className="flex items-center gap-2"><input type="checkbox" checked={it.required} onChange={(e) => upd(it.key, { required: e.target.checked })} />Obrigatória</label>
                    <label className="flex items-center gap-2"><input type="checkbox" checked={it.requires_note} onChange={(e) => upd(it.key, { requires_note: e.target.checked })} />Exige observação ao concluir</label>
                    <label className="flex items-center gap-2"><input type="checkbox" checked={it.active} onChange={(e) => upd(it.key, { active: e.target.checked })} />Ativa (desmarque para pausar)</label>
                  </div>
                  <p className="text-[11px] text-slate-500">"Com problema" sempre pede uma observação explicando o que aconteceu.</p>
                  <button type="button" className="btn btn-ghost w-full" onClick={() => setOpen(null)}><Check size={16} />Concluir edição desta tarefa</button>
                </div>
              )}
            </div>
          );
        })}
      </div>
      <div className="mt-2 flex gap-2">
        <input className="input" value={quick} onChange={(e) => setQuick(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addQuick(); } }}
          onPaste={(e) => { const txt = e.clipboardData.getData("text"); if (txt.includes("\n")) { e.preventDefault(); setItems((xs) => [...xs, ...txt.split("\n").map((s) => s.trim()).filter(Boolean).map((x) => newItem(x))]); } }}
          placeholder="Nova tarefa e Enter (pode colar uma lista)" />
        <button type="button" className="btn btn-ghost shrink-0" onClick={() => (quick.trim() ? addQuick() : setItems((xs) => [...xs, newItem()]))}><Plus size={16} />Adicionar</button>
      </div>
      {!isNew && (
        <label className="mt-4 flex items-start gap-2 rounded-xl border border-brand-100 bg-brand-50 p-3 text-sm text-brand-900">
          <input type="checkbox" className="mt-0.5" checked={syncToday} onChange={(e) => setSyncToday(e.target.checked)} />
          <span><RefreshCw size={13} className="mr-1 inline" /><b>Atualizar também o checklist de hoje</b><br /><span className="text-xs text-brand-800">Tarefas pendentes recebem as mudanças, novas tarefas do dia entram e as retiradas saem. O que já foi marcado (concluída, problema, N/A) ou tem observação não muda.</span></span>
        </label>
      )}
      <div className="sticky bottom-20 mt-4 flex gap-2 sm:bottom-4">
        <button className="btn btn-primary flex-1 shadow-lg" disabled={saving} onClick={() => save(false)}>{saving ? "Salvando..." : "Salvar modelo"}</button>
        {!isNew && <button className="btn btn-ghost shadow-lg" disabled={saving} onClick={() => save(true)} title="Duplicar"><Copy size={16} /></button>}
        {!isNew && <button className="btn btn-danger shadow-lg" disabled={saving} onClick={remove} title="Excluir"><Trash2 size={16} /></button>}
      </div>
    </div>
  );
}
