// Formulario dinámico + vista previa en vivo + descarga del Word lleno.
import { AlertTriangle, ArrowLeft, BookmarkCheck, Download, Eye, EyeOff, History, Loader2, PenTool, RotateCcw } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { DocPreview } from '../components/DocPreview'
import { DynamicForm } from '../components/DynamicForm'
import { useFeedback } from '../components/feedback'
import { Button, Card, EmptyState, LinkButton } from '../components/ui'
import { getDoc, getTemplate, listDocs, logActivity, saveDoc, saveTemplate } from '../lib/db'
import { FillError, fillDocx } from '../lib/docx/fill'
import type { FieldValue, GeneratedDoc, Template } from '../lib/types'
import { cx, downloadBlob, uid } from '../lib/util'
import { applyPreset, buildData, imageInputs, initialValues, isDriver, presetKey, resolveFileName, summaryOf, updateLastValues, updatePresets, validate } from '../lib/values'

export default function GenerarPlantilla() {
  const { id = '' } = useParams()
  const [sp] = useSearchParams()
  const nav = useNavigate()
  const { toast } = useFeedback()
  const [tpl, setTpl] = useState<Template | null>(null)
  const [missing, setMissing] = useState(false)
  const [values, setValues] = useState<Record<string, FieldValue>>({})
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [preview, setPreview] = useState<Blob | null>(null)
  const [fillError, setFillError] = useState('')
  const [showPreview, setShowPreview] = useState(false)
  const [lastDoc, setLastDoc] = useState<GeneratedDoc | null>(null)
  const [busy, setBusy] = useState(false)
  const formTop = useRef<HTMLDivElement>(null)
  // Lo que se llenó solo con datos guardados (para no borrar lo que escribió la persona)
  const auto = useRef<Record<string, Record<string, FieldValue>>>({})

  useEffect(() => {
    let alive = true
    ;(async () => {
      const t = await getTemplate(id)
      if (!alive) return
      if (!t) return setMissing(true)
      const desde = sp.get('desde')
      const prev = desde ? await getDoc(desde) : undefined
      setTpl(t)
      setValues(initialValues(t.fields, prev?.values, t.lastValues))
      const docs = (await listDocs()).filter((d) => d.templateId === t.id)
      if (alive) setLastDoc(docs[0] ?? null)
    })()
    return () => {
      alive = false
    }
  }, [id, sp])

  // Vista previa en vivo (espera un momento después de escribir)
  useEffect(() => {
    if (!tpl) return
    const h = window.setTimeout(() => {
      try {
        setPreview(fillDocx(tpl.docx, buildData(tpl.fields, values), imageInputs(tpl.fields, values)))
        setFillError('')
      } catch (e) {
        setFillError(e instanceof FillError ? e.message : 'No se pudo armar la vista previa.')
      }
    }, 350)
    return () => window.clearTimeout(h)
  }, [tpl, values])

  const filled = useMemo(() => {
    if (!tpl) return 0
    return tpl.fields.filter((f) => {
      const v = values[f.key]
      return f.locked || (Array.isArray(v) ? v.length : typeof v === 'boolean' ? true : !!v?.toString().trim())
    }).length
  }, [tpl, values])

  if (missing)
    return (
      <Card>
        <EmptyState icon={<AlertTriangle />} title="No encontré esa plantilla" action={<LinkButton to="/generar">Ver plantillas</LinkButton>} />
      </Card>
    )
  if (!tpl)
    return (
      <div className="flex items-center gap-2 text-slate-500">
        <Loader2 className="animate-spin" size={18} /> Cargando…
      </div>
    )

  const setValue = (key: string, v: FieldValue) => {
    let next = { ...values, [key]: v }
    const f = tpl.fields.find((x) => x.key === key)
    if (f && isDriver(f)) {
      const r = applyPreset(tpl.fields, tpl.presets, f, next, auto.current[key] ?? {})
      next = r.values
      auto.current[key] = r.auto
    }
    setValues(next)
    if (Object.keys(errors).length) setErrors((e) => Object.fromEntries(Object.entries(e).filter(([k]) => next[k] === values[k] && k !== key)))
  }

  // Avisos debajo de las opciones que llenan otros datos
  const notes: Record<string, React.ReactNode> = {}
  const badges: Record<string, string> = {}
  for (const f of tpl.fields) {
    if (!f.remember?.length) continue
    for (const k of f.remember) badges[k] = 'se recuerda'
    const k = presetKey(f, values[f.key])
    if (!k) continue
    const names = f.remember.map((x) => tpl.fields.find((y) => y.key === x)?.label).filter(Boolean)
    const has = !!tpl.presets?.[f.key]?.[k]
    notes[f.key] = (
      <div className={cx('flex items-start gap-2 rounded-lg px-3 py-2 text-sm', has ? 'bg-emerald-50 text-emerald-800' : 'bg-blue-50 text-blue-800')}>
        <BookmarkCheck size={16} className="mt-0.5 shrink-0" />
        <span>
          {has ? (
            <>
              Se llenó con lo último que usaste para <b>{k}</b>. Si cambias algo, se guarda al generar.
            </>
          ) : (
            <>
              Primera vez con <b>{k}</b>: lo que escribas en {names.join(', ')} se guarda al generar y la próxima vez se llena solo.
            </>
          )}
        </span>
      </div>
    )
  }

  const generate = async () => {
    const errs = validate(tpl.fields, values)
    setErrors(errs)
    if (Object.keys(errs).length) {
      toast(`Faltan o están mal ${Object.keys(errs).length === 1 ? '1 dato' : `${Object.keys(errs).length} datos`}. Revisa los marcados en rojo.`, 'error')
      setShowPreview(false)
      requestAnimationFrame(() => document.querySelector('[aria-invalid="true"], .border-red-400')?.scrollIntoView({ behavior: 'smooth', block: 'center' }))
      return
    }
    setBusy(true)
    try {
      const data = buildData(tpl.fields, values)
      const blob = fillDocx(tpl.docx, data, imageInputs(tpl.fields, values))
      const fileName = resolveFileName(tpl, data)
      downloadBlob(blob, fileName)
      const doc: GeneratedDoc = {
        id: uid('d'),
        templateId: tpl.id,
        templateName: tpl.name,
        templateVersion: tpl.version,
        fileName,
        values,
        summary: summaryOf(tpl.fields, values),
        blob,
        createdAt: Date.now(),
      }
      await saveDoc(doc)
      const presets = tpl.fields.some((f) => f.remember?.length) ? updatePresets(tpl.fields, tpl.presets, values) : tpl.presets
      const lastValues = tpl.fields.some((f) => f.keepLast) ? updateLastValues(tpl.fields, tpl.lastValues, values) : tpl.lastValues
      const saved = await saveTemplate({ ...tpl, uses: tpl.uses + 1, lastUsedAt: Date.now(), presets, lastValues }, { keepUpdatedAt: true })
      setTpl(saved)
      setLastDoc(doc)
      await logActivity('documento', `Se generó «${fileName}»`, '/historial')
      toast(`Listo: «${fileName}» descargado.`, 'ok', { to: '/historial', label: 'Ver historial' })
    } catch (e) {
      toast(e instanceof FillError ? e.message : 'No se pudo generar el documento.', 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="animate-fade pb-24 lg:pb-0">
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <Link to="/generar" className="rounded-lg p-2 text-slate-500 hover:bg-slate-200/60 hover:text-slate-800" aria-label="Volver">
          <ArrowLeft size={20} />
        </Link>
        <div className="min-w-0 flex-1 basis-48">
          <h1 className="truncate text-xl font-semibold text-slate-900 sm:text-2xl">{tpl.name}</h1>
          <p className="text-sm text-slate-500">
            {filled} de {tpl.fields.length} datos llenos
          </p>
        </div>
        <div className="-ml-2 flex w-full flex-wrap gap-1 sm:ml-0 sm:w-auto sm:gap-2">
          {lastDoc && (
            <Button
              variant="ghost"
              size="sm"
              icon={<History size={15} />}
              onClick={() => {
                setValues(initialValues(tpl.fields, lastDoc.values))
                setErrors({})
                toast('Se cargaron los datos del último documento.', 'info')
              }}
            >
              Usar datos del último
            </Button>
          )}
          <Button
            variant="ghost"
            size="sm"
            icon={<RotateCcw size={15} />}
            onClick={() => {
              setValues(initialValues(tpl.fields, undefined, tpl.lastValues))
              auto.current = {}
              setErrors({})
            }}
          >
            Limpiar
          </Button>
          <Button variant="ghost" size="sm" icon={<PenTool size={15} />} onClick={() => nav(`/disenador/${tpl.id}`)}>
            Editar plantilla
          </Button>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <div ref={formTop} className={cx('min-w-0', showPreview && 'hidden lg:block')}>
          <Card className="p-5 sm:p-6">
            {tpl.fields.length === 0 ? (
              <EmptyState icon={<PenTool />} title="Esta plantilla no tiene campos" text="Configúrala en el diseñador." action={<LinkButton to={`/disenador/${tpl.id}`}>Ir al diseñador</LinkButton>} />
            ) : (
              <DynamicForm fields={tpl.fields} values={values} errors={errors} onChange={setValue} notes={notes} badges={badges} />
            )}
            <div className="mt-6 hidden justify-end border-t border-slate-100 pt-5 lg:flex">
              <Button variant="primary" size="lg" icon={busy ? <Loader2 className="animate-spin" size={18} /> : <Download size={18} />} disabled={busy || !tpl.fields.length} onClick={generate}>
                Generar y descargar Word
              </Button>
            </div>
          </Card>
        </div>

        <div className={cx('min-w-0', !showPreview && 'hidden lg:block')}>
          <div className="lg:sticky lg:top-6">
            <div className="mb-2 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-700">Vista previa en vivo</h2>
              <span className="text-xs text-slate-400">Vista aproximada</span>
            </div>
            {fillError ? (
              <Card className="flex items-start gap-3 p-4 text-sm text-amber-800">
                <AlertTriangle size={18} className="mt-0.5 shrink-0" /> {fillError}
              </Card>
            ) : (
              <DocPreview data={preview} className="lg:max-h-[calc(100vh-9rem)] lg:overflow-y-auto" />
            )}
            <p className="mt-2 text-xs text-slate-500">
              Aquí algunos logos o cuadros flotantes pueden no verse o correrse un poco. El Word que se descarga conserva el diseño original.
            </p>
          </div>
        </div>
      </div>

      {/* Barra inferior en celular */}
      <div className="fixed inset-x-0 bottom-0 z-30 flex gap-2 border-t border-slate-200 bg-white/95 p-3 backdrop-blur lg:hidden">
        <Button className="flex-1" icon={showPreview ? <EyeOff size={16} /> : <Eye size={16} />} onClick={() => setShowPreview((v) => !v)}>
          {showPreview ? 'Ver formulario' : 'Vista previa'}
        </Button>
        <Button variant="primary" className="flex-[1.4]" icon={busy ? <Loader2 className="animate-spin" size={16} /> : <Download size={16} />} disabled={busy || !tpl.fields.length} onClick={generate}>
          Generar Word
        </Button>
      </div>
    </div>
  )
}
