import { useEffect, useState, type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { ITEM_STATUS_LABEL, ITEM_STATUS_STYLE, PRIORITY_LABEL, PRIORITY_STYLE, STATUS_STYLE, type DisplayStatus } from "../lib/utils";
import type { ItemStatus, Priority } from "../lib/types";
import { X } from "lucide-react";

export function Badge({ status }: { status: DisplayStatus }) {
  return <span className={"inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold " + STATUS_STYLE[status]}>{status}</span>;
}

export function Progress({ done, total, className = "" }: { done: number; total: number; className?: string }) {
  const p = total ? Math.round((done / total) * 100) : 0;
  const color = p === 100 ? "bg-emerald-500" : p > 0 ? "bg-brand-600" : "bg-slate-300";
  return (
    <div className={className}>
      <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200">
        <div className={"h-full rounded-full transition-all " + color} style={{ width: p + "%" }} />
      </div>
    </div>
  );
}

export function PageHeader({ title, subtitle, action }: { title: string; subtitle?: string; action?: ReactNode }) {
  return (
    <div className="mb-4 flex items-start justify-between gap-3">
      <div>
        <h1 className="text-xl font-bold text-slate-900">{title}</h1>
        {subtitle && <p className="text-sm text-slate-500">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">{children}</div>;
}

export function Modal({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center" onClick={onClose}>
      <div className="max-h-[92vh] w-full overflow-y-auto rounded-t-3xl bg-white p-5 sm:max-w-lg sm:rounded-3xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-bold">{title}</h2>
          <button onClick={onClose} className="rounded-full p-1.5 hover:bg-slate-100" aria-label="Fechar"><X size={20} /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function ErrorBox({ msg }: { msg: string | null }) {
  if (!msg) return null;
  return <div className="mb-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{msg}</div>;
}

export function TeamDot({ color }: { color: string }) {
  return <span className="inline-block h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: color }} />;
}

export function Spinner() {
  return <div className="flex justify-center py-10"><div className="h-8 w-8 animate-spin rounded-full border-4 border-brand-200 border-t-brand-700" /></div>;
}

export function PriorityBadge({ p, hideMedia = false }: { p: Priority; hideMedia?: boolean }) {
  if (hideMedia && p === "media") return null;
  return <span className={"inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-bold " + PRIORITY_STYLE[p]}>{p === "critica" ? "⚠ " : ""}{PRIORITY_LABEL[p]}</span>;
}

export function ItemStatusBadge({ s }: { s: ItemStatus }) {
  return <span className={"inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold " + ITEM_STATUS_STYLE[s]}>{ITEM_STATUS_LABEL[s]}</span>;
}

export function Chip({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <span className={"inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 " + className}>{children}</span>;
}

export const LOGO_URL = import.meta.env.BASE_URL + "ujump-logo.png";

/** Mensagem de confirmação passada via navigate(..., { state: { flash } }). */
export function Flash() {
  const loc = useLocation();
  const msg = (loc.state as { flash?: string } | null)?.flash ?? null;
  const [shown, setShown] = useState<string | null>(msg);
  useEffect(() => { setShown(msg); if (msg) { const t = setTimeout(() => setShown(null), 7000); return () => clearTimeout(t); } }, [msg, loc.key]);
  if (!shown) return null;
  return (
    <div className="mb-3 flex items-start justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
      <span>✓ {shown}</span><button className="text-emerald-700" onClick={() => setShown(null)} aria-label="Fechar">×</button>
    </div>
  );
}
