// Avisos (toasts) y ventanas de confirmación.
import { AlertTriangle, CheckCircle2, Info, XCircle } from 'lucide-react'
import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Button, Modal, TextInput } from './ui'
import { cx } from '../lib/util'

type Tone = 'ok' | 'error' | 'info'
interface Toast {
  id: number
  tone: Tone
  text: string
  link?: { to: string; label: string }
}

interface ConfirmOpts {
  title: string
  text: ReactNode
  confirmLabel?: string
  danger?: boolean
  typeToConfirm?: string
}

const Ctx = createContext<{
  toast: (text: string, tone?: Tone, link?: Toast['link']) => void
  confirm: (o: ConfirmOpts) => Promise<boolean>
} | null>(null)

export function useFeedback() {
  const c = useContext(Ctx)
  if (!c) throw new Error('FeedbackProvider falta')
  return c
}

export function FeedbackProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([])
  const [conf, setConf] = useState<(ConfirmOpts & { resolve: (v: boolean) => void }) | null>(null)
  const [typed, setTyped] = useState('')
  const n = useRef(0)

  const toast = useCallback((text: string, tone: Tone = 'ok', link?: Toast['link']) => {
    const id = ++n.current
    setToasts((t) => [...t, { id, tone, text, link }])
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), tone === 'error' ? 7000 : 4500)
  }, [])

  const confirm = useCallback(
    (o: ConfirmOpts) =>
      new Promise<boolean>((resolve) => {
        setTyped('')
        setConf({ ...o, resolve })
      }),
    [],
  )

  const close = (v: boolean) => {
    conf?.resolve(v)
    setConf(null)
  }

  const blocked = !!conf?.typeToConfirm && typed.trim().toUpperCase() !== conf.typeToConfirm.toUpperCase()

  return (
    <Ctx.Provider value={{ toast, confirm }}>
      {children}
      <div className="pointer-events-none fixed left-1/2 top-3 z-[60] flex w-[min(92vw,380px)] -translate-x-1/2 flex-col gap-2 sm:bottom-4 sm:left-auto sm:right-4 sm:top-auto sm:translate-x-0" aria-live="polite">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={cx(
              'animate-pop pointer-events-auto flex items-start gap-3 rounded-xl border bg-white px-4 py-3 text-sm shadow-lg',
              t.tone === 'ok' && 'border-emerald-200',
              t.tone === 'error' && 'border-red-200',
              t.tone === 'info' && 'border-blue-200',
            )}
          >
            {t.tone === 'ok' && <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-emerald-600" />}
            {t.tone === 'error' && <XCircle size={18} className="mt-0.5 shrink-0 text-red-600" />}
            {t.tone === 'info' && <Info size={18} className="mt-0.5 shrink-0 text-blue-600" />}
            <div className="min-w-0 flex-1 text-slate-700">
              {t.text}
              {t.link && (
                <Link to={t.link.to} className="ml-1 font-medium text-blue-700 hover:underline">
                  {t.link.label}
                </Link>
              )}
            </div>
          </div>
        ))}
      </div>
      <Modal
        open={!!conf}
        onClose={() => close(false)}
        size="sm"
        title={
          <span className="flex items-center gap-2">
            {conf?.danger && <AlertTriangle size={18} className="text-red-600" />}
            {conf?.title}
          </span>
        }
        footer={
          <>
            <Button onClick={() => close(false)}>Cancelar</Button>
            <Button variant={conf?.danger ? 'danger' : 'primary'} disabled={blocked} onClick={() => close(true)}>
              {conf?.confirmLabel ?? 'Aceptar'}
            </Button>
          </>
        }
      >
        <div className="text-[15px] text-slate-600">{conf?.text}</div>
        {conf?.typeToConfirm && (
          <div className="mt-4">
            <p className="mb-1.5 text-sm text-slate-600">
              Para confirmar escribe <b>{conf.typeToConfirm}</b>
            </p>
            <TextInput value={typed} onChange={(e) => setTyped(e.target.value)} autoFocus />
          </div>
        )}
      </Modal>
    </Ctx.Provider>
  )
}
