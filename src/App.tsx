import { lazy, Suspense } from "react";
import { NavLink, Navigate, Route, Routes } from "react-router-dom";
import { CalendarDays, CheckSquare, History as HistoryIcon, LayoutDashboard, LogOut, Settings, UserCircle } from "lucide-react";
import { Flash, LOGO_URL } from "./components/ui";
import { useAuth } from "./auth";
import { Spinner } from "./components/ui";
import Login from "./pages/Login";
import Today from "./pages/Today";
import RunDetail from "./pages/RunDetail";
const Agenda = lazy(() => import("./pages/Agenda"));
const Dashboard = lazy(() => import("./pages/Dashboard"));
const History = lazy(() => import("./pages/History"));
const Manage = lazy(() => import("./pages/Manage"));
const TemplateEditor = lazy(() => import("./pages/TemplateEditor"));
const ProfilePage = lazy(() => import("./pages/Profile"));

export default function App() {
  const { session, profile, loading, isManager, signOut } = useAuth();
  if (loading) return <Spinner />;
  if (!session) return <Login />;
  if (!profile || !profile.active) {
    return (
      <div className="mx-auto max-w-md p-6 pt-20 text-center">
        <img src={LOGO_URL} alt="Ujump Park" className="mx-auto mb-4 h-24 w-auto" />
        <h1 className="mb-2 text-xl font-bold">Sem acesso ao Checklist</h1>
        <p className="mb-6 text-sm text-slate-600">
          {profile && !profile.active ? "Seu usuário foi desativado." : "Esta conta ainda não tem perfil no sistema de checklist."} Fale com o administrador.
        </p>
        <button className="btn btn-ghost" onClick={signOut}>Sair</button>
      </div>
    );
  }
  const nav = [
    { to: "/hoje", label: "Hoje", icon: CheckSquare },
    { to: "/agenda", label: "Agenda", icon: CalendarDays },
    ...(isManager ? [{ to: "/painel", label: "Painel", icon: LayoutDashboard }] : []),
    { to: "/historico", label: "Histórico", icon: HistoryIcon },
    ...(isManager ? [{ to: "/gestao", label: "Gestão", icon: Settings }] : []),
  ];
  return (
    <div className="min-h-screen pb-24 sm:pb-6">
      <header className="sticky top-0 z-30 border-b border-brand-100 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-2">
            <img src={LOGO_URL} alt="Ujump Park" className="h-10 w-auto shrink-0 object-contain" />
            <div className="leading-tight">
              <div className="text-sm font-extrabold text-brand-900">Checklist <span className="text-gradient-brand">Operacional</span></div>
              <div className="text-[11px] text-slate-500">{profile.full_name} · {profile.role === "admin" ? "Administrador" : "Colaborador"}</div>
            </div>
          </div>
          <nav className="hidden gap-1 sm:flex">
            {nav.map((n) => (
              <NavLink key={n.to} to={n.to} className={({ isActive }) => "rounded-lg px-3 py-2 text-sm font-medium " + (isActive ? "bg-gradient-brand text-white shadow-sm" : "text-slate-600 hover:bg-brand-50 hover:text-brand-700")}>{n.label}</NavLink>
            ))}
          </nav>
          <div className="flex items-center gap-1">
            <NavLink to="/perfil" className="rounded-lg p-2 text-slate-600 hover:bg-slate-100" aria-label="Perfil"><UserCircle size={20} /></NavLink>
            <button onClick={signOut} className="rounded-lg p-2 text-slate-600 hover:bg-slate-100" aria-label="Sair"><LogOut size={20} /></button>
          </div>
        </div>
        <div className="h-1 bg-gradient-to-r from-brand-700 via-glow to-ujorange" />
      </header>
      <main className="mx-auto max-w-5xl px-4 py-4">
        <Flash />
        <Suspense fallback={<Spinner />}>
        <Routes>
          <Route path="/" element={<Navigate to="/hoje" replace />} />
          <Route path="/hoje" element={<Today />} />
          <Route path="/execucao/:id" element={<RunDetail />} />
          <Route path="/agenda" element={<Agenda />} />
          <Route path="/historico" element={<History />} />
          <Route path="/perfil" element={<ProfilePage />} />
          {isManager && <Route path="/painel" element={<Dashboard />} />}
          {isManager && <Route path="/gestao" element={<Manage />} />}
          {isManager && <Route path="/modelo/:id" element={<TemplateEditor />} />}
          <Route path="*" element={<Navigate to="/hoje" replace />} />
        </Routes>
        </Suspense>
      </main>
      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-brand-100 bg-white pb-[env(safe-area-inset-bottom)] sm:hidden">
        <div className="flex">
          {nav.map((n) => (
            <NavLink key={n.to} to={n.to} className={({ isActive }) => "flex flex-1 flex-col items-center gap-0.5 py-2 text-[11px] font-medium " + (isActive ? "text-brand-700" : "text-slate-500")}>
              {({ isActive }) => (<><span className={"flex h-8 w-12 items-center justify-center rounded-full transition " + (isActive ? "bg-brand-100" : "")}><n.icon size={21} /></span>{n.label}</>)}
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  );
}
