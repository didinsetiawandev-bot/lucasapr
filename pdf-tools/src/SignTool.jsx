import { useCallback, useEffect, useRef, useState } from 'react'
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Eraser,
  Info,
  Loader2,
  PenTool,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  Type,
  Undo2,
  Upload,
  X,
} from 'lucide-react'
import Dropzone from './components/Dropzone'
import { formatBytes } from './utils/format'
import { isPdfFile, openPdf, renderThumb } from './utils/pdfTools'
import {
  TYPED_STYLES,
  cropCanvasToPng,
  prepareUploadedSignature,
  renderPageToCanvas,
  renderTypedSignature,
  signPdf,
} from './utils/pdfSigner'

const INK_COLORS = [
  { id: 'black', label: 'Hitam', hex: '#111827' },
  { id: 'blue', label: 'Biru Tinta', hex: '#1D4ED8' },
  { id: 'navy', label: 'Biru Resmi', hex: '#0F172A' },
]

const STROKE_WIDTHS = [
  { id: 'thin', label: 'Tipis', px: 2.2 },
  { id: 'med', label: 'Sedang', px: 3.6 },
  { id: 'bold', label: 'Tebal', px: 5.4 },
]

const CREATOR_TABS = [
  { id: 'draw', label: 'Gambar', icon: PenTool },
  { id: 'upload', label: 'Unggah TTD', icon: Upload },
  { id: 'type', label: 'Ketik', icon: Type },
]

const checkerStyle = {
  backgroundColor: '#f5f2fa',
  backgroundImage:
    'linear-gradient(45deg, #e2d9ed 25%, transparent 25%), linear-gradient(-45deg, #e2d9ed 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #e2d9ed 75%), linear-gradient(-45deg, transparent 75%, #e2d9ed 75%)',
  backgroundSize: '12px 12px',
  backgroundPosition: '0 0, 0 6px, 6px -6px, -6px 0',
}

function download(blob, name) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}

let seq = 1
const nextId = (prefix) => `${prefix}_${seq++}`

export default function SignTool() {
  // Dokumen PDF aktif
  const [pdfState, setPdfState] = useState(null) // { file, pdf, pages }
  const [pageNo, setPageNo] = useState(1)
  const [pageAspect, setPageAspect] = useState(595 / 842)
  const [renderingPage, setRenderingPage] = useState(false)
  const [checking, setChecking] = useState(false)
  const [loadErr, setLoadErr] = useState('')

  // Pembuat tanda tangan
  const [creatorTab, setCreatorTab] = useState('draw')
  const [inkColor, setInkColor] = useState(INK_COLORS[0].hex)
  const [strokePx, setStrokePx] = useState(STROKE_WIDTHS[1].px)
  const [strokes, setStrokes] = useState([]) // array of { color, width, pts: [{x,y}] }
  const drawingRef = useRef(false)
  const padCanvasRef = useRef(null)

  // Unggah gambar TTD
  const [uploadFile, setUploadFile] = useState(null)
  const [uploadPreview, setUploadPreview] = useState(null) // { url, blob, bytes, width, height, aspect, hasWhiteBg, removedWhite }
  const [uploadRemoveWhite, setUploadRemoveWhite] = useState(true)
  const [uploadErr, setUploadErr] = useState('')
  const sigInputRef = useRef(null)

  // Ketik TTD / nama / tanggal
  const [typedText, setTypedText] = useState('')
  const [typedStyle, setTypedStyle] = useState('caligraphy')
  const [typedPreview, setTypedPreview] = useState(null) // { url, blob, bytes, width, height, aspect }

  // Koleksi tanda tangan tersimpan & penempatan pada halaman PDF
  const [signatures, setSignatures] = useState([]) // [{ id, label, url, bytes, aspect }]
  const [placements, setPlacements] = useState([]) // [{ id, sigId, pageNo, x, y, w, h, opacity }]
  const [selectedId, setSelectedId] = useState(null)

  // Simpan hasil PDF
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState(null)
  const [runErr, setRunErr] = useState('')
  const [result, setResult] = useState(null) // { blob, filename, pages, signedCount, signedPages, thumb }

  const pageCanvasRef = useRef(null)
  const stageRef = useRef(null)
  const dragRef = useRef(null)

  // Lepaskan PDF & object URL saat unmount
  useEffect(() => {
    return () => {
      pdfState?.pdf?.destroy?.()
    }
  }, [pdfState])

  useEffect(() => {
    return () => {
      if (uploadPreview?.url) URL.revokeObjectURL(uploadPreview.url)
    }
  }, [uploadPreview])

  useEffect(() => {
    return () => {
      if (typedPreview?.url) URL.revokeObjectURL(typedPreview.url)
    }
  }, [typedPreview])

  // Render halaman PDF aktif saat berubah
  useEffect(() => {
    if (!pdfState?.pdf || !pageCanvasRef.current) return
    let cancelled = false
    setRenderingPage(true)
    renderPageToCanvas(pdfState.pdf, pageNo, pageCanvasRef.current, 760)
      .then((info) => {
        if (!cancelled) setPageAspect(info.aspect)
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setRenderingPage(false)
      })
    return () => {
      cancelled = true
    }
  }, [pdfState, pageNo])

  // Gambar ulang seluruh goresan di pad tanda tangan
  const redrawPad = useCallback((list) => {
    const c = padCanvasRef.current
    if (!c) return
    const ctx = c.getContext('2d')
    ctx.clearRect(0, 0, c.width, c.height)
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    for (const s of list) {
      if (!s.pts.length) continue
      ctx.strokeStyle = s.color
      ctx.fillStyle = s.color
      ctx.lineWidth = s.width
      if (s.pts.length === 1) {
        ctx.beginPath()
        ctx.arc(s.pts[0].x, s.pts[0].y, s.width / 2, 0, Math.PI * 2)
        ctx.fill()
      } else {
        ctx.beginPath()
        ctx.moveTo(s.pts[0].x, s.pts[0].y)
        for (let i = 1; i < s.pts.length - 1; i++) {
          const midX = (s.pts[i].x + s.pts[i + 1].x) / 2
          const midY = (s.pts[i].y + s.pts[i + 1].y) / 2
          ctx.quadraticCurveTo(s.pts[i].x, s.pts[i].y, midX, midY)
        }
        const last = s.pts[s.pts.length - 1]
        ctx.lineTo(last.x, last.y)
        ctx.stroke()
      }
    }
  }, [])

  useEffect(() => {
    if (creatorTab === 'draw') redrawPad(strokes)
  }, [strokes, creatorTab, redrawPad])

  // Update pratinjau ketikan tanda tangan
  useEffect(() => {
    if (creatorTab !== 'type') return
    let cancelled = false
    if (!typedText.trim()) {
      setTypedPreview(null)
      return
    }
    renderTypedSignature(typedText, typedStyle, inkColor).then((res) => {
      if (cancelled) return
      if (!res) { setTypedPreview(null); return }
      setTypedPreview({ ...res, url: URL.createObjectURL(res.blob) })
    })
    return () => { cancelled = true }
  }, [creatorTab, typedText, typedStyle, inkColor])

  // Keyboard Delete/Backspace untuk menghapus TTD terpilih di halaman
  useEffect(() => {
    if (!selectedId) return
    const onKey = (e) => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return
      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault()
        setPlacements((list) => list.filter((p) => p.id !== selectedId))
        setSelectedId(null)
        setResult(null)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [selectedId])

  const onPdfFiles = async (files) => {
    const file = files[0]
    setLoadErr('')
    setRunErr('')
    setResult(null)
    if (files.length > 1) setLoadErr('Hanya satu PDF yang diproses sekali waktu, jadi file pertama yang dipakai.')
    if (!isPdfFile(file)) {
      setLoadErr(`"${file.name}" bukan file PDF. Pilih file berekstensi .pdf.`)
      return
    }
    setChecking(true)
    try {
      const opened = await openPdf(file)
      setPdfState({ file, ...opened })
      setPageNo(1)
      setPlacements([])
      setSelectedId(null)
      setLoadErr('')
    } catch (e) {
      setLoadErr(e.message)
    } finally {
      setChecking(false)
    }
  }

  const resetAll = () => {
    setPdfState(null)
    setPlacements([])
    setSelectedId(null)
    setResult(null)
    setRunErr('')
    setLoadErr('')
    setPageNo(1)
  }

  // Event Pointer untuk canvas gambar TTD
  const padPos = (e) => {
    const c = padCanvasRef.current
    const r = c.getBoundingClientRect()
    return {
      x: ((e.clientX - r.left) / r.width) * c.width,
      y: ((e.clientY - r.top) / r.height) * c.height,
    }
  }

  const onPadDown = (e) => {
    e.preventDefault()
    e.currentTarget.setPointerCapture?.(e.pointerId)
    drawingRef.current = true
    const pt = padPos(e)
    setStrokes((prev) => [...prev, { color: inkColor, width: strokePx * 1.6, pts: [pt] }])
  }

  const onPadMove = (e) => {
    if (!drawingRef.current) return
    e.preventDefault()
    const pt = padPos(e)
    setStrokes((prev) => {
      if (!prev.length) return prev
      const next = prev.slice()
      const last = next[next.length - 1]
      next[next.length - 1] = { ...last, pts: [...last.pts, pt] }
      return next
    })
  }

  const onPadUp = () => {
    drawingRef.current = false
  }

  // Upload file gambar TTD
  const handleSigImageUpload = async (file, forceRemoveWhite = null) => {
    if (!file) return
    setUploadErr('')
    try {
      const res = await prepareUploadedSignature(file, { removeWhite: forceRemoveWhite })
      setUploadFile(file)
      setUploadRemoveWhite(res.removedWhite)
      setUploadPreview({ ...res, url: URL.createObjectURL(res.blob) })
    } catch (e) {
      setUploadErr(e.message || 'Gagal memuat gambar tanda tangan.')
    }
  }

  const toggleUploadRemoveWhite = async () => {
    if (!uploadFile) return
    const next = !uploadRemoveWhite
    await handleSigImageUpload(uploadFile, next)
  }

  // Pasang sebuah signature asset ke halaman aktif
  const placeSignatureOnPage = (sig, targetPage = pageNo) => {
    // Lebar awal proporsional (~26% lebar halaman, tinggi disesuaikan rasio gambar dan rasio halaman)
    const w = Math.min(0.42, Math.max(0.18, 0.26))
    const h = Math.min(0.35, Math.max(0.04, (w * pageAspect) / sig.aspect))
    // Letakkan di kanan bawah (posisi lazim "Hormat Saya,"), sedikit digeser jika sudah ada TTD lain
    const samePageCount = placements.filter((p) => p.pageNo === targetPage).length
    const offset = (samePageCount % 4) * 0.03
    const x = Math.max(0.05, Math.min(0.95 - w, 0.62 - offset))
    const y = Math.max(0.05, Math.min(0.95 - h, 0.72 - offset))
    const id = nextId('pl')
    setPlacements((list) => [...list, { id, sigId: sig.id, pageNo: targetPage, x, y, w, h, opacity: 1 }])
    setSelectedId(id)
    setResult(null)
    setRunErr('')
  }

  // Tambahkan TTD dari tab pembuat aktif (Gambar / Unggah / Ketik) -> simpan ke tray & langsung pasang ke halaman
  const addCreatedSignature = async () => {
    setRunErr('')
    let created = null
    let label = 'Tanda Tangan'

    if (creatorTab === 'draw') {
      if (!strokes.length || !padCanvasRef.current) {
        setRunErr('Silakan goreskan tanda tangan terlebih dahulu di kotak putih.')
        return
      }
      created = await cropCanvasToPng(padCanvasRef.current, 10)
      if (!created) {
        setRunErr('Goresan tanda tangan masih kosong.')
        return
      }
      label = `TTD Gambar #${signatures.length + 1}`
    } else if (creatorTab === 'upload') {
      if (!uploadPreview) {
        setRunErr('Pilih gambar tanda tangan (PNG/JPG/WebP) terlebih dahulu.')
        return
      }
      created = uploadPreview
      label = uploadFile?.name?.replace(/\.[^.]+$/, '') || `TTD Gambar #${signatures.length + 1}`
    } else {
      if (!typedPreview || !typedText.trim()) {
        setRunErr('Ketik nama atau teks tanda tangan terlebih dahulu.')
        return
      }
      created = typedPreview
      label = typedText.trim().slice(0, 24)
    }

    const sig = {
      id: nextId('sig'),
      label,
      url: URL.createObjectURL(created.blob),
      bytes: created.bytes,
      aspect: created.aspect,
    }
    setSignatures((list) => [...list, sig])
    placeSignatureOnPage(sig, pageNo)
  }

  // Drag & Resize pada halaman PDF
  const startInteraction = (e, placement, mode) => {
    e.preventDefault()
    e.stopPropagation()
    setSelectedId(placement.id)
    const stage = stageRef.current
    if (!stage) return
    const rect = stage.getBoundingClientRect()
    dragRef.current = {
      id: placement.id,
      mode, // 'move' | 'resize'
      startX: e.clientX,
      startY: e.clientY,
      origX: placement.x,
      origY: placement.y,
      origW: placement.w,
      origH: placement.h,
      rectW: rect.width,
      rectH: rect.height,
    }
    e.currentTarget.setPointerCapture?.(e.pointerId)
  }

  const onStagePointerMove = (e) => {
    const d = dragRef.current
    if (!d) return
    e.preventDefault()
    const dx = (e.clientX - d.startX) / d.rectW
    const dy = (e.clientY - d.startY) / d.rectH

    setPlacements((list) =>
      list.map((p) => {
        if (p.id !== d.id) return p
        if (d.mode === 'move') {
          const nx = Math.max(0, Math.min(1 - p.w, d.origX + dx))
          const ny = Math.max(0, Math.min(1 - p.h, d.origY + dy))
          return { ...p, x: nx, y: ny }
        }
        // Resize proporsional dari sudut kanan-bawah
        const ratio = d.origH / Math.max(0.001, d.origW)
        const maxW = Math.min(0.95 - d.origX, (0.98 - d.origY) / ratio)
        const nw = Math.max(0.06, Math.min(maxW, d.origW + dx))
        const nh = nw * ratio
        return { ...p, w: nw, h: nh }
      }),
    )
    setResult(null)
  }

  const endInteraction = () => {
    dragRef.current = null
  }

  const removePlacement = (id) => {
    setPlacements((list) => list.filter((p) => p.id !== id))
    if (selectedId === id) setSelectedId(null)
    setResult(null)
  }

  const duplicateToAllPages = (pl) => {
    if (!pdfState || pdfState.pages <= 1) return
    setPlacements((list) => {
      const additions = []
      for (let pg = 1; pg <= pdfState.pages; pg++) {
        if (pg === pl.pageNo) continue
        additions.push({ ...pl, id: nextId('pl'), pageNo: pg })
      }
      return [...list, ...additions]
    })
    setResult(null)
  }

  const updateOpacity = (id, opacity) => {
    setPlacements((list) => list.map((p) => (p.id === id ? { ...p, opacity } : p)))
    setResult(null)
  }

  // Simpan PDF bertanda tangan
  const handleSave = async () => {
    if (!pdfState || !placements.length || busy) return
    setBusy(true)
    setRunErr('')
    setResult(null)
    setProgress({ done: 0, total: 1, label: 'Menyiapkan PDF…' })
    try {
      const sigMap = new Map(signatures.map((s) => [s.id, s]))
      const enriched = placements
        .map((p) => ({ ...p, bytes: sigMap.get(p.sigId)?.bytes }))
        .filter((p) => p.bytes)

      const res = await signPdf(pdfState.file, enriched, setProgress)
      // Render thumbnail halaman pertama yang bertanda tangan untuk pratinjau hasil
      let thumb = null
      try {
        const previewPdf = await openPdf(res.blob)
        try {
          const targetThumbPage = res.signedPages[0] || 1
          const t = await renderThumb(previewPdf.pdf, targetThumbPage, 240)
          thumb = t.url
        } finally {
          previewPdf.pdf.destroy()
        }
      } catch {
        /* pratinjau opsional */
      }
      setResult({ ...res, thumb })
    } catch (e) {
      setRunErr(e.message || 'Gagal menyimpan PDF bertanda tangan.')
    } finally {
      setBusy(false)
      setProgress(null)
    }
  }

  const sigMap = new Map(signatures.map((s) => [s.id, s]))
  const pagePlacements = placements.filter((p) => p.pageNo === pageNo)
  const selectedPlacement = pagePlacements.find((p) => p.id === selectedId) || null
  const pct = progress ? Math.round((progress.done / Math.max(1, progress.total)) * 100) : 0

  return (
    <div className="mx-auto max-w-4xl space-y-5 px-4 py-6 sm:py-8">
      {/* Langkah 1: Unggah PDF */}
      {!pdfState ? (
        <div className="space-y-3">
          <Dropzone
            onFiles={onPdfFiles}
            multiple={false}
            accept=".pdf,application/pdf"
            badges={['PDF', 'Gambar TTD', 'Unggah PNG/JPG', 'Ketik']}
            buttonLabel="Pilih File PDF"
            title="Tarik & lepas PDF untuk ditandatangani"
            subtitle="atau pilih dari perangkat Anda — teks & kualitas asli PDF tetap terjaga"
          />
          {checking && (
            <div className="flex items-center gap-2 rounded-xl bg-surface p-4 text-sm text-ink2 shadow-sm ring-1 ring-linemuted">
              <Loader2 className="h-4 w-4 animate-spin text-lv" /> Membuka file PDF…
            </div>
          )}
          {loadErr && (
            <div role="alert" data-testid="sign-error" className="fade-up flex items-start gap-2 rounded-xl bg-errbg p-4 text-sm text-err ring-1 ring-err/30">
              <AlertCircle className="mt-0.5 h-4 w-4 flex-none" /> <span>{loadErr}</span>
            </div>
          )}
        </div>
      ) : (
        <>
          {/* Bar Info File */}
          <div className="fade-up flex items-center justify-between gap-3 rounded-2xl bg-surface p-4 shadow-sm ring-1 ring-linemuted" data-testid="sign-file-card">
            <div className="min-w-0">
              <div className="truncate font-medium text-ink" title={pdfState.file.name}>{pdfState.file.name}</div>
              <div className="mt-0.5 text-xs text-ink2">
                {formatBytes(pdfState.file.size)} • {pdfState.pages} halaman • {placements.length} tanda tangan terpasang
              </div>
            </div>
            <button onClick={resetAll} className="inline-flex flex-none items-center gap-1 rounded-lg border border-line px-3 py-1.5 text-xs font-medium text-ink2 hover:border-orchid hover:text-ink">
              <X className="h-3.5 w-3.5" /> Ganti PDF
            </button>
          </div>

          {/* Langkah 2: Buat / Pilih Tanda Tangan */}
          <div className="fade-up rounded-2xl bg-surface p-5 shadow-sm ring-1 ring-linemuted sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-semibold text-ink">1. Buat atau Unggah Tanda Tangan</h3>
              <div className="inline-flex rounded-xl border border-line bg-deep p-1" role="tablist" aria-label="Cara membuat tanda tangan">
                {CREATOR_TABS.map(({ id, label, icon: Icon }) => (
                  <button
                    key={id}
                    role="tab"
                    aria-selected={creatorTab === id}
                    data-testid={`sign-creator-${id}`}
                    onClick={() => { setCreatorTab(id); setRunErr('') }}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                      creatorTab === id ? 'bg-iris text-white shadow-sm' : 'text-ink2 hover:text-ink'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" /> {label}
                  </button>
                ))}
              </div>
            </div>

            {/* Mode A: Gambar Langsung */}
            {creatorTab === 'draw' && (
              <div className="mt-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-ink2">Warna:</span>
                    {INK_COLORS.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        title={c.label}
                        onClick={() => setInkColor(c.hex)}
                        className={`h-6 w-6 rounded-full border-2 transition ${inkColor === c.hex ? 'scale-110 border-orchid ring-2 ring-iris/40' : 'border-line'}`}
                        style={{ backgroundColor: c.hex }}
                        aria-label={`Warna ${c.label}`}
                      />
                    ))}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs text-ink2">Tebal:</span>
                    {STROKE_WIDTHS.map((sw) => (
                      <button
                        key={sw.id}
                        type="button"
                        onClick={() => setStrokePx(sw.px)}
                        className={`rounded-full px-2.5 py-1 text-xs font-medium transition ${strokePx === sw.px ? 'bg-iris text-white' : 'bg-deep text-ink2 hover:text-ink'}`}
                      >
                        {sw.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="relative overflow-hidden rounded-xl border-2 border-dashed border-line bg-white">
                  <canvas
                    ref={padCanvasRef}
                    width={840}
                    height={260}
                    data-testid="signature-pad"
                    onPointerDown={onPadDown}
                    onPointerMove={onPadMove}
                    onPointerUp={onPadUp}
                    onPointerCancel={onPadUp}
                    className="h-40 w-full cursor-crosshair touch-none sm:h-44"
                  />
                  {!strokes.length && (
                    <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-xs text-slate-400">
                      Goreskan tanda tangan di sini (mouse / layar sentuh)
                    </div>
                  )}
                  <div className="pointer-events-none absolute inset-x-8 bottom-7 border-b border-dashed border-slate-300" />
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setStrokes((s) => s.slice(0, -1))}
                    disabled={!strokes.length}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-deep px-3 py-2 text-xs font-medium text-ink2 hover:border-orchid hover:text-ink disabled:opacity-40"
                  >
                    <Undo2 className="h-3.5 w-3.5" /> Urungkan
                  </button>
                  <button
                    type="button"
                    onClick={() => setStrokes([])}
                    disabled={!strokes.length}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-deep px-3 py-2 text-xs font-medium text-ink2 hover:border-orchid hover:text-ink disabled:opacity-40"
                  >
                    <Eraser className="h-3.5 w-3.5" /> Bersihkan
                  </button>
                  <button
                    type="button"
                    onClick={addCreatedSignature}
                    data-testid="add-sig-btn"
                    className="ml-auto inline-flex items-center gap-1.5 rounded-xl bg-iris px-4 py-2 text-sm font-medium text-white shadow-sm transition hover:bg-violet"
                  >
                    <Plus className="h-4 w-4" /> Pasang ke Halaman {pageNo}
                  </button>
                </div>
              </div>
            )}

            {/* Mode B: Unggah Gambar TTD (PNG/JPG/WebP + Hapus Latar Putih) */}
            {creatorTab === 'upload' && (
              <div className="mt-4 space-y-3">
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => sigInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-iris bg-tagiris/40 px-4 py-2.5 text-sm font-medium text-lv transition hover:border-orchid hover:bg-tagiris"
                  >
                    <Upload className="h-4 w-4" /> {uploadFile ? 'Ganti Gambar TTD' : 'Pilih Gambar TTD (PNG/JPG)'}
                  </button>
                  <input
                    ref={sigInputRef}
                    type="file"
                    hidden
                    data-testid="sig-image-input"
                    accept="image/png,image/jpeg,image/webp,image/bmp,image/gif"
                    onChange={(e) => {
                      const f = e.target.files?.[0]
                      if (f) handleSigImageUpload(f, null)
                      e.target.value = ''
                    }}
                  />
                  {uploadPreview && (
                    <button
                      type="button"
                      onClick={toggleUploadRemoveWhite}
                      data-testid="sig-upload-remove-bg"
                      className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-medium transition ${
                        uploadRemoveWhite ? 'border-orchid bg-tagiris text-lv' : 'border-line bg-deep text-ink2 hover:border-orchid'
                      }`}
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      {uploadRemoveWhite ? 'Hapus Latar Putih: Aktif' : 'Hapus Latar Putih (Transparan)'}
                    </button>
                  )}
                </div>

                {uploadErr && (
                  <div className="flex items-start gap-2 rounded-xl bg-errbg p-3 text-xs text-err ring-1 ring-err/30">
                    <AlertCircle className="mt-0.5 h-4 w-4 flex-none" /> <span>{uploadErr}</span>
                  </div>
                )}

                {uploadPreview ? (
                  <div className="flex flex-wrap items-center gap-4 rounded-xl border border-line bg-deep p-3">
                    <div className="flex h-24 w-48 items-center justify-center rounded-lg border border-line p-2" style={checkerStyle}>
                      <img src={uploadPreview.url} alt="Pratinjau tanda tangan" className="max-h-full max-w-full object-contain" />
                    </div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="truncate text-sm font-medium text-ink">{uploadFile?.name}</div>
                      <div className="text-xs text-ink2">
                        {uploadPreview.width} × {uploadPreview.height} px • {uploadRemoveWhite ? 'Latar transparan aktif' : 'Gambar asli'}
                      </div>
                      <button
                        type="button"
                        onClick={addCreatedSignature}
                        data-testid="add-sig-btn"
                        className="mt-2 inline-flex items-center gap-1.5 rounded-xl bg-iris px-4 py-2 text-sm font-medium text-white shadow-sm transition hover:bg-violet"
                      >
                        <Plus className="h-4 w-4" /> Pasang ke Halaman {pageNo}
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-ink2">
                    Tips: Anda bisa mengunggah file PNG transparan (termasuk hasil ekstraksi dari tab <b>PDF ke Word</b>) maupun foto tanda tangan di kertas putih — latar putihnya akan otomatis dibersihkan.
                  </p>
                )}
              </div>
            )}

            {/* Mode C: Ketik Tanda Tangan / Nama / Tanggal */}
            {creatorTab === 'type' && (
              <div className="mt-4 space-y-3">
                <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
                  <input
                    type="text"
                    value={typedText}
                    onChange={(e) => setTypedText(e.target.value)}
                    placeholder="Ketik nama atau tanggal, mis. Didin Oktavianda"
                    data-testid="sig-typed-input"
                    className="w-full rounded-xl border border-line bg-deep px-3.5 py-2.5 text-sm text-ink placeholder:text-muted focus:border-orchid focus:outline-none focus:ring-2 focus:ring-iris/40"
                  />
                  <div className="flex items-center gap-2">
                    {INK_COLORS.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        title={c.label}
                        onClick={() => setInkColor(c.hex)}
                        className={`h-7 w-7 rounded-full border-2 transition ${inkColor === c.hex ? 'scale-110 border-orchid ring-2 ring-iris/40' : 'border-line'}`}
                        style={{ backgroundColor: c.hex }}
                        aria-label={`Warna ${c.label}`}
                      />
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  {TYPED_STYLES.map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setTypedStyle(st.id)}
                      className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition ${typedStyle === st.id ? 'bg-iris text-white' : 'bg-deep text-ink2 hover:text-ink'}`}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>

                {typedPreview && (
                  <div className="flex flex-col gap-3 rounded-xl border border-line bg-deep p-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex h-20 w-full flex-1 items-center justify-center rounded-lg border border-line px-4" style={checkerStyle}>
                      <img src={typedPreview.url} alt="Pratinjau tanda tangan ketikan" className="max-h-16 max-w-full object-contain" />
                    </div>
                    <button
                      type="button"
                      onClick={addCreatedSignature}
                      data-testid="add-sig-btn"
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-iris px-4 py-2.5 text-sm font-medium text-white shadow-sm transition hover:bg-violet sm:w-auto"
                    >
                      <Plus className="h-4 w-4" /> Pasang ke Halaman {pageNo}
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Koleksi TTD tersimpan dalam sesi (untuk dipakai ulang di halaman lain) */}
            {signatures.length > 0 && (
              <div className="mt-4 border-t border-line/60 pt-3">
                <div className="text-xs font-medium text-ink2">Tanda tangan siap pakai (klik untuk pasang lagi di halaman {pageNo}):</div>
                <div className="mt-2 flex flex-wrap gap-2">
                  {signatures.map((sig) => (
                    <button
                      key={sig.id}
                      type="button"
                      onClick={() => placeSignatureOnPage(sig, pageNo)}
                      className="inline-flex items-center gap-2 rounded-xl border border-line bg-deep p-1.5 pr-3 text-xs font-medium text-ink transition hover:border-orchid hover:bg-raised"
                    >
                      <span className="flex h-8 w-14 items-center justify-center rounded-md border border-line/60 p-1" style={checkerStyle}>
                        <img src={sig.url} alt={sig.label} className="max-h-full max-w-full object-contain" />
                      </span>
                      <span className="max-w-[9rem] truncate">{sig.label}</span>
                      <Plus className="h-3.5 w-3.5 text-lv" />
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Langkah 3: Atur Posisi & Ukuran pada Halaman PDF */}
          <div className="fade-up rounded-2xl bg-surface p-5 shadow-sm ring-1 ring-linemuted sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="font-semibold text-ink">2. Atur Posisi &amp; Ukuran di Halaman PDF</h3>
              {pdfState.pages > 1 && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={pageNo <= 1}
                    onClick={() => { setPageNo((p) => Math.max(1, p - 1)); setSelectedId(null) }}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-deep text-ink hover:border-orchid disabled:opacity-40"
                    aria-label="Halaman sebelumnya"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <select
                    value={pageNo}
                    onChange={(e) => { setPageNo(Number(e.target.value)); setSelectedId(null) }}
                    aria-label="Pilih halaman"
                    className="rounded-lg border border-line bg-deep px-2.5 py-1 text-xs font-medium text-ink focus:border-orchid focus:outline-none"
                  >
                    {Array.from({ length: pdfState.pages }, (_, i) => {
                      const n = i + 1
                      const cnt = placements.filter((p) => p.pageNo === n).length
                      return (
                        <option key={n} value={n}>
                          Hal. {n} / {pdfState.pages}{cnt ? ` (${cnt} TTD)` : ''}
                        </option>
                      )
                    })}
                  </select>
                  <button
                    type="button"
                    disabled={pageNo >= pdfState.pages}
                    onClick={() => { setPageNo((p) => Math.min(pdfState.pages, p + 1)); setSelectedId(null) }}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-deep text-ink hover:border-orchid disabled:opacity-40"
                    aria-label="Halaman berikutnya"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              )}
            </div>

            {/* Bilah aksi cepat untuk TTD yang sedang dipilih */}
            {selectedPlacement && (
              <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-orchid/60 bg-tagiris/30 px-3 py-2 text-xs">
                <span className="font-medium text-ink">TTD terpilih:</span>
                <label className="inline-flex items-center gap-1.5 text-ink2">
                  Opasitas
                  <input
                    type="range"
                    min="0.3"
                    max="1"
                    step="0.05"
                    value={selectedPlacement.opacity ?? 1}
                    onChange={(e) => updateOpacity(selectedPlacement.id, Number(e.target.value))}
                    className="w-20 accent-iris"
                  />
                  <span className="w-8 text-right font-mono">{Math.round((selectedPlacement.opacity ?? 1) * 100)}%</span>
                </label>
                {pdfState.pages > 1 && (
                  <button
                    type="button"
                    onClick={() => duplicateToAllPages(selectedPlacement)}
                    className="inline-flex items-center gap-1 rounded-lg border border-line bg-surface px-2.5 py-1 font-medium text-ink hover:border-orchid"
                  >
                    <Copy className="h-3.5 w-3.5" /> Pasang di Semua Halaman
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => removePlacement(selectedPlacement.id)}
                  className="ml-auto inline-flex items-center gap-1 rounded-lg bg-errbg px-2.5 py-1 font-medium text-err hover:bg-errbg/70"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Hapus
                </button>
              </div>
            )}

            {/* Kanvas Halaman PDF + Overlay Interaktif */}
            <div className="mt-4 flex justify-center overflow-hidden rounded-xl border border-line bg-deep/80 p-3 sm:p-5">
              <div
                ref={stageRef}
                data-testid="pdf-sign-stage"
                onPointerDown={() => setSelectedId(null)}
                onPointerMove={onStagePointerMove}
                onPointerUp={endInteraction}
                onPointerCancel={endInteraction}
                className="relative w-full max-w-[680px] select-none overflow-hidden rounded-md bg-white shadow-lg ring-1 ring-black/15"
                style={{ aspectRatio: String(pageAspect) }}
              >
                <canvas ref={pageCanvasRef} className="block h-full w-full" />
                {renderingPage && (
                  <div className="absolute inset-0 flex items-center justify-center bg-white/70 text-xs font-medium text-slate-700">
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Merender halaman…
                  </div>
                )}

                {pagePlacements.map((pl) => {
                  const sig = sigMap.get(pl.sigId)
                  if (!sig) return null
                  const active = pl.id === selectedId
                  return (
                    <div
                      key={pl.id}
                      data-testid={`sig-placement-${pl.id}`}
                      onPointerDown={(e) => startInteraction(e, pl, 'move')}
                      style={{
                        left: `${pl.x * 100}%`,
                        top: `${pl.y * 100}%`,
                        width: `${pl.w * 100}%`,
                        height: `${pl.h * 100}%`,
                        opacity: pl.opacity ?? 1,
                      }}
                      className={`absolute cursor-move touch-none rounded transition-shadow ${
                        active
                          ? 'ring-2 ring-orchid bg-iris/10 shadow-md'
                          : 'ring-1 ring-dashed ring-iris/60 hover:ring-orchid'
                      }`}
                    >
                      <img src={sig.url} alt={sig.label} draggable={false} className="pointer-events-none h-full w-full object-contain" />
                      {active && (
                        <>
                          <button
                            type="button"
                            onPointerDown={(e) => e.stopPropagation()}
                            onClick={(e) => { e.stopPropagation(); removePlacement(pl.id) }}
                            aria-label="Hapus tanda tangan ini"
                            className="absolute -right-2.5 -top-2.5 flex h-6 w-6 items-center justify-center rounded-full bg-warmmid text-white shadow hover:scale-105"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                          <div
                            data-testid={`sig-resize-${pl.id}`}
                            onPointerDown={(e) => startInteraction(e, pl, 'resize')}
                            title="Tarik untuk ubah ukuran"
                            className="absolute -bottom-2.5 -right-2.5 flex h-6 w-6 cursor-nwse-resize items-center justify-center rounded-full border-2 border-white bg-iris text-white shadow"
                          >
                            <span className="h-2 w-2 rounded-full bg-white" />
                          </div>
                        </>
                      )}
                    </div>
                  )
                })}
              </div>
            </div>

            <p className="mt-3 flex items-start gap-1.5 text-xs text-ink2">
              <Info className="mt-0.5 h-3.5 w-3.5 flex-none" />
              <span>
                Geser tanda tangan ke posisi yang tepat, lalu tarik titik sudut kanan bawah untuk memperbesar/memperkecil. Teks dan kualitas halaman PDF asli tetap tajam &amp; bisa diseleksi.
              </span>
            </p>

            {/* Tombol Simpan PDF */}
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleSave}
                disabled={busy || !placements.length}
                data-testid="sign-save"
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-iris px-6 py-3.5 font-medium text-white shadow-sm transition hover:bg-violet active:scale-[.98] disabled:opacity-50 sm:w-auto"
              >
                {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : result ? <RefreshCw className="h-5 w-5" /> : <Check className="h-5 w-5" />}
                {busy ? 'Menyimpan PDF…' : result ? 'Simpan Ulang PDF Bertanda Tangan' : 'Simpan PDF Bertanda Tangan'}
              </button>
              {!placements.length && (
                <span className="text-xs text-muted">Pasang minimal 1 tanda tangan di atas untuk mengaktifkan tombol simpan.</span>
              )}
            </div>

            {busy && progress && (
              <div className="fade-up mt-4" role="status" aria-live="polite">
                <div className="flex items-center justify-between text-xs text-ink2">
                  <span>{progress.label}</span>
                  <span>{pct}%</span>
                </div>
                <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-deep">
                  <div className="h-full rounded-full bg-grad transition-all duration-300" style={{ width: `${Math.max(4, pct)}%` }} />
                </div>
              </div>
            )}

            {runErr && (
              <div role="alert" data-testid="sign-error" className="fade-up mt-4 flex items-start gap-2 rounded-xl bg-errbg p-4 text-sm text-err ring-1 ring-err/30">
                <AlertCircle className="mt-0.5 h-4 w-4 flex-none" /> <span>{runErr}</span>
              </div>
            )}
          </div>

          {/* Langkah 4: Hasil & Unduh */}
          {result && (
            <div className="fade-up rounded-2xl bg-surface p-5 shadow-sm ring-1 ring-linemuted sm:p-6" data-testid="sign-result">
              <div className="flex gap-4">
                {result.thumb && (
                  <div className="h-28 w-20 flex-none overflow-hidden rounded-lg bg-deep ring-1 ring-linemuted sm:h-36 sm:w-28">
                    <img src={result.thumb} alt="Pratinjau PDF bertanda tangan" className="h-full w-full object-contain object-top" />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <h3 className="font-semibold text-ink">PDF bertanda tangan siap diunduh!</h3>
                  <span className="mt-1.5 inline-flex flex-wrap items-center gap-1 rounded-full bg-okbg px-2.5 py-1 text-xs font-semibold text-ok" data-testid="sign-badge">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {result.filename} • {formatBytes(result.blob.size)}
                  </span>
                  <p className="mt-2 text-sm text-ink2" data-testid="sign-summary">
                    {result.signedCount} tanda tangan diterapkan pada halaman {result.signedPages.join(', ')} (dari {result.pages} halaman)
                  </p>
                  <p className="mt-1 text-xs text-ink2">Teks asli PDF tetap utuh dan dapat diseleksi.</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => download(result.blob, result.filename)}
                data-testid="sign-download"
                className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-iris px-6 py-3.5 font-medium text-white transition hover:bg-violet active:scale-[.98] sm:w-auto"
              >
                <Download className="h-5 w-5" /> Unduh PDF ({result.filename})
              </button>
            </div>
          )}
        </>
      )}

      <p className="pb-6 pt-2 text-center text-xs text-muted">
        <PenTool className="mr-1 inline h-3.5 w-3.5" />
        Pembubuhan tanda tangan diproses 100% di browser — file PDF dan tanda tangan Anda tidak pernah diunggah ke server.
      </p>
    </div>
  )
}
