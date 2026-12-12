// Muestra el texto del Word para que el administrador seleccione lo que se convierte en campo.
import { Plus } from 'lucide-react'
import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react'
import type { DocModel, MapBlock, ParaInfo, RunInfo } from '../lib/docx/session'
import type { Field } from '../lib/types'
import { splitTag, tagLabel } from '../lib/values'

export interface MapSelection {
  paraId: string
  start: number
  end: number
  text: string
  rect: DOMRect
}

export interface ChipClick {
  paraId: string
  start: number
  tag: string
  rect: DOMRect
}

const ALIGN: Record<string, CSSProperties['textAlign']> = { center: 'center', right: 'right', end: 'right', both: 'justify', distribute: 'justify' }

export function DocumentMap({
  model,
  fields,
  onSelect,
  onEmpty,
  onChip,
  onInvalid,
}: {
  model: DocModel
  fields: Field[]
  onSelect: (s: MapSelection) => void
  onEmpty: (paraId: string, rect: DOMRect) => void
  onChip: (c: ChipClick) => void
  onInvalid: (msg: string) => void
}) {
  const root = useRef<HTMLDivElement>(null)

  // En celular la selección se hace manteniendo presionado y moviendo las manijas:
  // se espera a que la selección quede quieta un momento.
  useEffect(() => {
    if (!window.matchMedia('(pointer: coarse)').matches) return
    let t: number | undefined
    const onChange = () => {
      window.clearTimeout(t)
      t = window.setTimeout(() => {
        const sel = window.getSelection()
        if (sel && !sel.isCollapsed && root.current?.contains(sel.anchorNode)) handleUp()
      }, 900)
    }
    document.addEventListener('selectionchange', onChange)
    return () => {
      document.removeEventListener('selectionchange', onChange)
      window.clearTimeout(t)
    }
  })

  const handleUp = () => {
    // Espera a que el navegador termine de ajustar la selección (sobre todo en celular)
    setTimeout(() => {
      const sel = window.getSelection()
      if (!sel || sel.isCollapsed || !sel.rangeCount || !root.current) return
      const range = sel.getRangeAt(0)
      if (!root.current.contains(range.commonAncestorContainer)) return
      const pa = closestPara(range.startContainer)
      const pb = closestPara(range.endContainer)
      if (!pa || !pb) return
      if (pa !== pb) {
        onInvalid('Selecciona texto dentro de un mismo renglón o de una misma celda.')
        return
      }
      const para = model.paras.get(pa.dataset.para!)
      if (!para) return
      let start = offsetOf(pa, range.startContainer, range.startOffset, para)
      let end = offsetOf(pa, range.endContainer, range.endOffset, para)
      if (end < start) [start, end] = [end, start]
      // Quita espacios sobrantes al inicio y al final, salvo que todo sea espacio (línea subrayada)
      const raw = para.text.slice(start, end)
      if (raw.trim()) {
        while (start < end && /\s/.test(para.text[start])) start++
        while (end > start && /\s/.test(para.text[end - 1])) end--
      }
      if (end <= start) return
      onSelect({ paraId: para.id, start, end, text: para.text.slice(start, end), rect: range.getBoundingClientRect() })
    }, 10)
  }

  return (
    <div ref={root} className="docmap select-text" onMouseUp={handleUp} onTouchEnd={handleUp} onKeyUp={(e) => e.shiftKey && handleUp()}>
      {model.parts.map((part, i) => (
        <section key={i} className={i > 0 ? 'mt-6' : ''}>
          {model.parts.length > 1 && (
            <div className="mb-2 select-none text-xs font-semibold uppercase tracking-wide text-slate-400">{part.label}</div>
          )}
          <Blocks blocks={part.blocks} fields={fields} onEmpty={onEmpty} onChip={onChip} />
        </section>
      ))}
    </div>
  )
}

function closestPara(n: Node): HTMLElement | null {
  const el = n.nodeType === 1 ? (n as HTMLElement) : n.parentElement
  return el?.closest<HTMLElement>('[data-para]') ?? null
}

function offsetOf(paraEl: HTMLElement, node: Node, offset: number, para: ParaInfo): number {
  if (node.nodeType === 3) {
    const span = node.parentElement?.closest<HTMLElement>('[data-s]')
    if (!span) return 0
    const s = Number(span.dataset.s)
    if (span.dataset.len) return offset > 0 ? s + Number(span.dataset.len) : s
    return s + offset
  }
  // El navegador entregó un elemento: se busca el hijo en esa posición
  const el = node as HTMLElement
  const chipOrSpan = el.closest<HTMLElement>('[data-s]')
  if (chipOrSpan && chipOrSpan !== paraEl) {
    const s = Number(chipOrSpan.dataset.s)
    const len = Number(chipOrSpan.dataset.len ?? chipOrSpan.textContent?.length ?? 0)
    return offset > 0 ? s + len : s
  }
  const child = el.childNodes[offset] as HTMLElement | undefined
  if (child?.dataset?.s) return Number(child.dataset.s)
  return para.text.length
}

function Blocks({
  blocks,
  fields,
  onEmpty,
  onChip,
}: {
  blocks: MapBlock[]
  fields: Field[]
  onEmpty: (paraId: string, rect: DOMRect) => void
  onChip: (c: ChipClick) => void
}) {
  return (
    <>
      {blocks.map((b, i) =>
        b.kind === 'p' ? (
          <div key={b.para.id}>
            <Para para={b.para} fields={fields} onEmpty={onEmpty} onChip={onChip} />
            {b.boxes.map((box, j) => (
              <div key={j} className="box">
                <Blocks blocks={box} fields={fields} onEmpty={onEmpty} onChip={onChip} />
              </div>
            ))}
          </div>
        ) : (
          <table key={`t${i}`}>
            <tbody>
              {b.rows.map((row, ri) => (
                <tr key={ri}>
                  {row.cells.map((cell, ci) => (
                    <td key={ci} colSpan={cell.span} style={cell.fill ? { background: `#${cell.fill}` } : undefined}>
                      <Blocks blocks={cell.blocks} fields={fields} onEmpty={onEmpty} onChip={onChip} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        ),
      )}
    </>
  )
}

function runStyle(r: RunInfo, heading?: boolean): CSSProperties {
  const st: CSSProperties = {}
  if (r.props.b || heading) st.fontWeight = 700
  if (r.props.i) st.fontStyle = 'italic'
  if (r.props.u) st.textDecoration = 'underline'
  if (r.props.caps) st.textTransform = 'uppercase'
  if (r.props.sizePt) st.fontSize = `${Math.min(1.6, Math.max(0.75, r.props.sizePt / 11))}em`
  if (r.props.color && r.props.color.toLowerCase() !== 'ffffff') st.color = `#${r.props.color}`
  return st
}

function Para({
  para,
  fields,
  onEmpty,
  onChip,
}: {
  para: ParaInfo
  fields: Field[]
  onEmpty: (paraId: string, rect: DOMRect) => void
  onChip: (c: ChipClick) => void
}) {
  const align = para.align ? ALIGN[para.align] : undefined
  const hasImage = para.runs.some((r) => r.image)
  if (!para.text && !hasImage) {
    return (
      <div
        data-para={para.id}
        className="empty-para flex select-none items-center"
        title="Clic para poner un campo aquí"
        aria-label="Poner un campo aquí"
        role="button"
        onClick={(e) => onEmpty(para.id, (e.currentTarget as HTMLElement).getBoundingClientRect())}
      >
        <Plus size={12} />
      </div>
    )
  }
  const out: ReactNode[] = []
  para.runs.forEach((r, i) => {
    if (r.image) {
      out.push(
        <span key={`i${i}`} className="imgph" contentEditable={false}>
          imagen
        </span>,
      )
      return
    }
    if (!r.text) return
    const st = runStyle(r, para.heading)
    if (r.kind !== 'text' || !r.text.includes('{{')) {
      out.push(
        <span key={i} data-s={r.start} style={st}>
          {r.text}
        </span>,
      )
      return
    }
    // Texto con campos {{...}}
    let last = 0
    for (const m of r.text.matchAll(/\{\{([a-zA-Z0-9_]+)\}\}/g)) {
      const s = m.index!
      if (s > last)
        out.push(
          <span key={`${i}-${last}`} data-s={r.start + last} style={st}>
            {r.text.slice(last, s)}
          </span>,
        )
      const tag = m[1]
      const known = fields.some((f) => f.key === splitTag(tag).key)
      out.push(
        <span
          key={`${i}-c${s}`}
          className={`chip${known ? '' : ' unknown'}`}
          data-s={r.start + s}
          data-len={m[0].length}
          contentEditable={false}
          title={known ? `${tagLabel(tag, fields)} · clic para cambiar o quitar` : 'Este campo no existe en la lista. Clic para arreglarlo.'}
          onClick={(e) => onChip({ paraId: para.id, start: r.start + s, tag, rect: (e.currentTarget as HTMLElement).getBoundingClientRect() })}
        >
          {known ? tagLabel(tag, fields) : tag}
        </span>,
      )
      last = s + m[0].length
    }
    if (last < r.text.length)
      out.push(
        <span key={`${i}-${last}`} data-s={r.start + last} style={st}>
          {r.text.slice(last)}
        </span>,
      )
  })
  return (
    <div data-para={para.id} style={{ textAlign: align }}>
      {out}
    </div>
  )
}
