// Copia de seguridad: todo en un archivo .json que se puede guardar en el PC o en el correo.
import { listAllActivity, listDocs, listTemplates, putMany } from './db'
import type { Activity, GeneratedDoc, Template } from './types'
import { base64ToBuf, bufToBase64 } from './util'

interface Backup {
  app: 'documentos'
  formato: 1
  creado: string
  templates: (Omit<Template, 'docx' | 'refPdf'> & { docx: string; refPdf?: string })[]
  docs: (Omit<GeneratedDoc, 'blob'> & { blob: string })[]
  activity: Activity[]
}

export async function exportBackup(includeDocs: boolean): Promise<Blob> {
  const templates = await listTemplates()
  const docs = includeDocs ? await listDocs() : []
  const data: Backup = {
    app: 'documentos',
    formato: 1,
    creado: new Date().toISOString(),
    templates: await Promise.all(
      templates.map(async (t) => ({
        ...t,
        docx: bufToBase64(t.docx),
        refPdf: t.refPdf ? bufToBase64(await t.refPdf.arrayBuffer()) : undefined,
      })),
    ),
    docs: await Promise.all(docs.map(async (d) => ({ ...d, blob: bufToBase64(await d.blob.arrayBuffer()) }))),
    activity: includeDocs ? await listAllActivity() : [],
  }
  return new Blob([JSON.stringify(data)], { type: 'application/json' })
}

export async function importBackup(file: File): Promise<{ templates: number; docs: number }> {
  let data: Backup
  try {
    data = JSON.parse(await file.text())
  } catch {
    throw new Error('Ese archivo no es una copia de seguridad válida.')
  }
  if (data?.app !== 'documentos' || !Array.isArray(data.templates)) throw new Error('Ese archivo no es una copia de esta plataforma.')
  const templates: Template[] = data.templates.map((t) => ({
    ...t,
    docx: base64ToBuf(t.docx),
    refPdf: t.refPdf ? new Blob([base64ToBuf(t.refPdf)], { type: 'application/pdf' }) : undefined,
  }))
  const docs: GeneratedDoc[] = (data.docs ?? []).map((d) => ({
    ...d,
    blob: new Blob([base64ToBuf(d.blob)], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }),
  }))
  await putMany(templates, docs, data.activity ?? [])
  return { templates: templates.length, docs: docs.length }
}
