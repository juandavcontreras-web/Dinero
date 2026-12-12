// Panel de campos, editor de un campo y selector de campo al marcar el documento.
import { ArrowDown, ArrowUp, ChevronDown, Lock, Plus, Search, Sparkles, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import type { Field, FieldType } from '../lib/types'
import { cx, slugKey, uniqueKey } from '../lib/util'
import { COMMON_FIELDS, TYPE_LABEL, guessType, tagFor, variantsFor } from '../lib/values'
import { newField } from '../lib/templates'
import { SignatureInput } from './SignatureInput'
import { Badge, Button, FormField, Modal, Select, TextArea, TextInput, Toggle } from './ui'

// ---------------- Lista de campos ----------------
export function FieldsPanel({
  fields,
  counts,
  onEdit,
  onAdd,
  onMove,
  showUsage = true,
}: {
  fields: Field[]
  counts?: Map<string, number>
  onEdit: (f: Field) => void
  onAdd: (f: Field) => void
  onMove: (index: number, dir: -1 | 1) => void
  showUsage?: boolean
}) {
  const [menu, setMenu] = useState(false)
  const taken = fields.map((f) => f.key)
  const available = COMMON_FIELDS.filter((c) => !fields.some((f) => f.label.toLowerCase() === c.label.toLowerCase()))
  return (
    <div>
      <div className="mb-3 flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-slate-900">
          Campos <span className="font-normal text-slate-400">({fields.length})</span>
        </h3>
        <div className="relative flex gap-1">
          <Button size="sm" variant="ghost" icon={<Sparkles size={15} />} onClick={() => setMenu((m) => !m)}>
            Comunes <ChevronDown size={14} />
          </Button>
          <Button size="sm" variant="subtle" icon={<Plus size={15} />} onClick={() => onAdd(newField('Campo nuevo', taken, { type: 'texto' }))}>
            Nuevo
          </Button>
          {menu && (
            <div className="animate-pop absolute right-0 top-9 z-20 w-60 rounded-xl border border-slate-200 bg-white p-1 shadow-lg" onMouseLeave={() => setMenu(false)}>
              {available.length === 0 && <div className="px-3 py-2 text-sm text-slate-500">Ya agregaste todos.</div>}
              {available.map((c) => (
                <button
                  key={c.label}
                  type="button"
                  className="block w-full rounded-lg px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-50"
                  onClick={() => {
                    onAdd({ ...newField(c.label, taken), ...c })
                    setMenu(false)
                  }}
                >
                  {c.label}
                  <span className="ml-2 text-xs text-slate-400">{TYPE_LABEL[c.type]}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
      {fields.length === 0 ? (
        <p className="rounded-lg border border-dashed border-slate-300 px-4 py-6 text-center text-sm text-slate-500">
          Todavía no hay campos. Selecciona un texto del documento o usa «Detectar espacios».
        </p>
      ) : (
        <ul className="flex flex-col gap-1.5">
          {fields.map((f, i) => {
            const used = counts?.get(f.key) ?? 0
            return (
              <li key={f.id} className="group flex items-center gap-1 rounded-lg border border-slate-200 bg-white pr-1 hover:border-blue-300">
                <button type="button" onClick={() => onEdit(f)} className="min-w-0 flex-1 px-3 py-2 text-left">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate text-sm font-medium text-slate-800">{f.label}</span>
                    {f.required && !f.locked && <span className="text-red-500" title="Obligatorio">*</span>}
                    {f.locked && <Lock size={12} className="text-slate-400" />}
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                    <span>{TYPE_LABEL[f.type]}</span>
                    {f.section && <span>· {f.section}</span>}
                    {showUsage &&
                      (f.remember?.length || f.writeTo ? (
                        <Badge tone="green" className="!py-0">
                          llena {f.remember?.length ?? 1} {(f.remember?.length ?? 1) === 1 ? 'dato' : 'datos'}
                        </Badge>
                      ) : used ? (
                        <Badge tone="blue" className="!py-0">
                          {used === 1 ? 'en 1 sitio' : `en ${used} sitios`}
                        </Badge>
                      ) : (
                        <Badge tone="amber" className="!py-0">
                          sin ubicar
                        </Badge>
                      ))}
                  </div>
                </button>
                <div className="flex flex-col opacity-60 group-hover:opacity-100">
                  <button type="button" className="rounded p-0.5 hover:bg-slate-100 disabled:opacity-30" disabled={i === 0} onClick={() => onMove(i, -1)} aria-label="Subir">
                    <ArrowUp size={14} />
                  </button>
                  <button type="button" className="rounded p-0.5 hover:bg-slate-100 disabled:opacity-30" disabled={i === fields.length - 1} onClick={() => onMove(i, 1)} aria-label="Bajar">
                    <ArrowDown size={14} />
                  </button>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

// ---------------- Editor de un campo ----------------
export function FieldEditor({
  field,
  fields,
  usedCount,
  onSave,
  onDelete,
  onClose,
  saved,
  onClearSaved,
}: {
  field: Field | null
  fields: Field[]
  usedCount: number
  onSave: (f: Field, oldKey: string) => void
  onDelete: (f: Field) => void
  onClose: () => void
  /** Datos ya guardados por opción para este campo */
  saved?: Record<string, Record<string, unknown>>
  onClearSaved?: (option: string) => void
}) {
  const [f, setF] = useState<Field | null>(field)
  const [keyTouched, setKeyTouched] = useState(false)
  const [optText, setOptText] = useState('')
  const [advanced, setAdvanced] = useState(false)

  useEffect(() => {
    setF(field)
    setKeyTouched(false)
    setOptText((field?.options ?? []).join('\n'))
    setAdvanced(false)
  }, [field])

  if (!f || !field) return null
  const set = (patch: Partial<Field>) => setF((x) => (x ? { ...x, ...patch } : x))
  const otherKeys = fields.filter((x) => x.id !== f.id).map((x) => x.key)
  const keyClash = otherKeys.includes(f.key)
  const sections = Array.from(new Set(fields.map((x) => x.section).filter(Boolean))) as string[]

  const changeType = (type: FieldType) => {
    const patch: Partial<Field> = { type, defaultValue: '' }
    if ((type === 'lista' || type === 'multiple') && !optText.trim()) setOptText('Opción 1\nOpción 2')
    if (type === 'fecha') patch.dateFormat = f.dateFormat ?? 'dd/mm/aaaa'
    if (type === 'numero') patch.numberFormat = f.numberFormat ?? 'simple'
    set(patch)
  }

  const save = () => {
    const options = optText.split('\n').map((s) => s.trim()).filter(Boolean)
    const key = keyClash ? uniqueKey(f.key, otherKeys) : f.key || slugKey(f.label)
    onSave({ ...f, key, label: f.label.trim() || 'Campo', options: f.type === 'lista' || f.type === 'multiple' ? options : undefined }, field.key)
  }

  const options = optText.split('\n').map((s) => s.trim()).filter(Boolean)

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title="Configurar campo"
      footer={
        <>
          <Button variant="ghost" className="mr-auto text-red-600 hover:bg-red-50 hover:text-red-700" icon={<Trash2 size={16} />} onClick={() => onDelete(field)}>
            Eliminar campo
          </Button>
          <Button onClick={onClose}>Cancelar</Button>
          <Button variant="primary" onClick={save}>
            Guardar campo
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Nombre del campo" hint="Así lo verá quien llene el formulario." className="sm:col-span-2">
          <TextInput
            value={f.label}
            autoFocus
            onChange={(e) => {
              const label = e.target.value
              set(keyTouched || usedCount > 0 ? { label } : { label, key: uniqueKey(slugKey(label), otherKeys), ...(f.type === 'texto' ? guessType(label) : {}) })
            }}
          />
        </FormField>
        <FormField label="Tipo de dato">
          <Select value={f.type} onChange={(e) => changeType(e.target.value as FieldType)}>
            {Object.entries(TYPE_LABEL).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </Select>
        </FormField>
        <FormField label="Sección del formulario" hint="Opcional. Agrupa campos (ej. «Datos del paciente»).">
          <TextInput list="secciones" value={f.section ?? ''} onChange={(e) => set({ section: e.target.value })} placeholder="Sin sección" />
          <datalist id="secciones">
            {sections.map((s) => (
              <option key={s} value={s} />
            ))}
          </datalist>
        </FormField>

        {(f.type === 'lista' || f.type === 'multiple') && (
          <FormField label="Opciones" hint="Escribe una opción por renglón." className="sm:col-span-2">
            <TextArea value={optText} onChange={(e) => setOptText(e.target.value)} rows={4} />
          </FormField>
        )}

        {(f.type === 'lista' || f.type === 'multiple') && (
          <>
            <FormField label="Marca de la opción elegida" hint="Para formatos con una casilla por opción. Ej. ☑ o X">
              <TextInput value={f.checkedText ?? '☑'} onChange={(e) => set({ checkedText: e.target.value })} />
            </FormField>
            <FormField label="Marca de las demás opciones" hint="Ej. ☐ o vacío.">
              <TextInput value={f.uncheckedText ?? '☐'} onChange={(e) => set({ uncheckedText: e.target.value })} />
            </FormField>
          </>
        )}

        {(f.type === 'lista' || f.type === 'multiple') && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 sm:col-span-2">
            <div className="text-sm font-semibold text-slate-900">Llenar otros datos según la opción elegida</div>
            <p className="mb-3 mt-0.5 text-xs text-slate-600">
              Marca los campos que dependen de esta opción. Al generar, se guarda lo que se escribió en ellos para esa opción; la próxima vez que la elijan,
              se llenan solos con lo último guardado.
            </p>
            <div className="grid gap-1.5 sm:grid-cols-2">
              {fields
                .filter((x) => x.id !== f.id && x.type !== 'casilla')
                .map((x) => {
                  const on = (f.remember ?? []).includes(x.key)
                  return (
                    <label key={x.id} className="flex items-center gap-2 text-sm text-slate-700">
                      <input
                        type="checkbox"
                        checked={on}
                        onChange={(e) => set({ remember: e.target.checked ? [...(f.remember ?? []), x.key] : (f.remember ?? []).filter((k) => k !== x.key) })}
                      />
                      {x.label}
                    </label>
                  )
                })}
            </div>
            <FormField label="Si todavía no hay nada guardado, escribir la opción elegida en" className="mt-3">
              <Select value={f.writeTo ?? ''} onChange={(e) => set({ writeTo: e.target.value || undefined })}>
                <option value="">No escribirla en ningún campo</option>
                {fields
                  .filter((x) => x.id !== f.id && (x.type === 'texto' || x.type === 'parrafo'))
                  .map((x) => (
                    <option key={x.id} value={x.key}>
                      {x.label}
                    </option>
                  ))}
              </Select>
            </FormField>
            {saved && Object.keys(saved).length > 0 && (
              <div className="mt-3">
                <div className="mb-1.5 text-xs font-medium text-slate-600">Ya hay datos guardados para:</div>
                <div className="flex flex-wrap gap-1.5">
                  {Object.keys(saved).map((k) => (
                    <span key={k} className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-0.5 text-xs text-slate-700 ring-1 ring-slate-200">
                      {k}
                      {onClearSaved && (
                        <button type="button" className="text-slate-400 hover:text-red-600" aria-label={`Borrar lo guardado para ${k}`} title="Borrar lo guardado" onClick={() => onClearSaved(k)}>
                          ×
                        </button>
                      )}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {f.type === 'imagen' && (
          <>
            <FormField label="Ancho en el documento (cm)" hint="La firma no pasa del alto máximo.">
              <TextInput type="number" step="0.5" min={1} max={18} value={f.imageWidthCm ?? 4.5} onChange={(e) => set({ imageWidthCm: Number(e.target.value) || 4.5 })} />
            </FormField>
            <FormField label="Alto máximo (cm)">
              <TextInput type="number" step="0.5" min={0.5} max={20} value={f.imageMaxHeightCm ?? 2.2} onChange={(e) => set({ imageMaxHeightCm: Number(e.target.value) || 2.2 })} />
            </FormField>
          </>
        )}

        {f.type === 'fecha' && (
          <FormField label="Cómo se escribe la fecha">
            <Select value={f.dateFormat ?? 'dd/mm/aaaa'} onChange={(e) => set({ dateFormat: e.target.value as Field['dateFormat'] })}>
              <option value="dd/mm/aaaa">12/12/2026</option>
              <option value="dd-mm-aaaa">12-12-2026</option>
              <option value="largo">12 de diciembre de 2026</option>
              <option value="aaaa-mm-dd">2026-12-12</option>
            </Select>
          </FormField>
        )}

        {f.type === 'numero' && (
          <>
            <FormField label="Cómo se escribe el número">
              <Select value={f.numberFormat ?? 'simple'} onChange={(e) => set({ numberFormat: e.target.value as Field['numberFormat'] })}>
                <option value="simple">Tal cual (1250000)</option>
                <option value="miles">Con puntos de mil (1.250.000)</option>
                <option value="moneda">Pesos ($ 1.250.000)</option>
              </Select>
            </FormField>
            <div className="grid grid-cols-2 gap-3">
              <FormField label="Mínimo">
                <TextInput type="number" value={f.min ?? ''} onChange={(e) => set({ min: e.target.value === '' ? undefined : Number(e.target.value) })} />
              </FormField>
              <FormField label="Máximo">
                <TextInput type="number" value={f.max ?? ''} onChange={(e) => set({ max: e.target.value === '' ? undefined : Number(e.target.value) })} />
              </FormField>
            </div>
          </>
        )}

        {f.type === 'casilla' && (
          <>
            <FormField label="Texto si se marca" hint="Lo que aparece en el Word. Por defecto: X">
              <TextInput value={f.checkedText ?? 'X'} onChange={(e) => set({ checkedText: e.target.value })} />
            </FormField>
            <FormField label="Texto si no se marca" hint="Puede quedar vacío.">
              <TextInput value={f.uncheckedText ?? ''} onChange={(e) => set({ uncheckedText: e.target.value })} />
            </FormField>
          </>
        )}

        <FormField
          label={f.type === 'imagen' ? 'Firma o imagen fija (opcional)' : 'Valor predeterminado'}
          hint={
            f.type === 'fecha'
              ? 'Puede ser la fecha del día.'
              : f.type === 'imagen'
                ? 'Si la pones aquí, sale en todos los documentos. Usa solo la firma de quien autorizó su uso.'
                : 'Aparece ya escrito en el formulario.'
          }
          className="sm:col-span-2"
        >
          <DefaultInput field={{ ...f, options }} onChange={(v) => set({ defaultValue: v })} />
        </FormField>

        <div className="flex flex-col gap-3 sm:col-span-2">
          <Toggle checked={f.required} onChange={(v) => set({ required: v })} label="Obligatorio" hint="No deja generar el documento si está vacío." />
          <Toggle
            checked={!!f.locked}
            onChange={(v) => set({ locked: v })}
            label="Bloqueado"
            hint="Quien llena el formulario no lo puede cambiar: siempre usa el valor predeterminado."
          />
          <Toggle
            checked={!!f.keepLast}
            onChange={(v) => set({ keepLast: v })}
            label="Recordar lo último"
            hint="El formulario empieza con lo último que se usó. Útil para el nombre o la firma del doctor."
          />
        </div>

        <button type="button" className="flex items-center gap-1 text-left text-sm font-medium text-blue-700 sm:col-span-2" onClick={() => setAdvanced((a) => !a)}>
          <ChevronDown size={16} className={cx('transition-transform', advanced && 'rotate-180')} /> Más opciones
        </button>
        {advanced && (
          <>
            {(f.type === 'texto' || f.type === 'parrafo' || f.type === 'lista') && (
              <FormField label="Letras">
                <Select value={f.transform ?? 'ninguno'} onChange={(e) => set({ transform: e.target.value as Field['transform'] })}>
                  <option value="ninguno">Como se escriba</option>
                  <option value="mayusculas">TODO EN MAYÚSCULAS</option>
                  <option value="titulo">Primera Letra En Mayúscula</option>
                </Select>
              </FormField>
            )}
            {(f.type === 'texto' || f.type === 'parrafo') && (
              <FormField label="Máximo de caracteres" hint="Vacío = sin límite.">
                <TextInput type="number" min={1} value={f.maxLength ?? ''} onChange={(e) => set({ maxLength: e.target.value ? Number(e.target.value) : undefined })} />
              </FormField>
            )}
            {f.type === 'texto' && (
              <div className="sm:col-span-2">
                <Toggle checked={!!f.onlyDigits} onChange={(v) => set({ onlyDigits: v })} label="Solo números" hint="Útil para cédulas y teléfonos." />
              </div>
            )}
            <FormField label="Texto de ayuda" hint="Se muestra debajo del campo en el formulario." className="sm:col-span-2">
              <TextInput value={f.help ?? ''} onChange={(e) => set({ help: e.target.value })} />
            </FormField>
            <FormField
              label="Nombre interno"
              hint={usedCount ? 'Si lo cambias, se actualiza en todo el documento.' : 'Es el que va dentro del Word: {{nombre}}'}
              error={keyClash ? 'Ya hay otro campo con ese nombre interno.' : undefined}
              className="sm:col-span-2"
            >
              <TextInput
                value={f.key}
                onChange={(e) => {
                  setKeyTouched(true)
                  set({ key: e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '_').replace(/__+/g, '_') })
                }}
                className="font-mono text-sm"
              />
            </FormField>
          </>
        )}
      </div>
    </Modal>
  )
}

function DefaultInput({ field: f, onChange }: { field: Field; onChange: (v: string) => void }) {
  const v = f.defaultValue ?? ''
  switch (f.type) {
    case 'imagen':
      return <SignatureInput value={v} onChange={onChange} />
    case 'fecha':
      return (
        <div className="flex flex-wrap items-center gap-3">
          <Select value={v === 'hoy' ? 'hoy' : v ? 'fija' : ''} onChange={(e) => onChange(e.target.value === 'hoy' ? 'hoy' : e.target.value === 'fija' ? new Date().toISOString().slice(0, 10) : '')} className="max-w-56">
            <option value="">Sin fecha</option>
            <option value="hoy">La fecha del día</option>
            <option value="fija">Una fecha fija</option>
          </Select>
          {v && v !== 'hoy' && <TextInput type="date" value={v} onChange={(e) => onChange(e.target.value)} className="max-w-48" />}
        </div>
      )
    case 'casilla':
      return <Toggle checked={v === 'si'} onChange={(c) => onChange(c ? 'si' : '')} label="Marcada al empezar" />
    case 'lista':
      return (
        <Select value={v} onChange={(e) => onChange(e.target.value)}>
          <option value="">Sin valor</option>
          {(f.options ?? []).map((o) => (
            <option key={o}>{o}</option>
          ))}
        </Select>
      )
    case 'multiple': {
      const sel = v.split('\n').filter(Boolean)
      return (
        <div className="flex flex-wrap gap-2">
          {(f.options ?? []).map((o) => (
            <label key={o} className="flex items-center gap-1.5 text-sm">
              <input type="checkbox" checked={sel.includes(o)} onChange={(e) => onChange((e.target.checked ? [...sel, o] : sel.filter((x) => x !== o)).join('\n'))} />
              {o}
            </label>
          ))}
        </div>
      )
    }
    case 'parrafo':
      return <TextArea value={v} onChange={(e) => onChange(e.target.value)} rows={3} />
    default:
      return <TextInput value={v} onChange={(e) => onChange(e.target.value)} inputMode={f.type === 'numero' ? 'decimal' : undefined} />
  }
}

// ---------------- Elegir qué campo va en un sitio ----------------
export interface PickResult {
  field: Field
  isNew: boolean
  variant: string
  underline: boolean
  replaceAll: boolean
}

export function FieldPicker({
  open,
  fields,
  suggestedLabel,
  selectedText,
  blank,
  occurrences,
  onPick,
  onClose,
  title = '¿Qué dato va aquí?',
}: {
  open: boolean
  fields: Field[]
  suggestedLabel: string
  selectedText?: string
  blank?: boolean
  occurrences?: number
  onPick: (r: PickResult) => void
  onClose: () => void
  title?: string
}) {
  const [mode, setMode] = useState<'nuevo' | 'existente'>('nuevo')
  const [label, setLabel] = useState('')
  const [type, setType] = useState<FieldType>('texto')
  const [pick, setPick] = useState<string>('')
  const [variant, setVariant] = useState('')
  const [underline, setUnderline] = useState(true)
  const [replaceAll, setReplaceAll] = useState(false)
  const [q, setQ] = useState('')

  useEffect(() => {
    if (!open) return
    const l = suggestedLabel.trim()
    const match = fields.find((f) => l && f.label.toLowerCase() === l.toLowerCase())
    setMode(match ? 'existente' : 'nuevo')
    setPick(match?.id ?? fields[0]?.id ?? '')
    setLabel(l)
    setType((guessType(l).type as FieldType) ?? 'texto')
    setVariant('')
    setUnderline(true)
    setReplaceAll(false)
    setQ('')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, suggestedLabel])

  const filtered = useMemo(() => fields.filter((f) => f.label.toLowerCase().includes(q.toLowerCase())), [fields, q])
  const chosen = mode === 'existente' ? filtered.find((f) => f.id === pick) : undefined
  const variants = variantsFor(chosen ?? { type, options: undefined })

  const submit = () => {
    if (mode === 'existente') {
      if (!chosen) return
      onPick({ field: chosen, isNew: false, variant, underline: !!blank && underline, replaceAll })
    } else {
      const f = newField(label || 'Campo', fields.map((x) => x.key), { ...guessType(label), type })
      if (type === 'fecha') f.dateFormat = f.dateFormat ?? 'dd/mm/aaaa'
      if ((type === 'lista' || type === 'multiple') && !f.options?.length) f.options = ['Opción 1', 'Opción 2']
      onPick({ field: f, isNew: true, variant, underline: !!blank && underline, replaceAll })
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      footer={
        <>
          <Button onClick={onClose}>Cancelar</Button>
          <Button variant="primary" onClick={submit} disabled={mode === 'existente' ? !chosen : !label.trim()}>
            Poner campo
          </Button>
        </>
      }
    >
      {selectedText && !blank && (
        <div className="mb-4 rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600">
          Texto seleccionado: <span className="font-medium text-slate-900">«{selectedText.length > 80 ? selectedText.slice(0, 80) + '…' : selectedText}»</span>
        </div>
      )}
      <div className="mb-4 grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1">
        {(['nuevo', 'existente'] as const).map((m) => (
          <button
            key={m}
            type="button"
            disabled={m === 'existente' && !fields.length}
            onClick={() => setMode(m)}
            className={cx('rounded-md py-1.5 text-sm font-medium disabled:opacity-40', mode === m ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600')}
          >
            {m === 'nuevo' ? 'Campo nuevo' : `Campo que ya existe (${fields.length})`}
          </button>
        ))}
      </div>

      {mode === 'nuevo' ? (
        <div className="grid gap-4 sm:grid-cols-[1fr_200px]">
          <FormField label="Nombre del campo">
            <TextInput
              value={label}
              autoFocus
              placeholder="Ej. Nombres y apellidos"
              onChange={(e) => {
                setLabel(e.target.value)
                setType((guessType(e.target.value).type as FieldType) ?? 'texto')
              }}
              onKeyDown={(e) => e.key === 'Enter' && label.trim() && submit()}
            />
          </FormField>
          <FormField label="Tipo">
            <Select value={type} onChange={(e) => setType(e.target.value as FieldType)}>
              {Object.entries(TYPE_LABEL).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </Select>
          </FormField>
        </div>
      ) : (
        <div>
          {fields.length > 6 && (
            <div className="relative mb-2">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <TextInput value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar campo" className="pl-9" />
            </div>
          )}
          <div className="flex max-h-60 flex-col gap-1 overflow-y-auto">
            {filtered.map((f) => (
              <label key={f.id} className={cx('flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2', pick === f.id ? 'border-blue-500 bg-blue-50' : 'border-slate-200 hover:bg-slate-50')}>
                <input type="radio" name="campo" checked={pick === f.id} onChange={() => setPick(f.id)} />
                <span className="flex-1 text-sm font-medium text-slate-800">{f.label}</span>
                <span className="text-xs text-slate-500">{TYPE_LABEL[f.type]}</span>
              </label>
            ))}
          </div>
        </div>
      )}

      {variants.length > 1 && (
        <FormField label="Cómo se escribe en este sitio" className="mt-4">
          <Select value={variant} onChange={(e) => setVariant(e.target.value)}>
            {variants.map((v) => (
              <option key={v.id} value={v.id}>
                {v.label}
              </option>
            ))}
          </Select>
        </FormField>
      )}

      <div className="mt-4 flex flex-col gap-3">
        {blank && <Toggle checked={underline} onChange={setUnderline} label="Dejar la línea debajo del dato" hint="El dato queda escrito sobre la raya, como a mano." />}
        {!!occurrences && occurrences > 1 && !blank && (
          <Toggle checked={replaceAll} onChange={setReplaceAll} label={`Cambiar también las otras ${occurrences - 1} veces que aparece`} hint="Útil si el Word era un ejemplo ya lleno." />
        )}
      </div>
      <p className="mt-4 text-xs text-slate-400">
        Dentro del Word quedará como <code className="rounded bg-slate-100 px-1">{`{{${tagFor(chosen?.key ?? slugKey(label || 'campo'), variant)}}}`}</code>
      </p>
    </Modal>
  )
}
