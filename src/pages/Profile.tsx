import { useState, type FormEvent } from "react";
import { useAuth } from "../auth";
import { errMsg, supabase } from "../lib/supabase";
import { ErrorBox, PageHeader } from "../components/ui";

export default function ProfilePage() {
  const { profile, refresh } = useAuth();
  const [name, setName] = useState(profile?.full_name ?? "");
  const [pw, setPw] = useState(""); const [pw2, setPw2] = useState("");
  const [msg, setMsg] = useState<string | null>(null); const [err, setErr] = useState<string | null>(null);
  async function saveName(e: FormEvent) {
    e.preventDefault(); setErr(null); setMsg(null);
    const { error } = await supabase.from("chk_profiles").update({ full_name: name.trim() }).eq("id", profile!.id);
    if (error) setErr(errMsg(error)); else { setMsg("Nome atualizado."); refresh(); }
  }
  async function savePw(e: FormEvent) {
    e.preventDefault(); setErr(null); setMsg(null);
    if (pw.length < 8) return setErr("A senha precisa ter pelo menos 8 caracteres.");
    if (pw !== pw2) return setErr("As senhas não conferem.");
    const { error } = await supabase.auth.updateUser({ password: pw });
    if (error) setErr(errMsg(error)); else { setMsg("Senha alterada."); setPw(""); setPw2(""); }
  }
  return (
    <div className="mx-auto max-w-md">
      <PageHeader title="Meu perfil" subtitle={profile?.email} />
      <ErrorBox msg={err} />{msg && <div className="mb-3 rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-700">{msg}</div>}
      <form onSubmit={saveName} className="card mb-4 space-y-3">
        <div><label className="label">Nome</label><input className="input" value={name} onChange={(e) => setName(e.target.value)} required /></div>
        <button className="btn btn-primary">Salvar nome</button>
      </form>
      <form onSubmit={savePw} className="card space-y-3">
        <div><label className="label">Nova senha</label><input className="input" type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} /></div>
        <div><label className="label">Confirmar senha</label><input className="input" type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} /></div>
        <button className="btn btn-primary">Alterar senha</button>
      </form>
    </div>
  );
}
