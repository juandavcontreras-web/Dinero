// Editor visual para crear una plantilla desde cero (sin Word de base).
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowUp,
  Braces,
  Heading,
  Image as ImageIcon,
  Minus,
  PenLine,
  Pilcrow,
  Plus,
  Scissors,
  Table,
  Trash2,
  Upload,
} from 'lucide-react'
import { useRef, useState, type ReactNode } from 'react'
import { PAPER, loadImage } from '../lib/docx/builder'
import type { Align, DBlock, Design, Field, ImageData, PaperSize } from '../lib/types'
import { cx, uid } from '../lib/util'
import { tagFor } from '../lib/values'
import { FieldPicker, type PickResult } from './fields'
import { useFeedback } from './feedback'
import { Button, Card, FormField, Select, TextArea, TextInput, Toggle } from './ui'

type Focus = { el: HTMLInputElement | HTMLTextAreaElement; apply: (v: string) => void }

const FONTS = ['Arial', 'Calibri', 'Times New Roman', 'Verdana', 'Tahoma', 'Georgia', 'Cambria', 'Century Gothic']

const BLOCK_LABEL: Record<DBlock['type'], string> = {
  titulo: 'Título',
  parrafo: 'Párrafo',
  tabla: 'Tabla',
  imagen: 'Imagen o logo',
  firmas: 'Firmas',
  espacio: 'Espacio',
  salto: 'Salto de página',
}

export function DesignBuilder({
  design,
  fields,
  onChange,
  onNewField,
}: {
  design: Design
  fields: Field[]
  onChange: (d: Design) => void
  onNewField: (f: Field) => void
}) {
  const focus = useRef<Focus | null>(null)
  const [canInsert, setCanInsert] = useState(false)
  const [picker, setPicker] = useState(false)
  const { toast } = useFeedback()

  // Siempre se trabaja sobre el diseño más reciente (evita perder lo último que se escribió)
  const dref = useRef(design)
  dref.current = design
  const update = (fn: (d: Design) => Design) => onChange(fn(dref.current))
  const set = (patch: Partial<Design>) => update((d) => ({ ...d, ...patch }))
  const setBlock = (id: string, patch: Partial<DBlock>) =>
    update((d) => ({ ...d, blocks: d.blocks.map((b) => (b.id === id ? ({ ...b, ...patch } as DBlock) : b)) }))
  const updBlock = <T extends DBlock>(id: string, fn: (b: T) => Partial<T>) =>
    update((d) => ({ ...d, blocks: d.blocks.map((b) => (b.id === id ? ({ ...b, ...fn(b as T) } as DBlock) : b)) }))

  /** Props para cualquier caja de texto donde se puede insertar un campo. */
  const bind = (value: string, apply: (v: string) => void) => ({
    value,
    onChange: (e: { target: { value: string } }) => apply(e.target.value),
    onFocus: (e: { target: HTMLInputElement | HTMLTextAreaElement }) => {
      focus.current = { el: e.target, apply }
      setCanInsert(true)
    },
  })

  const insertTag = (r: PickResult) => {
    setPicker(false)
    if (r.isNew) onNewField(r.field)
    const f = focus.current
    if (!f) return
    const token = `{{${tagFor(r.field.key, r.variant)}}}`
    const el = f.el
    const start = el.selectionStart ?? el.value.length
    const end = el.selectionEnd ?? start
    f.apply(el.value.slice(0, start) + token + el.value.slice(end))
    requestAnimationFrame(() => {
      el.focus()
      el.setSelectionRange(start + token.length, start + token.length)
    })
  }

  const addBlock = (type: DBlock['type']) => {
    const id = uid('b')
    let b: DBlock
    switch (type) {
      case 'titulo':
        b = { id, type, text: 'TÍTULO', align: 'center', size: 14 }
        break
      case 'parrafo':
        b = { id, type, text: '', align: 'both', size: 0 }
        break
      case 'tabla':
        b = { id, type, rows: [['Campo', 'Dato'], ['', '']], widths: [35, 65], header: true, borders: true }
        break
      case 'imagen':
        b = { id, type, widthCm: 4, align: 'center' }
        break
      case 'firmas':
        b = { id, type, labels: ['Firma'] }
        break
      case 'espacio':
        b = { id, type, lines: 1 }
        break
      default:
        b = { id, type: 'salto' }
    }
    onChange({ ...design, blocks: [...design.blocks, b] })
  }

  const move = (i: number, dir: -1 | 1) => {
    const blocks = [...design.blocks]
    const j = i + dir
    if (j < 0 || j >= blocks.length) return
    ;[blocks[i], blocks[j]] = [blocks[j], blocks[i]]
    onChange({ ...design, blocks })
  }

  const upload = async (file: File | undefined, done: (img: ImageData) => void) => {
    if (!file) return
    try {
      done(await loadImage(file))
    } catch (e) {
      toast((e as Error).message, 'error')
    }
  }

  const pg = design.page

  return (
    <div className="flex flex-col gap-4">
      {/* Barra para insertar campos */}
      <div className="sticky top-14 z-20 flex flex-wrap items-center gap-3 rounded-xl border border-blue-200 bg-blue-50/95 px-4 py-2.5 backdrop-blur lg:top-2">
        <Button variant="primary" size="sm" icon={<Braces size={15} />} disabled={!canInsert} onMouseDown={(e) => e.preventDefault()} onClick={() => setPicker(true)}>
          Insertar campo
        </Button>
        <span className="text-sm text-blue-900/80">
          {canInsert ? 'Se pone donde está el cursor.' : 'Haz clic dentro de un texto y luego en «Insertar campo».'} Para negrita escribe **así**.
        </span>
      </div>

      {/* Página */}
      <Card className="p-4">
        <h3 className="mb-3 text-sm font-semibold text-slate-900">Página y letra</h3>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <FormField label="Tamaño de hoja" hint={`${String(pg.widthCm).replace('.', ',')} × ${String(pg.heightCm).replace('.', ',')} cm`}>
            <Select
              value={pg.size}
              onChange={(e) => {
                const size = e.target.value as PaperSize
                const p = size === 'personalizado' ? null : PAPER[size]
                set({ page: { ...pg, size, widthCm: p ? p.w : pg.widthCm, heightCm: p ? p.h : pg.heightCm } })
              }}
            >
              {Object.entries(PAPER).map(([k, v]) => (
                <option key={k} value={k}>
                  {v.label}
                </option>
              ))}
              <option value="personalizado">Personalizado</option>
            </Select>
          </FormField>
          <FormField label="Orientación">
            <Select value={pg.orientation} onChange={(e) => set({ page: { ...pg, orientation: e.target.value as 'vertical' | 'horizontal' } })}>
              <option value="vertical">Vertical</option>
              <option value="horizontal">Horizontal</option>
            </Select>
          </FormField>
          <FormField label="Letra">
            <Select value={design.font.family} onChange={(e) => set({ font: { ...design.font, family: e.target.value } })}>
              {FONTS.map((f) => (
                <option key={f}>{f}</option>
              ))}
            </Select>
          </FormField>
          <FormField label="Tamaño de letra">
            <Select value={design.font.size} onChange={(e) => set({ font: { ...design.font, size: Number(e.target.value) } })}>
              {[8, 9, 10, 10.5, 11, 12, 13, 14].map((n) => (
                <option key={n} value={n}>
                  {String(n).replace('.', ',')} pt
                </option>
              ))}
            </Select>
          </FormField>
          {pg.size === 'personalizado' && (
            <>
              <FormField label="Ancho (cm)">
                <NumberCm value={pg.widthCm} onChange={(v) => set({ page: { ...pg, widthCm: v } })} min={5} max={60} />
              </FormField>
              <FormField label="Alto (cm)">
                <NumberCm value={pg.heightCm} onChange={(v) => set({ page: { ...pg, heightCm: v } })} min={5} max={100} />
              </FormField>
            </>
          )}
          <div className="grid grid-cols-4 gap-2 sm:col-span-2 lg:col-span-4">
            {(['top', 'bottom', 'left', 'right'] as const).map((k) => (
              <FormField key={k} label={{ top: 'Margen arriba', bottom: 'Abajo', left: 'Izquierda', right: 'Derecha' }[k]}>
                <NumberCm value={pg.margins[k]} onChange={(v) => set({ page: { ...pg, margins: { ...pg.margins, [k]: v } } })} min={0} max={10} />
              </FormField>
            ))}
          </div>
        </div>
      </Card>

      {/* Encabezado */}
      <Card className="p-4">
        <h3 className="mb-3 text-sm font-semibold text-slate-900">Encabezado (se repite en cada hoja)</h3>
        <div className="grid gap-3 md:grid-cols-[220px_1fr]">
          <div className="flex flex-col gap-2">
            {design.header.logo ? (
              <div className="flex items-center gap-3">
                <img src={`data:${design.header.logo.mime};base64,${design.header.logo.data}`} alt="Logo" className="h-14 w-20 rounded border border-slate-200 object-contain" />
                <Button size="sm" variant="ghost" onClick={() => set({ header: { ...design.header, logo: undefined } })}>
                  Quitar
                </Button>
              </div>
            ) : (
              <FileButton accept="image/*" onFile={(f) => upload(f, (img) => update((d) => ({ ...d, header: { ...d.header, logo: img } })))}>
                <Upload size={15} /> Subir logo
              </FileButton>
            )}
            {design.header.logo && (
              <FormField label="Ancho del logo (cm)">
                <NumberCm value={design.header.logoWidthCm} onChange={(v) => set({ header: { ...design.header, logoWidthCm: v } })} min={1} max={8} />
              </FormField>
            )}
          </div>
          <div className="flex flex-col gap-2">
            <TextArea rows={2} placeholder="Nombre de la empresa, NIT, dirección…" {...bind(design.header.text, (v) => update((d) => ({ ...d, header: { ...d.header, text: v } })))} />
            <AlignPicker value={design.header.align} onChange={(a) => set({ header: { ...design.header, align: a } })} />
          </div>
        </div>
      </Card>

      {/* Bloques del documento */}
      {design.blocks.map((b, i) => (
        <Card key={b.id} className="p-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              {i + 1}. {BLOCK_LABEL[b.type]}
            </span>
            <div className="flex items-center gap-0.5">
              <IconBtn label="Subir" disabled={i === 0} onClick={() => move(i, -1)}>
                <ArrowUp size={15} />
              </IconBtn>
              <IconBtn label="Bajar" disabled={i === design.blocks.length - 1} onClick={() => move(i, 1)}>
                <ArrowDown size={15} />
              </IconBtn>
              <IconBtn label="Eliminar bloque" danger onClick={() => onChange({ ...design, blocks: design.blocks.filter((x) => x.id !== b.id) })}>
                <Trash2 size={15} />
              </IconBtn>
            </div>
          </div>

          {(b.type === 'titulo' || b.type === 'parrafo') && (
            <div className="flex flex-col gap-2">
              <TextArea rows={b.type === 'titulo' ? 1 : 4} className={b.type === 'titulo' ? 'font-semibold' : ''} {...bind(b.text, (v) => setBlock(b.id, { text: v }))} />
              <div className="flex flex-wrap items-center gap-3">
                <AlignPicker value={b.align} onChange={(a) => setBlock(b.id, { align: a })} />
                <Select value={b.size} onChange={(e) => setBlock(b.id, { size: Number(e.target.value) })} className="!w-auto !py-1 text-sm">
                  {b.type === 'parrafo' && <option value={0}>Letra normal</option>}
                  {[9, 10, 11, 12, 13, 14, 16, 18, 20, 24].map((n) => (
                    <option key={n} value={n}>
                      {n} pt
                    </option>
                  ))}
                </Select>
              </div>
            </div>
          )}

          {b.type === 'tabla' && (
            <div className="flex flex-col gap-2">
              <div className="overflow-x-auto">
                <table className="w-full border-collapse">
                  <thead>
                    <tr>
                      {b.widths.map((w, ci) => (
                        <th key={ci} className="px-1 pb-1 text-left text-xs font-normal text-slate-500">
                          <span className="flex items-center gap-1">
                            Ancho
                            <input
                              type="number"
                              min={5}
                              max={95}
                              value={w}
                              onChange={(e) => setBlock(b.id, { widths: b.widths.map((x, k) => (k === ci ? Number(e.target.value) || 5 : x)) })}
                              className="w-14 rounded border border-slate-300 px-1 py-0.5"
                            />
                            %
                          </span>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {b.rows.map((row, ri) => (
                      <tr key={ri}>
                        {row.map((cell, ci) => (
                          <td key={ci} className="p-0.5" style={{ minWidth: 120 }}>
                            <TextInput
                              className={cx('!py-1.5 text-sm', b.header && ri === 0 && 'bg-blue-50 font-semibold')}
                              {...bind(cell, (v) =>
                                updBlock<Extract<DBlock, { type: 'tabla' }>>(b.id, (t) => ({ rows: t.rows.map((r, x) => (x === ri ? r.map((c, y) => (y === ci ? v : c)) : r)) })),
                              )}
                            />
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="ghost" icon={<Plus size={14} />} onClick={() => setBlock(b.id, { rows: [...b.rows, b.widths.map(() => '')] })}>
                  Fila
                </Button>
                <Button size="sm" variant="ghost" icon={<Minus size={14} />} disabled={b.rows.length <= 1} onClick={() => setBlock(b.id, { rows: b.rows.slice(0, -1) })}>
                  Fila
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  icon={<Plus size={14} />}
                  disabled={b.widths.length >= 8}
                  onClick={() => setBlock(b.id, { rows: b.rows.map((r) => [...r, '']), widths: [...b.widths, 20] })}
                >
                  Columna
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  icon={<Minus size={14} />}
                  disabled={b.widths.length <= 1}
                  onClick={() => setBlock(b.id, { rows: b.rows.map((r) => r.slice(0, -1)), widths: b.widths.slice(0, -1) })}
                >
                  Columna
                </Button>
                <span className="mx-1 w-px bg-slate-200" />
                <Toggle checked={b.header} onChange={(v) => setBlock(b.id, { header: v })} label="Primera fila de títulos" />
                <Toggle checked={b.borders} onChange={(v) => setBlock(b.id, { borders: v })} label="Bordes" />
              </div>
            </div>
          )}

          {b.type === 'imagen' && (
            <div className="flex flex-wrap items-end gap-4">
              {b.img ? (
                <img src={`data:${b.img.mime};base64,${b.img.data}`} alt="" className="h-20 max-w-40 rounded border border-slate-200 object-contain" />
              ) : (
                <div className="flex h-20 w-32 items-center justify-center rounded border border-dashed border-slate-300 text-xs text-slate-400">Sin imagen</div>
              )}
              <FileButton accept="image/*" onFile={(f) => upload(f, (img) => setBlock(b.id, { img }))}>
                <Upload size={15} /> {b.img ? 'Cambiar' : 'Subir imagen'}
              </FileButton>
              <FormField label="Ancho (cm)">
                <NumberCm value={b.widthCm} onChange={(v) => setBlock(b.id, { widthCm: v })} min={0.5} max={30} />
              </FormField>
              <AlignPicker value={b.align} onChange={(a) => setBlock(b.id, { align: a })} noJustify />
            </div>
          )}

          {b.type === 'firmas' && (
            <div className="flex flex-col gap-2">
              <div className="grid gap-2 sm:grid-cols-3">
                {b.labels.map((l, li) => (
                  <div key={li} className="flex items-start gap-1">
                    <TextArea rows={2} className="!min-h-0 text-sm" {...bind(l, (v) => updBlock<Extract<DBlock, { type: 'firmas' }>>(b.id, (t) => ({ labels: t.labels.map((x, k) => (k === li ? v : x)) })))} />
                    {b.labels.length > 1 && (
                      <IconBtn label="Quitar firma" danger onClick={() => setBlock(b.id, { labels: b.labels.filter((_, k) => k !== li) })}>
                        <Trash2 size={14} />
                      </IconBtn>
                    )}
                  </div>
                ))}
              </div>
              {b.labels.length < 3 && (
                <Button size="sm" variant="ghost" icon={<Plus size={14} />} className="self-start" onClick={() => setBlock(b.id, { labels: [...b.labels, 'Firma'] })}>
                  Otra firma al lado
                </Button>
              )}
            </div>
          )}

          {b.type === 'espacio' && (
            <FormField label="Renglones en blanco">
              <TextInput type="number" min={1} max={20} value={b.lines} onChange={(e) => setBlock(b.id, { lines: Math.max(1, Number(e.target.value) || 1) })} className="max-w-24" />
            </FormField>
          )}
          {b.type === 'salto' && <p className="text-sm text-slate-500">Lo que sigue empieza en una hoja nueva.</p>}
        </Card>
      ))}

      {/* Agregar bloque */}
      <div className="rounded-xl border border-dashed border-slate-300 bg-white/60 p-3">
        <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Agregar al documento</div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" icon={<Heading size={15} />} onClick={() => addBlock('titulo')}>
            Título
          </Button>
          <Button size="sm" icon={<Pilcrow size={15} />} onClick={() => addBlock('parrafo')}>
            Párrafo
          </Button>
          <Button size="sm" icon={<Table size={15} />} onClick={() => addBlock('tabla')}>
            Tabla
          </Button>
          <Button size="sm" icon={<ImageIcon size={15} />} onClick={() => addBlock('imagen')}>
            Imagen
          </Button>
          <Button size="sm" icon={<PenLine size={15} />} onClick={() => addBlock('firmas')}>
            Firmas
          </Button>
          <Button size="sm" icon={<Minus size={15} />} onClick={() => addBlock('espacio')}>
            Espacio
          </Button>
          <Button size="sm" icon={<Scissors size={15} />} onClick={() => addBlock('salto')}>
            Salto de página
          </Button>
        </div>
      </div>

      {/* Pie de página */}
      <Card className="p-4">
        <h3 className="mb-3 text-sm font-semibold text-slate-900">Pie de página</h3>
        <div className="flex flex-col gap-3">
          <TextInput placeholder="Ej. Dirección, teléfono, código del formato…" {...bind(design.footer.text, (v) => update((d) => ({ ...d, footer: { ...d.footer, text: v } })))} />
          <Toggle checked={design.footer.pageNumbers} onChange={(v) => set({ footer: { ...design.footer, pageNumbers: v } })} label="Numerar páginas (Página 1 de 2)" />
        </div>
      </Card>

      <FieldPicker open={picker} fields={fields} suggestedLabel="" onPick={insertTag} onClose={() => setPicker(false)} title="Insertar campo" />
    </div>
  )
}

function NumberCm({ value, onChange, min, max }: { value: number; onChange: (v: number) => void; min: number; max: number }) {
  const [text, setText] = useState(String(value).replace('.', ','))
  const [focused, setFocused] = useState(false)
  const shown = focused ? text : String(value).replace('.', ',')
  return (
    <TextInput
      inputMode="decimal"
      value={shown}
      onFocus={() => {
        setText(String(value).replace('.', ','))
        setFocused(true)
      }}
      onBlur={() => setFocused(false)}
      onChange={(e) => {
        setText(e.target.value)
        const n = Number(e.target.value.replace(',', '.'))
        if (Number.isFinite(n) && n >= min && n <= max) onChange(Math.round(n * 100) / 100)
      }}
    />
  )
}

function AlignPicker({ value, onChange, noJustify }: { value: Align; onChange: (a: Align) => void; noJustify?: boolean }) {
  const items: [Align, ReactNode, string][] = [
    ['left', <AlignLeft size={15} />, 'Izquierda'],
    ['center', <AlignCenter size={15} />, 'Centro'],
    ['right', <AlignRight size={15} />, 'Derecha'],
    ['both', <AlignJustify size={15} />, 'Justificado'],
  ]
  return (
    <div className="inline-flex rounded-lg border border-slate-300 bg-white p-0.5">
      {items
        .filter(([a]) => !(noJustify && a === 'both'))
        .map(([a, icon, label]) => (
          <button
            key={a}
            type="button"
            title={label}
            aria-label={label}
            onClick={() => onChange(a)}
            className={cx('rounded-md p-1.5', value === a ? 'bg-blue-600 text-white' : 'text-slate-600 hover:bg-slate-100')}
          >
            {icon}
          </button>
        ))}
    </div>
  )
}

function IconBtn({ children, label, onClick, disabled, danger }: { children: ReactNode; label: string; onClick: () => void; disabled?: boolean; danger?: boolean }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className={cx('rounded-md p-1.5 text-slate-500 hover:bg-slate-100 disabled:opacity-30', danger && 'hover:bg-red-50 hover:text-red-600')}
    >
      {children}
    </button>
  )
}

export function FileButton({ accept, onFile, children, variant = 'secondary' }: { accept: string; onFile: (f: File | undefined) => void; children: ReactNode; variant?: 'secondary' | 'primary' }) {
  const ref = useRef<HTMLInputElement>(null)
  return (
    <>
      <input
        ref={ref}
        type="file"
        accept={accept}
        className="hidden"
        onChange={(e) => {
          onFile(e.target.files?.[0])
          e.target.value = ''
        }}
      />
      <Button variant={variant} size="sm" onClick={() => ref.current?.click()}>
        {children}
      </Button>
    </>
  )
}
