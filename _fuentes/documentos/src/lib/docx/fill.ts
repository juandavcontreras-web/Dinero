// Rellena la plantilla con los datos del formulario (docxtemplater)
// y pone las firmas o imágenes donde está su {{campo}}.
import Docxtemplater from 'docxtemplater'
import PizZip from 'pizzip'
import { DOCX_MIME, base64ToBuf } from '../util'
import { unpackImage, type ImageInput } from '../values'

export class FillError extends Error {}

export function fillDocx(template: ArrayBuffer, data: Record<string, string>, images: ImageInput[] = []): Blob {
  const zip = new PizZip(template)
  if (images.length) placeImages(zip, images)
  let doc: Docxtemplater
  try {
    doc = new Docxtemplater(zip, {
      paragraphLoop: true,
      linebreaks: true,
      delimiters: { start: '{{', end: '}}' },
      nullGetter: () => '',
    })
    doc.render(data)
  } catch (e) {
    throw new FillError(explain(e))
  }
  return doc.getZip().generate({ type: 'blob', mimeType: DOCX_MIME, compression: 'DEFLATE' }) as Blob
}

function explain(e: unknown): string {
  const err = e as { properties?: { errors?: { properties?: { id?: string; xtag?: string; context?: string } }[] } }
  const list = err?.properties?.errors ?? []
  if (list.length) {
    const first = list[0].properties ?? {}
    const tag = first.xtag || first.context || ''
    if (first.id === 'unclosed_tag' || first.id === 'unopened_tag')
      return `Hay unas llaves {{ }} incompletas en el documento${tag ? ` cerca de «${tag}»` : ''}. Revísalas en el diseñador.`
    return `El documento tiene un campo mal escrito${tag ? `: «${tag}»` : ''}. Revísalo en el diseñador.`
  }
  return 'No se pudo rellenar el documento. Revisa la plantilla en el diseñador.'
}

// ---------------- Imágenes ----------------
const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'
const MC = 'http://schemas.openxmlformats.org/markup-compatibility/2006'
const REL_NS = 'http://schemas.openxmlformats.org/package/2006/relationships'
const IMG_REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/image'

function inFallback(el: Element) {
  for (let p = el.parentElement; p; p = p.parentElement) if (p.namespaceURI === MC && p.localName === 'Fallback') return true
  return false
}

function drawingRun(rid: string, id: number, cx: number, cy: number, rPr: Element | null): string {
  const props = rPr ? new XMLSerializer().serializeToString(rPr) : ''
  return (
    `<w:r xmlns:w="${W}" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" ` +
    `xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture" ` +
    `xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">${props}` +
    `<w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${id}" name="Firma ${id}"/>` +
    `<wp:cNvGraphicFramePr><a:graphicFrameLocks noChangeAspect="1"/></wp:cNvGraphicFramePr>` +
    `<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic>` +
    `<pic:nvPicPr><pic:cNvPr id="${id}" name="firma${id}.png"/><pic:cNvPicPr/></pic:nvPicPr>` +
    `<pic:blipFill><a:blip r:embed="${rid}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>` +
    `<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr>` +
    `</pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`
  )
}

/** Cambia cada {{firma}} por la imagen (o la deja vacía si no hay imagen). */
function placeImages(zip: PizZip, images: ImageInput[]) {
  const byTag = new Map(images.map((i) => [i.tag, i]))
  const re = new RegExp(`\\{\\{(${images.map((i) => i.tag).join('|')})\\}\\}`)
  const parts = Object.keys(zip.files).filter((n) => /^word\/(document|header\d*|footer\d*)\.xml$/.test(n))
  const parser = new DOMParser()
  const ser = new XMLSerializer()
  let n = 0
  let usedPng = false
  let usedJpeg = false

  for (const path of parts) {
    const xml = zip.file(path)!.asText()
    if (!re.test(xml)) continue
    const doc = parser.parseFromString(xml, 'application/xml')
    const relsPath = path.replace(/^word\//, 'word/_rels/') + '.rels'
    const relsXml = zip.file(relsPath)?.asText() ?? `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="${REL_NS}"></Relationships>`
    const rels = parser.parseFromString(relsXml, 'application/xml')
    let changed = false

    for (const t of Array.from(doc.getElementsByTagNameNS(W, 't'))) {
      const text = t.textContent ?? ''
      if (!re.test(text)) continue
      const run = t.parentElement
      if (!run || run.namespaceURI !== W || run.localName !== 'r') continue
      const rPr = Array.from(run.children).find((c) => c.localName === 'rPr') ?? null
      const pieces = text.split(new RegExp(`(\\{\\{(?:${images.map((i) => i.tag).join('|')})\\}\\})`))
      const fallback = inFallback(run)
      for (const piece of pieces) {
        if (!piece) continue
        const m = /^\{\{(.+)\}\}$/.exec(piece)
        const img = m ? byTag.get(m[1]) : undefined
        if (img) {
          const data = unpackImage(img.value)
          if (!data || fallback) continue
          n++
          const ext = data.mime === 'image/png' ? 'png' : 'jpeg'
          if (ext === 'png') usedPng = true
          else usedJpeg = true
          const name = `firma_${Date.now().toString(36)}_${n}.${ext}`
          zip.file(`word/media/${name}`, base64ToBuf(data.b64))
          const rid = `rIdFirma${Date.now().toString(36)}${n}`
          const rel = rels.createElementNS(REL_NS, 'Relationship')
          rel.setAttribute('Id', rid)
          rel.setAttribute('Type', IMG_REL)
          rel.setAttribute('Target', `media/${name}`)
          rels.documentElement.appendChild(rel)
          // Tamaño: ancho pedido, sin pasar el alto máximo
          let wCm = img.widthCm
          let hCm = (wCm * data.h) / Math.max(1, data.w)
          if (hCm > img.maxHeightCm) {
            wCm = (wCm * img.maxHeightCm) / hCm
            hCm = img.maxHeightCm
          }
          const frag = parser.parseFromString(drawingRun(rid, 7000 + n, Math.round(wCm * 360000), Math.round(hCm * 360000), rPr), 'application/xml')
          run.parentNode!.insertBefore(doc.importNode(frag.documentElement, true), run)
        } else {
          const nr = run.cloneNode(true) as Element
          for (const c of Array.from(nr.children)) if (c.localName !== 'rPr') c.remove()
          const nt = doc.createElementNS(W, 'w:t')
          nt.setAttributeNS('http://www.w3.org/XML/1998/namespace', 'xml:space', 'preserve')
          nt.textContent = piece
          nr.appendChild(nt)
          run.parentNode!.insertBefore(nr, run)
        }
      }
      run.remove()
      changed = true
    }
    if (changed) {
      zip.file(path, ser.serializeToString(doc))
      zip.file(relsPath, ser.serializeToString(rels))
    }
  }

  // Tipos de archivo de imagen en [Content_Types].xml
  if (usedPng || usedJpeg) {
    let ct = zip.file('[Content_Types].xml')!.asText()
    if (usedPng && !/Extension="png"/i.test(ct)) ct = ct.replace('</Types>', '<Default Extension="png" ContentType="image/png"/></Types>')
    if (usedJpeg && !/Extension="jpeg"/i.test(ct)) ct = ct.replace('</Types>', '<Default Extension="jpeg" ContentType="image/jpeg"/></Types>')
    zip.file('[Content_Types].xml', ct)
  }
}
