// Almacenamiento local en el navegador (IndexedDB).
// Todo queda en este equipo; la copia de seguridad se descarga desde Configuración.
import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import type { Activity, GeneratedDoc, Template } from './types'
import { uid } from './util'

interface Schema extends DBSchema {
  templates: { key: string; value: Template }
  docs: { key: string; value: GeneratedDoc; indexes: { createdAt: number; templateId: string } }
  activity: { key: string; value: Activity; indexes: { at: number } }
  settings: { key: string; value: unknown }
}

let dbp: Promise<IDBPDatabase<Schema>> | null = null

function db() {
  if (!dbp) {
    dbp = openDB<Schema>('documentos-db', 1, {
      upgrade(d) {
        d.createObjectStore('templates', { keyPath: 'id' })
        const docs = d.createObjectStore('docs', { keyPath: 'id' })
        docs.createIndex('createdAt', 'createdAt')
        docs.createIndex('templateId', 'templateId')
        const act = d.createObjectStore('activity', { keyPath: 'id' })
        act.createIndex('at', 'at')
        d.createObjectStore('settings')
      },
    })
  }
  return dbp
}

// ---------- Aviso de cambios para que las pantallas se actualicen ----------
type Listener = () => void
const listeners = new Set<Listener>()
export function onDataChange(fn: Listener) {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}
function changed() {
  listeners.forEach((fn) => fn())
}

// ---------- Plantillas ----------
export async function listTemplates(): Promise<Template[]> {
  const all = await (await db()).getAll('templates')
  return all.sort((a, b) => b.updatedAt - a.updatedAt)
}

export async function getTemplate(id: string) {
  return (await db()).get('templates', id)
}

/** Guarda la plantilla. Si cambia el Word o los campos, sube la versión. */
export async function saveTemplate(t: Template, opts: { bumpVersion?: boolean; quiet?: boolean; keepUpdatedAt?: boolean } = {}) {
  const next = { ...t, updatedAt: opts.keepUpdatedAt ? t.updatedAt : Date.now(), version: opts.bumpVersion ? t.version + 1 : t.version }
  await (await db()).put('templates', next)
  if (!opts.quiet) changed()
  return next
}

export async function deleteTemplate(id: string) {
  await (await db()).delete('templates', id)
  changed()
}

// ---------- Documentos generados ----------
export async function listDocs(): Promise<GeneratedDoc[]> {
  const all = await (await db()).getAll('docs')
  return all.sort((a, b) => b.createdAt - a.createdAt)
}

export async function getDoc(id: string) {
  return (await db()).get('docs', id)
}

export async function saveDoc(d: GeneratedDoc) {
  await (await db()).put('docs', d)
  changed()
}

export async function deleteDoc(id: string) {
  await (await db()).delete('docs', id)
  changed()
}

// ---------- Actividad ----------
export async function logActivity(type: Activity['type'], text: string, link?: string) {
  const d = await db()
  await d.put('activity', { id: uid('a'), at: Date.now(), type, text, link })
  const keys = await d.getAllKeysFromIndex('activity', 'at')
  if (keys.length > 300) {
    const tx = d.transaction('activity', 'readwrite')
    for (const k of keys.slice(0, keys.length - 300)) await tx.store.delete(k)
    await tx.done
  }
  changed()
}

export async function listActivity(limit = 12): Promise<Activity[]> {
  const all = await (await db()).getAllFromIndex('activity', 'at')
  return all.reverse().slice(0, limit)
}

// ---------- Ajustes ----------
export async function getSetting<T>(key: string, fallback: T): Promise<T> {
  const v = await (await db()).get('settings', key)
  return (v as T) ?? fallback
}

export async function setSetting(key: string, value: unknown) {
  await (await db()).put('settings', value, key)
  changed()
}

// ---------- Borrar / restaurar ----------
export async function clearAll() {
  const d = await db()
  await Promise.all([d.clear('templates'), d.clear('docs'), d.clear('activity'), d.clear('settings')])
  changed()
}

export async function putMany(templates: Template[], docs: GeneratedDoc[], activity: Activity[]) {
  const d = await db()
  const tx = d.transaction(['templates', 'docs', 'activity'], 'readwrite')
  for (const t of templates) await tx.objectStore('templates').put(t)
  for (const x of docs) await tx.objectStore('docs').put(x)
  for (const a of activity) await tx.objectStore('activity').put(a)
  await tx.done
  changed()
}

export async function listAllActivity() {
  return (await db()).getAll('activity')
}
