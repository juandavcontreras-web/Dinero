// Rellena la plantilla con los datos del formulario (docxtemplater).
import Docxtemplater from 'docxtemplater'
import PizZip from 'pizzip'
import { DOCX_MIME } from '../util'

export class FillError extends Error {}

export function fillDocx(template: ArrayBuffer, data: Record<string, string>): Blob {
  const zip = new PizZip(template)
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
