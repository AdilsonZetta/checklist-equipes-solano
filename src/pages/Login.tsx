import { useEffect, useState, type FormEvent } from "react";
import { errMsg, supabase } from "../lib/supabase";
import { ErrorBox, LOGO_URL } from "../components/ui";

export default function Login() {
  const [needsBootstrap, setNeedsBootstrap] = useState<boolean | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    supabase.rpc("chk_needs_bootstrap").then(({ data }) => setNeedsBootstrap(Boolean(data)));
  }, []);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setErr(null); setBusy(true);
    try {
      if (needsBootstrap) {
        const { error } = await supabase.rpc("chk_bootstrap_admin", { p_email: email, p_password: password, p_name: name });
        if (error) throw error;
      }
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
      if (error) throw error;
    } catch (e2) { setErr(errMsg(e2)); } finally { setBusy(false); }
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-gradient-to-br from-brand-700 via-brand-800 to-brand-950 p-4">
      <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-glow/40 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-28 -left-20 h-80 w-80 rounded-full bg-ujorange/30 blur-3xl" />
      <form onSubmit={submit} className="relative w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl">
        <div className="mb-6 flex flex-col items-center text-center">
          <img src={LOGO_URL} alt="Ujump Park" className="mb-3 h-28 w-auto object-contain" />
          <h1 className="text-xl font-extrabold text-brand-950">Checklist <span className="text-gradient-brand">Operacional</span></h1>
          <p className="mb-1 text-xs font-bold uppercase tracking-widest text-ujorange">Equipe Ujump Park</p>
          <p className="text-sm text-slate-500">{needsBootstrap ? "Primeiro acesso: crie a conta do administrador" : "Entre com seu e-mail e senha"}</p>
        </div>
        {needsBootstrap && (
          <div className="mb-4 rounded-xl bg-brand-50 p-3 text-xs text-brand-800">
            Nenhum usuário cadastrado ainda. A conta criada agora será o <b>administrador</b> do sistema. Depois, os colaboradores são cadastrados por você em Gestão → Usuários.
          </div>
        )}
        <ErrorBox msg={err} />
        {needsBootstrap && (
          <div className="mb-3"><label className="label">Seu nome</label><input className="input" value={name} onChange={(e) => setName(e.target.value)} required /></div>
        )}
        <div className="mb-3"><label className="label">E-mail</label><input className="input" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></div>
        <div className="mb-5"><label className="label">Senha</label><input className="input" type="password" autoComplete={needsBootstrap ? "new-password" : "current-password"} minLength={needsBootstrap ? 8 : undefined} value={password} onChange={(e) => setPassword(e.target.value)} required /></div>
        <button className="btn btn-primary w-full" disabled={busy || needsBootstrap === null}>{busy ? "Aguarde..." : needsBootstrap ? "Criar administrador e entrar" : "Entrar"}</button>
        {!needsBootstrap && <p className="mt-4 text-center text-xs text-slate-500">Esqueceu a senha? Peça ao administrador para redefinir.</p>}
      </form>
    </div>
  );
}
