// Busca en el Word los espacios que normalmente se llenan a mano:
// rayitas ____, puntos ......, espacios subrayados, marcadores [nombre] o {nombre}
// y celdas vacías al lado de un título.
import type { DocModel, MapBlock, ParaInfo } from './session'
import { TAG_RE } from './session'

export interface Suggestion {
  id: string
  paraId: string
  start: number
  end: number
  label: string
  kind: 'linea' | 'marcador' | 'celda'
  before: string
  match: string
  after: string
  keepLine: boolean
}

const LINE_RE = /_{3,}|\.{6,}|…{2,}/g
const MARK_RES = [/\{\{\s*([^{}]{1,40}?)\s*\}\}/g, /\{([^{}]{1,40})\}/g, /\[([^[\]]{1,40})\]/g, /<<([^<>]{1,40})>>/g, /«([^«»]{1,40})»/g]

function clean(s: string) {
  return s.replace(/\s+/g, ' ').trim()
}

function words(s: string, n: number, fromEnd: boolean) {
  const w = s.split(' ').filter(Boolean)
  return (fromEnd ? w.slice(-n) : w.slice(0, n)).join(' ')
}

const STOP = new Set(['con', 'de', 'del', 'la', 'el', 'los', 'las', 'en', 'y', 'a', 'al', 'por', 'para', 'su', 'sus', 'que', 'e', 'o', 'un', 'una', 'yo', 'mi'])

/** Quita palabras sueltas al inicio ("con", "de"…) y marcas como "No." al final. */
function trimWords(s: string) {
  const w = s.split(' ').filter(Boolean)
  while (w.length && STOP.has(w[0].toLowerCase())) w.shift()
  while (w.length && (/^(no\.?|n[°º]\.?|#|nro\.?|num\.?)$/i.test(w[w.length - 1]) || STOP.has(w[w.length - 1].toLowerCase()))) w.pop()
  return w.join(' ')
}

/** "NOMBRE" -> "Nombre"; "nombre del paciente" -> "Nombre del paciente" */
export function niceLabel(s: string) {
  let t = s.replace(/[:：]+$/, '').replace(/\s+/g, ' ').trim()
  if (/\p{L}/u.test(t) && t === t.toLocaleUpperCase('es')) t = t.toLocaleLowerCase('es')
  return capitalize(t)
}

export function guessLabel(text: string, start: number, end: number): string {
  const chunks = clean(text.slice(0, start).replace(/_{2,}|\.{4,}|…+|\{\{[^}]*\}\}/g, '|'))
    .split(/[|\t\n;,]/)
    .map((c) => c.replace(/[:：\-–—]+\s*$/, '').trim())
  const last = chunks.pop() ?? ''
  let label = trimWords(words(trimWords(words(last.replace(/^[^\p{L}\d]+/u, ''), 6, true)), 4, true))
  if (!label && /^(de|del|en)$/i.test(last.trim())) {
    // "cédula No. ____ de ____" -> lugar de expedición
    const prev = chunks.pop() ?? ''
    if (/c[ée]dula|identificaci[óo]n|documento|c\.c/i.test(prev)) return 'Lugar de expedición'
    if (prev) return niceLabel(trimWords(words(prev, 4, true)) + ' (' + last.trim() + ')')
  }
  if (label && /\p{L}/u.test(label)) return niceLabel(label)
  const after = clean(text.slice(end).replace(/_{2,}|\.{4,}|…+|\{\{[^}]*\}\}/g, '|').split(/[|\t\n;:,]/)[0] ?? '')
  const a = trimWords(words(after, 4, false))
  if (a && /\p{L}/u.test(a)) return niceLabel(a)
  return ''
}

function capitalize(s: string) {
  return s ? s[0].toLocaleUpperCase('es') + s.slice(1) : s
}

function overlaps(a: [number, number], list: [number, number][]) {
  return list.some(([s, e]) => a[0] < e && a[1] > s)
}

function context(p: ParaInfo, start: number, end: number) {
  return {
    before: p.text.slice(Math.max(0, start - 40), start).replace(/\s+/g, ' '),
    match: p.text.slice(start, end),
    after: p.text.slice(end, end + 30).replace(/\s+/g, ' '),
  }
}

export function detectBlanks(model: DocModel): Suggestion[] {
  const out: Suggestion[] = []
  let n = 0
  for (const p of model.list) {
    const taken: [number, number][] = []
    for (const m of p.text.matchAll(TAG_RE)) taken.push([m.index!, m.index! + m[0].length])

    // Marcadores escritos a mano: [Nombre], {Nombre}, <<Nombre>>
    for (const re of MARK_RES) {
      for (const m of p.text.matchAll(re)) {
        const s = m.index!
        const e = s + m[0].length
        if (overlaps([s, e], taken)) continue
        const label = clean(m[1])
        if (!/\p{L}/u.test(label)) continue
        taken.push([s, e])
        out.push({ id: `s${n++}`, paraId: p.id, start: s, end: e, label: niceLabel(label), kind: 'marcador', keepLine: false, ...context(p, s, e) })
      }
    }

    // Rayitas y puntos
    for (const m of p.text.matchAll(LINE_RE)) {
      const s = m.index!
      const e = s + m[0].length
      if (overlaps([s, e], taken)) continue
      taken.push([s, e])
      out.push({ id: `s${n++}`, paraId: p.id, start: s, end: e, label: guessLabel(p.text, s, e), kind: 'linea', keepLine: true, ...context(p, s, e) })
    }

    // Espacios en blanco subrayados
    let i = 0
    while (i < p.runs.length) {
      const r = p.runs[i]
      if (r.props.u && /^[ \t ]+$/.test(r.text)) {
        let j = i
        while (j + 1 < p.runs.length && p.runs[j + 1].props.u && /^[ \t ]+$/.test(p.runs[j + 1].text)) j++
        const s = r.start
        const e = p.runs[j].end
        if (e - s >= 3 || p.text.slice(s, e).includes('\t')) {
          if (!overlaps([s, e], taken)) {
            taken.push([s, e])
            out.push({ id: `s${n++}`, paraId: p.id, start: s, end: e, label: guessLabel(p.text, s, e), kind: 'linea', keepLine: true, ...context(p, s, e) })
          }
        }
        i = j + 1
      } else i++
    }
  }

  // Celdas vacías a la derecha de una celda con título
  const walkTables = (blocks: MapBlock[]) => {
    for (const b of blocks) {
      if (b.kind === 'p') {
        b.boxes.forEach(walkTables)
        continue
      }
      for (const row of b.rows) {
        row.cells.forEach((cell, ci) => {
          cell.blocks.forEach((x) => x.kind === 'tbl' && walkTables([x]))
          if (ci === 0) return
          const paras = cell.blocks.filter((x): x is Extract<MapBlock, { kind: 'p' }> => x.kind === 'p')
          if (!paras.length || paras.some((x) => x.para.text.trim() || x.para.runs.some((r) => r.image))) return
          const prev = row.cells[ci - 1]
          const prevText = clean(
            prev.blocks.map((x) => (x.kind === 'p' ? x.para.text : '')).join(' ').replace(TAG_RE, ''),
          )
          if (!prevText || prevText.length > 60 || !/\p{L}/u.test(prevText)) return
          const label = niceLabel(prevText.replace(/[:：\-–]+$/, '').trim())
          out.push({
            id: `s${n++}`,
            paraId: paras[0].para.id,
            start: 0,
            end: 0,
            label,
            kind: 'celda',
            keepLine: false,
            before: prevText,
            match: '',
            after: '',
          })
        })
      }
    }
  }
  for (const part of model.parts) walkTables(part.blocks)
  return out
}
