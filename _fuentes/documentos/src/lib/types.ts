// Tipos principales de la plataforma.

export type FieldType = 'texto' | 'parrafo' | 'numero' | 'fecha' | 'lista' | 'casilla' | 'multiple' | 'imagen'

export type FieldValue = string | boolean | string[]

export interface Field {
  id: string
  /** Nombre interno que va dentro del Word: {{key}} */
  key: string
  label: string
  type: FieldType
  required: boolean
  section?: string
  help?: string
  placeholder?: string
  /** fecha: 'hoy' o aaaa-mm-dd · casilla: 'si' · multiple: opciones separadas por salto de línea */
  defaultValue?: string
  /** El usuario no lo puede cambiar: siempre usa el valor predeterminado */
  locked?: boolean
  options?: string[]
  transform?: 'ninguno' | 'mayusculas' | 'titulo'
  dateFormat?: 'dd/mm/aaaa' | 'dd-mm-aaaa' | 'largo' | 'aaaa-mm-dd'
  numberFormat?: 'simple' | 'miles' | 'moneda'
  decimals?: number
  min?: number
  max?: number
  maxLength?: number
  onlyDigits?: boolean
  checkedText?: string
  uncheckedText?: string
  /** Lista u opción múltiple: campos que se recuerdan según la opción elegida */
  remember?: string[]
  /** Lista u opción múltiple: campo donde se escribe la opción elegida si aún no hay nada guardado */
  writeTo?: string
  /** El formulario empieza con lo último que se usó (nombre del doctor, su firma…) */
  keepLast?: boolean
  /** Imagen o firma: ancho en el documento y alto máximo, en cm */
  imageWidthCm?: number
  imageMaxHeightCm?: number
}

/** Datos guardados por opción: presets[campoQueControla][opción][campo] = valor */
export type Presets = Record<string, Record<string, Record<string, FieldValue>>>

export type PaperSize = 'carta' | 'media_carta' | 'a4' | 'oficio' | 'personalizado'
export type Align = 'left' | 'center' | 'right' | 'both'

export interface ImageData {
  /** base64 sin el prefijo data: */
  data: string
  mime: 'image/png' | 'image/jpeg'
  w: number
  h: number
}

export type DBlock =
  | { id: string; type: 'titulo'; text: string; align: Align; size: number }
  | { id: string; type: 'parrafo'; text: string; align: Align; size: number }
  | { id: string; type: 'tabla'; rows: string[][]; widths: number[]; header: boolean; borders: boolean }
  | { id: string; type: 'imagen'; img?: ImageData; widthCm: number; align: Align }
  | { id: string; type: 'firmas'; labels: string[] }
  | { id: string; type: 'espacio'; lines: number }
  | { id: string; type: 'salto' }

export interface Design {
  page: {
    size: PaperSize
    widthCm: number
    heightCm: number
    orientation: 'vertical' | 'horizontal'
    margins: { top: number; right: number; bottom: number; left: number }
  }
  font: { family: string; size: number }
  header: { text: string; align: Align; logo?: ImageData; logoWidthCm: number }
  footer: { text: string; pageNumbers: boolean }
  blocks: DBlock[]
}

export interface Template {
  id: string
  name: string
  description: string
  category: string
  favorite: boolean
  source: 'word' | 'cero'
  /** Word con las etiquetas {{campo}} ya puestas */
  docx: ArrayBuffer
  originalName?: string
  design?: Design
  fields: Field[]
  refPdf?: Blob
  refPdfName?: string
  /** Nombre del archivo que se descarga. Acepta {{campo}} y {{plantilla}} */
  fileNamePattern: string
  version: number
  createdAt: number
  updatedAt: number
  uses: number
  lastUsedAt?: number
  presets?: Presets
  /** Último valor usado en los campos con «recordar lo último» */
  lastValues?: Record<string, FieldValue>
}

export interface GeneratedDoc {
  id: string
  templateId: string
  templateName: string
  templateVersion: number
  fileName: string
  values: Record<string, FieldValue>
  summary: string
  blob: Blob
  createdAt: number
}

export interface Activity {
  id: string
  at: number
  type: 'plantilla' | 'documento' | 'sistema'
  text: string
  link?: string
}
