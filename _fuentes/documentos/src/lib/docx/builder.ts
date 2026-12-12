// Crea un Word (.docx) desde cero a partir del diseño hecho en el editor visual.
import PizZip from 'pizzip'
import type { Align, DBlock, Design, ImageData, PaperSize } from '../types'
import { base64ToBuf, uid } from '../util'

export const PAPER: Record<Exclude<PaperSize, 'personalizado'>, { label: string; w: number; h: number }> = {
  carta: { label: 'Carta', w: 21.59, h: 27.94 },
  media_carta: { label: 'Media carta', w: 13.97, h: 21.59 },
  a4: { label: 'A4', w: 21, h: 29.7 },
  oficio: { label: 'Oficio', w: 21.59, h: 33.02 },
}

export function defaultDesign(): Design {
  return {
    page: { size: 'carta', widthCm: 21.59, heightCm: 27.94, orientation: 'vertical', margins: { top: 2.5, right: 2.5, bottom: 2.5, left: 2.5 } },
    font: { family: 'Arial', size: 11 },
    header: { text: '', align: 'center', logoWidthCm: 3 },
    footer: { text: '', pageNumbers: false },
    blocks: [
      { id: uid('b'), type: 'titulo', text: 'TÍTULO DEL DOCUMENTO', align: 'center', size: 14 },
      { id: uid('b'), type: 'parrafo', text: 'Escribe aquí el texto. Para poner un dato que se llena después usa el botón «Insertar campo».', align: 'both', size: 0 },
    ],
  }
}

const tw = (cm: number) => Math.round(cm * 566.929)
const emu = (cm: number) => Math.round(cm * 360000)

function esc(s: string) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

const NS =
  'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" ' +
  'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" ' +
  'xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" ' +
  'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" ' +
  'xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"'

interface RunStyle {
  b?: boolean
  i?: boolean
  sz?: number // puntos
  color?: string
}

function rPr(s: RunStyle) {
  const parts: string[] = []
  if (s.b) parts.push('<w:b/><w:bCs/>')
  if (s.i) parts.push('<w:i/><w:iCs/>')
  if (s.color) parts.push(`<w:color w:val="${s.color}"/>`)
  if (s.sz) parts.push(`<w:sz w:val="${Math.round(s.sz * 2)}"/><w:szCs w:val="${Math.round(s.sz * 2)}"/>`)
  return parts.length ? `<w:rPr>${parts.join('')}</w:rPr>` : ''
}

/** Texto con **negrita** y saltos de línea -> runs de Word. */
function runs(text: string, base: RunStyle): string {
  let out = ''
  const pieces = text.split(/(\*\*)/)
  let bold = !!base.b
  for (const piece of pieces) {
    if (piece === '**') {
      bold = !bold
      continue
    }
    const lines = piece.split('\n')
    lines.forEach((line, i) => {
      if (i > 0) out += `<w:r>${rPr({ ...base, b: bold })}<w:br/></w:r>`
      if (line) out += `<w:r>${rPr({ ...base, b: bold })}<w:t xml:space="preserve">${esc(line)}</w:t></w:r>`
    })
  }
  return out
}

function para(inner: string, opts: { align?: Align; before?: number; after?: number; keepNext?: boolean } = {}) {
  const pPr: string[] = []
  if (opts.keepNext) pPr.push('<w:keepNext/>')
  if (opts.before != null || opts.after != null)
    pPr.push(`<w:spacing w:before="${opts.before ?? 0}" w:after="${opts.after ?? 120}"/>`)
  if (opts.align) pPr.push(`<w:jc w:val="${opts.align}"/>`)
  return `<w:p>${pPr.length ? `<w:pPr>${pPr.join('')}</w:pPr>` : ''}${inner}</w:p>`
}

interface Media {
  rels: string[]
  files: { name: string; data: ArrayBuffer }[]
}

let imgCounter = 1

function imageRun(img: ImageData, widthCm: number, media: Media, relPrefix: string): string {
  const n = imgCounter++
  const ext = img.mime === 'image/png' ? 'png' : 'jpeg'
  const name = `imagen${n}.${ext}`
  const rid = `${relPrefix}${n}`
  media.files.push({ name, data: base64ToBuf(img.data) })
  media.rels.push(`<Relationship Id="${rid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/${name}"/>`)
  const cx = emu(widthCm)
  const cy = Math.round((cx * img.h) / Math.max(1, img.w))
  return (
    `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/>` +
    `<wp:docPr id="${n}" name="Imagen ${n}"/><wp:cNvGraphicFramePr><a:graphicFrameLocks noChangeAspect="1"/></wp:cNvGraphicFramePr>` +
    `<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic>` +
    `<pic:nvPicPr><pic:cNvPr id="${n}" name="${name}"/><pic:cNvPicPr/></pic:nvPicPr>` +
    `<pic:blipFill><a:blip r:embed="${rid}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>` +
    `<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr>` +
    `</pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`
  )
}

function borders(on: boolean) {
  const v = on ? 'single' : 'nil'
  const one = (side: string) => `<w:${side} w:val="${v}" w:sz="4" w:space="0" w:color="000000"/>`
  return `<w:tblBorders>${['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(one).join('')}</w:tblBorders>`
}

function table(cols: number[], rows: string[][], contentW: number, opts: { borders: boolean; header?: boolean; cell?: (text: string, r: number, c: number) => string }) {
  const total = cols.reduce((a, b) => a + b, 0) || 1
  const widths = cols.map((c) => Math.floor((c / total) * contentW))
  let xml = `<w:tbl><w:tblPr><w:tblW w:w="${contentW}" w:type="dxa"/><w:tblLayout w:type="fixed"/>${borders(opts.borders)}<w:tblCellMar><w:left w:w="85" w:type="dxa"/><w:right w:w="85" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>`
  xml += widths.map((w) => `<w:gridCol w:w="${w}"/>`).join('') + '</w:tblGrid>'
  rows.forEach((row, ri) => {
    const head = opts.header && ri === 0
    xml += `<w:tr>${head ? '<w:trPr><w:tblHeader/></w:trPr>' : ''}`
    widths.forEach((w, ci) => {
      const text = row[ci] ?? ''
      xml += `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/>${head ? '<w:shd w:val="clear" w:color="auto" w:fill="DCE6F2"/>' : ''}</w:tcPr>`
      xml += opts.cell ? opts.cell(text, ri, ci) : para(runs(text, { b: head }), { after: 0, before: 0 })
      xml += '</w:tc>'
    })
    xml += '</w:tr>'
  })
  return xml + '</w:tbl>'
}

function blockXml(b: DBlock, contentW: number, media: Media, baseSize: number): string {
  switch (b.type) {
    case 'titulo':
      return para(runs(b.text, { b: true, sz: b.size || 14 }), { align: b.align, before: 120, after: 240, keepNext: true })
    case 'parrafo':
      return para(runs(b.text, { sz: b.size || undefined }), { align: b.align, after: 160 })
    case 'tabla': {
      const cols = b.widths.length ? b.widths : (b.rows[0] ?? ['']).map(() => 1)
      return table(cols, b.rows, contentW, { borders: b.borders, header: b.header }) + para('', { after: 120 })
    }
    case 'imagen':
      if (!b.img) return ''
      return para(imageRun(b.img, Math.min(b.widthCm, contentW / 566.929), media, 'rIdImg'), { align: b.align, after: 160 })
    case 'firmas': {
      const labels = b.labels.length ? b.labels : ['Firma']
      const line = '_____________________________'
      const cell = (label: string) =>
        para(runs(line, {}), { align: 'center', before: 720, after: 0 }) + para(runs(label, { sz: baseSize }), { align: 'center', after: 0 })
      if (labels.length === 1) return cell(labels[0])
      return table(labels.map(() => 1), [labels], contentW, { borders: false, cell: (t) => cell(t) }) + para('', { after: 0 })
    }
    case 'espacio':
      return Array.from({ length: Math.max(1, b.lines) }, () => para('', { after: 0 })).join('')
    case 'salto':
      return '<w:p><w:r><w:br w:type="page"/></w:r></w:p>'
  }
}

export function pageTwips(d: Design) {
  let w = d.page.widthCm
  let h = d.page.heightCm
  if (d.page.orientation === 'horizontal' ? w < h : w > h) [w, h] = [h, w]
  return { w: tw(w), h: tw(h), landscape: d.page.orientation === 'horizontal' }
}

export function buildDocx(d: Design): ArrayBuffer {
  imgCounter = 1
  const zip = new PizZip()
  const pg = pageTwips(d)
  const m = d.page.margins
  const contentW = pg.w - tw(m.left) - tw(m.right)
  const docMedia: Media = { rels: [], files: [] }
  const hdrMedia: Media = { rels: [], files: [] }

  const body = d.blocks.map((b) => blockXml(b, contentW, docMedia, d.font.size)).join('')
  const hasHeader = !!(d.header.text.trim() || d.header.logo)
  const hasFooter = !!(d.footer.text.trim() || d.footer.pageNumbers)

  const sect =
    `<w:sectPr>${hasHeader ? '<w:headerReference w:type="default" r:id="rIdHeader1"/>' : ''}` +
    `${hasFooter ? '<w:footerReference w:type="default" r:id="rIdFooter1"/>' : ''}` +
    `<w:pgSz w:w="${pg.w}" w:h="${pg.h}"${pg.landscape ? ' w:orient="landscape"' : ''}/>` +
    `<w:pgMar w:top="${tw(m.top)}" w:right="${tw(m.right)}" w:bottom="${tw(m.bottom)}" w:left="${tw(m.left)}" w:header="425" w:footer="425" w:gutter="0"/>` +
    `</w:sectPr>`

  zip.file(
    'word/document.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ${NS}><w:body>${body}${sect}</w:body></w:document>`,
  )

  // Encabezado
  if (hasHeader) {
    let inner = ''
    if (d.header.logo) {
      const logoW = Math.min(d.header.logoWidthCm, 8)
      const logoCol = tw(logoW + 0.4)
      const logo = para(imageRun(d.header.logo, logoW, hdrMedia, 'rIdHImg'), { align: 'left', after: 0 })
      const text = para(runs(d.header.text, { b: true }), { align: d.header.align, after: 0 })
      inner =
        `<w:tbl><w:tblPr><w:tblW w:w="${contentW}" w:type="dxa"/><w:tblLayout w:type="fixed"/>${borders(false)}</w:tblPr>` +
        `<w:tblGrid><w:gridCol w:w="${logoCol}"/><w:gridCol w:w="${contentW - logoCol}"/></w:tblGrid><w:tr>` +
        `<w:tc><w:tcPr><w:tcW w:w="${logoCol}" w:type="dxa"/><w:vAlign w:val="center"/></w:tcPr>${logo}</w:tc>` +
        `<w:tc><w:tcPr><w:tcW w:w="${contentW - logoCol}" w:type="dxa"/><w:vAlign w:val="center"/></w:tcPr>${text}</w:tc>` +
        `</w:tr></w:tbl>${para('', { after: 0 })}`
    } else {
      inner = para(runs(d.header.text, { b: true }), { align: d.header.align, after: 120 })
    }
    zip.file('word/header1.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:hdr ${NS}>${inner}</w:hdr>`)
    zip.file(
      'word/_rels/header1.xml.rels',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${hdrMedia.rels.join('')}</Relationships>`,
    )
  }

  // Pie de página
  if (hasFooter) {
    let inner = d.footer.text.trim() ? runs(d.footer.text, { sz: 8 }) : ''
    if (d.footer.pageNumbers) {
      const f = (instr: string) => `<w:fldSimple w:instr=" ${instr} "><w:r>${rPr({ sz: 8 })}<w:t>1</w:t></w:r></w:fldSimple>`
      const t = (s: string) => `<w:r>${rPr({ sz: 8 })}<w:t xml:space="preserve">${s}</w:t></w:r>`
      inner += (inner ? `<w:r>${rPr({ sz: 8 })}<w:br/></w:r>` : '') + t('Página ') + f('PAGE') + t(' de ') + f('NUMPAGES')
    }
    zip.file('word/footer1.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:ftr ${NS}>${para(inner, { align: 'center', after: 0 })}</w:ftr>`)
  }

  // Estilos: letra y tamaño por defecto
  const font = esc(d.font.family)
  const sz = Math.round(d.font.size * 2)
  zip.file(
    'word/styles.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">` +
      `<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="${font}" w:hAnsi="${font}" w:eastAsia="${font}" w:cs="${font}"/><w:sz w:val="${sz}"/><w:szCs w:val="${sz}"/><w:lang w:val="es-CO"/></w:rPr></w:rPrDefault>` +
      `<w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="264" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>` +
      `<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>` +
      `<w:style w:type="table" w:default="1" w:styleId="TablaNormal"><w:name w:val="Normal Table"/><w:tblPr><w:tblInd w:w="0" w:type="dxa"/><w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:left w:w="108" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:right w:w="108" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style>` +
      `</w:styles>`,
  )
  zip.file(
    'word/settings.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:settings xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:defaultTabStop w:val="708"/><w:characterSpacingControl w:val="doNotCompress"/><w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat></w:settings>`,
  )

  const docRels = [
    '<Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>',
    '<Relationship Id="rIdSettings" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/settings" Target="settings.xml"/>',
    ...(hasHeader ? ['<Relationship Id="rIdHeader1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header1.xml"/>'] : []),
    ...(hasFooter ? ['<Relationship Id="rIdFooter1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/>'] : []),
    ...docMedia.rels,
  ]
  zip.file(
    'word/_rels/document.xml.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${docRels.join('')}</Relationships>`,
  )
  for (const f of [...docMedia.files, ...hdrMedia.files]) zip.file(`word/media/${f.name}`, f.data)

  const overrides = [
    ['/word/document.xml', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml'],
    ['/word/styles.xml', 'application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml'],
    ['/word/settings.xml', 'application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml'],
    ['/docProps/core.xml', 'application/vnd.openxmlformats-package.core-properties+xml'],
    ['/docProps/app.xml', 'application/vnd.openxmlformats-officedocument.extended-properties+xml'],
    ...(hasHeader ? [['/word/header1.xml', 'application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml']] : []),
    ...(hasFooter ? [['/word/footer1.xml', 'application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml']] : []),
  ]
  zip.file(
    '[Content_Types].xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
      `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>` +
      `<Default Extension="png" ContentType="image/png"/><Default Extension="jpeg" ContentType="image/jpeg"/>` +
      overrides.map(([p, c]) => `<Override PartName="${p}" ContentType="${c}"/>`).join('') +
      `</Types>`,
  )
  zip.file(
    '_rels/.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
      `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>` +
      `<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>` +
      `<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/>` +
      `</Relationships>`,
  )
  const now = new Date().toISOString().replace(/\.\d+Z$/, 'Z')
  zip.file(
    'docProps/core.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">` +
      `<dc:title>Plantilla</dc:title><dc:creator>Documentos</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${now}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${now}</dcterms:modified></cp:coreProperties>`,
  )
  zip.file(
    'docProps/app.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>Documentos</Application></Properties>`,
  )
  return zip.generate({ type: 'arraybuffer', compression: 'DEFLATE' })
}

/** Lee una imagen subida, la achica si es muy grande y la deja en PNG o JPEG. */
export async function loadImage(file: File): Promise<ImageData> {
  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => {
      const i = new Image()
      i.onload = () => res(i)
      i.onerror = () => rej(new Error('No se pudo leer la imagen.'))
      i.src = url
    })
    const max = 1400
    const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight))
    const w = Math.max(1, Math.round(img.naturalWidth * scale))
    const h = Math.max(1, Math.round(img.naturalHeight * scale))
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d')!
    const jpeg = file.type === 'image/jpeg'
    if (jpeg) {
      ctx.fillStyle = '#fff'
      ctx.fillRect(0, 0, w, h)
    }
    ctx.drawImage(img, 0, 0, w, h)
    const mime = jpeg ? 'image/jpeg' : 'image/png'
    const dataUrl = canvas.toDataURL(mime, 0.9)
    return { data: dataUrl.split(',')[1], mime, w, h }
  } finally {
    URL.revokeObjectURL(url)
  }
}
