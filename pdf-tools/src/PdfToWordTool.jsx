import { useEffect, useRef, useState } from 'react'
import JSZip from 'jszip'
import {
  AlertCircle,
  AlignLeft,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  FileOutput,
  Image as ImageIcon,
  Info,
  Loader2,
  Package,
  Play,
  RefreshCw,
  Sparkles,
  X,
} from 'lucide-react'
import Dropzone from './components/Dropzone'
import { formatBytes } from './utils/format'
import { inspectPdf, isPdfFile, parseRanges } from './utils/pdfTools'
import { convertPdfToWord, imageExtractName, removeWhiteBackground } from './utils/pdfToWord'

const MODES = [
  {
    id: 'text',
    icon: AlignLeft,
    title: 'Teks + Gambar Dapat Diedit',
    badge: 'Rekomendasi',
    desc: 'Ekstrak teks, judul, tabel, serta gambar & tanda tangan (TTD/logo) ke dalam Word agar bisa diedit dan diambil ulang.',
  },
  {
    id: 'layout',
    icon: ImageIcon,
    title: 'Pertahankan Tata Letak',
    desc: 'Render tiap halaman presisi sebagai gambar di dalam Word. Gambar/TTD tertanam di PDF tetap ikut diekstrak agar bisa diunduh.',
  },
]

const QUALITIES = [
  { id: 'standard', label: 'Standar (Cepat & Ringan)' },
  { id: 'high', label: 'Tinggi (Lebih Tajam)' },
]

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

const inputCls =
  'w-full rounded-lg border border-line bg-surface px-3 py-2.5 text-sm focus:border-orchid focus:outline-none focus:ring-2 focus:ring-iris/40'

// Pola kotak-kotak terang agar goresan tanda tangan hitam tetap jelas di mode terang maupun gelap
const checkerStyle = {
  backgroundColor: '#f5f2fa',
  backgroundImage:
    'linear-gradient(45deg, #e2d9ed 25%, transparent 25%), linear-gradient(-45deg, #e2d9ed 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #e2d9ed 75%), linear-gradient(-45deg, transparent 75%, #e2d9ed 75%)',
  backgroundSize: '14px 14px',
  backgroundPosition: '0 0, 0 7px, 7px -7px, -7px 0',
}

export default function PdfToWordTool() {
  const [doc, setDoc] = useState(null) // { file, pages, thumb }
  const [checking, setChecking] = useState(false)
  const [loadErr, setLoadErr] = useState('')
  const [mode, setMode] = useState('text')
  const [includeImages, setIncludeImages] = useState(true)
  const [fallbackScanned, setFallbackScanned] = useState(true)
  const [quality, setQuality] = useState('standard')
  const [rangeScope, setRangeScope] = useState('all')
  const [rangeText, setRangeText] = useState('')
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState(null)
  const [result, setResult] = useState(null)
  const [runErr, setRunErr] = useState('')
  const [showPreview, setShowPreview] = useState(false)
  // State per-gambar hasil ekstraksi (url asli, url transparan setelah hapus latar putih, toggle aktif)
  const [imgGallery, setImgGallery] = useState([])
  const [zippingImgs, setZippingImgs] = useState(false)
  const runId = useRef(0)

  // Bebaskan object URL saat galeri berganti / komponen dilepas
  useEffect(() => {
    return () => {
      imgGallery.forEach((it) => {
        if (it.origUrl) URL.revokeObjectURL(it.origUrl)
        if (it.cleanUrl) URL.revokeObjectURL(it.cleanUrl)
      })
    }
  }, [imgGallery])

  const clearGallery = () => setImgGallery([])

  const onFiles = async (files) => {
    const file = files[0]
    setResult(null)
    clearGallery()
    setRunErr('')
    setLoadErr('')
    setDoc(null)
    setShowPreview(false)
    if (files.length > 1) setLoadErr('Hanya satu file PDF yang dikonversi sekali waktu, jadi file pertama yang dipakai.')
    if (!isPdfFile(file)) {
      setLoadErr(`"${file.name}" bukan file PDF. Pilih file berekstensi .pdf.`)
      return
    }
    setChecking(true)
    try {
      const info = await inspectPdf(file)
      setDoc({ file, ...info })
      setRangeScope('all')
      setRangeText('')
      setLoadErr('')
    } catch (e) {
      setLoadErr(e.message)
    } finally {
      setChecking(false)
    }
  }

  const process = async () => {
    if (!doc || busy) return
    let pageNumbers = null
    if (rangeScope === 'custom') {
      const parsed = parseRanges(rangeText, doc.pages)
      if (parsed.error) {
        setRunErr(parsed.error)
        return
      }
      const set = new Set()
      for (const r of parsed.ranges) {
        for (let p = r.from; p <= r.to; p++) set.add(p)
      }
      pageNumbers = [...set].sort((a, b) => a - b)
    }

    const id = ++runId.current
    setBusy(true)
    setRunErr('')
    setResult(null)
    clearGallery()
    setShowPreview(false)
    setProgress({ done: 0, total: 1, label: 'Memulai konversi…' })
    try {
      const r = await convertPdfToWord(
        doc.file,
        { mode, includeImages, fallbackScanned, quality, pageNumbers },
        (p) => runId.current === id && setProgress(p),
      )
      if (runId.current === id) {
        setResult(r)
        setImgGallery(
          (r.extractedImages || []).map((im) => ({
            ...im,
            origUrl: URL.createObjectURL(im.blob),
            cleanBlob: null,
            cleanUrl: null,
            useClean: false,
            cleaning: false,
          })),
        )
      }
    } catch (e) {
      setRunErr(e.message || 'Gagal mengonversi PDF ke Word.')
    } finally {
      setBusy(false)
      setProgress(null)
    }
  }

  const toggleRemoveBg = async (id) => {
    const item = imgGallery.find((x) => x.id === id)
    if (!item || item.cleaning) return
    if (item.useClean) {
      setImgGallery((list) => list.map((x) => (x.id === id ? { ...x, useClean: false } : x)))
      return
    }
    if (item.cleanBlob) {
      setImgGallery((list) => list.map((x) => (x.id === id ? { ...x, useClean: true } : x)))
      return
    }
    setImgGallery((list) => list.map((x) => (x.id === id ? { ...x, cleaning: true } : x)))
    try {
      const cleanBlob = await removeWhiteBackground(item.blob)
      const cleanUrl = URL.createObjectURL(cleanBlob)
      setImgGallery((list) =>
        list.map((x) => (x.id === id ? { ...x, cleanBlob, cleanUrl, useClean: true, cleaning: false } : x)),
      )
    } catch {
      setImgGallery((list) => list.map((x) => (x.id === id ? { ...x, cleaning: false } : x)))
    }
  }

  const downloadAllImagesZip = async () => {
    if (!doc || !imgGallery.length || zippingImgs) return
    setZippingImgs(true)
    try {
      const zip = new JSZip()
      for (const it of imgGallery) {
        const blob = it.useClean && it.cleanBlob ? it.cleanBlob : it.blob
        const name = imageExtractName(doc.file.name, it.pageNo, it.indexInPage, it.useClean && !!it.cleanBlob)
        zip.file(name, blob)
      }
      const out = await zip.generateAsync({ type: 'blob' })
      const base = doc.file.name.replace(/\.pdf$/i, '')
      download(out, `${base}_gambar.zip`)
    } finally {
      setZippingImgs(false)
    }
  }

  const reset = () => {
    setDoc(null)
    setResult(null)
    clearGallery()
    setRunErr('')
    setLoadErr('')
    setRangeScope('all')
    setRangeText('')
    setShowPreview(false)
  }

  const pct = progress ? Math.round((progress.done / Math.max(1, progress.total)) * 100) : 0

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
      {/* Langkah 1: Unggah */}
      {!doc ? (
        <div className="space-y-3">
          <Dropzone
            onFiles={onFiles}
            multiple={false}
            accept=".pdf,application/pdf"
            badges={['PDF → DOCX', 'Ekstrak TTD & Gambar PNG']}
            buttonLabel="Pilih File PDF"
            title="Tarik & lepas PDF untuk dikonversi ke Word"
            subtitle="atau pilih dari perangkat Anda — teks, tabel, dan gambar/tanda tangan ikut terekstrak"
          />
          {checking && (
            <div className="flex items-center gap-2 rounded-xl bg-surface p-4 text-sm text-ink2 shadow-sm ring-1 ring-linemuted">
              <Loader2 className="h-4 w-4 animate-spin text-lv" /> Memeriksa file PDF…
            </div>
          )}
          {loadErr && (
            <div role="alert" data-testid="word-error" className="fade-up flex items-start gap-2 rounded-xl bg-errbg p-4 text-sm text-err ring-1 ring-err/30">
              <AlertCircle className="mt-0.5 h-4 w-4 flex-none" /> <span>{loadErr}</span>
            </div>
          )}
        </div>
      ) : (
        <div className="fade-up flex items-center gap-4 rounded-2xl bg-surface p-4 shadow-sm ring-1 ring-linemuted" data-testid="word-file-card">
          <div className="h-20 w-16 flex-none overflow-hidden rounded-lg bg-deep ring-1 ring-linemuted">
            {doc.thumb && <img src={doc.thumb} alt="Halaman pertama" className="h-full w-full object-contain object-top" />}
          </div>
          <div className="min-w-0 flex-1">
            <div className="truncate font-medium text-ink" title={doc.file.name}>{doc.file.name}</div>
            <div className="mt-0.5 text-sm text-ink2">{formatBytes(doc.file.size)} • {doc.pages} halaman</div>
            <button onClick={reset} className="mt-1 text-xs font-medium text-lv hover:underline">Ganti file</button>
          </div>
          <button onClick={reset} className="rounded-lg p-2 text-muted hover:bg-raised" aria-label="Hapus file">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Langkah 2: Pengaturan Konversi */}
      {doc && (
        <div className="fade-up rounded-2xl bg-surface p-5 shadow-sm ring-1 ring-linemuted sm:p-6">
          <h3 className="font-semibold text-ink">Pilih mode konversi ke Word (.docx)</h3>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {MODES.map(({ id, icon: Icon, title, badge, desc }) => (
              <button
                key={id}
                onClick={() => { setMode(id); setResult(null); clearGallery(); setRunErr('') }}
                data-testid={`word-mode-${id}`}
                className={`rounded-xl border-2 p-4 text-left transition ${mode === id ? 'border-orchid bg-tagiris/30' : 'border-line hover:border-orchid'}`}
              >
                <div className="flex items-center gap-2">
                  <Icon className={`h-5 w-5 ${mode === id ? 'text-lv' : 'text-muted'}`} />
                  <span className="font-medium text-ink">{title}</span>
                  {badge && <span className="ml-auto rounded-full bg-iris px-2 py-0.5 text-[10px] font-semibold text-white">{badge}</span>}
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-ink2">{desc}</p>
              </button>
            ))}
          </div>

          {/* Opsi khusus tiap mode */}
          {mode === 'text' ? (
            <div className="mt-4 space-y-2.5">
              <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-line bg-deep/60 p-3.5 text-sm">
                <input
                  type="checkbox"
                  checked={includeImages}
                  onChange={(e) => setIncludeImages(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded accent-iris"
                />
                <span>
                  <b className="block font-medium text-ink">Sertakan gambar &amp; tanda tangan (TTD/logo) ke dalam Word</b>
                  <span className="text-xs text-ink2">Gambar PNG/JPG yang ditempel sebelum jadi PDF (seperti tanda tangan, stempel, dan logo) otomatis disisipkan pada posisinya di Word sekaligus bisa diunduh terpisah sebagai PNG.</span>
                </span>
              </label>
              <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-line bg-deep/60 p-3.5 text-sm">
                <input
                  type="checkbox"
                  checked={fallbackScanned}
                  onChange={(e) => setFallbackScanned(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded accent-iris"
                />
                <span>
                  <b className="block font-medium text-ink">Sisipkan gambar otomatis untuk halaman hasil scan</b>
                  <span className="text-xs text-ink2">Jika ada halaman PDF berupa hasil scan tanpa teks, halaman tersebut tetap dimasukkan sebagai gambar agar tidak kosong.</span>
                </span>
              </label>
              <p className="flex items-start gap-1.5 text-xs text-ink2">
                <Info className="mt-0.5 h-3.5 w-3.5 flex-none" />
                <span>
                  Teks, heading, tabel sederhana, dan gambar tertanam (PNG transparan/JPG) dikonversi agar bisa diedit di Word. Untuk dokumen desain penuh atau scan utuh, gunakan mode <b>Pertahankan Tata Letak</b>.
                </span>
              </p>
            </div>
          ) : (
            <div className="mt-4 space-y-3">
              <label className="text-sm font-medium text-ink">Kualitas render halaman</label>
              <div className="flex flex-wrap gap-2">
                {QUALITIES.map((q) => (
                  <button
                    key={q.id}
                    onClick={() => setQuality(q.id)}
                    className={`rounded-full px-4 py-2 text-sm font-medium transition ${quality === q.id ? 'bg-iris text-white' : 'bg-deep text-ink hover:bg-raised'}`}
                  >
                    {q.label}
                  </button>
                ))}
              </div>
              <p className="flex items-start gap-1.5 text-xs text-ink2">
                <Info className="mt-0.5 h-3.5 w-3.5 flex-none" />
                <span>
                  Setiap halaman PDF diubah menjadi gambar tajam yang pas dengan ukuran &amp; orientasi halaman Word (potret/lanskap). Jika ada tanda tangan atau logo tertanam di PDF, gambarnya tetap ditampilkan di bawah untuk diunduh.
                </span>
              </p>
            </div>
          )}

          {/* Pilihan halaman */}
          {doc.pages > 1 && (
            <div className="mt-5 border-t border-line/60 pt-4">
              <label className="text-sm font-medium text-ink">Halaman yang dikonversi</label>
              <div className="mt-2 flex flex-wrap gap-2">
                <button
                  onClick={() => { setRangeScope('all'); setRunErr('') }}
                  className={`rounded-full px-4 py-1.5 text-xs font-medium transition ${rangeScope === 'all' ? 'bg-iris text-white' : 'bg-deep text-ink hover:bg-raised'}`}
                >
                  Semua ({doc.pages} halaman)
                </button>
                <button
                  onClick={() => { setRangeScope('custom'); setRunErr('') }}
                  className={`rounded-full px-4 py-1.5 text-xs font-medium transition ${rangeScope === 'custom' ? 'bg-iris text-white' : 'bg-deep text-ink hover:bg-raised'}`}
                >
                  Rentang tertentu
                </button>
              </div>
              {rangeScope === 'custom' && (
                <div className="fade-up mt-3 flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={rangeText}
                    onChange={(e) => setRangeText(e.target.value)}
                    placeholder={`Contoh: 1-${Math.min(3, doc.pages)}`}
                    className={`${inputCls} max-w-xs`}
                    aria-label="Rentang halaman yang dikonversi"
                  />
                  <span className="text-xs text-muted">Pisahkan dengan koma, mis. 1-3, 5</span>
                </div>
              )}
            </div>
          )}

          <button
            onClick={process}
            disabled={busy}
            data-testid="word-convert"
            className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-iris px-6 py-3.5 font-medium text-white shadow-sm transition hover:bg-violet active:scale-[.98] disabled:opacity-60 sm:w-auto"
          >
            {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : result ? <RefreshCw className="h-5 w-5" /> : <Play className="h-5 w-5" />}
            {busy ? 'Mengonversi…' : result ? 'Konversi Ulang ke Word' : 'Konversi ke Word (.docx)'}
          </button>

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
            <div role="alert" data-testid="word-error" className="fade-up mt-4 flex items-start gap-2 rounded-xl bg-errbg p-4 text-sm text-err ring-1 ring-err/30">
              <AlertCircle className="mt-0.5 h-4 w-4 flex-none" /> <span>{runErr}</span>
            </div>
          )}
        </div>
      )}

      {/* Langkah 3: Hasil Word & Unduh */}
      {result && doc && (
        <div className="fade-up rounded-2xl bg-surface p-5 shadow-sm ring-1 ring-linemuted sm:p-6" data-testid="word-result">
          <div className="flex flex-wrap items-start gap-4">
            <div className="flex h-14 w-14 flex-none items-center justify-center rounded-xl bg-tagiris text-lv ring-1 ring-line">
              <FileOutput className="h-7 w-7" />
            </div>
            <div className="min-w-0 flex-1">
              <h3 className="font-semibold text-ink">Dokumen Word siap diunduh!</h3>
              <span className="mt-1.5 inline-flex flex-wrap items-center gap-1 rounded-full bg-okbg px-2.5 py-1 text-xs font-semibold text-ok" data-testid="word-badge">
                <CheckCircle2 className="h-3.5 w-3.5" />
                {result.filename} • {formatBytes(result.blob.size)}
              </span>
              <p className="mt-2 text-sm text-ink2" data-testid="word-summary">
                {result.pages} halaman
                {result.mode === 'text' ? (
                  <>
                    {result.textPages > 0 && ` • ${result.textPages} halaman teks (~${result.totalWords.toLocaleString('id-ID')} kata)`}
                    {result.tablesDetected > 0 && ` • ${result.tablesDetected} tabel`}
                    {result.embeddedImagesCount > 0 && ` • ${result.embeddedImagesCount} gambar/TTD tersisip`}
                    {result.imagePages > 0 && ` • ${result.imagePages} halaman scan sebagai gambar`}
                  </>
                ) : (
                  ' • Tata letak dipertahankan (gambar per halaman)'
                )}
              </p>
              {result.mode === 'text' && result.textPages === 0 && result.imagePages > 0 && (
                <p className="mt-1.5 text-xs text-warn">
                  PDF ini terdeteksi sebagai hasil scan (tidak ada lapisan teks), jadi halaman disisipkan sebagai gambar agar tetap rapi di Word.
                </p>
              )}
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-3">
            <button
              onClick={() => download(result.blob, result.filename)}
              data-testid="word-download"
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-iris px-6 py-3.5 font-medium text-white transition hover:bg-violet active:scale-[.98] sm:w-auto"
            >
              <Download className="h-5 w-5" /> Unduh Word ({result.filename})
            </button>
            {result.previewText && (
              <button
                onClick={() => setShowPreview((v) => !v)}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-line px-4 py-3 text-sm font-medium text-ink2 transition hover:border-orchid hover:text-ink sm:w-auto"
              >
                {showPreview ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                {showPreview ? 'Tutup Pratinjau Teks' : 'Lihat Pratinjau Teks'}
              </button>
            )}
          </div>

          {showPreview && result.previewText && (
            <pre
              data-testid="word-preview"
              className="fade-up mt-4 max-h-64 overflow-auto whitespace-pre-wrap rounded-xl border border-line bg-deep p-4 font-sans text-xs leading-relaxed text-ink2"
            >
              {result.previewText}
            </pre>
          )}
        </div>
      )}

      {/* Langkah 4: Galeri Gambar & Tanda Tangan yang Diekstrak dari PDF */}
      {result && doc && imgGallery.length > 0 && (
        <div className="fade-up rounded-2xl bg-surface p-5 shadow-sm ring-1 ring-linemuted sm:p-6" data-testid="extracted-images">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="font-semibold text-ink">
                Gambar &amp; Tanda Tangan Ditemukan ({imgGallery.length})
              </h3>
              <p className="mt-1 text-xs text-ink2">
                Ambil langsung gambar tanda tangan (TTD), stempel, logo, atau foto dari PDF sebagai file PNG. Jika asalnya berlatar putih (JPG), klik <b>Hapus Latar Putih</b> agar menjadi PNG transparan.
              </p>
            </div>
            {imgGallery.length > 1 && (
              <button
                onClick={downloadAllImagesZip}
                disabled={zippingImgs}
                data-testid="download-all-images"
                className="inline-flex items-center gap-1.5 rounded-xl border border-iris bg-tagiris/40 px-4 py-2 text-xs font-medium text-lv transition hover:border-orchid hover:bg-tagiris disabled:opacity-50"
              >
                {zippingImgs ? <Loader2 className="h-4 w-4 animate-spin" /> : <Package className="h-4 w-4" />}
                Unduh Semua Gambar (ZIP)
              </button>
            )}
          </div>

          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {imgGallery.map((it) => {
              const activeUrl = it.useClean && it.cleanUrl ? it.cleanUrl : it.origUrl
              const activeBlob = it.useClean && it.cleanBlob ? it.cleanBlob : it.blob
              const dlName = imageExtractName(doc.file.name, it.pageNo, it.indexInPage, it.useClean && !!it.cleanBlob)
              const isTransparent = it.hasTransparency || (it.useClean && !!it.cleanBlob)

              return (
                <div
                  key={it.id}
                  data-testid={`extracted-img-${it.id}`}
                  className="flex flex-col overflow-hidden rounded-xl border border-line bg-deep"
                >
                  <div
                    className="relative flex h-36 items-center justify-center p-3"
                    style={checkerStyle}
                  >
                    <img
                      src={activeUrl}
                      alt={`Gambar ${it.indexInPage} halaman ${it.pageNo}`}
                      className="max-h-full max-w-full object-contain"
                    />
                    <span className="absolute left-2 top-2 rounded-full bg-surface/90 px-2 py-0.5 text-[10px] font-semibold text-ink ring-1 ring-line">
                      Hal. {it.pageNo}
                    </span>
                    {isTransparent && (
                      <span className="absolute right-2 top-2 rounded-full bg-okbg px-2 py-0.5 text-[10px] font-semibold text-ok">
                        Transparan
                      </span>
                    )}
                  </div>

                  <div className="flex flex-1 flex-col gap-2.5 p-3">
                    <div className="flex items-center justify-between text-xs text-ink2">
                      <span>{it.pixelWidth} × {it.pixelHeight} px</span>
                      <span>{formatBytes(activeBlob.size)}</span>
                    </div>

                    {!it.hasTransparency && (
                      <button
                        onClick={() => toggleRemoveBg(it.id)}
                        disabled={it.cleaning}
                        data-testid={`remove-bg-${it.id}`}
                        className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                          it.useClean
                            ? 'border-orchid bg-tagiris text-lv'
                            : 'border-line bg-surface text-ink2 hover:border-orchid hover:text-ink'
                        }`}
                      >
                        {it.cleaning ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                        {it.useClean ? 'Latar Putih Dihapus (Batal)' : 'Hapus Latar Putih'}
                      </button>
                    )}

                    <button
                      onClick={() => download(activeBlob, dlName)}
                      data-testid={`download-img-${it.id}`}
                      className="mt-auto inline-flex items-center justify-center gap-1.5 rounded-lg bg-iris px-3 py-2 text-xs font-medium text-white transition hover:bg-violet"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Unduh PNG
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      <p className="pb-6 pt-2 text-center text-xs text-muted">
        <FileOutput className="mr-1 inline h-3.5 w-3.5" />
        Konversi PDF ke Word &amp; ekstraksi gambar berjalan 100% di browser Anda — dokumen tidak pernah diunggah ke server.
      </p>
    </div>
  )
}
