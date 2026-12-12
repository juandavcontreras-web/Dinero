// Crear, duplicar y preparar plantillas.
import { logActivity, saveTemplate } from './db'
import { buildDocx, defaultDesign } from './docx/builder'
import { DocSession } from './docx/session'
import type { Field, Template } from './types'
import { slugKey, uid, uniqueKey } from './util'
import { guessType } from './values'

export function newField(label: string, taken: string[], extra: Partial<Field> = {}): Field {
  const guess = guessType(label)
  const f: Field = {
    id: uid('f'),
    key: uniqueKey(slugKey(label), taken),
    label: label.trim() || 'Campo',
    type: 'texto',
    required: true,
    transform: 'ninguno',
    ...guess,
    ...extra,
  }
  if (f.type === 'fecha' && f.defaultValue == null) f.defaultValue = 'hoy'
  return f
}

function base(name: string): Omit<Template, 'docx' | 'source'> {
  const now = Date.now()
  return {
    id: uid('t'),
    name,
    description: '',
    category: 'General',
    favorite: false,
    fields: [],
    fileNamePattern: '{{plantilla}}',
    version: 1,
    createdAt: now,
    updatedAt: now,
    uses: 0,
  }
}

export async function createFromWord(file: File): Promise<Template> {
  if (!/\.(docx|dotx)$/i.test(file.name)) {
    if (/\.doc$/i.test(file.name)) throw new Error('Ese archivo es .doc (formato viejo). Ábrelo en Word y guárdalo como .docx.')
    throw new Error('Elige un archivo de Word (.docx).')
  }
  const buf = await file.arrayBuffer()
  const session = new DocSession(buf) // valida y ordena el archivo
  const name = file.name.replace(/\.(docx|dotx)$/i, '').replace(/[_]+/g, ' ').trim()
  const t: Template = { ...base(name), source: 'word', docx: session.toArrayBuffer(), originalName: file.name }
  await saveTemplate(t)
  await logActivity('plantilla', `Se importó la plantilla «${t.name}»`, `/disenador/${t.id}`)
  return t
}

export async function createFromScratch(name = 'Plantilla nueva'): Promise<Template> {
  const design = defaultDesign()
  const t: Template = { ...base(name), source: 'cero', design, docx: buildDocx(design) }
  await saveTemplate(t)
  await logActivity('plantilla', `Se creó la plantilla «${t.name}» desde cero`, `/disenador/${t.id}`)
  return t
}

export async function duplicateTemplate(t: Template): Promise<Template> {
  const now = Date.now()
  const copy: Template = {
    ...structuredClone(t),
    id: uid('t'),
    name: `${t.name} (copia)`,
    favorite: false,
    version: 1,
    uses: 0,
    lastUsedAt: undefined,
    createdAt: now,
    updatedAt: now,
  }
  await saveTemplate(copy)
  await logActivity('plantilla', `Se duplicó «${t.name}»`, `/disenador/${copy.id}`)
  return copy
}
