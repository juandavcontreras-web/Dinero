// Lista de espacios encontrados automáticamente, para convertirlos en campos de una vez.
import { useEffect, useState } from 'react'
import type { Suggestion } from '../lib/docx/detect'
import type { Field } from '../lib/types'
import { slugKey } from '../lib/util'
import { Badge, Button, Modal, TextInput } from './ui'

export interface AcceptedSuggestion extends Suggestion {
  finalLabel: string
}

export function SuggestionsModal({
  open,
  suggestions,
  fields,
  onApply,
  onClose,
}: {
  open: boolean
  suggestions: Suggestion[]
  fields: Field[]
  onApply: (list: AcceptedSuggestion[]) => void
  onClose: () => void
}) {
  const [checked, setChecked] = useState<Record<string, boolean>>({})
  const [labels, setLabels] = useState<Record<string, string>>({})

  useEffect(() => {
    if (!open) return
    const c: Record<string, boolean> = {}
    const l: Record<string, string> = {}
    suggestions.forEach((s, i) => {
      // Las firmas normalmente se hacen a mano: se dejan sin marcar
      c[s.id] = !/firma/i.test(s.label)
      l[s.id] = s.label || `Campo ${i + 1}`
    })
    setChecked(c)
    setLabels(l)
  }, [open, suggestions])

  const chosen = suggestions.filter((s) => checked[s.id])
  const all = chosen.length === suggestions.length

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={`Encontré ${suggestions.length} ${suggestions.length === 1 ? 'espacio' : 'espacios'} para llenar`}
      footer={
        <>
          <Button onClick={onClose}>Ahora no</Button>
          <Button variant="primary" disabled={!chosen.length} onClick={() => onApply(chosen.map((s) => ({ ...s, finalLabel: (labels[s.id] || s.label).trim() || 'Campo' })))}>
            Convertir {chosen.length} en campos
          </Button>
        </>
      }
    >
      <p className="mb-3 text-sm text-slate-600">
        Revisa el nombre de cada uno. Si dos espacios tienen el mismo nombre, se llenan con el mismo dato. Las líneas de firma quedan sin marcar porque se firman a mano.
      </p>
      <label className="mb-2 flex items-center gap-2 text-sm font-medium text-slate-700">
        <input
          type="checkbox"
          checked={all}
          onChange={(e) => setChecked(Object.fromEntries(suggestions.map((s) => [s.id, e.target.checked])))}
        />
        Marcar todos
      </label>
      <ul className="flex flex-col gap-2">
        {suggestions.map((s) => {
          const key = slugKey(labels[s.id] || '')
          const existing = fields.find((f) => f.key === key || f.label.toLowerCase() === (labels[s.id] || '').toLowerCase())
          return (
            <li key={s.id} className="flex items-start gap-3 rounded-lg border border-slate-200 p-3">
              <input type="checkbox" className="mt-2.5" checked={!!checked[s.id]} onChange={(e) => setChecked((c) => ({ ...c, [s.id]: e.target.checked }))} />
              <div className="min-w-0 flex-1">
                <div className="mb-1.5 truncate text-xs text-slate-500">
                  {s.kind === 'celda' ? (
                    <>
                      Celda vacía al lado de <b className="text-slate-700">«{s.before}»</b>
                    </>
                  ) : (
                    <>
                      …{s.before}
                      <mark className="rounded bg-amber-100 px-0.5 text-amber-900">{s.match}</mark>
                      {s.after}…
                    </>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <TextInput value={labels[s.id] ?? ''} onChange={(e) => setLabels((l) => ({ ...l, [s.id]: e.target.value }))} className="!py-1.5" />
                  {existing ? <Badge tone="blue">usa «{existing.label}»</Badge> : null}
                </div>
              </div>
            </li>
          )
        })}
      </ul>
    </Modal>
  )
}
