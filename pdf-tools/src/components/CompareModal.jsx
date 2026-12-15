import { useEffect, useMemo, useRef, useState } from 'react'
import { X, MoveHorizontal } from 'lucide-react'
import { formatBytes } from '../utils/imageCompressor'

export default function CompareModal({ item, onClose }) {
  const [pos, setPos] = useState(50)
  const box = useRef(null)
  const dragging = useRef(false)
  const before = useMemo(() => URL.createObjectURL(item.file.__preview || item.file), [item])
  const after = useMemo(() => URL.createObjectURL(item.result.blob), [item])

  useEffect(() => {
    const k = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', k)
    return () => {
      window.removeEventListener('keydown', k)
      URL.revokeObjectURL(before); URL.revokeObjectURL(after)
    }
  }, [])

  const move = (clientX) => {
    const r = box.current.getBoundingClientRect()
    setPos(Math.min(100, Math.max(0, ((clientX - r.left) / r.width) * 100)))
  }

  // Gambar asli HEIC tidak bisa ditampilkan browser; gunakan thumbnail bila gagal
  const beforeSrc = item.beforeUrl || before

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-deep/80 p-3 backdrop-blur-sm" onClick={onClose}>
      <div className="fade-up w-full max-w-4xl rounded-2xl bg-surface p-4 shadow-2xl sm:p-5" onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 flex items-center justify-between">
          <div className="min-w-0">
            <h3 className="truncate font-semibold text-ink">Perbandingan Before–After</h3>
            <p className="truncate text-xs text-ink2">{item.file.name}</p>
          </div>
          <button onClick={onClose} className="rounded-lg p-2 text-ink2 hover:bg-raised" aria-label="Tutup"><X className="h-5 w-5" /></button>
        </div>

        <div
          ref={box}
          data-testid="compare-box"
          className="relative flex max-h-[65vh] select-none items-center justify-center overflow-hidden rounded-xl bg-[conic-gradient(#e2e8f0_25%,#f8fafc_0_50%,#e2e8f0_0_75%,#f8fafc_0)] [background-size:20px_20px] touch-none"
          onPointerDown={(e) => { dragging.current = true; e.currentTarget.setPointerCapture(e.pointerId); move(e.clientX) }}
          onPointerMove={(e) => dragging.current && move(e.clientX)}
          onPointerUp={() => (dragging.current = false)}
        >
          <img src={after} alt="Sesudah" className="block max-h-[65vh] w-full object-contain" draggable={false} />
          <div className="absolute inset-0" style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }}>
            <img src={beforeSrc} alt="Sebelum" className="block h-full w-full object-contain" draggable={false} />
          </div>
          <div className="pointer-events-none absolute inset-y-0 w-0.5 bg-surface shadow" style={{ left: `${pos}%` }}>
            <div className="absolute top-1/2 left-1/2 flex h-9 w-9 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-iris text-white shadow-lg">
              <MoveHorizontal className="h-4 w-4" />
            </div>
          </div>
          <span className="pointer-events-none absolute left-2 top-2 rounded-md bg-violet/90 px-2 py-1 text-xs font-medium text-white">Sebelum • {formatBytes(item.file.size)}</span>
          <span className="pointer-events-none absolute right-2 top-2 rounded-md bg-iris/90 px-2 py-1 text-xs font-medium text-white">Sesudah • {formatBytes(item.result.blob.size)}</span>
        </div>
        <input type="range" min="0" max="100" value={pos} onChange={(e) => setPos(+e.target.value)} className="mt-3 w-full accent-iris" aria-label="Geser perbandingan" />
        <p className="text-center text-xs text-ink2">Geser untuk membandingkan. Perbesar (zoom) browser untuk memeriksa ketajaman detail.</p>
      </div>
    </div>
  )
}
