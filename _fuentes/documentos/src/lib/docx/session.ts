// Lee un Word (.docx), arma un "mapa" de sus párrafos y tablas, y permite
// convertir partes del texto en campos {{clave}} sin dañar el diseño original.
import PizZip from 'pizzip'

export const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'
const MC = 'http://schemas.openxmlformats.org/markup-compatibility/2006'
const XML_NS = 'http://www.w3.org/XML/1998/namespace'

export const TAG_RE = /\{\{([a-zA-Z0-9_]+)\}\}/g

export interface RunProps {
  b?: boolean
  i?: boolean
  u?: boolean
  sizePt?: number
  color?: string
  caps?: boolean
}

export interface RunInfo {
  el: Element
  kind: 'text' | 'tab' | 'br' | 'other'
  text: string
  start: number
  end: number
  props: RunProps
  image?: boolean
}

export interface ParaInfo {
  id: string
  part: number
  el: Element
  runs: RunInfo[]
  text: string
  align?: string
  heading?: boolean
}

export type MapBlock =
  | { kind: 'p'; para: ParaInfo; boxes: MapBlock[][] }
  | { kind: 'tbl'; rows: { cells: { span: number; fill?: string; blocks: MapBlock[] }[] }[] }

export interface DocModel {
  parts: { label: string; blocks: MapBlock[] }[]
  paras: Map<string, ParaInfo>
  list: ParaInfo[]
}

export interface PageInfo {
  widthCm: number
  heightCm: number
  margins: { top: number; right: number; bottom: number; left: number }
  name: string
}

// ---------------- Utilidades XML ----------------
const isW = (n: Node | null, name: string): boolean =>
  !!n && n.nodeType === 1 && (n as Element).namespaceURI === W && (n as Element).localName === name

function wKids(el: Element, name?: string): Element[] {
  const out: Element[] = []
  for (let c = el.firstElementChild; c; c = c.nextElementSibling) {
    if (c.namespaceURI === W && (!name || c.localName === name)) out.push(c)
  }
  return out
}

function firstW(el: Element, name: string): Element | null {
  for (let c = el.firstElementChild; c; c = c.nextElementSibling) if (isW(c, name)) return c
  return null
}

function inFallback(el: Element): boolean {
  for (let p = el.parentElement; p; p = p.parentElement) {
    if (p.namespaceURI === MC && p.localName === 'Fallback') return true
  }
  return false
}

function wAttr(el: Element | null, name: string): string | null {
  if (!el) return null
  return el.getAttributeNS(W, name) ?? el.getAttribute('w:' + name)
}

function setPreserve(t: Element) {
  t.setAttributeNS(XML_NS, 'xml:space', 'preserve')
}

function readProps(r: Element): RunProps {
  const rPr = firstW(r, 'rPr')
  if (!rPr) return {}
  const on = (name: string) => {
    const e = firstW(rPr, name)
    if (!e) return undefined
    const v = wAttr(e, 'val')
    return !(v === '0' || v === 'false' || v === 'none')
  }
  const sz = firstW(rPr, 'sz')
  const color = wAttr(firstW(rPr, 'color'), 'val')
  return {
    b: on('b'),
    i: on('i'),
    u: on('u'),
    caps: on('caps'),
    sizePt: sz ? Number(wAttr(sz, 'val')) / 2 : undefined,
    color: color && color !== 'auto' && /^[0-9a-fA-F]{6}$/.test(color) ? color : undefined,
  }
}

const TEXTISH = new Set(['t', 'tab', 'br', 'cr', 'noBreakHyphen', 'softHyphen'])

// ---------------- Sesión de edición ----------------
export class DocSession {
  zip: PizZip
  parts: { path: string; label: string; doc: XMLDocument }[] = []
  private undoStack: string[][] = []
  private redoStack: string[][] = []

  constructor(buffer: ArrayBuffer) {
    try {
      this.zip = new PizZip(buffer)
    } catch {
      throw new Error('El archivo no es un Word (.docx) válido.')
    }
    const main = this.zip.file('word/document.xml')
    if (!main) throw new Error('El archivo no es un Word (.docx). Si es .doc, ábrelo en Word y guárdalo como .docx.')
    const names = Object.keys(this.zip.files)
    const headers = names.filter((n) => /^word\/header\d*\.xml$/.test(n)).sort()
    const footers = names.filter((n) => /^word\/footer\d*\.xml$/.test(n)).sort()
    const list: [string, string][] = [['word/document.xml', 'Documento']]
    headers.forEach((h, i) => list.push([h, headers.length > 1 ? `Encabezado ${i + 1}` : 'Encabezado']))
    footers.forEach((f, i) => list.push([f, footers.length > 1 ? `Pie de página ${i + 1}` : 'Pie de página']))
    const parser = new DOMParser()
    for (const [path, label] of list) {
      const xml = this.zip.file(path)!.asText()
      const doc = parser.parseFromString(xml, 'application/xml')
      if (doc.getElementsByTagName('parsererror').length) throw new Error('No se pudo leer el contenido del Word.')
      normalize(doc)
      this.parts.push({ path, label, doc })
    }
  }

  snapshot(): string[] {
    const s = new XMLSerializer()
    return this.parts.map((p) => s.serializeToString(p.doc))
  }

  private restore(snap: string[]) {
    const parser = new DOMParser()
    snap.forEach((xml, i) => (this.parts[i].doc = parser.parseFromString(xml, 'application/xml')))
  }

  /** Guarda el estado antes de un cambio, para poder deshacer. */
  checkpoint() {
    this.undoStack.push(this.snapshot())
    if (this.undoStack.length > 40) this.undoStack.shift()
    this.redoStack = []
  }

  canUndo() {
    return this.undoStack.length > 0
  }
  canRedo() {
    return this.redoStack.length > 0
  }
  undo() {
    const s = this.undoStack.pop()
    if (!s) return false
    this.redoStack.push(this.snapshot())
    this.restore(s)
    return true
  }
  redo() {
    const s = this.redoStack.pop()
    if (!s) return false
    this.undoStack.push(this.snapshot())
    this.restore(s)
    return true
  }

  toArrayBuffer(): ArrayBuffer {
    const s = new XMLSerializer()
    for (const p of this.parts) this.zip.file(p.path, s.serializeToString(p.doc))
    return this.zip.generate({ type: 'arraybuffer', compression: 'DEFLATE' })
  }

  pageInfo(): PageInfo | null {
    const body = this.parts[0].doc.getElementsByTagNameNS(W, 'body')[0]
    const sects = this.parts[0].doc.getElementsByTagNameNS(W, 'sectPr')
    const sect = (body && firstW(body, 'sectPr')) || sects[sects.length - 1]
    if (!sect) return null
    const pg = firstW(sect, 'pgSz')
    const mar = firstW(sect, 'pgMar')
    const cm = (v: string | null) => Math.round((Number(v || 0) / 566.929) * 100) / 100
    const w = cm(wAttr(pg, 'w'))
    const h = cm(wAttr(pg, 'h'))
    return {
      widthCm: w,
      heightCm: h,
      margins: { top: cm(wAttr(mar, 'top')), right: cm(wAttr(mar, 'right')), bottom: cm(wAttr(mar, 'bottom')), left: cm(wAttr(mar, 'left')) },
      name: paperName(w, h),
    }
  }

  // ---------------- Mapa del documento ----------------
  model(): DocModel {
    const paras = new Map<string, ParaInfo>()
    const list: ParaInfo[] = []
    const parts: DocModel['parts'] = []
    this.parts.forEach((p, pi) => {
      let counter = 0
      const root = pi === 0 ? p.doc.getElementsByTagNameNS(W, 'body')[0] : p.doc.documentElement
      if (!root) return
      const walk = (container: Element): MapBlock[] => {
        const blocks: MapBlock[] = []
        for (let c = container.firstElementChild; c; c = c.nextElementSibling) {
          if (isW(c, 'p')) {
            const para = buildPara(c, `${pi}-${counter++}`, pi)
            paras.set(para.id, para)
            list.push(para)
            const boxes: MapBlock[][] = []
            for (const tb of Array.from(c.getElementsByTagNameNS(W, 'txbxContent'))) {
              if (inFallback(tb) || nearestPara(tb) !== c) continue
              boxes.push(walk(tb))
            }
            blocks.push({ kind: 'p', para, boxes })
          } else if (isW(c, 'tbl')) {
            const rows = wKids(c, 'tr').map((tr) => ({
              cells: cellsOf(tr).map((tc) => {
                const tcPr = firstW(tc, 'tcPr')
                const span = Number(wAttr(tcPr && firstW(tcPr, 'gridSpan'), 'val') || 1)
                const fill = wAttr(tcPr && firstW(tcPr, 'shd'), 'fill')
                return { span, fill: fill && /^[0-9a-fA-F]{6}$/.test(fill) && fill !== 'FFFFFF' ? fill : undefined, blocks: walk(tc) }
              }),
            }))
            blocks.push({ kind: 'tbl', rows })
          } else if (isW(c, 'sdt')) {
            const content = firstW(c, 'sdtContent')
            if (content) blocks.push(...walk(content))
          } else if (isW(c, 'customXml')) {
            blocks.push(...walk(c))
          } else if (c.namespaceURI === MC && c.localName === 'AlternateContent') {
            const choice = Array.from(c.children).find((x) => x.localName === 'Choice')
            if (choice) blocks.push(...walk(choice))
          }
        }
        return blocks
      }
      const blocks = walk(root)
      const hasContent = blocks.some((b) => b.kind === 'tbl' || b.para.text.trim() || b.boxes.length || b.para.runs.some((r) => r.image))
      if (pi === 0 || hasContent) parts.push({ label: p.label, blocks })
    })
    return { parts, paras, list }
  }

  private para(id: string): ParaInfo {
    const pi = Number(id.split('-')[0])
    const m = this.model()
    const p = m.paras.get(id)
    if (!p || p.part !== pi) throw new Error('No se encontró ese renglón del documento.')
    return p
  }

  /**
   * Pone {{tag}} en lugar del texto entre start y end de un párrafo.
   * Si start === end, lo inserta en esa posición (sirve para celdas vacías).
   */
  insertTag(paraId: string, start: number, end: number, tag: string, opts: { underline?: boolean } = {}) {
    let para = this.para(paraId)
    const doc = para.el.ownerDocument
    if (end > start) {
      splitAt(para, start)
      para = refresh(para)
      splitAt(para, end)
      para = refresh(para)
    }
    const selected = para.runs.filter((r) => r.end > r.start && r.start >= start && r.end <= end)
    // Formato que hereda el campo: el del texto seleccionado o el de su vecino
    let refRun: RunInfo | undefined = selected.find((r) => r.kind === 'text') ?? selected[0]
    if (!refRun) refRun = [...para.runs].reverse().find((r) => r.end <= start && r.kind === 'text')
    if (!refRun) refRun = para.runs.find((r) => r.start >= start && r.kind === 'text')
    let rPr: Element | null = null
    if (refRun) {
      const src = firstW(refRun.el, 'rPr')
      if (src) rPr = src.cloneNode(true) as Element
    } else {
      const pPr = firstW(para.el, 'pPr')
      const markRPr = pPr && firstW(pPr, 'rPr')
      if (markRPr) {
        rPr = doc.createElementNS(W, 'w:rPr')
        for (const c of wKids(markRPr)) {
          if (['ins', 'del', 'moveFrom', 'moveTo', 'rPrChange'].includes(c.localName)) continue
          rPr.appendChild(c.cloneNode(true))
        }
      }
    }
    const run = doc.createElementNS(W, 'w:r')
    if (rPr) {
      const strip = rPr.getElementsByTagNameNS(W, 'rPrChange')
      for (const s of Array.from(strip)) s.remove()
      run.appendChild(rPr)
    }
    if (opts.underline) {
      if (!rPr) {
        rPr = doc.createElementNS(W, 'w:rPr')
        run.appendChild(rPr)
      }
      setUnderline(rPr)
    }
    const t = doc.createElementNS(W, 'w:t')
    setPreserve(t)
    t.textContent = `{{${tag}}}`
    run.appendChild(t)

    if (selected.length) {
      selected[0].el.parentNode!.insertBefore(run, selected[0].el)
      for (const r of selected) r.el.remove()
    } else {
      const after = para.runs.find((r) => r.start >= start && r.end > r.start)
      if (after) after.el.parentNode!.insertBefore(run, after.el)
      else {
        const last = [...para.runs].reverse().find((r) => r.end > r.start) ?? para.runs[para.runs.length - 1]
        if (last && last.el.parentNode) last.el.parentNode.insertBefore(run, last.el.nextSibling)
        else para.el.appendChild(run)
      }
    }
  }

  /** Quita el campo que empieza en "start" y deja una línea para escribir a mano. */
  removeTagAt(paraId: string, start: number, filler = '__________') {
    const para = this.para(paraId)
    const run = para.runs.find((r) => r.start <= start && r.end > start && r.kind === 'text')
    if (!run) return
    const t = firstW(run.el, 't')
    if (!t) return
    TAG_RE.lastIndex = 0
    const local = start - run.start
    t.textContent = (t.textContent ?? '').replace(TAG_RE, (m, _k, off: number) => (off === local ? filler : m))
    setPreserve(t)
  }

  /** Cambia {{viejo}} y {{viejo__x}} por {{nuevo}} y {{nuevo__x}} en todo el documento. */
  renameKey(oldKey: string, newKey: string) {
    const re = new RegExp(`\\{\\{${oldKey}(__[a-z0-9]+)?\\}\\}`, 'g')
    for (const p of this.parts) {
      for (const t of Array.from(p.doc.getElementsByTagNameNS(W, 't'))) {
        const s = t.textContent ?? ''
        if (s.includes('{{' + oldKey)) t.textContent = s.replace(re, (_m, v = '') => `{{${newKey}${v}}}`)
      }
    }
  }

  /** Quita todas las apariciones de un campo y deja una línea. */
  removeKey(key: string, filler = '__________') {
    const re = new RegExp(`\\{\\{${key}(__[a-z0-9]+)?\\}\\}`, 'g')
    for (const p of this.parts) {
      for (const t of Array.from(p.doc.getElementsByTagNameNS(W, 't'))) {
        const s = t.textContent ?? ''
        if (s.includes('{{' + key)) t.textContent = s.replace(re, filler)
      }
    }
  }

  /** Cuántas veces aparece cada campo en el documento. */
  tagCounts(): Map<string, number> {
    const counts = new Map<string, number>()
    for (const p of this.model().list) {
      for (const m of p.text.matchAll(TAG_RE)) {
        const key = m[1].split('__')[0]
        counts.set(key, (counts.get(key) ?? 0) + 1)
      }
    }
    return counts
  }

  /** Orden en que aparece cada campo por primera vez (de arriba hacia abajo). */
  firstPositions(): Map<string, number> {
    const pos = new Map<string, number>()
    let i = 0
    for (const p of this.model().list) {
      for (const m of p.text.matchAll(TAG_RE)) {
        const key = m[1].split('__')[0]
        if (!pos.has(key)) pos.set(key, i)
        i++
      }
    }
    return pos
  }

  /** Busca un texto exacto en todo el documento. */
  findAll(text: string): { paraId: string; start: number; end: number }[] {
    const out: { paraId: string; start: number; end: number }[] = []
    if (!text) return out
    for (const p of this.model().list) {
      let i = p.text.indexOf(text)
      while (i >= 0) {
        out.push({ paraId: p.id, start: i, end: i + text.length })
        i = p.text.indexOf(text, i + text.length)
      }
    }
    return out
  }
}

// ---------------- Funciones internas ----------------

/** Divide cada "run" con varios textos en runs de un solo texto, para poder cortar con precisión. */
function normalize(doc: XMLDocument) {
  for (const lr of Array.from(doc.getElementsByTagNameNS(W, 'lastRenderedPageBreak'))) lr.remove()
  for (const r of Array.from(doc.getElementsByTagNameNS(W, 'r'))) {
    if (inFallback(r)) continue
    const contents = Array.from(r.children).filter((c) => !isW(c, 'rPr'))
    if (contents.length <= 1) continue
    if (!contents.every((c) => c.namespaceURI === W && TEXTISH.has(c.localName))) continue
    const rPr = firstW(r, 'rPr')
    for (const c of contents) {
      const nr = doc.createElementNS(W, 'w:r')
      if (rPr) nr.appendChild(rPr.cloneNode(true))
      nr.appendChild(c)
      r.parentNode!.insertBefore(nr, r)
    }
    r.remove()
  }
}

function nearestPara(el: Element): Element | null {
  for (let p = el.parentElement; p; p = p.parentElement) if (isW(p, 'p')) return p
  return null
}

function cellsOf(tr: Element): Element[] {
  const out: Element[] = []
  for (let c = tr.firstElementChild; c; c = c.nextElementSibling) {
    if (isW(c, 'tc')) out.push(c)
    else if (isW(c, 'sdt')) {
      const content = firstW(c, 'sdtContent')
      if (content) out.push(...wKids(content, 'tc'))
    }
  }
  return out
}

function collectRuns(p: Element): Element[] {
  const out: Element[] = []
  const visit = (el: Element) => {
    for (let c = el.firstElementChild; c; c = c.nextElementSibling) {
      if (c.namespaceURI === MC && c.localName === 'Fallback') continue
      if (isW(c, 'r')) out.push(c)
      else if (isW(c, 'del') || isW(c, 'moveFrom') || isW(c, 'pPr') || isW(c, 'p')) continue
      else visit(c)
    }
  }
  visit(p)
  return out
}

function runInfo(r: Element, start: number): RunInfo {
  const contents = Array.from(r.children).filter((c) => !isW(c, 'rPr'))
  const props = readProps(r)
  let kind: RunInfo['kind'] = 'other'
  let text = ''
  let image = false
  if (contents.length === 1) {
    const c = contents[0]
    if (isW(c, 't')) {
      kind = 'text'
      text = c.textContent ?? ''
    } else if (isW(c, 'tab')) {
      kind = 'tab'
      text = '\t'
    } else if (isW(c, 'br') || isW(c, 'cr')) {
      kind = 'br'
      text = '\n'
    } else if (isW(c, 'noBreakHyphen')) {
      kind = 'text'
      text = '-'
    }
  }
  if (kind === 'other') {
    const hasDrawing = r.getElementsByTagNameNS(W, 'drawing').length + r.getElementsByTagNameNS(W, 'pict').length > 0
    const hasBox = r.getElementsByTagNameNS(W, 'txbxContent').length > 0
    image = hasDrawing && !hasBox
  }
  return { el: r, kind, text, start, end: start + text.length, props, image }
}

function buildPara(p: Element, id: string, part: number): ParaInfo {
  let pos = 0
  const runs = collectRuns(p).map((r) => {
    const info = runInfo(r, pos)
    pos = info.end
    return info
  })
  const pPr = firstW(p, 'pPr')
  const jc = wAttr(pPr && firstW(pPr, 'jc'), 'val') ?? undefined
  const style = wAttr(pPr && firstW(pPr, 'pStyle'), 'val') ?? ''
  return {
    id,
    part,
    el: p,
    runs,
    text: runs.map((r) => r.text).join(''),
    align: jc,
    heading: /heading|t[ií]tulo|title|encabezado/i.test(style),
  }
}

function refresh(p: ParaInfo): ParaInfo {
  return buildPara(p.el, p.id, p.part)
}

function splitAt(p: ParaInfo, pos: number) {
  const r = p.runs.find((x) => x.kind === 'text' && x.start < pos && x.end > pos)
  if (!r) return
  const k = pos - r.start
  const clone = r.el.cloneNode(true) as Element
  const t1 = firstW(r.el, 't')!
  const t2 = firstW(clone, 't')!
  t1.textContent = r.text.slice(0, k)
  t2.textContent = r.text.slice(k)
  setPreserve(t1)
  setPreserve(t2)
  r.el.parentNode!.insertBefore(clone, r.el.nextSibling)
}

// Orden que exige Word dentro de <w:rPr>; el subrayado va antes de estos:
const AFTER_U = new Set(['effect', 'bdr', 'shd', 'fitText', 'vertAlign', 'rtl', 'cs', 'em', 'lang', 'eastAsianLayout', 'specVanish', 'oMath', 'rPrChange'])

function setUnderline(rPr: Element) {
  const existing = firstW(rPr, 'u')
  if (existing) {
    existing.setAttributeNS(W, 'w:val', 'single')
    return
  }
  const u = rPr.ownerDocument.createElementNS(W, 'w:u')
  u.setAttributeNS(W, 'w:val', 'single')
  const before = wKids(rPr).find((c) => AFTER_U.has(c.localName))
  rPr.insertBefore(u, before ?? null)
}

export function paperName(w: number, h: number): string {
  const [a, b] = w < h ? [w, h] : [h, w]
  const near = (x: number, y: number) => Math.abs(x - y) < 0.3
  let name = `${w} × ${h} cm`
  if (near(a, 21.59) && near(b, 27.94)) name = 'Carta'
  else if (near(a, 13.97) && near(b, 21.59)) name = 'Media carta'
  else if (near(a, 21) && near(b, 29.7)) name = 'A4'
  else if (near(a, 21.59) && near(b, 33.02)) name = 'Oficio'
  else if (near(a, 21.59) && near(b, 35.56)) name = 'Oficio (legal)'
  else if (near(a, 14.8) && near(b, 21)) name = 'A5'
  return w > h && !name.includes('×') ? `${name} horizontal` : name
}
