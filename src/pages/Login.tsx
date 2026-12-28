import { useEffect, useState, type FormEvent } from "react";
import { CheckSquare } from "lucide-react";
import { errMsg, supabase } from "../lib/supabase";
import { ErrorBox } from "../components/ui";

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
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-blue-700 to-blue-900 p-4">
      <form onSubmit={submit} className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-xl">
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-700 text-white"><CheckSquare size={30} /></div>
          <h1 className="text-xl font-bold">Checklist Operacional</h1>
          <p className="text-sm text-slate-500">{needsBootstrap ? "Primeiro acesso: crie a conta do administrador" : "Entre com seu e-mail e senha"}</p>
        </div>
        {needsBootstrap && (
          <div className="mb-4 rounded-xl bg-blue-50 p-3 text-xs text-blue-800">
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
