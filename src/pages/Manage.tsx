import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { KeyRound, Pencil, Plus, Trash2, Users } from "lucide-react";
import { useAuth } from "../auth";
import { errMsg, supabase } from "../lib/supabase";
import { useProfiles, useTeams } from "../lib/data";
import type { Member, Profile, Role, Team, Template } from "../lib/types";
import { fmtTime, recurrenceText } from "../lib/utils";
import { Empty, ErrorBox, Modal, PageHeader, TeamDot } from "../components/ui";

const COLORS = ["#2563eb", "#059669", "#d97706", "#dc2626", "#7c3aed", "#db2777", "#0891b2", "#475569"];

export default function Manage() {
  const { isAdmin } = useAuth();
  const [sp, setSp] = useSearchParams();
  const tab = sp.get("aba") ?? (isAdmin ? "equipes" : "modelos");
  const tabs = isAdmin ? [["equipes", "Equipes"], ["usuarios", "Usuários"], ["modelos", "Modelos de checklist"]] : [["modelos", "Modelos de checklist"]];
  return (
    <div>
      <PageHeader title="Gestão" subtitle="Equipes, usuários e modelos" />
      <div className="mb-4 flex gap-1 overflow-x-auto rounded-xl bg-slate-200/60 p-1">
        {tabs.map(([k, l]) => <button key={k} onClick={() => setSp({ aba: k })} className={"flex-1 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-semibold " + (tab === k ? "bg-white text-brand-700 shadow-sm" : "text-slate-600")}>{l}</button>)}
      </div>
      {tab === "equipes" && isAdmin && <TeamsTab />}
      {tab === "usuarios" && isAdmin && <UsersTab />}
      {tab === "modelos" && <TemplatesTab />}
    </div>
  );
}

function TeamsTab() {
  const { teams, reload } = useTeams(true);
  const { profiles } = useProfiles();
  const [members, setMembers] = useState<Member[]>([]);
  const [edit, setEdit] = useState<Partial<Team> | null>(null);
  const [membersOf, setMembersOf] = useState<Team | null>(null);
  const [addUser, setAddUser] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const loadMembers = async () => { const { data } = await supabase.from("chk_team_members").select("*"); setMembers((data as Member[]) ?? []); };
  useEffect(() => { loadMembers(); }, []);

  async function save(e: FormEvent) {
    e.preventDefault(); setErr(null);
    if (!edit) return;
    const payload = { name: edit.name?.trim() ?? "", description: edit.description || null, color: edit.color ?? COLORS[0], active: edit.active ?? true };
    const { error } = edit.id ? await supabase.from("chk_teams").update(payload).eq("id", edit.id) : await supabase.from("chk_teams").insert(payload);
    if (error) return setErr(errMsg(error));
    setEdit(null); reload();
  }
  async function remove(t: Team) {
    if (!confirm("Excluir a equipe \"" + t.name + "\"? Isso apaga também os modelos e o histórico dela. Para manter o histórico, prefira desativar.")) return;
    const { error } = await supabase.from("chk_teams").delete().eq("id", t.id);
    if (error) alert(errMsg(error)); setEdit(null); reload();
  }
  async function addMember() {
    if (!membersOf || !addUser) return;
    const { error } = await supabase.from("chk_team_members").insert({ team_id: membersOf.id, user_id: addUser });
    if (error) setErr(errMsg(error)); setAddUser(""); loadMembers();
  }
  async function toggleLeader(m: Member) { await supabase.from("chk_team_members").update({ is_leader: !m.is_leader }).eq("team_id", m.team_id).eq("user_id", m.user_id); loadMembers(); }
  async function removeMember(m: Member) { await supabase.from("chk_team_members").delete().eq("team_id", m.team_id).eq("user_id", m.user_id); loadMembers(); }
  const teamMembers = membersOf ? members.filter((m) => m.team_id === membersOf.id) : [];

  return (
    <div>
      <div className="mb-3 flex justify-end"><button className="btn btn-primary" onClick={() => setEdit({ color: COLORS[0], active: true })}><Plus size={16} />Nova equipe</button></div>
      {teams.length === 0 ? <Empty>Crie a primeira equipe (ex.: Loja Centro, Cozinha, Limpeza).</Empty> : (
        <div className="grid gap-2 sm:grid-cols-2">
          {teams.map((t) => { const n = members.filter((m) => m.team_id === t.id).length; return (
            <div key={t.id} className={"card " + (t.active ? "" : "opacity-60")}>
              <div className="flex items-start justify-between gap-2">
                <div><div className="flex items-center gap-2 font-semibold"><TeamDot color={t.color} />{t.name}{!t.active && <span className="text-xs text-slate-500">(inativa)</span>}</div>
                  {t.description && <div className="text-xs text-slate-500">{t.description}</div>}</div>
                <button className="rounded-lg p-2 hover:bg-slate-100" onClick={() => setEdit(t)} aria-label="Editar"><Pencil size={16} /></button>
              </div>
              <button className="mt-3 inline-flex items-center gap-1.5 text-sm font-medium text-brand-700" onClick={() => { setErr(null); setMembersOf(t); }}><Users size={16} />{n} membro(s) — gerenciar</button>
            </div>); })}
        </div>
      )}
      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? "Editar equipe" : "Nova equipe"}>
        <form onSubmit={save} className="space-y-3">
          <ErrorBox msg={err} />
          <div><label className="label">Nome</label><input className="input" value={edit?.name ?? ""} onChange={(e) => setEdit({ ...edit, name: e.target.value })} required /></div>
          <div><label className="label">Descrição</label><input className="input" value={edit?.description ?? ""} onChange={(e) => setEdit({ ...edit, description: e.target.value })} /></div>
          <div><label className="label">Cor</label><div className="flex gap-2">{COLORS.map((c) => <button type="button" key={c} onClick={() => setEdit({ ...edit, color: c })} className={"h-8 w-8 rounded-full border-4 " + (edit?.color === c ? "border-slate-800" : "border-white")} style={{ background: c }} aria-label={c} />)}</div></div>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={edit?.active ?? true} onChange={(e) => setEdit({ ...edit, active: e.target.checked })} />Equipe ativa</label>
          <div className="flex gap-2 pt-2"><button className="btn btn-primary flex-1">Salvar</button>{edit?.id && <button type="button" className="btn btn-danger" onClick={() => remove(edit as Team)}><Trash2 size={16} /></button>}</div>
        </form>
      </Modal>
      <Modal open={!!membersOf} onClose={() => setMembersOf(null)} title={"Membros — " + (membersOf?.name ?? "")}>
        <ErrorBox msg={err} />
        <div className="mb-4 flex gap-2">
          <select className="input" value={addUser} onChange={(e) => setAddUser(e.target.value)}>
            <option value="">Adicionar usuário...</option>
            {profiles.filter((p) => p.active && !teamMembers.some((m) => m.user_id === p.id)).map((p) => <option key={p.id} value={p.id}>{p.full_name} ({p.email})</option>)}
          </select>
          <button className="btn btn-primary" onClick={addMember} disabled={!addUser}><Plus size={16} /></button>
        </div>
        {teamMembers.length === 0 ? <p className="text-sm text-slate-500">Nenhum membro ainda.</p> : (
          <ul className="divide-y divide-slate-100">
            {teamMembers.map((m) => { const p = profiles.find((x) => x.id === m.user_id); return (
              <li key={m.user_id} className="flex items-center justify-between gap-2 py-2">
                <div className="min-w-0"><div className="truncate text-sm font-medium">{p?.full_name ?? "Usuário"}</div><div className="truncate text-xs text-slate-500">{p?.email}</div></div>
                <div className="flex shrink-0 items-center gap-2">
                  <label className="flex items-center gap-1 text-xs" title="Líder pode criar/editar os modelos da equipe e ver o painel"><input type="checkbox" checked={m.is_leader} onChange={() => toggleLeader(m)} />Líder</label>
                  <button className="rounded-lg p-1.5 text-red-600 hover:bg-red-50" onClick={() => removeMember(m)} aria-label="Remover"><Trash2 size={16} /></button>
                </div>
              </li>); })}
          </ul>
        )}
      </Modal>
    </div>
  );
}

function UsersTab() {
  const { profile: me } = useAuth();
  const { profiles, reload } = useProfiles();
  const { teams } = useTeams();
  const [members, setMembers] = useState<Member[]>([]);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({ name: "", email: "", password: "", role: "colaborador" as Role, team: "", leader: false });
  const [editing, setEditing] = useState<Profile | null>(null);
  const [resetFor, setResetFor] = useState<Profile | null>(null);
  const [newPw, setNewPw] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [okMsg, setOkMsg] = useState<string | null>(null);
  useEffect(() => { supabase.from("chk_team_members").select("*").then(({ data }) => setMembers((data as Member[]) ?? [])); }, [profiles]);

  async function create(e: FormEvent) {
    e.preventDefault(); setErr(null);
    const { error } = await supabase.rpc("chk_admin_create_user", { p_email: form.email, p_password: form.password, p_name: form.name, p_role: form.role, p_team: form.team || null, p_leader: form.leader });
    if (error) return setErr(errMsg(error));
    setOkMsg("Usuário criado. Envie para " + form.name + ": e-mail " + form.email.trim().toLowerCase() + " e a senha definida. Ele pode trocá-la em Meu perfil.");
    setCreating(false); setForm({ name: "", email: "", password: "", role: "colaborador", team: "", leader: false }); reload();
  }
  async function saveEdit(e: FormEvent) {
    e.preventDefault(); setErr(null);
    if (!editing) return;
    const { error } = await supabase.from("chk_profiles").update({ full_name: editing.full_name, role: editing.role, active: editing.active }).eq("id", editing.id);
    if (error) return setErr(errMsg(error));
    setEditing(null); reload();
  }
  async function resetPw(e: FormEvent) {
    e.preventDefault(); setErr(null);
    if (!resetFor) return;
    const { error } = await supabase.rpc("chk_admin_set_password", { p_user: resetFor.id, p_password: newPw });
    if (error) return setErr(errMsg(error));
    setOkMsg("Senha de " + resetFor.full_name + " redefinida."); setResetFor(null); setNewPw("");
  }
  const genPw = () => Math.random().toString(36).slice(2, 6) + "-" + Math.random().toString(36).slice(2, 6) + Math.floor(Math.random() * 90 + 10);

  return (
    <div>
      {okMsg && <div className="mb-3 rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{okMsg}</div>}
      <div className="mb-3 flex justify-end"><button className="btn btn-primary" onClick={() => { setErr(null); setForm({ ...form, password: genPw() }); setCreating(true); }}><Plus size={16} />Novo usuário</button></div>
      <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white">
        {profiles.map((p) => { const ts = members.filter((m) => m.user_id === p.id).map((m) => teams.find((t) => t.id === m.team_id)?.name).filter(Boolean); return (
          <div key={p.id} className={"flex items-center justify-between gap-3 p-3 " + (p.active ? "" : "opacity-50")}>
            <div className="min-w-0">
              <div className="truncate font-medium">{p.full_name} {p.id === me?.id && <span className="text-xs text-slate-400">(você)</span>}</div>
              <div className="truncate text-xs text-slate-500">{p.email}</div>
              <div className="mt-0.5 flex flex-wrap gap-1 text-[11px]">
                <span className={"rounded-full px-2 py-0.5 font-semibold " + (p.role === "admin" ? "bg-brand-100 text-brand-800" : "bg-slate-100 text-slate-700")}>{p.role === "admin" ? "Admin / Gestor" : "Colaborador"}</span>
                {!p.active && <span className="rounded-full bg-red-100 px-2 py-0.5 font-semibold text-red-700">Inativo</span>}
                {ts.map((t) => <span key={t} className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-600">{t}</span>)}
              </div>
            </div>
            <div className="flex shrink-0 gap-1">
              <button className="rounded-lg p-2 hover:bg-slate-100" onClick={() => { setErr(null); setResetFor(p); setNewPw(genPw()); }} aria-label="Redefinir senha"><KeyRound size={16} /></button>
              <button className="rounded-lg p-2 hover:bg-slate-100" onClick={() => { setErr(null); setEditing(p); }} aria-label="Editar"><Pencil size={16} /></button>
            </div>
          </div>); })}
      </div>
      <Modal open={creating} onClose={() => setCreating(false)} title="Novo usuário">
        <form onSubmit={create} className="space-y-3">
          <ErrorBox msg={err} />
          <div><label className="label">Nome</label><input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></div>
          <div><label className="label">E-mail (login)</label><input className="input" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required /></div>
          <div><label className="label">Senha inicial</label><input className="input font-mono" value={form.password} minLength={8} onChange={(e) => setForm({ ...form, password: e.target.value })} required /></div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="label">Papel</label><select className="input" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as Role })}><option value="colaborador">Colaborador</option><option value="admin">Admin / Gestor</option></select></div>
            <div><label className="label">Equipe</label><select className="input" value={form.team} onChange={(e) => setForm({ ...form, team: e.target.value })}><option value="">—</option>{teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></div>
          </div>
          {form.team && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.leader} onChange={(e) => setForm({ ...form, leader: e.target.checked })} />Líder da equipe (gerencia os modelos dela)</label>}
          <button className="btn btn-primary w-full">Criar usuário</button>
        </form>
      </Modal>
      <Modal open={!!editing} onClose={() => setEditing(null)} title="Editar usuário">
        {editing && <form onSubmit={saveEdit} className="space-y-3">
          <ErrorBox msg={err} />
          <div><label className="label">Nome</label><input className="input" value={editing.full_name} onChange={(e) => setEditing({ ...editing, full_name: e.target.value })} required /></div>
          <div><label className="label">Papel</label><select className="input" value={editing.role} onChange={(e) => setEditing({ ...editing, role: e.target.value as Role })}><option value="colaborador">Colaborador</option><option value="admin">Admin / Gestor</option></select></div>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={editing.active} onChange={(e) => setEditing({ ...editing, active: e.target.checked })} />Usuário ativo (desmarque para bloquear o acesso)</label>
          <p className="text-xs text-slate-500">As equipes do usuário são definidas em Equipes → membros.</p>
          <button className="btn btn-primary w-full">Salvar</button>
        </form>}
      </Modal>
      <Modal open={!!resetFor} onClose={() => setResetFor(null)} title={"Redefinir senha — " + (resetFor?.full_name ?? "")}>
        <form onSubmit={resetPw} className="space-y-3">
          <ErrorBox msg={err} />
          <div><label className="label">Nova senha</label><input className="input font-mono" value={newPw} minLength={8} onChange={(e) => setNewPw(e.target.value)} required /></div>
          <button className="btn btn-primary w-full">Redefinir</button>
        </form>
      </Modal>
    </div>
  );
}

function TemplatesTab() {
  const { isAdmin, leaderTeams } = useAuth();
  const { teams } = useTeams();
  const [templates, setTemplates] = useState<(Template & { chk_template_items: { count: number }[] })[]>([]);
  const [team, setTeam] = useState("");
  const nav = useNavigate();
  useEffect(() => {
    supabase.from("chk_templates").select("*, chk_template_items(count)").order("title").then(({ data }) => setTemplates((data as never) ?? []));
  }, []);
  const manageable = teams.filter((t) => isAdmin || leaderTeams.includes(t.id));
  const list = templates.filter((t) => (!team || t.team_id === team) && manageable.some((m) => m.id === t.team_id));
  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <select className="input w-auto" value={team} onChange={(e) => setTeam(e.target.value)}><option value="">Todas as equipes</option>{manageable.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
        <button className="btn btn-primary" disabled={!manageable.length} onClick={() => nav("/modelo/novo" + (team ? "?equipe=" + team : ""))}><Plus size={16} />Novo modelo</button>
      </div>
      {!manageable.length ? <Empty>Crie uma equipe primeiro (aba Equipes).</Empty> : list.length === 0 ? <Empty>Nenhum modelo ainda. Clique em <b>Novo modelo</b> — há sugestões prontas (Abertura, Fechamento, Limpeza...).</Empty> : (
        <div className="grid gap-2 sm:grid-cols-2">
          {list.map((t) => { const tm = teams.find((x) => x.id === t.team_id); return (
            <Link key={t.id} to={"/modelo/" + t.id} className={"card block hover:border-brand-300 " + (t.active ? "" : "opacity-60")}>
              <div className="flex items-start justify-between gap-2"><div className="font-semibold">{t.title}</div>{!t.active && <span className="text-xs text-slate-500">pausado</span>}</div>
              <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                {tm && <span className="flex items-center gap-1.5"><TeamDot color={tm.color} />{tm.name}</span>}
                <span>{t.shift}{t.due_time ? " · até " + fmtTime(t.due_time) : ""}</span>
                <span>{recurrenceText(t)}</span>
                <span>{t.chk_template_items?.[0]?.count ?? 0} tarefas</span>
                <span className="ml-auto font-bold text-brand-700">Editar →</span>
              </div>
            </Link>); })}
        </div>
      )}
    </div>
  );
}
