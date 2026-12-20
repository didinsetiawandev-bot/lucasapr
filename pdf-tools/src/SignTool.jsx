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
  RotateCcw,
  RotateCw,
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
  UPLOAD_INK_MODES,
  cropCanvasToPng,
  normalizeAngle,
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
  { id: 'upload', label: 'Unggah', icon: Upload },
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
  const [strokes, setStrokes] = useState([])
  const drawingRef = useRef(false)
  const padCanvasRef = useRef(null)

  // Unggah gambar TTD + hapus background adaptif & rotasi sebelum dipasang
  const [uploadFile, setUploadFile] = useState(null)
  const [uploadPreview, setUploadPreview] = useState(null)
  const [uploadRemoveBg, setUploadRemoveBg] = useState(true)
  const [uploadSensitivity, setUploadSensitivity] = useState(50)
  const [uploadInkMode, setUploadInkMode] = useState('original')
  const [uploadAngle, setUploadAngle] = useState(0)
  const [uploadErr, setUploadErr] = useState('')
  const sigInputRef = useRef(null)
  const uploadReqRef = useRef(0)

  // Ketik TTD / nama / tanggal
  const [typedText, setTypedText] = useState('')
  const [typedStyle, setTypedStyle] = useState('caligraphy')
  const [typedPreview, setTypedPreview] = useState(null)

  // Koleksi tanda tangan tersimpan & penempatan pada halaman PDF
  const [signatures, setSignatures] = useState([]) // [{ id, label, url, bytes, aspect }]
  const [placements, setPlacements] = useState([]) // [{ id, sigId, pageNo, x, y, w, h, rotation, opacity }]
  const [selectedId, setSelectedId] = useState(null)

  // Simpan hasil PDF
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState(null)
  const [runErr, setRunErr] = useState('')
  const [result, setResult] = useState(null)

  const pageCanvasRef = useRef(null)
  const stageRef = useRef(null)
  const dragRef = useRef(null)

  useEffect(() => {
    return () => { pdfState?.pdf?.destroy?.() }
  }, [pdfState])

  useEffect(() => {
    return () => { if (uploadPreview?.url) URL.revokeObjectURL(uploadPreview.url) }
  }, [uploadPreview])

  useEffect(() => {
    return () => { if (typedPreview?.url) URL.revokeObjectURL(typedPreview.url) }
  }, [typedPreview])

  // Render halaman PDF aktif saat berubah
  useEffect(() => {
    if (!pdfState?.pdf || !pageCanvasRef.current) return
    let cancelled = false
    setRenderingPage(true)
    renderPageToCanvas(pdfState.pdf, pageNo, pageCanvasRef.current, 760)
      .then((info) => { if (!cancelled) setPageAspect(info.aspect) })
      .catch(() => {})
      .finally(() => { if (!cancelled) setRenderingPage(false) })
    return () => { cancelled = true }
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

  const onPadUp = () => { drawingRef.current = false }

  // Upload file gambar TTD + opsi hapus background adaptif (foto kertas abu-abu/bayangan/putih) & rotasi
  const processUploadedSig = async (
    file,
    { removeBg = null, sensitivity = uploadSensitivity, inkMode = uploadInkMode, angle = uploadAngle } = {},
  ) => {
    if (!file) return
    const reqId = ++uploadReqRef.current
    setUploadErr('')
    try {
      const res = await prepareUploadedSignature(file, { removeBg, sensitivity, inkMode, angle })
      if (uploadReqRef.current !== reqId) return
      setUploadFile(file)
      setUploadRemoveBg(res.removedBg)
      setUploadSensitivity(res.sensitivity)
      setUploadInkMode(res.inkMode)
      setUploadAngle(res.angle)
      setUploadPreview({ ...res, url: URL.createObjectURL(res.blob) })
    } catch (e) {
      if (uploadReqRef.current !== reqId) return
      setUploadErr(e.message || 'Gagal memuat gambar tanda tangan.')
    }
  }

  const toggleUploadRemoveBg = async () => {
    if (!uploadFile) return
    await processUploadedSig(uploadFile, { removeBg: !uploadRemoveBg })
  }

  const changeUploadSensitivity = async (val) => {
    setUploadSensitivity(val)
    if (!uploadFile) return
    await processUploadedSig(uploadFile, { removeBg: true, sensitivity: val })
  }

  const changeUploadInkMode = async (mode) => {
    setUploadInkMode(mode)
    if (!uploadFile) return
    await processUploadedSig(uploadFile, { removeBg: true, inkMode: mode })
  }

  const rotateUploadedSig = async (nextAngle) => {
    if (!uploadFile) return
    const norm = normalizeAngle(nextAngle)
    await processUploadedSig(uploadFile, { removeBg: uploadRemoveBg, angle: norm })
  }

  // Pasang sebuah signature asset ke halaman aktif
  const placeSignatureOnPage = (sig, targetPage = pageNo) => {
    const w = Math.min(0.4, Math.max(0.16, sig.aspect < 1 ? 0.18 : 0.26))
    const h = Math.min(0.36, Math.max(0.04, (w * pageAspect) / sig.aspect))
    const samePageCount = placements.filter((p) => p.pageNo === targetPage).length
    const offset = (samePageCount % 4) * 0.03
    const x = Math.max(0.05, Math.min(0.95 - w, 0.62 - offset))
    const y = Math.max(0.05, Math.min(0.95 - h, 0.72 - offset))
    const id = nextId('pl')
    setPlacements((list) => [...list, { id, sigId: sig.id, pageNo: targetPage, x, y, w, h, rotation: 0, opacity: 1 }])
    setSelectedId(id)
    setResult(null)
    setRunErr('')
  }

  // Tambahkan TTD dari tab pembuat aktif -> simpan ke tray & langsung pasang ke halaman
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
      const baseLabel = uploadFile?.name?.replace(/\.[^.]+$/, '') || `TTD Unggah #${signatures.length + 1}`
      label = uploadAngle ? `${baseLabel} (${uploadAngle}°)` : baseLabel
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

  // Drag (move), Resize, dan Rotate interaktif pada halaman PDF
  const startInteraction = (e, placement, mode) => {
    e.preventDefault()
    e.stopPropagation()
    setSelectedId(placement.id)
    const stage = stageRef.current
    if (!stage) return
    const rect = stage.getBoundingClientRect()
    const centerX = rect.left + (placement.x + placement.w / 2) * rect.width
    const centerY = rect.top + (placement.y + placement.h / 2) * rect.height
    const startPointerAngle = Math.atan2(e.clientY - centerY, e.clientX - centerX) * (180 / Math.PI)

    dragRef.current = {
      id: placement.id,
      mode, // 'move' | 'resize' | 'rotate'
      startX: e.clientX,
      startY: e.clientY,
      origX: placement.x,
      origY: placement.y,
      origW: placement.w,
      origH: placement.h,
      origRot: placement.rotation || 0,
      centerX,
      centerY,
      startPointerAngle,
      rectW: rect.width,
      rectH: rect.height,
    }
    e.currentTarget.setPointerCapture?.(e.pointerId)
  }

  const onStagePointerMove = (e) => {
    const d = dragRef.current
    if (!d) return
    e.preventDefault()

    setPlacements((list) =>
      list.map((p) => {
        if (p.id !== d.id) return p
        if (d.mode === 'move') {
          const dx = (e.clientX - d.startX) / d.rectW
          const dy = (e.clientY - d.startY) / d.rectH
          const nx = Math.max(0, Math.min(1 - p.w, d.origX + dx))
          const ny = Math.max(0, Math.min(1 - p.h, d.origY + dy))
          return { ...p, x: nx, y: ny }
        }
        if (d.mode === 'rotate') {
          const curAngle = Math.atan2(e.clientY - d.centerY, e.clientX - d.centerX) * (180 / Math.PI)
          const raw = normalizeAngle(d.origRot + (curAngle - d.startPointerAngle))
          // Magnet ringan ke kelipatan 90° saat sangat dekat (<= 3°) agar mudah lurus
          const snapTargets = [-180, -90, 0, 90, 180]
          const snapped = snapTargets.find((t) => Math.abs(raw - t) <= 3)
          return { ...p, rotation: snapped !== undefined ? (snapped === -180 ? 180 : snapped) : raw }
        }
        // Resize proporsional dari sudut kanan-bawah
        const dx = (e.clientX - d.startX) / d.rectW
        const ratio = d.origH / Math.max(0.001, d.origW)
        const maxW = Math.min(0.95 - d.origX, (0.98 - d.origY) / ratio)
        const nw = Math.max(0.06, Math.min(maxW, d.origW + dx))
        const nh = nw * ratio
        return { ...p, w: nw, h: nh }
      }),
    )
    setResult(null)
  }

  const endInteraction = () => { dragRef.current = null }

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

  const updatePlacement = (id, patch) => {
    setPlacements((list) => list.map((p) => (p.id === id ? { ...p, ...patch } : p)))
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
      } catch { /* pratinjau opsional */ }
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
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
      {/* Langkah 1: Unggah PDF */}
      {!pdfState ? (
        <div className="space-y-3">
          <Dropzone
            onFiles={onPdfFiles}
            multiple={false}
            accept=".pdf,application/pdf"
            badges={['PDF', 'Gambar TTD', 'Unggah PNG/JPG + Putar', 'Ketik']}
            buttonLabel="Pilih File PDF"
            title="Tarik & lepas PDF untuk ditandatangani"
            subtitle="atau pilih dari perangkat Anda — teks & kualitas asli PDF tetap terjaga"
          />
          {checking && (
            <div className="flex items-center gap-2 rounded-xl bg-surface p-4 text-sm text-ink2 shadow-sm ring-1 ring-linemuted">
              <Loader2 className="h-4 w-4 animate-spin text-lv" aria-hidden="true" /> Membuka file PDF…
            </div>
          )}
          {loadErr && (
            <div role="alert" data-testid="sign-error" className="fade-up flex items-start gap-2 rounded-xl bg-errbg p-4 text-sm text-err ring-1 ring-err/30">
              <AlertCircle className="mt-0.5 h-4 w-4 flex-none" aria-hidden="true" /> <span>{loadErr}</span>
            </div>
          )}
        </div>
      ) : (
        <>
          {/* Bar Info File */}
          <div className="fade-up flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-surface px-5 py-4 shadow-sm ring-1 ring-linemuted" data-testid="sign-file-card">
            <div className="min-w-0">
              <div className="truncate font-medium text-ink" title={pdfState.file.name}>{pdfState.file.name}</div>
              <div className="mt-0.5 text-xs text-ink2">
                {formatBytes(pdfState.file.size)} • {pdfState.pages} halaman • {placements.length} tanda tangan terpasang
              </div>
            </div>
            <button
              type="button"
              onClick={resetAll}
              className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-lg border border-line px-3.5 py-1.5 text-xs font-medium text-ink2 transition-colors hover:border-orchid hover:text-ink"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" /> Ganti PDF
            </button>
          </div>

          {/* Layout 2 Kolom di Desktop (Panel TTD kiri sticky + Editor PDF kanan) agar tidak perlu bolak-balik scroll */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[360px_minmax(0,1fr)] lg:items-start">
            {/* KOLOM KIRI: Pembuat & Daftar Tanda Tangan */}
            <aside className="fade-up min-w-0 space-y-4 rounded-2xl bg-surface p-5 shadow-sm ring-1 ring-linemuted sm:p-6 lg:sticky lg:top-20">
              <div>
                <h2 className="text-base font-semibold text-ink">1. Buat atau Unggah TTD</h2>
                <div className="mt-3 grid grid-cols-3 gap-1 rounded-xl border border-line bg-deep p-1" role="tablist" aria-label="Cara membuat tanda tangan">
                  {CREATOR_TABS.map(({ id, label, icon: Icon }) => (
                    <button
                      key={id}
                      type="button"
                      role="tab"
                      aria-selected={creatorTab === id}
                      data-testid={`sign-creator-${id}`}
                      onClick={() => { setCreatorTab(id); setRunErr('') }}
                      className={`inline-flex min-h-[38px] cursor-pointer items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium transition-colors ${
                        creatorTab === id ? 'bg-iris text-white shadow-sm' : 'text-ink2 hover:text-ink'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5 flex-none" aria-hidden="true" /> {label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Mode A: Gambar Langsung */}
              {creatorTab === 'draw' && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs text-ink2">Tinta:</span>
                      {INK_COLORS.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          title={c.label}
                          onClick={() => setInkColor(c.hex)}
                          className={`h-6 w-6 cursor-pointer rounded-full border-2 transition ${inkColor === c.hex ? 'scale-110 border-orchid ring-2 ring-iris/40' : 'border-line'}`}
                          style={{ backgroundColor: c.hex }}
                          aria-label={`Warna ${c.label}`}
                        />
                      ))}
                    </div>
                    <div className="flex items-center gap-1">
                      {STROKE_WIDTHS.map((sw) => (
                        <button
                          key={sw.id}
                          type="button"
                          onClick={() => setStrokePx(sw.px)}
                          className={`cursor-pointer rounded-full px-2.5 py-1 text-xs font-medium transition-colors ${strokePx === sw.px ? 'bg-iris text-white' : 'bg-deep text-ink2 hover:text-ink'}`}
                        >
                          {sw.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="relative overflow-hidden rounded-xl border-2 border-dashed border-line bg-white">
                    <canvas
                      ref={padCanvasRef}
                      width={640}
                      height={240}
                      data-testid="signature-pad"
                      onPointerDown={onPadDown}
                      onPointerMove={onPadMove}
                      onPointerUp={onPadUp}
                      onPointerCancel={onPadUp}
                      className="h-36 w-full cursor-crosshair touch-none sm:h-40"
                    />
                    {!strokes.length && (
                      <div className="pointer-events-none absolute inset-0 flex items-center justify-center px-4 text-center text-xs text-slate-400">
                        Goreskan tanda tangan di sini (mouse / layar sentuh)
                      </div>
                    )}
                    <div className="pointer-events-none absolute inset-x-6 bottom-6 border-b border-dashed border-slate-300" />
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setStrokes((s) => s.slice(0, -1))}
                      disabled={!strokes.length}
                      className="inline-flex min-h-[38px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-line bg-deep px-2.5 py-1.5 text-xs font-medium text-ink2 transition-colors hover:border-orchid hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <Undo2 className="h-3.5 w-3.5" aria-hidden="true" /> Urungkan
                    </button>
                    <button
                      type="button"
                      onClick={() => setStrokes([])}
                      disabled={!strokes.length}
                      className="inline-flex min-h-[38px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-line bg-deep px-2.5 py-1.5 text-xs font-medium text-ink2 transition-colors hover:border-orchid hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <Eraser className="h-3.5 w-3.5" aria-hidden="true" /> Bersihkan
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={addCreatedSignature}
                    data-testid="add-sig-btn"
                    className="inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-iris px-4 py-2.5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-violet"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" /> Pasang ke Halaman {pageNo}
                  </button>
                </div>
              )}

              {/* Mode B: Unggah Gambar TTD (PNG/JPG/WebP + Hapus Latar Putih + Rotasi!) */}
              {creatorTab === 'upload' && (
                <div className="space-y-3">
                  <button
                    type="button"
                    onClick={() => sigInputRef.current?.click()}
                    className="inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-iris bg-tagiris/40 px-4 py-2.5 text-sm font-medium text-lv transition-colors hover:border-orchid hover:bg-tagiris"
                  >
                    <Upload className="h-4 w-4" aria-hidden="true" />
                    {uploadFile ? 'Ganti Gambar TTD' : 'Pilih Gambar TTD (PNG/JPG)'}
                  </button>
                  <input
                    ref={sigInputRef}
                    type="file"
                    hidden
                    data-testid="sig-image-input"
                    accept="image/png,image/jpeg,image/webp,image/bmp,image/gif"
                    onChange={(e) => {
                      const f = e.target.files?.[0]
                      if (f) processUploadedSig(f, { removeBg: null, sensitivity: 50, inkMode: 'original', angle: 0 })
                      e.target.value = ''
                    }}
                  />

                  {uploadErr && (
                    <div role="alert" className="flex items-start gap-2 rounded-xl bg-errbg p-3 text-xs text-err ring-1 ring-err/30">
                      <AlertCircle className="mt-0.5 h-4 w-4 flex-none" aria-hidden="true" /> <span>{uploadErr}</span>
                    </div>
                  )}

                  {uploadPreview ? (
                    <div className="space-y-3 rounded-xl border border-line bg-deep p-3.5">
                      <div className="relative flex h-32 w-full items-center justify-center rounded-lg border border-line p-2.5" style={checkerStyle}>
                        <img src={uploadPreview.url} alt="Pratinjau tanda tangan unggahan" className="max-h-full max-w-full object-contain" />
                        {uploadAngle !== 0 && (
                          <span data-testid="upload-angle-badge" className="absolute right-2 top-2 rounded-full bg-surface/95 px-2 py-0.5 font-mono text-[10px] font-semibold text-ink ring-1 ring-line">
                            {uploadAngle}°
                          </span>
                        )}
                      </div>

                      <div className="flex items-center justify-between gap-2 text-xs text-ink2">
                        <span className="truncate font-medium text-ink" title={uploadFile?.name}>{uploadFile?.name}</span>
                        <span className="flex-none font-mono">{uploadPreview.width}×{uploadPreview.height}</span>
                      </div>

                      {/* Kontrol Rotasi TTD Unggahan */}
                      <div className="space-y-2 rounded-lg border border-line/70 bg-surface/60 p-2.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-ink">Putar Gambar TTD</span>
                          <span className="font-mono text-ink2">{uploadAngle}°</span>
                        </div>
                        <div className="grid grid-cols-3 gap-1.5">
                          <button
                            type="button"
                            data-testid="upload-rot-ccw"
                            onClick={() => rotateUploadedSig(uploadAngle - 90)}
                            className="inline-flex min-h-[36px] cursor-pointer items-center justify-center gap-1 rounded-lg border border-line bg-deep px-2 py-1 text-xs font-medium text-ink transition-colors hover:border-orchid"
                          >
                            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" /> -90°
                          </button>
                          <button
                            type="button"
                            data-testid="upload-rot-cw"
                            onClick={() => rotateUploadedSig(uploadAngle + 90)}
                            className="inline-flex min-h-[36px] cursor-pointer items-center justify-center gap-1 rounded-lg border border-line bg-deep px-2 py-1 text-xs font-medium text-ink transition-colors hover:border-orchid"
                          >
                            <RotateCw className="h-3.5 w-3.5" aria-hidden="true" /> +90°
                          </button>
                          <button
                            type="button"
                            disabled={uploadAngle === 0}
                            onClick={() => rotateUploadedSig(0)}
                            className="inline-flex min-h-[36px] cursor-pointer items-center justify-center rounded-lg border border-line bg-deep px-2 py-1 text-xs font-medium text-ink2 transition-colors hover:border-orchid hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            Reset
                          </button>
                        </div>
                        <label className="flex items-center gap-2 pt-0.5 text-[11px] text-ink2">
                          <span className="sr-only">Sudut rotasi halus</span>
                          <input
                            type="range"
                            min="-180"
                            max="180"
                            step="1"
                            value={uploadAngle}
                            data-testid="upload-rot-slider"
                            onChange={(e) => rotateUploadedSig(Number(e.target.value))}
                            className="w-full accent-iris"
                          />
                        </label>
                      </div>

                      {/* Kontrol Hapus Background (kertas putih, abu-abu, maupun foto kamera berbayang) */}
                      <div className="space-y-2.5 rounded-lg border border-line/70 bg-surface/60 p-2.5">
                        <button
                          type="button"
                          onClick={toggleUploadRemoveBg}
                          data-testid="sig-upload-remove-bg"
                          className={`inline-flex min-h-[38px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                            uploadRemoveBg ? 'border-orchid bg-tagiris text-lv' : 'border-line bg-deep text-ink2 hover:border-orchid hover:text-ink'
                          }`}
                        >
                          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                          {uploadRemoveBg ? 'Hapus Background: Aktif' : 'Hapus Background (Jadikan Transparan)'}
                        </button>

                        {uploadRemoveBg && (
                          <div className="space-y-2 pt-0.5">
                            <label className="block space-y-1 text-xs">
                              <span className="flex items-center justify-between text-ink2">
                                <span>Kepekaan hapus latar</span>
                                <span data-testid="upload-sens-value" className="font-mono font-medium text-ink">{uploadSensitivity}%</span>
                              </span>
                              <input
                                type="range"
                                min="0"
                                max="100"
                                step="2"
                                value={uploadSensitivity}
                                data-testid="upload-sens-slider"
                                onChange={(e) => changeUploadSensitivity(Number(e.target.value))}
                                className="w-full accent-iris"
                              />
                            </label>

                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-[11px] text-ink2">Tinta:</span>
                              {UPLOAD_INK_MODES.map((m) => (
                                <button
                                  key={m.id}
                                  type="button"
                                  data-testid={`upload-ink-${m.id}`}
                                  onClick={() => changeUploadInkMode(m.id)}
                                  className={`cursor-pointer rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors ${
                                    uploadInkMode === m.id ? 'bg-iris text-white' : 'bg-deep text-ink2 hover:text-ink'
                                  }`}
                                >
                                  {m.label}
                                </button>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={addCreatedSignature}
                        data-testid="add-sig-btn"
                        className="inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-iris px-4 py-2.5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-violet"
                      >
                        <Plus className="h-4 w-4" aria-hidden="true" /> Pasang ke Halaman {pageNo}
                      </button>
                    </div>
                  ) : (
                    <p className="text-xs leading-relaxed text-ink2">
                      Mendukung PNG transparan maupun <b>foto kertas tanda tangan</b> (latar putih, abu-abu, atau berbayang) — background otomatis dibersihkan menjadi transparan dan gambar bisa diputar sesuai arah.
                    </p>
                  )}
                </div>
              )}

              {/* Mode C: Ketik Tanda Tangan / Nama / Tanggal */}
              {creatorTab === 'type' && (
                <div className="space-y-3">
                  <div>
                    <label htmlFor="sig-typed-field" className="sr-only">Teks tanda tangan atau tanggal</label>
                    <input
                      id="sig-typed-field"
                      type="text"
                      value={typedText}
                      onChange={(e) => setTypedText(e.target.value)}
                      placeholder="Ketik nama atau tanggal, mis. Abu Bakar"
                      data-testid="sig-typed-input"
                      className="w-full rounded-xl border border-line bg-deep px-3.5 py-2.5 text-sm text-ink placeholder:text-muted focus:border-orchid focus:outline-none focus:ring-2 focus:ring-iris/40"
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap gap-1.5">
                      {TYPED_STYLES.map((st) => (
                        <button
                          key={st.id}
                          type="button"
                          onClick={() => setTypedStyle(st.id)}
                          className={`cursor-pointer rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${typedStyle === st.id ? 'bg-iris text-white' : 'bg-deep text-ink2 hover:text-ink'}`}
                        >
                          {st.label}
                        </button>
                      ))}
                    </div>
                    <div className="flex items-center gap-1.5">
                      {INK_COLORS.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          title={c.label}
                          onClick={() => setInkColor(c.hex)}
                          className={`h-6 w-6 cursor-pointer rounded-full border-2 transition ${inkColor === c.hex ? 'scale-110 border-orchid ring-2 ring-iris/40' : 'border-line'}`}
                          style={{ backgroundColor: c.hex }}
                          aria-label={`Warna ${c.label}`}
                        />
                      ))}
                    </div>
                  </div>

                  {typedPreview && (
                    <div className="space-y-3 rounded-xl border border-line bg-deep p-3">
                      <div className="flex h-20 w-full items-center justify-center rounded-lg border border-line px-3" style={checkerStyle}>
                        <img src={typedPreview.url} alt="Pratinjau tanda tangan ketikan" className="max-h-16 max-w-full object-contain" />
                      </div>
                      <button
                        type="button"
                        onClick={addCreatedSignature}
                        data-testid="add-sig-btn"
                        className="inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-iris px-4 py-2.5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-violet"
                      >
                        <Plus className="h-4 w-4" aria-hidden="true" /> Pasang ke Halaman {pageNo}
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Daftar TTD tersimpan dalam sesi */}
              {signatures.length > 0 && (
                <div className="border-t border-line/60 pt-3.5">
                  <div className="text-xs font-medium text-ink2">Tersimpan (klik untuk pasang di hal. {pageNo}):</div>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {signatures.map((sig) => (
                      <button
                        key={sig.id}
                        type="button"
                        onClick={() => placeSignatureOnPage(sig, pageNo)}
                        className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-line bg-deep p-1.5 pr-2.5 text-xs font-medium text-ink transition-colors hover:border-orchid hover:bg-raised"
                      >
                        <span className="flex h-8 w-12 items-center justify-center rounded-md border border-line/60 p-1" style={checkerStyle}>
                          <img src={sig.url} alt={sig.label} className="max-h-full max-w-full object-contain" />
                        </span>
                        <span className="max-w-[7rem] truncate">{sig.label}</span>
                        <Plus className="h-3.5 w-3.5 text-lv" aria-hidden="true" />
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </aside>

            {/* KOLOM KANAN: Editor Halaman PDF & Simpan */}
            <div className="min-w-0 space-y-5">
              <div className="fade-up rounded-2xl bg-surface p-5 shadow-sm ring-1 ring-linemuted sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="text-base font-semibold text-ink">2. Atur Posisi, Ukuran &amp; Rotasi</h2>
                  {pdfState.pages > 1 && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={pageNo <= 1}
                        onClick={() => { setPageNo((p) => Math.max(1, p - 1)); setSelectedId(null) }}
                        className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-line bg-deep text-ink transition-colors hover:border-orchid disabled:cursor-not-allowed disabled:opacity-40"
                        aria-label="Halaman sebelumnya"
                      >
                        <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <select
                        value={pageNo}
                        onChange={(e) => { setPageNo(Number(e.target.value)); setSelectedId(null) }}
                        aria-label="Pilih halaman"
                        className="min-h-[36px] rounded-lg border border-line bg-deep px-2.5 py-1 text-xs font-medium text-ink focus:border-orchid focus:outline-none"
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
                        className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-line bg-deep text-ink transition-colors hover:border-orchid disabled:cursor-not-allowed disabled:opacity-40"
                        aria-label="Halaman berikutnya"
                      >
                        <ChevronRight className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  )}
                </div>

                {/* Bilah kontrol TTD yang sedang dipilih (Rotasi + Opasitas + Duplikat + Hapus) */}
                {selectedPlacement && (
                  <div className="mt-3 space-y-2.5 rounded-xl border border-orchid/60 bg-tagiris/30 p-3 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-ink">Putar:</span>
                      <button
                        type="button"
                        data-testid="placed-rot-ccw"
                        onClick={() => updatePlacement(selectedPlacement.id, { rotation: normalizeAngle((selectedPlacement.rotation || 0) - 90) })}
                        className="inline-flex min-h-[32px] cursor-pointer items-center gap-1 rounded-lg border border-line bg-surface px-2.5 py-1 font-medium text-ink transition-colors hover:border-orchid"
                      >
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" /> -90°
                      </button>
                      <button
                        type="button"
                        data-testid="placed-rot-cw"
                        onClick={() => updatePlacement(selectedPlacement.id, { rotation: normalizeAngle((selectedPlacement.rotation || 0) + 90) })}
                        className="inline-flex min-h-[32px] cursor-pointer items-center gap-1 rounded-lg border border-line bg-surface px-2.5 py-1 font-medium text-ink transition-colors hover:border-orchid"
                      >
                        <RotateCw className="h-3.5 w-3.5" aria-hidden="true" /> +90°
                      </button>
                      <label className="inline-flex flex-1 items-center gap-2 text-ink2 min-w-[140px]">
                        <span className="sr-only">Sudut rotasi tanda tangan</span>
                        <input
                          type="range"
                          min="-180"
                          max="180"
                          step="1"
                          value={selectedPlacement.rotation || 0}
                          data-testid="placed-rot-slider"
                          onChange={(e) => updatePlacement(selectedPlacement.id, { rotation: normalizeAngle(Number(e.target.value)) })}
                          className="w-full accent-iris"
                        />
                        <span data-testid="placed-rot-value" className="w-10 text-right font-mono font-medium text-ink">
                          {selectedPlacement.rotation || 0}°
                        </span>
                      </label>
                      {(selectedPlacement.rotation || 0) !== 0 && (
                        <button
                          type="button"
                          onClick={() => updatePlacement(selectedPlacement.id, { rotation: 0 })}
                          className="cursor-pointer rounded-lg border border-line bg-surface px-2 py-1 text-[11px] font-medium text-ink2 hover:border-orchid hover:text-ink"
                        >
                          0°
                        </button>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 border-t border-line/50 pt-2">
                      <label className="inline-flex items-center gap-1.5 text-ink2">
                        Opasitas
                        <input
                          type="range"
                          min="0.3"
                          max="1"
                          step="0.05"
                          value={selectedPlacement.opacity ?? 1}
                          onChange={(e) => updatePlacement(selectedPlacement.id, { opacity: Number(e.target.value) })}
                          className="w-20 accent-iris"
                        />
                        <span className="w-8 text-right font-mono">{Math.round((selectedPlacement.opacity ?? 1) * 100)}%</span>
                      </label>
                      {pdfState.pages > 1 && (
                        <button
                          type="button"
                          onClick={() => duplicateToAllPages(selectedPlacement)}
                          className="inline-flex min-h-[32px] cursor-pointer items-center gap-1 rounded-lg border border-line bg-surface px-2.5 py-1 font-medium text-ink transition-colors hover:border-orchid"
                        >
                          <Copy className="h-3.5 w-3.5" aria-hidden="true" /> Semua Halaman
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => removePlacement(selectedPlacement.id)}
                        className="ml-auto inline-flex min-h-[32px] cursor-pointer items-center gap-1 rounded-lg bg-errbg px-2.5 py-1 font-medium text-err transition-colors hover:bg-errbg/70"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" /> Hapus
                      </button>
                    </div>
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
                    className="relative w-full max-w-[600px] select-none overflow-hidden rounded-md bg-white shadow-lg ring-1 ring-black/15"
                    style={{ aspectRatio: String(pageAspect) }}
                  >
                    <canvas ref={pageCanvasRef} className="block h-full w-full" />
                    {renderingPage && (
                      <div className="absolute inset-0 flex items-center justify-center bg-white/75 text-xs font-medium text-slate-700">
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" /> Merender halaman…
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
                            transform: `rotate(${pl.rotation || 0}deg)`,
                            transformOrigin: 'center center',
                            opacity: pl.opacity ?? 1,
                          }}
                          className={`absolute cursor-move touch-none rounded transition-shadow ${
                            active
                              ? 'bg-iris/10 ring-2 ring-orchid shadow-md'
                              : 'ring-1 ring-dashed ring-iris/60 hover:ring-orchid'
                          }`}
                        >
                          <img src={sig.url} alt={sig.label} draggable={false} className="pointer-events-none h-full w-full object-contain" />
                          {active && (
                            <>
                              {/* Pegangan Rotasi di atas tengah */}
                              <div className="pointer-events-none absolute -top-5 left-1/2 h-5 w-px -translate-x-1/2 bg-orchid" />
                              <button
                                type="button"
                                data-testid={`sig-rotate-${pl.id}`}
                                onPointerDown={(e) => startInteraction(e, pl, 'rotate')}
                                title="Tarik untuk memutar tanda tangan"
                                aria-label="Putar tanda tangan"
                                className="absolute -top-9 left-1/2 flex h-7 w-7 -translate-x-1/2 cursor-grab items-center justify-center rounded-full border-2 border-white bg-iris text-white shadow active:cursor-grabbing"
                              >
                                <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>

                              {/* Tombol Hapus */}
                              <button
                                type="button"
                                onPointerDown={(e) => e.stopPropagation()}
                                onClick={(e) => { e.stopPropagation(); removePlacement(pl.id) }}
                                aria-label="Hapus tanda tangan ini"
                                className="absolute -right-2.5 -top-2.5 flex h-6 w-6 cursor-pointer items-center justify-center rounded-full bg-warmmid text-white shadow"
                              >
                                <X className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>

                              {/* Pegangan Ubah Ukuran proporsional */}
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
                  <Info className="mt-0.5 h-3.5 w-3.5 flex-none" aria-hidden="true" />
                  <span>
                    Geser tanda tangan untuk memindahkan, tarik titik kanan bawah untuk mengubah ukuran, atau tarik tombol putar di atas untuk memutar sudut.
                  </span>
                </p>

                {/* Tombol Simpan PDF */}
                <div className="mt-5 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={handleSave}
                    disabled={busy || !placements.length}
                    data-testid="sign-save"
                    className="inline-flex min-h-[46px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-iris px-6 py-3 font-medium text-white shadow-sm transition-colors hover:bg-violet disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
                  >
                    {busy ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" /> : result ? <RefreshCw className="h-5 w-5" aria-hidden="true" /> : <Check className="h-5 w-5" aria-hidden="true" />}
                    {busy ? 'Menyimpan PDF…' : result ? 'Simpan Ulang PDF Bertanda Tangan' : 'Simpan PDF Bertanda Tangan'}
                  </button>
                  {!placements.length && (
                    <span className="text-xs text-muted">Pasang minimal 1 tanda tangan di panel kiri.</span>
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
                    <AlertCircle className="mt-0.5 h-4 w-4 flex-none" aria-hidden="true" /> <span>{runErr}</span>
                  </div>
                )}
              </div>

              {/* Hasil & Unduh */}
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
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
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
                    className="mt-5 inline-flex min-h-[46px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-iris px-6 py-3 font-medium text-white transition-colors hover:bg-violet sm:w-auto"
                  >
                    <Download className="h-5 w-5" aria-hidden="true" /> Unduh PDF ({result.filename})
                  </button>
                </div>
              )}
            </div>
          </div>
        </>
      )}

      <p className="pb-6 pt-2 text-center text-xs text-muted">
        <PenTool className="mr-1 inline h-3.5 w-3.5" aria-hidden="true" />
        Pembubuhan tanda tangan diproses 100% di browser — file PDF dan tanda tangan Anda tidak pernah diunggah ke server.
      </p>
    </div>
  )
}
