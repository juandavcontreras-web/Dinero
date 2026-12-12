import { ArrowRight, CalendarDays, FileCheck2, FilePen, FilePlus2, FileUp, LayoutTemplate, Library, ListChecks, PenTool, Star } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Badge, Card, EmptyState, LinkButton } from '../components/ui'
import { useActivity, useDocs, useTemplates } from '../lib/hooks'
import { downloadBlob, timeAgo } from '../lib/util'

function Stat({ icon, label, value, hint }: { icon: ReactNode; label: string; value: number | string; hint?: string }) {
  return (
    <Card className="p-4 sm:p-5">
      <div className="flex items-center gap-2.5 sm:gap-3">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-700 sm:h-10 sm:w-10">{icon}</div>
        <div className="text-xs font-medium leading-tight text-slate-500 sm:text-sm">{label}</div>
      </div>
      <div className={typeof value === 'number' ? 'mt-3 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl' : 'mt-3 text-lg font-semibold text-slate-900 sm:text-xl'}>{value}</div>
      {hint && <div className="mt-1 truncate text-xs text-slate-500">{hint}</div>}
    </Card>
  )
}

function Quick({ to, icon, title, text }: { to: string; icon: ReactNode; title: string; text: string }) {
  return (
    <Link to={to} className="group flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition-colors hover:border-blue-400">
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-navy-900 text-white">{icon}</div>
      <div className="min-w-0 flex-1">
        <div className="font-medium text-slate-900">{title}</div>
        <div className="truncate text-xs text-slate-500">{text}</div>
      </div>
      <ArrowRight size={16} className="text-slate-300 transition-transform group-hover:translate-x-0.5 group-hover:text-blue-600" />
    </Link>
  )
}

export default function Inicio() {
  const [templates] = useTemplates()
  const [docs] = useDocs()
  const [activity] = useActivity(10)
  const now = new Date()
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime()
  const thisMonth = docs.filter((d) => d.createdAt >= monthStart).length
  const favorites = templates.filter((t) => t.favorite)
  const totalFields = templates.reduce((a, t) => a + t.fields.length, 0)
  const hour = now.getHours()
  const hello = hour < 12 ? 'Buenos días' : hour < 19 ? 'Buenas tardes' : 'Buenas noches'

  return (
    <div className="animate-fade">
      <div className="mb-6">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 sm:text-[28px]">{hello}</h1>
        <p className="mt-1 text-[15px] text-slate-500">Resumen de tus plantillas y documentos.</p>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <Stat icon={<FileCheck2 size={19} />} label="Documentos generados" value={docs.length} hint={`${thisMonth} este mes`} />
        <Stat icon={<LayoutTemplate size={19} />} label="Plantillas disponibles" value={templates.length} hint={`${favorites.length} favoritas`} />
        <Stat icon={<ListChecks size={19} />} label="Campos configurados" value={totalFields} hint="En todas las plantillas" />
        <Stat
          icon={<CalendarDays size={19} />}
          label="Último documento"
          value={docs[0] ? timeAgo(docs[0].createdAt) : '—'}
          hint={docs[0] ? docs[0].templateName : 'Aún no hay'}
        />
      </div>

      <h2 className="mb-3 mt-8 text-sm font-semibold uppercase tracking-wide text-slate-500">Accesos rápidos</h2>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Quick to="/generar" icon={<FilePen size={19} />} title="Generar documento" text="Llenar una plantilla" />
        <Quick to="/disenador" icon={<FileUp size={19} />} title="Importar un Word" text="Convertirlo en plantilla" />
        <Quick to="/disenador" icon={<FilePlus2 size={19} />} title="Crear desde cero" text="Con el editor visual" />
        <Quick to="/biblioteca" icon={<Library size={19} />} title="Biblioteca" text="Ver y organizar plantillas" />
      </div>

      <div className="mt-8 grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
            <h2 className="font-semibold text-slate-900">Documentos recientes</h2>
            <Link to="/historial" className="text-sm font-medium text-blue-700 hover:underline">
              Ver todo
            </Link>
          </div>
          {docs.length === 0 ? (
            templates.length === 0 ? (
              <EmptyState
                icon={<PenTool />}
                title="Empieza en 2 pasos"
                text="1. Importa un formato de Word en el diseñador y marca los datos que cambian. 2. Llena el formulario y descarga el documento listo."
                action={
                  <LinkButton to="/disenador" variant="primary">
                    Importar mi primer Word
                  </LinkButton>
                }
              />
            ) : (
              <EmptyState icon={<FilePen />} title="Aún no has generado documentos" action={<LinkButton to="/generar" variant="primary">Generar el primero</LinkButton>} />
            )
          ) : (
            <ul className="divide-y divide-slate-100">
              {docs.slice(0, 6).map((d) => (
                <li key={d.id} className="flex items-center gap-3 px-5 py-3">
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium text-slate-900">{d.fileName}</div>
                    <div className="text-xs text-slate-500">
                      {d.templateName} · {timeAgo(d.createdAt)}
                    </div>
                  </div>
                  <button type="button" onClick={() => downloadBlob(d.blob, d.fileName)} className="rounded-lg px-2.5 py-1.5 text-sm font-medium text-blue-700 hover:bg-blue-50">
                    Descargar
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <div className="flex flex-col gap-6">
          <Card>
            <div className="border-b border-slate-100 px-5 py-3.5">
              <h2 className="font-semibold text-slate-900">Plantillas favoritas</h2>
            </div>
            {favorites.length === 0 ? (
              <p className="px-5 py-4 text-sm text-slate-500">
                Marca plantillas con <Star size={13} className="inline fill-amber-400 text-amber-500" /> en la biblioteca para tenerlas a mano.
              </p>
            ) : (
              <ul className="p-2">
                {favorites.slice(0, 6).map((t) => (
                  <li key={t.id}>
                    <Link to={`/generar/${t.id}`} className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-slate-700 hover:bg-slate-50">
                      <Star size={14} className="fill-amber-400 text-amber-500" />
                      <span className="flex-1 truncate">{t.name}</span>
                      <Badge>{t.category}</Badge>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card>
            <div className="border-b border-slate-100 px-5 py-3.5">
              <h2 className="font-semibold text-slate-900">Actividad reciente</h2>
            </div>
            {activity.length === 0 ? (
              <p className="px-5 py-4 text-sm text-slate-500">Aquí verás lo último que se hizo.</p>
            ) : (
              <ul className="px-5 py-3">
                {activity.map((a) => (
                  <li key={a.id} className="relative border-l border-slate-200 pb-3 pl-4 last:pb-0">
                    <span className={`absolute -left-[5px] top-1.5 h-2.5 w-2.5 rounded-full ${a.type === 'documento' ? 'bg-emerald-500' : a.type === 'plantilla' ? 'bg-blue-500' : 'bg-slate-400'}`} />
                    {a.link ? (
                      <Link to={a.link} className="text-sm text-slate-700 hover:text-blue-700">
                        {a.text}
                      </Link>
                    ) : (
                      <span className="text-sm text-slate-700">{a.text}</span>
                    )}
                    <div className="text-xs text-slate-400">{timeAgo(a.at)}</div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </div>
  )
}
