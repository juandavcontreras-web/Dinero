import { Copy, Download, FilePen, Library, MoreVertical, PenTool, Plus, Search, Star, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useFeedback } from '../components/feedback'
import { Badge, Button, Card, EmptyState, LinkButton, PageHeader, Select, TextInput } from '../components/ui'
import { deleteTemplate, logActivity, saveTemplate } from '../lib/db'
import { useTemplates } from '../lib/hooks'
import { duplicateTemplate } from '../lib/templates'
import type { Template } from '../lib/types'
import { DOCX_MIME, cx, downloadBlob, plural, safeFileName, timeAgo } from '../lib/util'

type Sort = 'recientes' | 'nombre' | 'usadas'

export default function Biblioteca() {
  const [templates, loading] = useTemplates()
  const [q, setQ] = useState('')
  const [cat, setCat] = useState('')
  const [sort, setSort] = useState<Sort>('recientes')
  const [onlyFav, setOnlyFav] = useState(false)

  const categories = useMemo(() => Array.from(new Set(templates.map((t) => t.category || 'General'))).sort(), [templates])
  const list = useMemo(() => {
    const ql = q.trim().toLowerCase()
    const out = templates.filter(
      (t) =>
        (!cat || (t.category || 'General') === cat) &&
        (!onlyFav || t.favorite) &&
        (!ql || t.name.toLowerCase().includes(ql) || t.description.toLowerCase().includes(ql) || t.fields.some((f) => f.label.toLowerCase().includes(ql))),
    )
    if (sort === 'nombre') out.sort((a, b) => a.name.localeCompare(b.name, 'es'))
    if (sort === 'usadas') out.sort((a, b) => b.uses - a.uses)
    return out
  }, [templates, q, cat, sort, onlyFav])

  return (
    <div className="animate-fade">
      <PageHeader
        title="Biblioteca de plantillas"
        subtitle="Todas tus plantillas: organízalas por categoría, márcalas como favoritas, duplícalas o elimínalas."
        actions={
          <LinkButton to="/disenador" variant="primary" icon={<Plus size={16} />}>
            Nueva plantilla
          </LinkButton>
        }
      />

      <div className="mb-5 flex flex-wrap items-center gap-2">
        <div className="relative min-w-[220px] flex-1">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <TextInput value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por nombre, descripción o campo" className="pl-9" />
        </div>
        <Select value={cat} onChange={(e) => setCat(e.target.value)} className="!w-auto">
          <option value="">Todas las categorías</option>
          {categories.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </Select>
        <Select value={sort} onChange={(e) => setSort(e.target.value as Sort)} className="!w-auto">
          <option value="recientes">Editadas recientemente</option>
          <option value="nombre">Por nombre</option>
          <option value="usadas">Más usadas</option>
        </Select>
        <Button variant={onlyFav ? 'subtle' : 'secondary'} icon={<Star size={16} className={onlyFav ? 'fill-amber-400 text-amber-500' : ''} />} onClick={() => setOnlyFav((v) => !v)}>
          Favoritas
        </Button>
      </div>

      {loading ? null : templates.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Library />}
            title="La biblioteca está vacía"
            text="Las plantillas que importes o crees en el diseñador aparecen aquí."
            action={
              <LinkButton to="/disenador" variant="primary">
                Ir al diseñador
              </LinkButton>
            }
          />
        </Card>
      ) : list.length === 0 ? (
        <Card>
          <EmptyState icon={<Search />} title="Nada coincide" text="Prueba con otra búsqueda o quita los filtros." />
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {list.map((t) => (
            <TemplateCard key={t.id} t={t} />
          ))}
        </div>
      )}
    </div>
  )
}

function TemplateCard({ t }: { t: Template }) {
  const nav = useNavigate()
  const { toast, confirm } = useFeedback()
  const [menu, setMenu] = useState(false)
  const item = 'flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-50'

  return (
    <Card className="flex flex-col p-4 transition-shadow hover:shadow-md">
      <div className="flex items-start gap-3">
        <div className={cx('flex h-10 w-10 shrink-0 items-center justify-center rounded-lg', t.source === 'word' ? 'bg-blue-50 text-blue-700' : 'bg-emerald-50 text-emerald-700')}>
          <FilePen size={19} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="truncate font-semibold text-slate-900" title={t.name}>
            {t.name}
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
            <Badge>{t.category || 'General'}</Badge>
            <span className="text-xs text-slate-500">v{t.version}</span>
          </div>
        </div>
        <button
          type="button"
          aria-label={t.favorite ? 'Quitar de favoritas' : 'Marcar como favorita'}
          className="rounded-lg p-1.5 hover:bg-slate-100"
          onClick={() => saveTemplate({ ...t, favorite: !t.favorite }, { keepUpdatedAt: true })}
        >
          <Star size={18} className={t.favorite ? 'fill-amber-400 text-amber-500' : 'text-slate-300'} />
        </button>
        <div className="relative">
          <button type="button" aria-label="Más opciones" className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100" onClick={() => setMenu((m) => !m)}>
            <MoreVertical size={18} />
          </button>
          {menu && (
            <>
              <div className="fixed inset-0 z-10" onClick={() => setMenu(false)} />
              <div className="animate-pop absolute right-0 top-9 z-20 w-56 rounded-xl border border-slate-200 bg-white p-1 shadow-lg">
                <button type="button" className={item} onClick={() => nav(`/disenador/${t.id}`)}>
                  <PenTool size={15} /> Editar en el diseñador
                </button>
                <button
                  type="button"
                  className={item}
                  onClick={async () => {
                    setMenu(false)
                    const c = await duplicateTemplate(t)
                    toast(`Se creó «${c.name}».`)
                  }}
                >
                  <Copy size={15} /> Duplicar
                </button>
                <button
                  type="button"
                  className={item}
                  onClick={() => {
                    setMenu(false)
                    downloadBlob(new Blob([t.docx], { type: DOCX_MIME }), `${safeFileName(t.name)} (plantilla).docx`)
                  }}
                >
                  <Download size={15} /> Descargar Word con campos
                </button>
                <button
                  type="button"
                  className={cx(item, 'text-red-600 hover:bg-red-50')}
                  onClick={async () => {
                    setMenu(false)
                    const ok = await confirm({ title: 'Eliminar plantilla', text: `¿Eliminar «${t.name}»? Los documentos ya generados siguen en el historial.`, confirmLabel: 'Eliminar', danger: true })
                    if (!ok) return
                    await deleteTemplate(t.id)
                    await logActivity('plantilla', `Se eliminó la plantilla «${t.name}»`)
                    toast('Plantilla eliminada.')
                  }}
                >
                  <Trash2 size={15} /> Eliminar
                </button>
              </div>
            </>
          )}
        </div>
      </div>
      {t.description && <p className="mt-3 line-clamp-2 text-sm text-slate-600">{t.description}</p>}
      <div className="mt-3 text-xs text-slate-500">
        {plural(t.fields.length, 'campo', 'campos')} · {plural(t.uses, 'documento generado', 'documentos generados')} · editada {timeAgo(t.updatedAt)}
      </div>
      <div className="mt-4 flex gap-2 pt-1">
        <Button variant="primary" size="sm" className="flex-1" disabled={!t.fields.length} onClick={() => nav(`/generar/${t.id}`)}>
          Usar
        </Button>
        <Button size="sm" className="flex-1" onClick={() => nav(`/disenador/${t.id}`)}>
          Editar
        </Button>
      </div>
    </Card>
  )
}
