import { ChevronRight, FilePen, Search, Star } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Badge, Card, EmptyState, LinkButton, PageHeader, TextInput } from '../components/ui'
import { useTemplates } from '../lib/hooks'
import { plural } from '../lib/util'

export default function Generar() {
  const [templates, loading] = useTemplates()
  const [q, setQ] = useState('')
  const list = useMemo(() => {
    const ql = q.trim().toLowerCase()
    return templates
      .filter((t) => !ql || t.name.toLowerCase().includes(ql) || t.category.toLowerCase().includes(ql))
      .sort((a, b) => Number(b.favorite) - Number(a.favorite) || (b.lastUsedAt ?? 0) - (a.lastUsedAt ?? 0) || a.name.localeCompare(b.name, 'es'))
  }, [templates, q])

  return (
    <div className="animate-fade">
      <PageHeader title="Generar documentos" subtitle="Elige una plantilla, llena el formulario y descarga el Word listo." />
      {loading ? null : templates.length === 0 ? (
        <Card>
          <EmptyState
            icon={<FilePen />}
            title="Primero necesitas una plantilla"
            text="Importa un Word o crea una plantilla en el diseñador. Luego vuelves aquí a llenarla."
            action={
              <LinkButton to="/disenador" variant="primary">
                Ir al diseñador
              </LinkButton>
            }
          />
        </Card>
      ) : (
        <>
          <div className="relative mb-5 max-w-md">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <TextInput value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar plantilla" className="pl-9" autoFocus />
          </div>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {list.map((t) => {
              const ready = t.fields.length > 0
              const body = (
                <>
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-700">
                    <FilePen size={19} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate font-medium text-slate-900">{t.name}</span>
                      {t.favorite && <Star size={14} className="shrink-0 fill-amber-400 text-amber-500" />}
                    </div>
                    <div className="mt-0.5 flex items-center gap-2 text-xs text-slate-500">
                      <Badge>{t.category}</Badge>
                      {ready ? plural(t.fields.length, 'campo', 'campos') : 'Sin campos todavía'}
                    </div>
                  </div>
                  <ChevronRight size={18} className="text-slate-300 group-hover:text-blue-600" />
                </>
              )
              return ready ? (
                <Link key={t.id} to={`/generar/${t.id}`} className="group flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition-colors hover:border-blue-400">
                  {body}
                </Link>
              ) : (
                <Link key={t.id} to={`/disenador/${t.id}`} className="group flex items-center gap-3 rounded-xl border border-dashed border-slate-300 bg-white/60 p-4" title="Configura sus campos primero">
                  {body}
                </Link>
              )
            })}
          </div>
        </>
      )}
    </div>
  )
}
