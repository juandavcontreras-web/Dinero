// Firma: dibujarla con el mouse o el dedo, o subir una foto (se le quita el fondo blanco).
import { Eraser, PenLine, Trash2, Upload } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { cx } from '../lib/util'
import { packImage, unpackImage } from '../lib/values'
import { useFeedback } from './feedback'
import { Button, Modal } from './ui'

/** Recorta lo que no tiene tinta y deja el fondo transparente. */
function trimToInk(src: HTMLCanvasElement, removeWhite: boolean): { dataUrl: string; w: number; h: number } | null {
  const ctx = src.getContext('2d')!
  const { width, height } = src
  const img = ctx.getImageData(0, 0, width, height)
  const d = img.data
  let minX = width, minY = height, maxX = -1, maxY = -1
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4
      if (removeWhite) {
        const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]
        if (lum > 185) d[i + 3] = 0
        else d[i + 3] = Math.min(255, Math.round(((185 - lum) / 185) * 255 * 1.6))
      }
      if (d[i + 3] > 20) {
        if (x < minX) minX = x
        if (x > maxX) maxX = x
        if (y < minY) minY = y
        if (y > maxY) maxY = y
      }
    }
  }
  if (maxX < 0) return null
  ctx.putImageData(img, 0, 0)
  const pad = 6
  minX = Math.max(0, minX - pad)
  minY = Math.max(0, minY - pad)
  maxX = Math.min(width - 1, maxX + pad)
  maxY = Math.min(height - 1, maxY + pad)
  const w = maxX - minX + 1
  const h = maxY - minY + 1
  const out = document.createElement('canvas')
  out.width = w
  out.height = h
  out.getContext('2d')!.drawImage(src, minX, minY, w, h, 0, 0, w, h)
  return { dataUrl: out.toDataURL('image/png'), w, h }
}

async function fromFile(file: File) {
  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => {
      const i = new Image()
      i.onload = () => res(i)
      i.onerror = () => rej(new Error('No se pudo leer la imagen.'))
      i.src = url
    })
    const scale = Math.min(1, 1000 / Math.max(img.naturalWidth, img.naturalHeight))
    const c = document.createElement('canvas')
    c.width = Math.max(1, Math.round(img.naturalWidth * scale))
    c.height = Math.max(1, Math.round(img.naturalHeight * scale))
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
    return trimToInk(c, true)
  } finally {
    URL.revokeObjectURL(url)
  }
}

export function SignatureInput({ value, onChange, invalid }: { value: string; onChange: (v: string) => void; invalid?: boolean }) {
  const [pad, setPad] = useState(false)
  const file = useRef<HTMLInputElement>(null)
  const { toast } = useFeedback()
  const img = unpackImage(value)

  return (
    <div className={cx('rounded-lg border bg-white p-3', invalid ? 'border-red-400' : 'border-slate-300')}>
      {img ? (
        <div className="mb-3 flex h-24 items-center justify-center rounded-md border border-dashed border-slate-200 bg-[linear-gradient(45deg,#f8fafc_25%,transparent_25%,transparent_75%,#f8fafc_75%),linear-gradient(45deg,#f8fafc_25%,transparent_25%,transparent_75%,#f8fafc_75%)] bg-[length:12px_12px] bg-[position:0_0,6px_6px]">
          <img src={img.dataUrl} alt="Firma" className="max-h-20 max-w-full object-contain" />
        </div>
      ) : (
        <div className="mb-3 flex h-16 items-center justify-center rounded-md border border-dashed border-slate-300 text-sm text-slate-400">Sin firma</div>
      )}
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="subtle" icon={<PenLine size={15} />} onClick={() => setPad(true)}>
          Dibujar
        </Button>
        <Button size="sm" icon={<Upload size={15} />} onClick={() => file.current?.click()}>
          Subir foto
        </Button>
        {img && (
          <Button size="sm" variant="ghost" icon={<Trash2 size={15} />} onClick={() => onChange('')}>
            Quitar
          </Button>
        )}
      </div>
      <input
        ref={file}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={async (e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (!f) return
          try {
            const r = await fromFile(f)
            if (!r) return toast('No encontré la firma en esa foto. Prueba con una foto más clara, sobre papel blanco.', 'error')
            onChange(packImage(r.dataUrl, r.w, r.h))
          } catch (err) {
            toast((err as Error).message, 'error')
          }
        }}
      />
      {pad && (
        <SignaturePad
          onClose={() => setPad(false)}
          onDone={(r) => {
            onChange(packImage(r.dataUrl, r.w, r.h))
            setPad(false)
          }}
        />
      )}
    </div>
  )
}

function SignaturePad({ onClose, onDone }: { onClose: () => void; onDone: (r: { dataUrl: string; w: number; h: number }) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [color, setColor] = useState('#0b1f3a')
  const [empty, setEmpty] = useState(true)
  const last = useRef<{ x: number; y: number } | null>(null)
  const { toast } = useFeedback()

  useEffect(() => {
    const c = canvas.current!
    const ratio = Math.max(1, window.devicePixelRatio || 1)
    const r = c.getBoundingClientRect()
    c.width = Math.round(r.width * ratio)
    c.height = Math.round(r.height * ratio)
    const ctx = c.getContext('2d')!
    ctx.scale(ratio, ratio)
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
  }, [])

  const point = (e: React.PointerEvent) => {
    const r = canvas.current!.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top }
  }

  const draw = (e: React.PointerEvent) => {
    if (!last.current) return
    const ctx = canvas.current!.getContext('2d')!
    const p = point(e)
    const pressure = e.pressure && e.pointerType === 'pen' ? e.pressure : 0.5
    ctx.strokeStyle = color
    ctx.lineWidth = 1.6 + pressure * 2.2
    ctx.beginPath()
    ctx.moveTo(last.current.x, last.current.y)
    const mx = (last.current.x + p.x) / 2
    const my = (last.current.y + p.y) / 2
    ctx.quadraticCurveTo(last.current.x, last.current.y, mx, my)
    ctx.lineTo(p.x, p.y)
    ctx.stroke()
    last.current = p
    setEmpty(false)
  }

  const clear = () => {
    const c = canvas.current!
    c.getContext('2d')!.clearRect(0, 0, c.width, c.height)
    setEmpty(true)
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title="Dibujar firma"
      footer={
        <>
          <Button variant="ghost" icon={<Eraser size={16} />} className="mr-auto" onClick={clear}>
            Borrar
          </Button>
          <Button onClick={onClose}>Cancelar</Button>
          <Button
            variant="primary"
            disabled={empty}
            onClick={() => {
              const r = trimToInk(canvas.current!, false)
              if (!r) return toast('Primero dibuja la firma.', 'info')
              onDone(r)
            }}
          >
            Usar esta firma
          </Button>
        </>
      }
    >
      <div className="mb-3 flex items-center justify-between gap-3">
        <p className="text-sm text-slate-600">Firma con el mouse, el dedo o un lápiz táctil.</p>
        <div className="flex items-center gap-1.5" role="radiogroup" aria-label="Color de la tinta">
          {[
            ['#0b1f3a', 'Negro'],
            ['#1d4ed8', 'Azul'],
          ].map(([c, name]) => (
            <button
              key={c}
              type="button"
              role="radio"
              aria-checked={color === c}
              aria-label={name}
              title={name}
              onClick={() => setColor(c)}
              className={cx('h-7 w-7 rounded-full ring-offset-2', color === c && 'ring-2 ring-blue-500')}
              style={{ background: c }}
            />
          ))}
        </div>
      </div>
      <div className="relative">
        <canvas
          ref={canvas}
          className="h-56 w-full touch-none rounded-lg border border-slate-300 bg-white"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId)
            last.current = point(e)
            draw(e)
          }}
          onPointerMove={draw}
          onPointerUp={() => (last.current = null)}
          onPointerCancel={() => (last.current = null)}
        />
        <div className="pointer-events-none absolute inset-x-8 bottom-10 border-b border-dashed border-slate-300" />
      </div>
    </Modal>
  )
}
