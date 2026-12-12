// Formulario que se arma solo con los campos de la plantilla.
import { Lock } from 'lucide-react'
import { Fragment, type ReactNode } from 'react'
import type { Field, FieldValue } from '../lib/types'
import { cx } from '../lib/util'
import { renderValue } from '../lib/values'
import { SignatureInput } from './SignatureInput'
import { FormField, Select, TextArea, TextInput } from './ui'

export function DynamicForm({
  fields,
  values,
  errors,
  onChange,
  notes = {},
  badges = {},
}: {
  fields: Field[]
  values: Record<string, FieldValue>
  errors: Record<string, string>
  onChange: (key: string, v: FieldValue) => void
  /** Mensaje que se muestra debajo de un campo, a lo ancho */
  notes?: Record<string, ReactNode>
  /** Etiqueta pequeña junto al nombre del campo */
  badges?: Record<string, string>
}) {
  const groups: { name: string; fields: Field[] }[] = []
  for (const f of fields) {
    const name = f.section?.trim() || ''
    let g = groups.find((x) => x.name === name)
    if (!g) {
      g = { name, fields: [] }
      groups.push(g)
    }
    g.fields.push(f)
  }

  return (
    <div className="flex flex-col gap-6">
      {groups.map((g) => (
        <fieldset key={g.name || '_'} className="min-w-0">
          {g.name && <legend className="mb-3 w-full border-b border-slate-200 pb-2 text-sm font-semibold uppercase tracking-wide text-slate-500">{g.name}</legend>}
          <div className="grid gap-4 sm:grid-cols-2">
            {g.fields.map((f) => (
              <Fragment key={f.id}>
                <Input f={f} value={values[f.key]} error={errors[f.key]} badge={badges[f.key]} onChange={(v) => onChange(f.key, v)} />
                {notes[f.key] && <div className="sm:col-span-2">{notes[f.key]}</div>}
              </Fragment>
            ))}
          </div>
        </fieldset>
      ))}
    </div>
  )
}

function Input({ f, value, error, badge, onChange }: { f: Field; value: FieldValue | undefined; error?: string; badge?: string; onChange: (v: FieldValue) => void }) {
  const id = `f-${f.id}`
  const wide = f.type === 'parrafo' || f.type === 'multiple' || f.type === 'imagen' || (f.type === 'texto' && /direcci|nombre|correo/i.test(f.label))
  const label = badge ? (
    <>
      {f.label}
      <span className="ml-2 rounded-full bg-blue-50 px-1.5 py-0.5 align-middle text-[11px] font-medium text-blue-700">{badge}</span>
    </>
  ) : (
    f.label
  )
  const s = typeof value === 'string' ? value : ''

  if (f.locked && f.type === 'imagen') {
    return (
      <FormField label={f.label} hint="Esta firma la fija la plantilla." className="sm:col-span-2">
        <SignatureInput value={s} onChange={() => {}} />
      </FormField>
    )
  }

  if (f.locked) {
    return (
      <FormField label={f.label} htmlFor={id} hint="Este dato lo fija la plantilla." className={cx(wide && 'sm:col-span-2')}>
        <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[15px] text-slate-600">
          <Lock size={14} className="shrink-0 text-slate-400" />
          {renderValue(f, value) || <span className="text-slate-400">(vacío)</span>}
        </div>
      </FormField>
    )
  }

  let control
  switch (f.type) {
    case 'parrafo':
      control = <TextArea id={id} value={s} invalid={!!error} rows={4} placeholder={f.placeholder} maxLength={f.maxLength} onChange={(e) => onChange(e.target.value)} />
      break
    case 'numero':
      control = <TextInput id={id} value={s} invalid={!!error} inputMode="decimal" placeholder={f.placeholder ?? (f.numberFormat === 'moneda' ? 'Ej. 1250000' : '')} onChange={(e) => onChange(e.target.value)} />
      break
    case 'fecha':
      control = <TextInput id={id} type="date" value={s} invalid={!!error} onChange={(e) => onChange(e.target.value)} />
      break
    case 'lista':
      control = (
        <Select id={id} value={s} invalid={!!error} onChange={(e) => onChange(e.target.value)}>
          <option value="">Elige una opción</option>
          {(f.options ?? []).map((o) => (
            <option key={o}>{o}</option>
          ))}
        </Select>
      )
      break
    case 'imagen':
      control = <SignatureInput value={s} invalid={!!error} onChange={(v) => onChange(v)} />
      break
    case 'casilla':
      return (
        <div className={cx('flex items-start gap-3 rounded-lg border border-slate-200 bg-white px-3 py-2.5', wide && 'sm:col-span-2')}>
          <input id={id} type="checkbox" className="mt-1 h-4 w-4 accent-blue-600" checked={value === true} onChange={(e) => onChange(e.target.checked)} />
          <label htmlFor={id} className="text-sm">
            <span className="font-medium text-slate-800">{f.label}</span>
            {f.help && <span className="block text-xs text-slate-500">{f.help}</span>}
          </label>
        </div>
      )
    case 'multiple': {
      const sel = Array.isArray(value) ? value : []
      control = (
        <div className={cx('flex flex-wrap gap-2 rounded-lg border bg-white p-2', error ? 'border-red-400' : 'border-slate-300')}>
          {(f.options ?? []).map((o) => {
            const on = sel.includes(o)
            return (
              <button
                key={o}
                type="button"
                aria-pressed={on}
                onClick={() => onChange(on ? sel.filter((x) => x !== o) : [...sel, o])}
                className={cx('rounded-full border px-3 py-1 text-sm', on ? 'border-blue-600 bg-blue-600 text-white' : 'border-slate-300 bg-white text-slate-700 hover:border-blue-400')}
              >
                {o}
              </button>
            )
          })}
        </div>
      )
      break
    }
    default:
      control = (
        <TextInput
          id={id}
          value={s}
          invalid={!!error}
          placeholder={f.placeholder}
          maxLength={f.maxLength}
          inputMode={f.onlyDigits ? 'numeric' : undefined}
          onChange={(e) => onChange(e.target.value)}
        />
      )
  }

  return (
    <FormField label={label} htmlFor={id} required={f.required} error={error} hint={f.help} className={cx(wide && 'sm:col-span-2')}>
      {control}
    </FormField>
  )
}
