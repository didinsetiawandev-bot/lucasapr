import { useRef, useState } from 'react'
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
  Play,
  RefreshCw,
  X,
} from 'lucide-react'
import Dropzone from './components/Dropzone'
import { formatBytes } from './utils/format'
import { inspectPdf, isPdfFile, parseRanges } from './utils/pdfTools'
import { convertPdfToWord } from './utils/pdfToWord'

const MODES = [
  {
    id: 'text',
    icon: AlignLeft,
    title: 'Teks Dapat Diedit',
    badge: 'Rekomendasi',
    desc: 'Ekstrak paragraf, judul, gaya tebal/miring, dan tabel agar bisa langsung diedit di Microsoft Word atau Google Docs.',
  },
  {
    id: 'layout',
    icon: ImageIcon,
    title: 'Pertahankan Tata Letak',
    desc: 'Setiap halaman dirender presisi sebagai gambar di dalam Word. Cocok untuk dokumen scan, sertifikat, atau desain kompleks.',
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

export default function PdfToWordTool() {
  const [doc, setDoc] = useState(null) // { file, pages, thumb }
  const [checking, setChecking] = useState(false)
  const [loadErr, setLoadErr] = useState('')
  const [mode, setMode] = useState('text')
  const [fallbackScanned, setFallbackScanned] = useState(true)
  const [quality, setQuality] = useState('standard')
  const [rangeScope, setRangeScope] = useState('all') // 'all' | 'custom'
  const [rangeText, setRangeText] = useState('')
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState(null)
  const [result, setResult] = useState(null)
  const [runErr, setRunErr] = useState('')
  const [showPreview, setShowPreview] = useState(false)
  const runId = useRef(0)

  const onFiles = async (files) => {
    const file = files[0]
    setResult(null)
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
    setShowPreview(false)
    setProgress({ done: 0, total: 1, label: 'Memulai konversi…' })
    try {
      const r = await convertPdfToWord(
        doc.file,
        { mode, fallbackScanned, quality, pageNumbers },
        (p) => runId.current === id && setProgress(p),
      )
      if (runId.current === id) setResult(r)
    } catch (e) {
      setRunErr(e.message || 'Gagal mengonversi PDF ke Word.')
    } finally {
      setBusy(false)
      setProgress(null)
    }
  }

  const reset = () => {
    setDoc(null)
    setResult(null)
    setRunErr('')
    setLoadErr('')
    setRangeScope('all')
    setRangeText('')
    setShowPreview(false)
  }

  const pct = progress ? Math.round((progress.done / Math.max(1, progress.total)) * 100) : 0

  return (
    <div className="mx-auto max-w-4xl space-y-5 px-4 py-6 sm:py-8">
      {/* Langkah 1: Unggah */}
      {!doc ? (
        <div className="space-y-3">
          <Dropzone
            onFiles={onFiles}
            multiple={false}
            accept=".pdf,application/pdf"
            badges={['PDF → DOCX']}
            buttonLabel="Pilih File PDF"
            title="Tarik & lepas PDF untuk dikonversi ke Word"
            subtitle="atau pilih dari perangkat Anda — hasil berformat .docx (Microsoft Word / Google Docs)"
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
                onClick={() => { setMode(id); setResult(null); setRunErr('') }}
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
            <div className="mt-4 space-y-3">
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
                  Teks, heading, cetak tebal/miring, dan tabel sederhana dikonversi agar bisa diedit. Untuk PDF hasil scan penuh (tanpa OCR) atau desain poster yang rumit, gunakan mode <b>Pertahankan Tata Letak</b>.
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
                Setiap halaman PDF diubah menjadi gambar tajam yang pas dengan ukuran & orientasi halaman Word (potret/lanskap). Teks di dalam gambar tidak dapat diedit langsung.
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

      {/* Langkah 3: Hasil & Unduh */}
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
              <p className="mt-2 text-sm text-ink2">
                {result.pages} halaman
                {result.mode === 'text' ? (
                  <>
                    {result.textPages > 0 && ` • ${result.textPages} halaman teks (~${result.totalWords.toLocaleString('id-ID')} kata)`}
                    {result.tablesDetected > 0 && ` • ${result.tablesDetected} tabel`}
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

      <p className="pb-6 pt-2 text-center text-xs text-muted">
        <FileOutput className="mr-1 inline h-3.5 w-3.5" />
        Konversi PDF ke Word berjalan 100% di browser Anda — dokumen tidak pernah diunggah ke server.
      </p>
    </div>
  )
}
