import {
  Combine,
  FilePen,
  Files,
  History,
  Home,
  Library,
  Menu,
  PenTool,
  Settings,
  ShieldCheck,
  X,
} from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { cx } from '../lib/util'

const NAV = [
  { to: '/', label: 'Inicio', icon: Home, end: true },
  { to: '/generar', label: 'Generar documentos', icon: FilePen },
  { to: '/multiple', label: 'Generación múltiple', icon: Files, phase: 'Fase 5' },
  { to: '/disenador', label: 'Diseñador de plantillas', icon: PenTool },
  { to: '/biblioteca', label: 'Biblioteca de plantillas', icon: Library },
  { to: '/combinar', label: 'Combinar documentos', icon: Combine, phase: 'Fase 7' },
  { to: '/historial', label: 'Historial', icon: History },
  { to: '/configuracion', label: 'Configuración', icon: Settings },
]

function Brand() {
  return (
    <div className="flex items-center gap-3 px-2">
      <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-600 shadow-inner">
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none">
          <path d="M6 3h8l4 4v14H6z" fill="#fff" />
          <path d="M9 12h6M9 15.5h4.5" stroke="#2563eb" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      </div>
      <div className="leading-tight">
        <div className="text-[15px] font-semibold text-white">Documentos</div>
        <div className="text-xs text-blue-200/80">Automatización documental</div>
      </div>
    </div>
  )
}

function Nav({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <nav className="mt-8 flex flex-col gap-1">
      {NAV.map((n) => (
        <NavLink
          key={n.to}
          to={n.to}
          end={n.end}
          onClick={onNavigate}
          className={({ isActive }) =>
            cx(
              'group flex items-center gap-3 rounded-lg px-3 py-2.5 text-[14px] font-medium transition-colors',
              isActive ? 'bg-white/10 text-white' : 'text-slate-300 hover:bg-white/5 hover:text-white',
            )
          }
        >
          {({ isActive }) => (
            <>
              <n.icon size={18} className={cx('shrink-0', isActive ? 'text-blue-300' : 'text-slate-400 group-hover:text-slate-200')} />
              <span className="flex-1 truncate">{n.label}</span>
              {n.phase && <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-300">{n.phase}</span>}
            </>
          )}
        </NavLink>
      ))}
    </nav>
  )
}

function Footer() {
  return (
    <div className="mt-auto rounded-lg bg-white/5 p-3 text-xs text-slate-300">
      <div className="mb-1 flex items-center gap-2 font-medium text-white">
        <ShieldCheck size={15} className="text-emerald-300" /> Datos en este equipo
      </div>
      Tus plantillas y documentos se guardan en este navegador. Haz copias desde Configuración.
    </div>
  )
}

export function Layout({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const loc = useLocation()
  useEffect(() => {
    setOpen(false)
    window.scrollTo({ top: 0 })
  }, [loc.pathname])

  return (
    <div className="min-h-full lg:pl-64">
      {/* Menú lateral en computador */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col bg-navy-900 px-3 py-5 lg:flex">
        <Brand />
        <Nav />
        <Footer />
      </aside>

      {/* Barra superior en celular y tableta */}
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between bg-navy-900 px-4 lg:hidden">
        <Brand />
        <button type="button" onClick={() => setOpen(true)} className="rounded-lg p-2 text-slate-200 hover:bg-white/10" aria-label="Abrir menú">
          <Menu size={22} />
        </button>
      </header>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-slate-900/50" onClick={() => setOpen(false)} />
          <aside className="animate-fade absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col bg-navy-900 px-3 py-5">
            <div className="flex items-center justify-between">
              <Brand />
              <button type="button" onClick={() => setOpen(false)} className="rounded-lg p-2 text-slate-300 hover:bg-white/10" aria-label="Cerrar menú">
                <X size={20} />
              </button>
            </div>
            <Nav onNavigate={() => setOpen(false)} />
            <Footer />
          </aside>
        </div>
      )}

      <main className="mx-auto w-full max-w-[1400px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">{children}</main>
    </div>
  )
}
