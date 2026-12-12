import { CheckCircle2, Circle, Database, Download, HardDrive, Loader2, ShieldCheck, Trash2, Upload } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useFeedback } from '../components/feedback'
import { Badge, Button, Card, PageHeader, Toggle } from '../components/ui'
import { exportBackup, importBackup } from '../lib/backup'
import { clearAll, logActivity } from '../lib/db'
import { useDocs, useTemplates } from '../lib/hooks'
import { downloadBlob, todayISO } from '../lib/util'

const FASES = [
  { n: 1, t: 'Interfaz y arquitectura', done: true },
  { n: 2, t: 'Crear, importar y administrar plantillas', done: true },
  { n: 3, t: 'Formularios dinámicos y diligenciamiento', done: true },
  { n: 4, t: 'Motor de condiciones (SI / ENTONCES)', done: false },
  { n: 5, t: 'Generación múltiple', done: false },
  { n: 6, t: 'Exportación a PDF', done: false },
  { n: 7, t: 'Tamaños de papel y combinar documentos', done: false },
  { n: 8, t: 'Historial avanzado, usuarios y seguridad', done: false },
  { n: 9, t: 'Sugerencias inteligentes', done: false },
  { n: 10, t: 'Pruebas finales y despliegue', done: false },
]

function mb(n?: number) {
  return n == null ? '—' : `${(n / 1024 / 1024).toLocaleString('es-CO', { maximumFractionDigits: 1 })} MB`
}

export default function Configuracion() {
  const { toast, confirm } = useFeedback()
  const [templates] = useTemplates()
  const [docs] = useDocs()
  const [includeDocs, setIncludeDocs] = useState(true)
  const [busy, setBusy] = useState<'' | 'export' | 'import'>('')
  const [usage, setUsage] = useState<{ used?: number; quota?: number }>({})
  const [persisted, setPersisted] = useState<boolean | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    navigator.storage?.estimate?.().then((e) => setUsage({ used: e.usage, quota: e.quota }))
    navigator.storage?.persisted?.().then(setPersisted)
  }, [templates, docs])

  return (
    <div className="animate-fade">
      <PageHeader title="Configuración" subtitle="Copias de seguridad, espacio usado y estado del proyecto." />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-5">
          <div className="mb-1 flex items-center gap-2">
            <Database size={18} className="text-blue-700" />
            <h2 className="font-semibold text-slate-900">Copia de seguridad</h2>
          </div>
          <p className="mb-4 text-sm text-slate-500">
            Todo se guarda en este navegador. Descarga una copia de vez en cuando y guárdala en tu correo o en una USB. Con ella puedes pasar tus plantillas a otro PC.
          </p>
          <Toggle checked={includeDocs} onChange={setIncludeDocs} label="Incluir documentos generados" hint={`${docs.length} documentos. Sin ellos la copia pesa menos.`} />
          <div className="mt-4 flex flex-wrap gap-2">
            <Button
              variant="primary"
              icon={busy === 'export' ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />}
              disabled={!!busy}
              onClick={async () => {
                setBusy('export')
                try {
                  downloadBlob(await exportBackup(includeDocs), `copia-documentos-${todayISO()}.json`)
                  toast('Copia descargada.')
                } finally {
                  setBusy('')
                }
              }}
            >
              Descargar copia
            </Button>
            <Button icon={busy === 'import' ? <Loader2 size={16} className="animate-spin" /> : <Upload size={16} />} disabled={!!busy} onClick={() => fileRef.current?.click()}>
              Restaurar copia
            </Button>
            <input
              ref={fileRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={async (e) => {
                const f = e.target.files?.[0]
                e.target.value = ''
                if (!f) return
                setBusy('import')
                try {
                  const r = await importBackup(f)
                  await logActivity('sistema', `Se restauró una copia: ${r.templates} plantillas y ${r.docs} documentos`)
                  toast(`Copia restaurada: ${r.templates} plantillas y ${r.docs} documentos.`)
                } catch (err) {
                  toast((err as Error).message, 'error')
                } finally {
                  setBusy('')
                }
              }}
            />
          </div>
          <p className="mt-3 text-xs text-slate-400">Restaurar agrega lo que hay en la copia; si una plantilla ya existe, la reemplaza por la de la copia.</p>
        </Card>

        <Card className="p-5">
          <div className="mb-1 flex items-center gap-2">
            <HardDrive size={18} className="text-blue-700" />
            <h2 className="font-semibold text-slate-900">Espacio en este navegador</h2>
          </div>
          <div className="mt-3 grid grid-cols-3 gap-3 text-center">
            <div className="rounded-lg bg-slate-50 p-3">
              <div className="text-xl font-semibold text-slate-900">{templates.length}</div>
              <div className="text-xs text-slate-500">plantillas</div>
            </div>
            <div className="rounded-lg bg-slate-50 p-3">
              <div className="text-xl font-semibold text-slate-900">{docs.length}</div>
              <div className="text-xs text-slate-500">documentos</div>
            </div>
            <div className="rounded-lg bg-slate-50 p-3">
              <div className="text-xl font-semibold text-slate-900">{mb(usage.used)}</div>
              <div className="text-xs text-slate-500">usados</div>
            </div>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            {persisted ? (
              <Badge tone="green">
                <ShieldCheck size={13} /> Datos protegidos
              </Badge>
            ) : (
              <>
                <Button
                  size="sm"
                  icon={<ShieldCheck size={15} />}
                  onClick={async () => {
                    const ok = await navigator.storage?.persist?.()
                    setPersisted(!!ok)
                    toast(ok ? 'Listo: el navegador no borrará estos datos por falta de espacio.' : 'El navegador no lo permitió. Haz copias de seguridad seguido.', ok ? 'ok' : 'info')
                  }}
                >
                  Proteger datos
                </Button>
                <span className="text-xs text-slate-500">Evita que el navegador los borre si se llena el disco.</span>
              </>
            )}
          </div>
        </Card>

        <Card className="p-5">
          <h2 className="mb-3 font-semibold text-slate-900">Avance del proyecto</h2>
          <ol className="flex flex-col gap-2">
            {FASES.map((f) => (
              <li key={f.n} className="flex items-center gap-2.5 text-sm">
                {f.done ? <CheckCircle2 size={17} className="shrink-0 text-emerald-600" /> : <Circle size={17} className="shrink-0 text-slate-300" />}
                <span className={f.done ? 'text-slate-800' : 'text-slate-500'}>
                  Fase {f.n}: {f.t}
                </span>
              </li>
            ))}
          </ol>
        </Card>

        <Card className="border-red-200 p-5">
          <h2 className="font-semibold text-red-700">Borrar todo</h2>
          <p className="mb-4 mt-1 text-sm text-slate-500">Elimina todas las plantillas, documentos e historial de este navegador. Descarga una copia antes.</p>
          <Button
            variant="danger"
            icon={<Trash2 size={16} />}
            onClick={async () => {
              const ok = await confirm({
                title: 'Borrar todo',
                text: `Se borrarán ${templates.length} plantillas y ${docs.length} documentos. No se puede deshacer.`,
                confirmLabel: 'Borrar todo',
                danger: true,
                typeToConfirm: 'BORRAR',
              })
              if (!ok) return
              await clearAll()
              toast('Se borró todo.')
            }}
          >
            Borrar todo
          </Button>
        </Card>
      </div>
    </div>
  )
}
