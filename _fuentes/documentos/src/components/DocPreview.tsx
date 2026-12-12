// Muestra un Word tal como se verá (páginas, tablas, encabezados), ajustado al ancho disponible.
import { renderAsync } from 'docx-preview'
import { FileWarning } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Spinner } from './ui'
import { cx } from '../lib/util'

export function DocPreview({
  data,
  tagLabels,
  className,
  emptyText = 'La vista previa aparecerá aquí.',
}: {
  data: Blob | ArrayBuffer | null
  /** Si se da, las etiquetas {{campo}} se resaltan con su nombre. */
  tagLabels?: (tag: string) => string
  className?: string
  emptyText?: string
}) {
  const outer = useRef<HTMLDivElement>(null)
  const body = useRef<HTMLDivElement>(null)
  const styles = useRef<HTMLDivElement>(null)
  const [state, setState] = useState<'idle' | 'loading' | 'ok' | 'error'>('idle')
  const renderId = useRef(0)
  const labelsRef = useRef(tagLabels)
  labelsRef.current = tagLabels

  useEffect(() => {
    if (!data || !body.current || !styles.current) {
      setState('idle')
      return
    }
    const id = ++renderId.current
    setState((s) => (s === 'ok' ? 'ok' : 'loading'))
    // Se dibuja en un contenedor aparte y luego se cambia, para que no parpadee.
    const tmpBody = document.createElement('div')
    const tmpStyles = document.createElement('div')
    renderAsync(data, tmpBody, tmpStyles, {
      inWrapper: true,
      breakPages: true,
      ignoreLastRenderedPageBreak: true,
      renderHeaders: true,
      renderFooters: true,
      renderComments: false,
      renderChanges: false,
      useBase64URL: true,
      experimental: true,
    })
      .then(() => {
        if (id !== renderId.current || !body.current || !styles.current) return
        if (labelsRef.current) highlightTags(tmpBody, labelsRef.current)
        styles.current.replaceChildren(...Array.from(tmpStyles.childNodes))
        body.current.replaceChildren(...Array.from(tmpBody.childNodes))
        fit()
        setState('ok')
      })
      .catch(() => id === renderId.current && setState('error'))
  }, [data])

  const fit = () => {
    const o = outer.current
    const wrapper = body.current?.querySelector<HTMLElement>('.docx-wrapper')
    if (!o || !wrapper) return
    const page = wrapper.querySelector<HTMLElement>('section.docx')
    if (!page) return
    wrapper.style.zoom = '1'
    const pageW = page.offsetWidth + 24
    const avail = o.clientWidth
    const z = Math.min(1.25, avail / pageW)
    wrapper.style.zoom = String(z)
  }

  useEffect(() => {
    const o = outer.current
    if (!o) return
    const ro = new ResizeObserver(() => fit())
    ro.observe(o)
    return () => ro.disconnect()
  }, [])

  return (
    <div ref={outer} className={cx('doc-preview relative min-h-[240px] overflow-x-hidden rounded-xl bg-slate-200/70', className)}>
      <div ref={styles} />
      <div ref={body} className={cx(state !== 'ok' && 'hidden')} />
      {state === 'idle' && <div className="flex h-60 items-center justify-center px-6 text-center text-sm text-slate-500">{emptyText}</div>}
      {state === 'loading' && (
        <div className="flex h-60 items-center justify-center gap-2 text-sm text-slate-500">
          <Spinner /> Preparando vista previa…
        </div>
      )}
      {state === 'error' && (
        <div className="flex h-60 flex-col items-center justify-center gap-2 px-6 text-center text-sm text-slate-600">
          <FileWarning className="text-amber-600" />
          No se pudo mostrar la vista previa de este Word. El archivo se puede descargar igual.
        </div>
      )}
    </div>
  )
}

function highlightTags(root: HTMLElement, label: (tag: string) => string) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  const nodes: Text[] = []
  while (walker.nextNode()) {
    const t = walker.currentNode as Text
    if (t.data.includes('{{')) nodes.push(t)
  }
  for (const t of nodes) {
    const parts = t.data.split(/(\{\{[a-zA-Z0-9_]+\}\})/)
    if (parts.length === 1) continue
    const frag = document.createDocumentFragment()
    for (const p of parts) {
      const m = /^\{\{([a-zA-Z0-9_]+)\}\}$/.exec(p)
      if (m) {
        const mark = document.createElement('mark')
        mark.className = 'campo'
        mark.textContent = label(m[1])
        frag.appendChild(mark)
      } else if (p) frag.appendChild(document.createTextNode(p))
    }
    t.replaceWith(frag)
  }
}
