import { useEffect, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ArrowDown, ArrowLeft, ArrowUp, Copy, Plus, Trash2, Wand2 } from "lucide-react";
import { useAuth } from "../auth";
import { errMsg, supabase } from "../lib/supabase";
import { useTeams } from "../lib/data";
import type { Recurrence, Template, TemplateItem } from "../lib/types";
import { RECURRENCE_LABEL, SHIFTS, WEEKDAYS, todayStr } from "../lib/utils";
import { ErrorBox, PageHeader, Spinner } from "../components/ui";

type ItemDraft = { id?: string; title: string; description: string; required: boolean; requires_note: boolean };
const PRESETS: { name: string; shift: string; due: string; items: string[] }[] = [
  { name: "Abertura da loja", shift: "Abertura", due: "09:00", items: ["Desativar alarme e conferir portas", "Ligar luzes, ar-condicionado e equipamentos", "Conferir fundo de caixa", "Verificar limpeza do salão e banheiros", "Conferir estoque de itens críticos", "Abrir sistema / PDV"] },
  { name: "Fechamento", shift: "Fechamento", due: "22:00", items: ["Fechar e conferir caixa", "Recolher lixo e limpar área de trabalho", "Desligar equipamentos e luzes", "Guardar produtos perecíveis", "Trancar portas e ativar alarme"] },
  { name: "Limpeza diária", shift: "Manhã", due: "11:00", items: ["Varrer e passar pano no piso", "Higienizar banheiros", "Repor papel, sabonete e álcool em gel", "Limpar vidros e balcões", "Esvaziar lixeiras"] },
  { name: "Segurança semanal", shift: "Geral", due: "", items: ["Testar extintores (validade e lacre)", "Verificar saídas de emergência desobstruídas", "Testar iluminação de emergência", "Conferir câmeras de segurança"] },
];

export default function TemplateEditor() {
  const { id } = useParams();
  const isNew = id === "novo";
  const [sp] = useSearchParams();
  const nav = useNavigate();
  const { isAdmin, leaderTeams } = useAuth();
  const { teams } = useTeams();
  const manageable = teams.filter((t) => isAdmin || leaderTeams.includes(t.id));
  const [t, setT] = useState<Partial<Template>>({ recurrence: "daily", weekdays: [], shift: "Abertura", active: true, team_id: sp.get("equipe") ?? "", start_date: todayStr() });
  const [items, setItems] = useState<ItemDraft[]>([]);
  const [origIds, setOrigIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(!isNew);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [customShift, setCustomShift] = useState(false);

  useEffect(() => {
    if (isNew) return;
    (async () => {
      const [{ data: tp }, { data: its }] = await Promise.all([
        supabase.from("chk_templates").select("*").eq("id", id!).maybeSingle(),
        supabase.from("chk_template_items").select("*").eq("template_id", id!).order("position"),
      ]);
      if (tp) { setT(tp as Template); setCustomShift(!SHIFTS.includes((tp as Template).shift)); }
      const list = (its as TemplateItem[]) ?? [];
      setItems(list.map((i) => ({ id: i.id, title: i.title, description: i.description ?? "", required: i.required, requires_note: i.requires_note })));
      setOrigIds(list.map((i) => i.id));
      setLoading(false);
    })();
  }, [id, isNew]);
  useEffect(() => { if (isNew && !t.team_id && manageable.length) setT((x) => ({ ...x, team_id: manageable[0].id })); }, [manageable, isNew, t.team_id]);

  const upd = (i: number, p: Partial<ItemDraft>) => setItems((xs) => xs.map((x, j) => (j === i ? { ...x, ...p } : x)));
  const move = (i: number, d: number) => setItems((xs) => { const ys = [...xs]; const j = i + d; if (j < 0 || j >= ys.length) return xs; [ys[i], ys[j]] = [ys[j], ys[i]]; return ys; });
  const toggleDay = (d: number) => setT((x) => {
    if (x.recurrence === "weekly") return { ...x, weekdays: [d] };
    const w = x.weekdays ?? []; return { ...x, weekdays: w.includes(d) ? w.filter((y) => y !== d) : [...w, d].sort() };
  });
  function applyPreset(p: typeof PRESETS[number]) {
    setT((x) => ({ ...x, title: x.title || p.name, shift: p.shift, due_time: p.due || null, ...(p.name.includes("semanal") ? { recurrence: "weekly" as Recurrence, weekdays: [1] } : {}) }));
    setItems((xs) => [...xs, ...p.items.map((title) => ({ title, description: "", required: true, requires_note: /caixa/i.test(title) }))]);
  }

  async function save(duplicate = false) {
    setErr(null);
    const clean = items.filter((i) => i.title.trim());
    if (!t.title?.trim()) return setErr("Informe o nome do checklist.");
    if (!t.team_id) return setErr("Selecione a equipe.");
    if (!clean.length) return setErr("Adicione pelo menos um item.");
    if ((t.recurrence === "weekly_days" || t.recurrence === "weekly") && !(t.weekdays ?? []).length) return setErr("Selecione o(s) dia(s) da semana.");
    setSaving(true);
    try {
      const payload = {
        team_id: t.team_id, title: (duplicate ? t.title + " (cópia)" : t.title).trim(), description: t.description || null, shift: t.shift?.trim() || "Geral",
        due_time: t.due_time || null, recurrence: t.recurrence ?? "daily", weekdays: t.recurrence === "weekly_days" || t.recurrence === "weekly" ? t.weekdays ?? [] : [],
        month_day: t.recurrence === "monthly" ? t.month_day ?? 1 : null, start_date: t.start_date || todayStr(), active: t.active ?? true,
      };
      let tid = isNew || duplicate ? null : id!;
      if (tid) {
        const { error } = await supabase.from("chk_templates").update(payload).eq("id", tid); if (error) throw error;
      } else {
        const { data, error } = await supabase.from("chk_templates").insert(payload).select("id").single(); if (error) throw error; tid = data.id as string;
      }
      if (!duplicate && !isNew) {
        const keep = clean.filter((i) => i.id).map((i) => i.id!);
        const removed = origIds.filter((x) => !keep.includes(x));
        if (removed.length) { const { error } = await supabase.from("chk_template_items").delete().in("id", removed); if (error) throw error; }
        for (const [pos, i] of clean.entries()) {
          if (!i.id) continue;
          const { error } = await supabase.from("chk_template_items").update({ position: pos + 1, title: i.title.trim(), description: i.description || null, required: i.required, requires_note: i.requires_note }).eq("id", i.id);
          if (error) throw error;
        }
      }
      const toInsert = clean.map((i, pos) => ({ ...i, pos })).filter((i) => duplicate || isNew || !i.id)
        .map((i) => ({ template_id: tid, position: i.pos + 1, title: i.title.trim(), description: i.description || null, required: i.required, requires_note: i.requires_note }));
      if (toInsert.length) { const { error } = await supabase.from("chk_template_items").insert(toInsert); if (error) throw error; }
      nav("/gestao?aba=modelos");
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
      <Link to="/gestao?aba=modelos" className="mb-3 inline-flex items-center gap-1 text-sm text-slate-600"><ArrowLeft size={16} />Modelos</Link>
      <PageHeader title={isNew ? "Novo modelo de checklist" : "Editar modelo"} subtitle={isNew ? undefined : "Alterações valem para os próximos checklists gerados (os de hoje já gerados não mudam)."} />
      <ErrorBox msg={err} />
      <div className="card mb-4 space-y-3">
        <div><label className="label">Nome do checklist</label><input className="input" value={t.title ?? ""} onChange={(e) => setT({ ...t, title: e.target.value })} placeholder="Ex.: Abertura da loja" /></div>
        <div><label className="label">Descrição / instruções (opcional)</label><textarea className="input" rows={2} value={t.description ?? ""} onChange={(e) => setT({ ...t, description: e.target.value })} /></div>
        <div className="grid grid-cols-2 gap-3">
          <div><label className="label">Equipe</label><select className="input" value={t.team_id ?? ""} onChange={(e) => setT({ ...t, team_id: e.target.value })}>{manageable.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></div>
          <div><label className="label">Prazo (horário)</label><input type="time" className="input" value={t.due_time?.slice(0, 5) ?? ""} onChange={(e) => setT({ ...t, due_time: e.target.value || null })} /></div>
        </div>
        <div><label className="label">Turno / horário</label>
          <div className="flex flex-wrap gap-1.5">
            {SHIFTS.map((s) => <button type="button" key={s} onClick={() => { setCustomShift(false); setT({ ...t, shift: s }); }} className={"rounded-full px-3 py-1.5 text-sm font-medium " + (!customShift && t.shift === s ? "bg-blue-700 text-white" : "bg-slate-100 text-slate-700")}>{s}</button>)}
            <button type="button" onClick={() => setCustomShift(true)} className={"rounded-full px-3 py-1.5 text-sm font-medium " + (customShift ? "bg-blue-700 text-white" : "bg-slate-100 text-slate-700")}>Outro...</button>
          </div>
          {customShift && <input className="input mt-2" placeholder="Nome do turno" value={t.shift ?? ""} onChange={(e) => setT({ ...t, shift: e.target.value })} />}
        </div>
        <div><label className="label">Recorrência</label>
          <select className="input" value={t.recurrence} onChange={(e) => { const r = e.target.value as Recurrence; setT({ ...t, recurrence: r, weekdays: r === "weekly" ? (t.weekdays ?? []).slice(0, 1) : t.weekdays }); }}>
            {(Object.keys(RECURRENCE_LABEL) as Recurrence[]).map((r) => <option key={r} value={r}>{RECURRENCE_LABEL[r]}</option>)}
          </select>
        </div>
        {(t.recurrence === "weekly_days" || t.recurrence === "weekly") && (
          <div><label className="label">{t.recurrence === "weekly" ? "Dia da semana" : "Dias da semana"}</label>
            <div className="flex gap-1">{WEEKDAYS.map((d, i) => <button type="button" key={d} onClick={() => toggleDay(i)} className={"flex-1 rounded-lg py-2 text-xs font-semibold " + ((t.weekdays ?? []).includes(i) ? "bg-blue-700 text-white" : "bg-slate-100 text-slate-700")}>{d}</button>)}</div></div>
        )}
        {t.recurrence === "monthly" && <div><label className="label">Dia do mês</label><input type="number" min={1} max={31} className="input" value={t.month_day ?? 1} onChange={(e) => setT({ ...t, month_day: Math.min(31, Math.max(1, Number(e.target.value) || 1)) })} /><p className="mt-1 text-xs text-slate-500">Em meses mais curtos, usa o último dia do mês.</p></div>}
        <div className="grid grid-cols-2 gap-3">
          <div><label className="label">Começa em</label><input type="date" className="input" value={t.start_date ?? todayStr()} onChange={(e) => setT({ ...t, start_date: e.target.value })} /></div>
          <label className="flex items-end gap-2 pb-2.5 text-sm"><input type="checkbox" checked={t.active ?? true} onChange={(e) => setT({ ...t, active: e.target.checked })} />Ativo</label>
        </div>
      </div>

      <div className="mb-2 flex items-center justify-between"><h2 className="font-bold">Itens ({items.length})</h2></div>
      {isNew && items.length === 0 && (
        <div className="card mb-3">
          <div className="mb-2 flex items-center gap-2 text-sm font-semibold"><Wand2 size={16} className="text-blue-700" />Começar com uma sugestão</div>
          <div className="flex flex-wrap gap-2">{PRESETS.map((p) => <button key={p.name} type="button" onClick={() => applyPreset(p)} className="rounded-full bg-blue-50 px-3 py-1.5 text-sm font-medium text-blue-800 hover:bg-blue-100">{p.name}</button>)}</div>
        </div>
      )}
      <div className="space-y-2">
        {items.map((it, i) => (
          <div key={i} className="card p-3">
            <div className="flex items-start gap-2">
              <span className="mt-2.5 w-5 shrink-0 text-right text-xs font-bold text-slate-400">{i + 1}</span>
              <div className="flex-1 space-y-2">
                <input className="input" value={it.title} onChange={(e) => upd(i, { title: e.target.value })} placeholder="O que deve ser feito" />
                <input className="input text-xs" value={it.description} onChange={(e) => upd(i, { description: e.target.value })} placeholder="Detalhe / como fazer (opcional)" />
                <div className="flex flex-wrap gap-4 text-xs">
                  <label className="flex items-center gap-1.5"><input type="checkbox" checked={it.required} onChange={(e) => upd(i, { required: e.target.checked })} />Obrigatório</label>
                  <label className="flex items-center gap-1.5"><input type="checkbox" checked={it.requires_note} onChange={(e) => upd(i, { requires_note: e.target.checked })} />Exige observação</label>
                </div>
              </div>
              <div className="flex flex-col">
                <button type="button" className="rounded p-1 text-slate-500 hover:bg-slate-100" onClick={() => move(i, -1)} aria-label="Subir"><ArrowUp size={16} /></button>
                <button type="button" className="rounded p-1 text-slate-500 hover:bg-slate-100" onClick={() => move(i, 1)} aria-label="Descer"><ArrowDown size={16} /></button>
                <button type="button" className="rounded p-1 text-red-500 hover:bg-red-50" onClick={() => setItems((xs) => xs.filter((_, j) => j !== i))} aria-label="Remover"><Trash2 size={16} /></button>
              </div>
            </div>
          </div>
        ))}
      </div>
      <button type="button" className="btn btn-ghost mt-2 w-full" onClick={() => setItems((xs) => [...xs, { title: "", description: "", required: true, requires_note: false }])}><Plus size={16} />Adicionar item</button>
      <div className="sticky bottom-20 mt-6 flex gap-2 sm:bottom-4">
        <button className="btn btn-primary flex-1 shadow-lg" disabled={saving} onClick={() => save(false)}>{saving ? "Salvando..." : "Salvar modelo"}</button>
        {!isNew && <button className="btn btn-ghost shadow-lg" disabled={saving} onClick={() => save(true)} title="Duplicar"><Copy size={16} /></button>}
        {!isNew && <button className="btn btn-danger shadow-lg" disabled={saving} onClick={remove} title="Excluir"><Trash2 size={16} /></button>}
      </div>
    </div>
  );
}
