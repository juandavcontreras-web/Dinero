// Convierte lo que escribe el usuario en el texto que va dentro del Word,
// valida el formulario y arma el nombre del archivo.
import type { Field, FieldType, FieldValue, Presets, Template } from './types'
import { safeFileName, todayISO } from './util'

export const TYPE_LABEL: Record<FieldType, string> = {
  texto: 'Texto corto',
  parrafo: 'Párrafo',
  numero: 'Número',
  fecha: 'Fecha',
  lista: 'Lista desplegable',
  casilla: 'Casilla (sí / no)',
  multiple: 'Opción múltiple',
  imagen: 'Firma o imagen',
}

/** Formas de escribir un mismo dato dentro del documento: {{campo__variante}} */
export const VARIANTS: Record<FieldType, { id: string; label: string }[]> = {
  texto: [
    { id: '', label: 'Tal como se escribe' },
    { id: 'mayus', label: 'EN MAYÚSCULAS' },
  ],
  parrafo: [{ id: '', label: 'Tal como se escribe' }],
  numero: [
    { id: '', label: 'Número' },
    { id: 'letras', label: 'En letras' },
  ],
  fecha: [
    { id: '', label: 'Fecha completa' },
    { id: 'largo', label: '12 de diciembre de 2026' },
    { id: 'dia', label: 'Solo el día' },
    { id: 'mes', label: 'Mes en palabras' },
    { id: 'mesnum', label: 'Mes en número' },
    { id: 'anio', label: 'Solo el año' },
  ],
  lista: [
    { id: '', label: 'Tal como se elige' },
    { id: 'mayus', label: 'EN MAYÚSCULAS' },
  ],
  casilla: [{ id: '', label: 'Marca' }],
  multiple: [{ id: '', label: 'Opciones separadas por coma' }],
  imagen: [{ id: '', label: 'Imagen' }],
}

/** Variantes de un campo; las listas suman una casilla por cada opción ({{campo__op1}}, {{campo__op2}}…). */
export function variantsFor(f: Pick<Field, 'type' | 'options'>): { id: string; label: string }[] {
  const base = VARIANTS[f.type]
  if ((f.type === 'lista' || f.type === 'multiple') && f.options?.length)
    return [...base, ...f.options.map((o, i) => ({ id: `op${i + 1}`, label: `Casilla «${o}»` }))]
  return base
}

export function tagFor(key: string, variant = '') {
  return variant ? `${key}__${variant}` : key
}

export function splitTag(tag: string): { key: string; variant: string } {
  const i = tag.indexOf('__')
  return i < 0 ? { key: tag, variant: '' } : { key: tag.slice(0, i), variant: tag.slice(i + 2) }
}

export function tagLabel(tag: string, fields: Field[]): string {
  const { key, variant } = splitTag(tag)
  const f = fields.find((x) => x.key === key)
  if (!f) return tag
  if (!variant) return f.label
  const v = variantsFor(f).find((x) => x.id === variant)
  return `${f.label} · ${v ? v.label.charAt(0).toLowerCase() + v.label.slice(1) : variant}`
}

// ---------------- Números en letras ----------------
const UNI = [
  '', 'uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez', 'once', 'doce', 'trece',
  'catorce', 'quince', 'dieciséis', 'diecisiete', 'dieciocho', 'diecinueve', 'veinte', 'veintiuno', 'veintidós',
  'veintitrés', 'veinticuatro', 'veinticinco', 'veintiséis', 'veintisiete', 'veintiocho', 'veintinueve',
]
const DEC = ['', '', '', 'treinta', 'cuarenta', 'cincuenta', 'sesenta', 'setenta', 'ochenta', 'noventa']
const CEN = [
  '', 'ciento', 'doscientos', 'trescientos', 'cuatrocientos', 'quinientos', 'seiscientos', 'setecientos',
  'ochocientos', 'novecientos',
]

function tens(n: number): string {
  if (n < 30) return UNI[n]
  const d = Math.floor(n / 10)
  const u = n % 10
  return DEC[d] + (u ? ' y ' + UNI[u] : '')
}

function hundreds(n: number): string {
  if (n === 100) return 'cien'
  const c = Math.floor(n / 100)
  const r = n % 100
  return [CEN[c], r ? tens(r) : ''].filter(Boolean).join(' ')
}

/** "veintiuno" -> "veintiún", "uno" -> "un" cuando va antes de mil / millones */
function apocope(s: string) {
  return s.replace(/veintiuno$/, 'veintiún').replace(/uno$/, 'un')
}

function belowMillion(n: number): string {
  const th = Math.floor(n / 1000)
  const u = n % 1000
  const parts: string[] = []
  if (th) parts.push(th === 1 ? 'mil' : apocope(hundreds(th)) + ' mil')
  if (u) parts.push(hundreds(u))
  return parts.join(' ')
}

export function numberToWords(n: number): string {
  n = Math.floor(Math.abs(n))
  if (n === 0) return 'cero'
  if (n >= 1e12) return String(n)
  const mill = Math.floor(n / 1e6)
  const rest = n % 1e6
  const parts: string[] = []
  if (mill) parts.push(mill === 1 ? 'un millón' : apocope(belowMillion(mill)) + ' millones')
  if (rest) parts.push(belowMillion(rest))
  return parts.join(' ')
}

export function parseNumber(raw: string): number | null {
  const s = raw.trim().replace(/\s|\$/g, '')
  if (!s) return null
  // Acepta 1.234.567,89 (Colombia) y 1234567.89
  let norm = s
  if (/,\d{1,2}$/.test(s)) norm = s.replace(/\./g, '').replace(',', '.')
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) norm = s.replace(/\./g, '')
  else norm = s.replace(/,/g, '')
  const n = Number(norm)
  return Number.isFinite(n) ? n : null
}

function moneyWords(n: number): string {
  const ent = Math.floor(n)
  const cents = Math.round((n - ent) * 100)
  let w = numberToWords(ent)
  w = apocope(w)
  w += ent > 0 && ent % 1e6 === 0 ? ' de pesos' : ent === 1 ? ' peso' : ' pesos'
  if (cents) w += ` con ${apocope(numberToWords(cents))} centavos`
  return w
}

// ---------------- Fechas ----------------
export const MESES = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre',
  'diciembre',
]

function parseISO(v: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v)
  if (!m) return null
  return { y: m[1], m: m[2], d: m[3], mi: Number(m[2]) - 1, di: Number(m[3]) }
}

function formatDate(v: string, format: Field['dateFormat'], variant: string) {
  const p = parseISO(v)
  if (!p) return v
  const largo = `${p.di} de ${MESES[p.mi]} de ${p.y}`
  switch (variant) {
    case 'dia':
      return p.d
    case 'mes':
      return MESES[p.mi]
    case 'mesnum':
      return p.m
    case 'anio':
      return p.y
    case 'largo':
      return largo
  }
  switch (format) {
    case 'dd-mm-aaaa':
      return `${p.d}-${p.m}-${p.y}`
    case 'largo':
      return largo
    case 'aaaa-mm-dd':
      return v
    default:
      return `${p.d}/${p.m}/${p.y}`
  }
}

function applyTransform(s: string, t: Field['transform']) {
  if (t === 'mayusculas') return s.toLocaleUpperCase('es')
  if (t === 'titulo')
    return s.toLocaleLowerCase('es').replace(/(^|[\s(\-"'])(\p{L})/gu, (_, a, b) => a + b.toLocaleUpperCase('es'))
  return s
}

// ---------------- Valores ----------------
export function defaultValueFor(f: Field): FieldValue {
  const d = f.defaultValue ?? ''
  switch (f.type) {
    case 'fecha':
      return d === 'hoy' ? todayISO() : d
    case 'casilla':
      return d === 'si'
    case 'multiple':
      return d ? d.split('\n').filter(Boolean) : []
    default:
      return d
  }
}

export function initialValues(fields: Field[], prev?: Record<string, FieldValue>, last?: Record<string, FieldValue>) {
  const out: Record<string, FieldValue> = {}
  for (const f of fields) {
    if (f.locked) out[f.key] = defaultValueFor(f)
    else if (prev && f.key in prev) out[f.key] = prev[f.key]
    else if (f.keepLast && last && f.key in last && !isEmpty(last[f.key])) out[f.key] = last[f.key]
    else out[f.key] = defaultValueFor(f)
  }
  return out
}

/** Guarda lo último usado en los campos marcados con «recordar lo último». */
export function updateLastValues(fields: Field[], last: Record<string, FieldValue> | undefined, values: Record<string, FieldValue>) {
  const next = { ...(last ?? {}) }
  for (const f of fields) if (f.keepLast && f.key in values) next[f.key] = values[f.key]
  return next
}

// ---------------- Imágenes y firmas ----------------
// Se guardan como texto: "img:ANCHO:ALTO:data:image/png;base64,...."
export function packImage(dataUrl: string, w: number, h: number) {
  return `img:${Math.round(w)}:${Math.round(h)}:${dataUrl}`
}

export function unpackImage(v: FieldValue | undefined): { dataUrl: string; w: number; h: number; mime: string; b64: string } | null {
  if (typeof v !== 'string' || !v.startsWith('img:')) return null
  const m = /^img:(\d+):(\d+):(data:(image\/(?:png|jpeg));base64,(.+))$/s.exec(v)
  if (!m) return null
  return { w: Number(m[1]), h: Number(m[2]), dataUrl: m[3], mime: m[4], b64: m[5] }
}

export interface ImageInput {
  tag: string
  value: string
  widthCm: number
  maxHeightCm: number
}

export function imageInputs(fields: Field[], values: Record<string, FieldValue>): ImageInput[] {
  return fields
    .filter((f) => f.type === 'imagen')
    .map((f) => {
      const v = f.locked ? defaultValueFor(f) : values[f.key]
      return { tag: f.key, value: typeof v === 'string' ? v : '', widthCm: f.imageWidthCm ?? 4.5, maxHeightCm: f.imageMaxHeightCm ?? 2.2 }
    })
}

function asText(v: FieldValue | undefined): string {
  if (v == null) return ''
  if (Array.isArray(v)) return v.join(', ')
  if (typeof v === 'boolean') return v ? 'Sí' : ''
  return v
}

/** Texto final de un campo en una variante. */
export function renderValue(f: Field, v: FieldValue | undefined, variant = ''): string {
  // Casilla de una opción de la lista: marcada si esa opción fue elegida
  const op = /^op(\d+)$/.exec(variant)
  if (op && (f.type === 'lista' || f.type === 'multiple')) {
    const opt = f.options?.[Number(op[1]) - 1]
    const on = opt != null && (Array.isArray(v) ? v.includes(opt) : v === opt)
    return on ? (f.checkedText ?? '☑') : (f.uncheckedText ?? '☐')
  }
  let out = ''
  switch (f.type) {
    case 'imagen':
      return ''
    case 'casilla':
      out = v === true ? (f.checkedText ?? 'X') : (f.uncheckedText ?? '')
      break
    case 'multiple':
      out = Array.isArray(v) ? v.join(', ') : asText(v)
      break
    case 'fecha':
      out = typeof v === 'string' && v ? formatDate(v, f.dateFormat, variant) : ''
      break
    case 'numero': {
      const raw = asText(v)
      const n = parseNumber(raw)
      if (n == null) {
        out = raw
        break
      }
      if (variant === 'letras') {
        out = f.numberFormat === 'moneda' ? moneyWords(n) : numberToWords(n)
        break
      }
      const dec = f.decimals ?? (f.numberFormat === 'moneda' ? 0 : 2)
      if (f.numberFormat === 'miles' || f.numberFormat === 'moneda') {
        const s = n.toLocaleString('es-CO', { minimumFractionDigits: 0, maximumFractionDigits: dec })
        out = f.numberFormat === 'moneda' ? `$ ${s}` : s
      } else out = raw
      break
    }
    default:
      out = asText(v)
  }
  if (variant === 'mayus') return out.toLocaleUpperCase('es')
  return applyTransform(out, f.transform)
}

/** Datos para docxtemplater: cada campo con todas sus variantes. */
export function buildData(fields: Field[], values: Record<string, FieldValue>): Record<string, string> {
  const data: Record<string, string> = {}
  for (const f of fields) {
    const v = f.locked ? defaultValueFor(f) : values[f.key]
    for (const variant of variantsFor(f)) data[tagFor(f.key, variant.id)] = renderValue(f, v, variant.id)
  }
  return data
}

/** Valores de ejemplo para ver cómo queda la plantilla. */
export function sampleValues(fields: Field[]): Record<string, FieldValue> {
  const out: Record<string, FieldValue> = {}
  for (const f of fields) {
    const d = defaultValueFor(f)
    const has = Array.isArray(d) ? d.length > 0 : d !== '' && d !== false
    if (has) {
      out[f.key] = d
      continue
    }
    switch (f.type) {
      case 'fecha':
        out[f.key] = todayISO()
        break
      case 'numero':
        out[f.key] = '1250000'
        break
      case 'casilla':
        out[f.key] = true
        break
      case 'lista':
        out[f.key] = f.options?.[0] ?? f.label
        break
      case 'multiple':
        out[f.key] = (f.options ?? []).slice(0, 2)
        break
      case 'imagen':
        out[f.key] = ''
        break
      default:
        out[f.key] = f.label
    }
  }
  return out
}

export function isEmpty(v: FieldValue | undefined) {
  if (v == null) return true
  if (Array.isArray(v)) return v.length === 0
  if (typeof v === 'boolean') return false
  return v.trim() === ''
}

export function validate(fields: Field[], values: Record<string, FieldValue>): Record<string, string> {
  const errors: Record<string, string> = {}
  for (const f of fields) {
    if (f.locked) continue
    const v = values[f.key]
    if (f.type === 'casilla') continue
    if (isEmpty(v)) {
      if (f.required) errors[f.key] = 'Este dato es obligatorio.'
      continue
    }
    const s = asText(v)
    if (f.type === 'numero') {
      const n = parseNumber(s)
      if (n == null) errors[f.key] = 'Escribe solo un número.'
      else if (f.min != null && n < f.min) errors[f.key] = `Debe ser mínimo ${f.min}.`
      else if (f.max != null && n > f.max) errors[f.key] = `Debe ser máximo ${f.max}.`
    }
    if ((f.type === 'texto' || f.type === 'parrafo') && f.onlyDigits && !/^\d+$/.test(s.trim()))
      errors[f.key] = 'Escribe solo números, sin puntos ni espacios.'
    if ((f.type === 'texto' || f.type === 'parrafo') && f.maxLength && s.length > f.maxLength)
      errors[f.key] = `Máximo ${f.maxLength} caracteres (llevas ${s.length}).`
    if (f.type === 'fecha' && !parseISO(s)) errors[f.key] = 'Elige una fecha válida.'
    if (f.type === 'lista' && f.options?.length && !f.options.includes(s)) errors[f.key] = 'Elige una opción de la lista.'
  }
  return errors
}

export function resolveFileName(t: Template, data: Record<string, string>): string {
  const pattern = t.fileNamePattern?.trim() || '{{plantilla}}'
  const name = pattern.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_, k: string) =>
    k === 'plantilla' ? t.name : (data[k] ?? ''),
  )
  return safeFileName(name.replace(/\s*-\s*$/, '').replace(/^\s*-\s*/, '')) + '.docx'
}

export function summaryOf(fields: Field[], values: Record<string, FieldValue>): string {
  const parts: string[] = []
  for (const f of fields) {
    if (f.type !== 'texto' && f.type !== 'numero') continue
    const s = asText(values[f.key]).trim()
    if (s) parts.push(s)
    if (parts.length === 2) break
  }
  return parts.join(' · ')
}

/** Adivina el tipo de campo por su nombre. */
export function guessType(label: string): Partial<Field> {
  const l = label.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  if (/^firma/.test(l)) return { type: 'imagen', required: false }
  if (/fecha|dia de|vigencia/.test(l)) return { type: 'fecha', dateFormat: 'dd/mm/aaaa' }
  if (/tipo de (documento|identificacion)/.test(l))
    return {
      type: 'lista',
      options: ['Cédula de ciudadanía', 'Tarjeta de identidad', 'Registro civil', 'Cédula de extranjería', 'Pasaporte', 'PPT'],
    }
  if (/valor|monto|salario|precio|total|suma|pesos/.test(l)) return { type: 'numero', numberFormat: 'moneda' }
  if (/cantidad|edad|numero de (horas|dias|meses)/.test(l)) return { type: 'numero', numberFormat: 'simple' }
  if (/observacion|descripcion|detalle|motivo|funciones/.test(l)) return { type: 'parrafo' }
  if (/^(sexo|genero)$/.test(l)) return { type: 'lista', options: ['Femenino', 'Masculino'] }
  return { type: 'texto' }
}

/** Campos comunes para agregar con un clic. */
export const COMMON_FIELDS: Omit<Field, 'id' | 'key'>[] = [
  { label: 'Nombres y apellidos', type: 'texto', required: true, transform: 'ninguno' },
  {
    label: 'Tipo de documento',
    type: 'lista',
    required: true,
    options: ['Cédula de ciudadanía', 'Tarjeta de identidad', 'Registro civil', 'Cédula de extranjería', 'Pasaporte', 'PPT'],
    defaultValue: 'Cédula de ciudadanía',
  },
  { label: 'Número de identificación', type: 'texto', required: true, onlyDigits: true },
  { label: 'Fecha', type: 'fecha', required: true, defaultValue: 'hoy', dateFormat: 'dd/mm/aaaa' },
  { label: 'Cargo', type: 'texto', required: false },
  { label: 'Área', type: 'texto', required: false },
  { label: 'Dirección', type: 'texto', required: false },
  { label: 'Teléfono', type: 'texto', required: false },
  { label: 'Correo electrónico', type: 'texto', required: false },
  { label: 'Observaciones', type: 'parrafo', required: false },
]

// ---------------- Datos que se recuerdan según una opción ----------------

/** Clave con la que se guardan los datos: "Miopía" o "Astigmatismo + Miopía". */
export function presetKey(f: Field, v: FieldValue | undefined): string {
  if (f.type === 'lista') return typeof v === 'string' ? v.trim() : ''
  if (f.type === 'multiple' && Array.isArray(v)) {
    const order = f.options ?? []
    return [...v].sort((a, b) => order.indexOf(a) - order.indexOf(b)).join(' + ')
  }
  return ''
}

/** "Miopía", "Miopía y astigmatismo", "Miopía, astigmatismo y presbicia" */
export function optionText(f: Field, v: FieldValue | undefined): string {
  const list = f.type === 'multiple' && Array.isArray(v) ? presetKey(f, v).split(' + ').filter(Boolean) : typeof v === 'string' && v ? [v] : []
  if (!list.length) return ''
  const rest = list.slice(1).map((x) => x.toLocaleLowerCase('es'))
  if (!rest.length) return list[0]
  return `${[list[0], ...rest.slice(0, -1)].join(', ')} y ${rest[rest.length - 1]}`
}

export function sameValue(a: FieldValue | undefined, b: FieldValue | undefined) {
  return JSON.stringify(a ?? '') === JSON.stringify(b ?? '')
}

export function isDriver(f: Field) {
  return (f.type === 'lista' || f.type === 'multiple') && !!(f.remember?.length || f.writeTo)
}

/**
 * Al cambiar una opción que controla otros campos: pone lo guardado para esa opción.
 * "auto" lleva lo que se llenó solo antes, para poder limpiarlo sin borrar lo que escribió la persona.
 */
export function applyPreset(
  fields: Field[],
  presets: Presets | undefined,
  driver: Field,
  values: Record<string, FieldValue>,
  auto: Record<string, FieldValue>,
): { values: Record<string, FieldValue>; auto: Record<string, FieldValue> } {
  const key = presetKey(driver, values[driver.key])
  const saved = key ? presets?.[driver.key]?.[key] : undefined
  const out = { ...values }
  const nextAuto = { ...auto }
  const targets = new Set([...(driver.remember ?? []), ...(driver.writeTo ? [driver.writeTo] : [])])
  for (const k of targets) {
    const f = fields.find((x) => x.key === k)
    if (!f || f.locked) continue
    if (saved && k in saved) {
      out[k] = saved[k]
      nextAuto[k] = saved[k]
    } else if (k in auto && sameValue(out[k], auto[k])) {
      out[k] = defaultValueFor(f)
      delete nextAuto[k]
    }
  }
  if (!saved && driver.writeTo && key) {
    const w = driver.writeTo
    if (isEmpty(out[w]) || (w in auto && sameValue(out[w], auto[w]))) {
      out[w] = optionText(driver, values[driver.key])
      nextAuto[w] = out[w]
    }
  }
  return { values: out, auto: nextAuto }
}

/** Guarda lo escrito en los campos recordados, con la opción elegida (gana la última edición). */
export function updatePresets(fields: Field[], presets: Presets | undefined, values: Record<string, FieldValue>): Presets {
  const next: Presets = structuredClone(presets ?? {})
  for (const f of fields) {
    if (!f.remember?.length) continue
    const key = presetKey(f, values[f.key])
    if (!key) continue
    next[f.key] ??= {}
    next[f.key][key] = Object.fromEntries(f.remember.filter((k) => k in values).map((k) => [k, values[k]]))
  }
  return next
}
