import { FilePlus2, FileUp, LayoutTemplate, Loader2, PenTool } from 'lucide-react'
import { useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useFeedback } from '../components/feedback'
import { Badge, Card, EmptyState, PageHeader } from '../components/ui'
import { useTemplates } from '../lib/hooks'
import { createFromScratch, createFromWord } from '../lib/templates'
import { plural, timeAgo } from '../lib/util'

export default function Disenador() {
  const [templates, loading] = useTemplates()
  const nav = useNavigate()
  const { toast } = useFeedback()
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [drag, setDrag] = useState(false)

  const importFile = async (file?: File) => {
    if (!file) return
    setBusy(true)
    try {
      const t = await createFromWord(file)
      nav(`/disenador/${t.id}?detectar=1`)
    } catch (e) {
      toast((e as Error).message, 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="animate-fade">
      <PageHeader title="Diseñador de plantillas" subtitle="Convierte tus formatos de Word en plantillas que se llenan con un formulario, o crea una desde cero." />

      <div className="grid gap-4 md:grid-cols-2">
        <button
          type="button"
          onClick={() => input.current?.click()}
          onDragOver={(e) => {
            e.preventDefault()
            setDrag(true)
          }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => {
            e.preventDefault()
            setDrag(false)
            importFile(e.dataTransfer.files?.[0])
          }}
          disabled={busy}
          className={`group flex flex-col items-start gap-3 rounded-xl border-2 border-dashed bg-white p-6 text-left shadow-sm transition-colors hover:border-blue-400 hover:bg-blue-50/40 ${drag ? 'border-blue-500 bg-blue-50' : 'border-slate-300'}`}
        >
          <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-blue-600 text-white">
            {busy ? <Loader2 className="animate-spin" size={22} /> : <FileUp size={22} />}
          </div>
          <div>
            <div className="text-base font-semibold text-slate-900">Importar un Word (.docx)</div>
            <p className="mt-1 text-sm text-slate-500">
              Conserva tu diseño original: logos, tablas, letras y márgenes. Encuentro solas las rayitas y los espacios para llenar. También puedes arrastrar el archivo aquí.
            </p>
          </div>
        </button>
        <input ref={input} type="file" accept=".docx,.dotx,application/vnd.openxmlformats-officedocument.wordprocessingml.document" className="hidden" onChange={(e) => {
          importFile(e.target.files?.[0])
          e.target.value = ''
        }} />

        <button
          type="button"
          onClick={async () => {
            const t = await createFromScratch()
            nav(`/disenador/${t.id}`)
          }}
          className="group flex flex-col items-start gap-3 rounded-xl border border-slate-200 bg-white p-6 text-left shadow-sm transition-colors hover:border-blue-400 hover:bg-blue-50/40"
        >
          <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-navy-900 text-white">
            <FilePlus2 size={22} />
          </div>
          <div>
            <div className="text-base font-semibold text-slate-900">Crear desde cero</div>
            <p className="mt-1 text-sm text-slate-500">Arma el documento con títulos, párrafos, tablas, logo, firmas y saltos de página. Eliges tamaño de hoja, márgenes y letra.</p>
          </div>
        </button>
      </div>

      <h2 className="mb-3 mt-10 text-lg font-semibold text-slate-900">Seguir editando</h2>
      {loading ? null : templates.length === 0 ? (
        <Card>
          <EmptyState icon={<LayoutTemplate />} title="Todavía no tienes plantillas" text="Importa tu primer Word o crea una plantilla desde cero." />
        </Card>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {templates.slice(0, 9).map((t) => (
            <Link key={t.id} to={`/disenador/${t.id}`} className="group rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition-colors hover:border-blue-300">
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <PenTool size={16} className="shrink-0 text-blue-600" />
                  <span className="truncate font-medium text-slate-900">{t.name}</span>
                </div>
                <Badge>{t.category}</Badge>
              </div>
              <div className="mt-2 text-xs text-slate-500">
                {plural(t.fields.length, 'campo', 'campos')} · editada {timeAgo(t.updatedAt)}
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}
