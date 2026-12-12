import { Copy, Download, FileText, History, Search, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useFeedback } from '../components/feedback'
import { Badge, Button, Card, EmptyState, PageHeader, Select, TextInput } from '../components/ui'
import { deleteDoc, logActivity } from '../lib/db'
import { useDocs, useTemplates } from '../lib/hooks'
import { downloadBlob, fmtDateTime } from '../lib/util'

function valuesText(v: Record<string, unknown>) {
  return Object.values(v)
    .map((x) => (Array.isArray(x) ? x.join(' ') : String(x ?? '')))
    .join(' ')
    .toLowerCase()
}

export default function Historial() {
  const [docs, loading] = useDocs()
  const [templates] = useTemplates()
  const nav = useNavigate()
  const { toast, confirm } = useFeedback()
  const [q, setQ] = useState('')
  const [tplId, setTplId] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')

  const tplOptions = useMemo(() => {
    const m = new Map<string, string>()
    docs.forEach((d) => m.set(d.templateId, d.templateName))
    return Array.from(m.entries()).sort((a, b) => a[1].localeCompare(b[1], 'es'))
  }, [docs])

  const list = useMemo(() => {
    const ql = q.trim().toLowerCase()
    const fromMs = from ? new Date(from + 'T00:00:00').getTime() : 0
    const toMs = to ? new Date(to + 'T23:59:59').getTime() : Infinity
    return docs.filter(
      (d) =>
        (!tplId || d.templateId === tplId) &&
        d.createdAt >= fromMs &&
        d.createdAt <= toMs &&
        (!ql || d.fileName.toLowerCase().includes(ql) || d.summary.toLowerCase().includes(ql) || valuesText(d.values).includes(ql)),
    )
  }, [docs, q, tplId, from, to])

  const exists = (id: string) => templates.some((t) => t.id === id)

  return (
    <div className="animate-fade">
      <PageHeader title="Historial" subtitle="Todos los documentos que has generado. Búscalos por nombre o número de identificación, descárgalos otra vez o reutiliza sus datos." />

      <Card className="mb-5 grid gap-3 p-3 sm:grid-cols-2 lg:grid-cols-[1fr_220px_160px_160px]">
        <div className="relative">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <TextInput value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar nombre, cédula, cualquier dato…" className="pl-9" />
        </div>
        <Select value={tplId} onChange={(e) => setTplId(e.target.value)}>
          <option value="">Todas las plantillas</option>
          {tplOptions.map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </Select>
        <TextInput type="date" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="Desde" title="Desde" />
        <TextInput type="date" value={to} onChange={(e) => setTo(e.target.value)} aria-label="Hasta" title="Hasta" />
      </Card>

      {loading ? null : docs.length === 0 ? (
        <Card>
          <EmptyState icon={<History />} title="Aún no has generado documentos" text="Cuando generes un documento, queda guardado aquí para descargarlo de nuevo." />
        </Card>
      ) : list.length === 0 ? (
        <Card>
          <EmptyState icon={<Search />} title="No hay resultados" text="Prueba con otra búsqueda o cambia las fechas." />
        </Card>
      ) : (
        <Card className="divide-y divide-slate-100">
          <div className="px-4 py-2.5 text-xs font-medium text-slate-500">{list.length === 1 ? '1 documento' : `${list.length} documentos`}</div>
          {list.map((d) => (
            <div key={d.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
                <FileText size={17} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium text-slate-900" title={d.fileName}>
                  {d.fileName}
                </div>
                <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                  <span>{fmtDateTime(d.createdAt)}</span>
                  <Badge>
                    {d.templateName} · v{d.templateVersion}
                  </Badge>
                  {d.summary && <span className="truncate">{d.summary}</span>}
                </div>
              </div>
              <div className="flex gap-1">
                <Button size="sm" variant="ghost" icon={<Download size={15} />} onClick={() => downloadBlob(d.blob, d.fileName)}>
                  Descargar
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  icon={<Copy size={15} />}
                  disabled={!exists(d.templateId)}
                  title={exists(d.templateId) ? 'Abre el formulario con estos mismos datos' : 'La plantilla ya no existe'}
                  onClick={() => nav(`/generar/${d.templateId}?desde=${d.id}`)}
                >
                  Reutilizar
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label="Eliminar"
                  className="hover:bg-red-50 hover:text-red-600"
                  onClick={async () => {
                    const ok = await confirm({ title: 'Eliminar del historial', text: `¿Eliminar «${d.fileName}» del historial?`, confirmLabel: 'Eliminar', danger: true })
                    if (!ok) return
                    await deleteDoc(d.id)
                    await logActivity('documento', `Se eliminó «${d.fileName}» del historial`)
                    toast('Eliminado del historial.')
                  }}
                >
                  <Trash2 size={15} />
                </Button>
              </div>
            </div>
          ))}
        </Card>
      )}
    </div>
  )
}
