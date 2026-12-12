// Diseñador de una plantilla: marcar campos en el Word (o armarlo desde cero),
// configurar los campos, ver la vista previa y ajustar datos generales.
import {
  ArrowLeft,
  Braces,
  CheckCircle2,
  Download,
  Eye,
  FileText,
  Loader2,
  MousePointerClick,
  Play,
  Redo2,
  Settings2,
  Trash2,
  Undo2,
  Upload,
  Wand2,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { DesignBuilder, FileButton } from '../components/DesignBuilder'
import { DocPreview } from '../components/DocPreview'
import { DocumentMap, type ChipClick, type MapSelection } from '../components/DocumentMap'
import { FieldEditor, FieldPicker, FieldsPanel, type PickResult } from '../components/fields'
import { useFeedback } from '../components/feedback'
import { SuggestionsModal, type AcceptedSuggestion } from '../components/SuggestionsModal'
import { Badge, Button, Card, EmptyState, FormField, Modal, Tabs, TextInput, Toggle } from '../components/ui'
import { deleteTemplate, getTemplate, logActivity, saveTemplate } from '../lib/db'
import { buildDocx } from '../lib/docx/builder'
import { detectBlanks, guessLabel, type Suggestion } from '../lib/docx/detect'
import { fillDocx } from '../lib/docx/fill'
import { DocSession, type DocModel } from '../lib/docx/session'
import { useTemplates } from '../lib/hooks'
import { newField } from '../lib/templates'
import type { Design, Field, Template } from '../lib/types'
import { DOCX_MIME, cx, downloadBlob, safeFileName } from '../lib/util'
import { buildData, imageInputs, sampleValues, tagFor, tagLabel } from '../lib/values'

type Tab = 'documento' | 'campos' | 'vista' | 'ajustes'
type Pending = { kind: 'sel'; sel: MapSelection; blank: boolean; label: string; occ: number } | { kind: 'empty'; paraId: string; label: string } | { kind: 'swap'; chip: ChipClick }

const BLANK_RE = /^[\s_.…\-–—]+$/

/** Reemplaza texto dentro de todos los textos del diseño (para renombrar o quitar campos). */
function mapDesignText(d: Design, fn: (s: string) => string): Design {
  return {
    ...d,
    header: { ...d.header, text: fn(d.header.text) },
    footer: { ...d.footer, text: fn(d.footer.text) },
    blocks: d.blocks.map((b) => {
      if (b.type === 'titulo' || b.type === 'parrafo') return { ...b, text: fn(b.text) }
      if (b.type === 'tabla') return { ...b, rows: b.rows.map((r) => r.map(fn)) }
      if (b.type === 'firmas') return { ...b, labels: b.labels.map(fn) }
      return b
    }),
  }
}

function designCounts(d?: Design): Map<string, number> {
  const counts = new Map<string, number>()
  if (!d) return counts
  mapDesignText(d, (s) => {
    for (const m of s.matchAll(/\{\{([a-zA-Z0-9_]+)\}\}/g)) {
      const k = m[1].split('__')[0]
      counts.set(k, (counts.get(k) ?? 0) + 1)
    }
    return s
  })
  return counts
}

/** Pone los campos nuevos en el mismo orden en que aparecen en el documento. */
function placeNew(fields: Field[], newIds: Set<string>, pos: Map<string, number>): Field[] {
  const out = fields.filter((f) => !newIds.has(f.id))
  for (const f of fields.filter((x) => newIds.has(x.id))) {
    const p = pos.get(f.key)
    if (p == null) {
      out.push(f)
      continue
    }
    const at = out.findIndex((x) => (pos.get(x.key) ?? Infinity) > p)
    if (at < 0) out.push(f)
    else out.splice(at, 0, f)
  }
  return out
}

export default function EditorPlantilla() {
  const { id = '' } = useParams()
  const nav = useNavigate()
  const [params, setParams] = useSearchParams()
  const { toast, confirm } = useFeedback()
  const [all] = useTemplates()

  const [tpl, setTpl] = useState<Template | null>(null)
  const [missing, setMissing] = useState(false)
  const [loadError, setLoadError] = useState('')
  const session = useRef<DocSession | null>(null)
  const [model, setModel] = useState<DocModel | null>(null)
  const [rev, setRev] = useState(0)
  const [tab, setTab] = useState<Tab>('documento')
  const [editing, setEditing] = useState<Field | null>(null)
  const [pending, setPending] = useState<Pending | null>(null)
  const [chip, setChip] = useState<ChipClick | null>(null)
  const [suggestions, setSuggestions] = useState<Suggestion[] | null>(null)
  const [refOpen, setRefOpen] = useState(false)
  const [sample, setSample] = useState(false)
  const [saveState, setSaveState] = useState<'saved' | 'pending' | 'saving'>('saved')
  const bumped = useRef(false)
  const tplRef = useRef(tpl)
  tplRef.current = tpl

  // ---------- Cargar ----------
  useEffect(() => {
    let alive = true
    getTemplate(id).then((t) => {
      if (!alive) return
      if (!t) return setMissing(true)
      setTpl(t)
      // Solo se sube la versión si ya hay documentos hechos con la versión anterior
      bumped.current = t.uses === 0
      if (t.source === 'word') {
        try {
          session.current = new DocSession(t.docx)
          const m = session.current.model()
          setModel(m)
          if (params.get('detectar')) {
            const s = detectBlanks(m)
            if (s.length) setSuggestions(s)
            else toast('No encontré rayitas ni espacios en blanco. Selecciona con el mouse el texto que se debe llenar.', 'info')
            setParams({}, { replace: true })
          }
        } catch (e) {
          setLoadError((e as Error).message)
        }
      }
    })
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  // ---------- Guardado automático ----------
  const persist = useCallback(async () => {
    const t = tplRef.current
    if (!t) return
    setSaveState('saving')
    let docx = t.docx
    if (t.source === 'word' && session.current) docx = session.current.toArrayBuffer()
    if (t.source === 'cero' && t.design) docx = buildDocx(t.design)
    const saved = await saveTemplate({ ...t, docx }, { bumpVersion: !bumped.current, quiet: true })
    bumped.current = true
    setTpl((cur) => (cur && cur !== t ? { ...cur, version: saved.version, docx } : saved))
    setSaveState('saved')
  }, [])

  const timer = useRef<number | undefined>(undefined)
  const touch = useCallback(() => {
    setSaveState('pending')
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(persist, 900)
  }, [persist])

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (saveState !== 'saved') e.preventDefault()
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [saveState])

  // Al salir de la pantalla, guarda lo pendiente
  useEffect(
    () => () => {
      if (timer.current) {
        window.clearTimeout(timer.current)
        void persist()
      }
    },
    [persist],
  )

  const update = (patch: Partial<Template>) => {
    setTpl((t) => (t ? { ...t, ...patch } : t))
    touch()
  }

  const mutate = (fn: (s: DocSession) => void) => {
    const s = session.current
    if (!s) return
    s.checkpoint()
    try {
      fn(s)
    } catch (e) {
      s.undo()
      toast((e as Error).message || 'No se pudo hacer ese cambio.', 'error')
    }
    setModel(s.model())
    setRev((r) => r + 1)
    touch()
  }

  const counts = useMemo(() => {
    if (!tpl) return new Map<string, number>()
    return tpl.source === 'word' ? (session.current?.tagCounts() ?? new Map()) : designCounts(tpl.design)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rev, tpl?.design, tpl?.source])

  // ---------- Campos ----------
  const setFields = (fields: Field[]) => update({ fields })

  const saveField = (f: Field, oldKey: string) => {
    if (!tpl) return
    if (f.key !== oldKey) {
      if (tpl.source === 'word') mutate((s) => s.renameKey(oldKey, f.key))
      else if (tpl.design) {
        const re = new RegExp(`\\{\\{${oldKey}(__[a-z0-9]+)?\\}\\}`, 'g')
        update({ design: mapDesignText(tpl.design, (s) => s.replace(re, (_m, v = '') => `{{${f.key}${v}}}`)) })
      }
    }
    setTpl((t) => {
      if (!t) return t
      let fields = t.fields.map((x) => (x.id === f.id ? f : x))
      let presets = t.presets
      if (f.key !== oldKey) {
        // El nombre interno cambió: se actualiza en los datos guardados y en los campos que lo llenan
        const ren = (k: string) => (k === oldKey ? f.key : k)
        fields = fields.map((x) => ({ ...x, remember: x.remember?.map(ren), writeTo: x.writeTo ? ren(x.writeTo) : x.writeTo }))
        if (presets)
          presets = Object.fromEntries(
            Object.entries(presets).map(([drv, byOpt]) => [
              ren(drv),
              Object.fromEntries(Object.entries(byOpt).map(([opt, vals]) => [opt, Object.fromEntries(Object.entries(vals).map(([k, v]) => [ren(k), v]))])),
            ]),
          )
      }
      return { ...t, fields, presets }
    })
    touch()
    setEditing(null)
  }

  const removeField = async (f: Field) => {
    if (!tpl) return
    const used = counts.get(f.key) ?? 0
    const ok = await confirm({
      title: `Eliminar «${f.label}»`,
      text: used ? `Este campo está en ${used === 1 ? '1 sitio' : `${used} sitios`} del documento. Ahí quedará una línea ________ para escribir a mano.` : 'El campo se quitará de la lista.',
      confirmLabel: 'Eliminar',
      danger: true,
    })
    if (!ok) return
    let design = tpl.design
    if (used) {
      if (tpl.source === 'word') mutate((s) => s.removeKey(f.key))
      else if (design) {
        const re = new RegExp(`\\{\\{${f.key}(__[a-z0-9]+)?\\}\\}`, 'g')
        design = mapDesignText(design, (s) => s.replace(re, '__________'))
      }
    }
    setTpl((t) => {
      if (!t) return t
      const fields = t.fields
        .filter((x) => x.id !== f.id)
        .map((x) => ({ ...x, remember: x.remember?.filter((k) => k !== f.key), writeTo: x.writeTo === f.key ? undefined : x.writeTo }))
      const presets = t.presets ? { ...t.presets } : undefined
      if (presets) delete presets[f.key]
      return { ...t, design, fields, presets }
    })
    touch()
    setEditing(null)
  }

  const moveField = (i: number, dir: -1 | 1) => {
    if (!tpl) return
    const list = [...tpl.fields]
    ;[list[i], list[i + dir]] = [list[i + dir], list[i]]
    setFields(list)
  }

  // ---------- Marcar en el documento ----------
  const onSelect = (sel: MapSelection) => {
    if (!session.current || !model) return
    const para = model.paras.get(sel.paraId)
    const blank = BLANK_RE.test(sel.text)
    let label = guessLabel(para?.text ?? '', sel.start, sel.end)
    const inner = /^[[{«<]+\s*(.+?)\s*[\]}»>]+$/.exec(sel.text)
    if (inner) label = inner[1]
    const occ = blank ? 0 : session.current.findAll(sel.text).length
    setPending({ kind: 'sel', sel, blank, label, occ })
  }

  const onEmpty = (paraId: string) => {
    if (!model) return
    const sug = detectBlanks(model).find((s) => s.paraId === paraId)
    setPending({ kind: 'empty', paraId, label: sug?.label ?? '' })
  }

  const onPick = (r: PickResult) => {
    if (!tpl || !pending) return
    const p = pending
    setPending(null)
    window.getSelection()?.removeAllRanges()
    const tag = tagFor(r.field.key, r.variant)
    mutate((s) => {
      if (p.kind === 'empty') s.insertTag(p.paraId, 0, 0, tag)
      else if (p.kind === 'swap') {
        s.removeTagAt(p.chip.paraId, p.chip.start, '##')
        s.insertTag(p.chip.paraId, p.chip.start, p.chip.start + 2, tag)
      } else if (r.replaceAll) {
        const occ = s.findAll(p.sel.text).sort((a, b) => (a.paraId === b.paraId ? b.start - a.start : 0))
        for (const o of occ) s.insertTag(o.paraId, o.start, o.end, tag)
      } else s.insertTag(p.sel.paraId, p.sel.start, p.sel.end, tag, { underline: r.underline })
    })
    if (r.isNew && session.current) {
      const pos = session.current.firstPositions()
      setTpl((t) => (t ? { ...t, fields: placeNew([...t.fields, r.field], new Set([r.field.id]), pos) } : t))
    }
    if (r.isNew) toast(`Campo «${r.field.label}» creado. Clic en él para configurarlo.`)
  }

  const applySuggestions = (list: AcceptedSuggestion[]) => {
    if (!tpl) return
    setSuggestions(null)
    const fields = [...tpl.fields]
    const keyFor = (label: string) => {
      const found = fields.find((f) => f.label.toLowerCase() === label.toLowerCase())
      if (found) return found.key
      const f = newField(label, fields.map((x) => x.key))
      fields.push(f)
      return f.key
    }
    const plan = list.map((s) => ({ ...s, key: keyFor(s.finalLabel) }))
    plan.sort((a, b) => (a.paraId === b.paraId ? b.start - a.start : 0))
    const before = new Set(tpl.fields.map((f) => f.id))
    mutate((s) => {
      for (const p of plan) s.insertTag(p.paraId, p.start, p.end, p.key, { underline: p.keepLine })
    })
    const pos = session.current?.firstPositions() ?? new Map<string, number>()
    const added = new Set(fields.filter((f) => !before.has(f.id)).map((f) => f.id))
    setTpl((t) => (t ? { ...t, fields: placeNew(fields, added, pos) } : t))
    toast(`Listo: ${plan.length} espacios convertidos en campos.`)
  }

  const runDetect = () => {
    if (!model) return
    const s = detectBlanks(model)
    if (!s.length) toast('No encontré más rayitas ni espacios en blanco. Selecciona con el mouse el texto que se debe llenar.', 'info')
    else setSuggestions(s)
  }

  // ---------- Vista previa ----------
  const previewData = useMemo(() => {
    if (!tpl || tab !== 'vista') return null
    try {
      const base = tpl.source === 'word' ? session.current!.toArrayBuffer() : buildDocx(tpl.design!)
      if (!sample) return base
      const sv = sampleValues(tpl.fields)
      return fillDocx(base, buildData(tpl.fields, sv), imageInputs(tpl.fields, sv))
    } catch (e) {
      toast((e as Error).message, 'error')
      return null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, rev, tpl?.design, tpl?.fields, sample])

  // ---------- Pantallas ----------
  if (missing)
    return (
      <Card>
        <EmptyState icon={<FileText />} title="No encontré esa plantilla" text="Puede que se haya eliminado." action={<Button onClick={() => nav('/biblioteca')}>Ir a la biblioteca</Button>} />
      </Card>
    )
  if (!tpl)
    return (
      <div className="flex items-center gap-2 text-slate-500">
        <Loader2 className="animate-spin" size={18} /> Cargando plantilla…
      </div>
    )

  const unplaced = tpl.fields.filter((f) => !counts.get(f.key) && !f.remember?.length && !f.writeTo).length
  const categories = Array.from(new Set(['General', ...all.map((t) => t.category).filter(Boolean)]))

  const fieldsPanel = (
    <FieldsPanel
      fields={tpl.fields}
      counts={counts}
      onEdit={setEditing}
      onAdd={(f) => {
        setTpl((t) => (t ? { ...t, fields: [...t.fields, f] } : t))
        touch()
        setEditing(f)
      }}
      onMove={moveField}
    />
  )

  return (
    <div className="animate-fade">
      {/* Encabezado */}
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <Link to="/disenador" className="rounded-lg p-2 text-slate-500 hover:bg-slate-200/60 hover:text-slate-800" aria-label="Volver">
          <ArrowLeft size={20} />
        </Link>
        <div className="min-w-0 flex-1">
          <input
            value={tpl.name}
            onChange={(e) => update({ name: e.target.value })}
            className="w-full truncate rounded-md border border-transparent bg-transparent px-1 text-xl font-semibold text-slate-900 hover:border-slate-300 focus:border-blue-500 focus:bg-white focus:outline-none sm:text-2xl"
            aria-label="Nombre de la plantilla"
          />
          <div className="flex flex-wrap items-center gap-2 px-1 text-xs text-slate-500">
            <Badge tone={tpl.source === 'word' ? 'blue' : 'green'}>{tpl.source === 'word' ? 'Word importado' : 'Creada desde cero'}</Badge>
            <span>Versión {tpl.version}</span>
            <span className="flex items-center gap-1">
              {saveState === 'saved' ? (
                <>
                  <CheckCircle2 size={13} className="text-emerald-600" /> Guardado
                </>
              ) : (
                <>
                  <Loader2 size={13} className="animate-spin" /> Guardando…
                </>
              )}
            </span>
          </div>
        </div>
        <Button
          variant="primary"
          icon={<Play size={16} />}
          className="w-full sm:w-auto"
          disabled={!tpl.fields.length}
          onClick={async () => {
            if (saveState !== 'saved') {
              window.clearTimeout(timer.current)
              timer.current = undefined
              await persist()
            }
            nav(`/generar/${tpl.id}`)
          }}
        >
          Probar formulario
        </Button>
      </div>

      <Tabs<Tab>
        value={tab}
        onChange={setTab}
        className="mb-5 w-fit max-w-full"
        items={[
          { id: 'documento', label: <><MousePointerClick size={15} /> Documento</> },
          { id: 'campos', label: <><Braces size={15} /> Campos ({tpl.fields.length})</>, className: 'lg:hidden' },
          { id: 'vista', label: <><Eye size={15} /> Vista previa</> },
          { id: 'ajustes', label: <><Settings2 size={15} /> Ajustes</> },
        ]}
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0">
          {/* DOCUMENTO */}
          {tab === 'documento' && tpl.source === 'word' && (
            <>
              {loadError ? (
                <Card className="p-6 text-red-700">{loadError}</Card>
              ) : (
                <>
                  <Card className="mb-4 flex flex-wrap items-center gap-2 p-3">
                    <Button variant="subtle" size="sm" icon={<Wand2 size={15} />} onClick={runDetect}>
                      Detectar espacios
                    </Button>
                    <Button variant="ghost" size="sm" icon={<Undo2 size={15} />} disabled={!session.current?.canUndo()} onClick={() => session.current?.undo() && (setModel(session.current.model()), setRev((r) => r + 1), touch())}>
                      Deshacer
                    </Button>
                    <Button variant="ghost" size="sm" icon={<Redo2 size={15} />} disabled={!session.current?.canRedo()} onClick={() => session.current?.redo() && (setModel(session.current.model()), setRev((r) => r + 1), touch())}>
                      Rehacer
                    </Button>
                    {tpl.refPdf && (
                      <Button variant="ghost" size="sm" icon={<FileText size={15} />} onClick={() => setRefOpen(true)}>
                        PDF de referencia
                      </Button>
                    )}
                    <p className="w-full text-sm text-slate-500 sm:ml-auto sm:w-auto">
                      Selecciona el texto que se debe llenar (en celular, mantenlo presionado) o toca un renglón vacío.
                    </p>
                  </Card>
                  <div className="rounded-xl bg-slate-200/70 p-3 sm:p-6">
                    <div className="mx-auto max-w-[820px] overflow-x-auto rounded-md bg-white px-5 py-6 shadow-sm sm:px-12 sm:py-10">
                      {model && <DocumentMap model={model} fields={tpl.fields} onSelect={onSelect} onEmpty={onEmpty} onChip={setChip} onInvalid={(m) => toast(m, 'info')} />}
                    </div>
                  </div>
                </>
              )}
            </>
          )}
          {tab === 'documento' && tpl.source === 'cero' && tpl.design && (
            <DesignBuilder
              design={tpl.design}
              fields={tpl.fields}
              onChange={(design) => update({ design })}
              onNewField={(f) => setTpl((t) => (t ? { ...t, fields: [...t.fields, f] } : t))}
            />
          )}

          {/* CAMPOS (celular) */}
          {tab === 'campos' && <Card className="p-4 lg:hidden">{fieldsPanel}</Card>}
          {tab === 'campos' && (
            <Card className="hidden p-6 text-sm text-slate-500 lg:block">Los campos están en el panel de la derecha.</Card>
          )}

          {/* VISTA PREVIA */}
          {tab === 'vista' && (
            <div>
              <Card className="mb-4 flex flex-wrap items-center justify-between gap-3 p-3">
                <Toggle checked={sample} onChange={setSample} label="Ver con datos de ejemplo" hint={sample ? 'Así quedará un documento lleno.' : 'Los campos se ven resaltados en azul.'} />
                <Button
                  size="sm"
                  icon={<Download size={15} />}
                  onClick={() => {
                    const buf = tpl.source === 'word' ? session.current!.toArrayBuffer() : buildDocx(tpl.design!)
                    downloadBlob(new Blob([buf], { type: DOCX_MIME }), `${safeFileName(tpl.name)} (plantilla).docx`)
                  }}
                >
                  Descargar plantilla
                </Button>
              </Card>
              <DocPreview data={previewData} tagLabels={sample ? undefined : (t) => tagLabel(t, tpl.fields)} />
              <p className="mt-2 text-xs text-slate-500">
                Vista aproximada: algunos logos o cuadros flotantes pueden no verse aquí, pero sí salen en el Word descargado.
              </p>
            </div>
          )}

          {/* AJUSTES */}
          {tab === 'ajustes' && (
            <div className="flex flex-col gap-4">
              <Card className="grid gap-4 p-5 sm:grid-cols-2">
                <FormField label="Nombre de la plantilla" className="sm:col-span-2">
                  <TextInput value={tpl.name} onChange={(e) => update({ name: e.target.value })} />
                </FormField>
                <FormField label="Categoría" hint="Sirve para organizar la biblioteca.">
                  <TextInput list="categorias" value={tpl.category} onChange={(e) => update({ category: e.target.value })} />
                  <datalist id="categorias">
                    {categories.map((c) => (
                      <option key={c} value={c} />
                    ))}
                  </datalist>
                </FormField>
                <FormField label="Descripción" hint="Para qué sirve, quién la usa.">
                  <TextInput value={tpl.description} onChange={(e) => update({ description: e.target.value })} />
                </FormField>
                <FormField
                  label="Nombre del archivo que se descarga"
                  hint="Puedes usar campos, por ejemplo: {{plantilla}} - {{nombres_y_apellidos}}"
                  className="sm:col-span-2"
                >
                  <TextInput value={tpl.fileNamePattern} onChange={(e) => update({ fileNamePattern: e.target.value })} className="font-mono text-sm" />
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {[{ key: 'plantilla', label: 'Nombre de la plantilla' }, ...tpl.fields.filter((f) => f.type !== 'parrafo')].slice(0, 12).map((f) => (
                      <button
                        key={f.key}
                        type="button"
                        className="rounded-full border border-slate-300 px-2.5 py-0.5 text-xs text-slate-600 hover:border-blue-400 hover:text-blue-700"
                        onClick={() => update({ fileNamePattern: `${tpl.fileNamePattern.trim()} - {{${f.key}}}`.replace(/^ - /, '') })}
                      >
                        + {f.label}
                      </button>
                    ))}
                  </div>
                </FormField>
              </Card>

              <Card className="p-5">
                <h3 className="text-sm font-semibold text-slate-900">PDF de referencia</h3>
                <p className="mb-3 mt-1 text-sm text-slate-500">Un PDF del formato original para tenerlo a la vista mientras configuras. No cambia el documento.</p>
                <div className="flex flex-wrap items-center gap-2">
                  {tpl.refPdf ? (
                    <>
                      <Badge tone="blue">
                        <FileText size={12} /> {tpl.refPdfName}
                      </Badge>
                      <Button size="sm" variant="ghost" onClick={() => setRefOpen(true)}>
                        Ver
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => update({ refPdf: undefined, refPdfName: undefined })}>
                        Quitar
                      </Button>
                    </>
                  ) : (
                    <FileButton
                      accept="application/pdf,.pdf"
                      onFile={(f) => {
                        if (!f) return
                        if (!/\.pdf$/i.test(f.name)) return toast('Elige un archivo PDF.', 'error')
                        update({ refPdf: f, refPdfName: f.name })
                        toast('PDF de referencia agregado.')
                      }}
                    >
                      <Upload size={15} /> Subir PDF
                    </FileButton>
                  )}
                </div>
              </Card>

              {tpl.source === 'word' && session.current && (
                <Card className="p-5">
                  <h3 className="text-sm font-semibold text-slate-900">Word base</h3>
                  <div className="mt-2 grid gap-1 text-sm text-slate-600">
                    <span>Archivo: {tpl.originalName}</span>
                    {(() => {
                      const p = session.current.pageInfo()
                      return p ? (
                        <span>
                          Hoja: {p.name} · Márgenes {p.margins.top} / {p.margins.right} / {p.margins.bottom} / {p.margins.left} cm
                        </span>
                      ) : null
                    })()}
                    <span className="text-xs text-slate-400">El diseño, logos, tablas y letras del Word se conservan tal cual. El tamaño de hoja se podrá cambiar en la fase 7.</span>
                  </div>
                </Card>
              )}

              <Card className="border-red-200 p-5">
                <h3 className="text-sm font-semibold text-red-700">Eliminar plantilla</h3>
                <p className="mb-3 mt-1 text-sm text-slate-500">Los documentos que ya generaste siguen en el historial.</p>
                <Button
                  variant="danger"
                  size="sm"
                  icon={<Trash2 size={15} />}
                  onClick={async () => {
                    const ok = await confirm({ title: 'Eliminar plantilla', text: `¿Eliminar «${tpl.name}»? No se puede deshacer.`, confirmLabel: 'Eliminar', danger: true })
                    if (!ok) return
                    window.clearTimeout(timer.current)
                    timer.current = undefined
                    await deleteTemplate(tpl.id)
                    await logActivity('plantilla', `Se eliminó la plantilla «${tpl.name}»`)
                    toast('Plantilla eliminada.')
                    nav('/disenador')
                  }}
                >
                  Eliminar
                </Button>
              </Card>
            </div>
          )}
        </div>

        {/* Panel de campos (computador) */}
        <aside className="hidden lg:block">
          <div className="sticky top-6">
            <Card className="max-h-[calc(100vh-3rem)] overflow-y-auto p-4">
              {fieldsPanel}
              {unplaced > 0 && (
                <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
                  {unplaced === 1 ? 'Hay 1 campo' : `Hay ${unplaced} campos`} sin ubicar en el documento. Igual aparecen en el formulario, pero no se escriben en el Word.
                </p>
              )}
            </Card>
          </div>
        </aside>
      </div>

      {/* Ventanas */}
      <FieldPicker
        open={!!pending}
        fields={tpl.fields}
        suggestedLabel={pending?.kind === 'swap' ? '' : (pending?.label ?? '')}
        selectedText={pending?.kind === 'sel' ? pending.sel.text : undefined}
        blank={pending?.kind === 'sel' && pending.blank}
        occurrences={pending?.kind === 'sel' ? pending.occ : 0}
        title={pending?.kind === 'swap' ? 'Cambiar por otro campo' : '¿Qué dato va aquí?'}
        onPick={onPick}
        onClose={() => setPending(null)}
      />
      {editing && (
        <FieldEditor
          field={editing}
          fields={tpl.fields}
          usedCount={counts.get(editing.key) ?? 0}
          onSave={saveField}
          onDelete={removeField}
          onClose={() => setEditing(null)}
          saved={tpl.presets?.[editing.key]}
          onClearSaved={(opt) => {
            setTpl((t) => {
              if (!t?.presets?.[editing.key]) return t
              const byOpt = { ...t.presets[editing.key] }
              delete byOpt[opt]
              return { ...t, presets: { ...t.presets, [editing.key]: byOpt } }
            })
            touch()
            toast(`Se borró lo guardado para «${opt}».`)
          }}
        />
      )}
      {suggestions && <SuggestionsModal open suggestions={suggestions} fields={tpl.fields} onApply={applySuggestions} onClose={() => setSuggestions(null)} />}
      {chip && (
        <ChipMenu
          chip={chip}
          label={tagLabel(chip.tag, tpl.fields)}
          known={tpl.fields.some((f) => f.key === chip.tag.split('__')[0])}
          onClose={() => setChip(null)}
          onConfig={() => {
            const f = tpl.fields.find((x) => x.key === chip.tag.split('__')[0])
            if (f) setEditing(f)
            setChip(null)
          }}
          onSwap={() => {
            setPending({ kind: 'swap', chip })
            setChip(null)
          }}
          onRemove={() => {
            mutate((s) => s.removeTagAt(chip.paraId, chip.start))
            setChip(null)
          }}
          onCreate={() => {
            const key = chip.tag.split('__')[0]
            const f = newField(key.replace(/_/g, ' '), tpl.fields.map((x) => x.key))
            f.key = key
            setTpl((t) => (t ? { ...t, fields: [...t.fields, f] } : t))
            touch()
            setEditing(f)
            setChip(null)
          }}
        />
      )}
      {refOpen && tpl.refPdf && <RefPdf blob={tpl.refPdf} name={tpl.refPdfName ?? 'Referencia'} onClose={() => setRefOpen(false)} />}
    </div>
  )
}

function ChipMenu({
  chip,
  label,
  known,
  onClose,
  onConfig,
  onSwap,
  onRemove,
  onCreate,
}: {
  chip: ChipClick
  label: string
  known: boolean
  onClose: () => void
  onConfig: () => void
  onSwap: () => void
  onRemove: () => void
  onCreate: () => void
}) {
  const top = Math.min(window.innerHeight - 200, chip.rect.bottom + 6)
  const left = Math.max(8, Math.min(window.innerWidth - 248, chip.rect.left))
  const item = 'block w-full rounded-lg px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-50'
  return (
    <div className="fixed inset-0 z-40" onMouseDown={onClose}>
      <div className="animate-pop fixed w-60 rounded-xl border border-slate-200 bg-white p-1 shadow-lg" style={{ top, left }} onMouseDown={(e) => e.stopPropagation()}>
        <div className="truncate px-3 py-1.5 text-xs font-semibold text-slate-400">{label}</div>
        {known ? (
          <button type="button" className={item} onClick={onConfig}>
            Configurar este campo
          </button>
        ) : (
          <button type="button" className={cx(item, 'text-blue-700')} onClick={onCreate}>
            Crear campo «{chip.tag}»
          </button>
        )}
        <button type="button" className={item} onClick={onSwap}>
          Cambiar por otro campo
        </button>
        <button type="button" className={cx(item, 'text-red-600 hover:bg-red-50')} onClick={onRemove}>
          Quitar de aquí (deja una línea)
        </button>
      </div>
    </div>
  )
}

function RefPdf({ blob, name, onClose }: { blob: Blob; name: string; onClose: () => void }) {
  const url = useMemo(() => URL.createObjectURL(blob), [blob])
  useEffect(() => () => URL.revokeObjectURL(url), [url])
  return (
    <Modal open onClose={onClose} title={name} size="xl" footer={<a href={url} target="_blank" rel="noreferrer" className="text-sm font-medium text-blue-700 hover:underline">Abrir en otra pestaña</a>}>
      <iframe src={url} title={name} className="h-[70vh] w-full rounded-lg border border-slate-200" />
    </Modal>
  )
}

