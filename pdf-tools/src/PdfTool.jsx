import { useEffect, useRef, useState } from 'react'
import {
  FileText, Minimize2, Ruler, Loader2, Download, RefreshCw, X, AlertCircle, CheckCircle2, Lock, Unlock, Info, Play,
} from 'lucide-react'
import Dropzone from './components/Dropzone'
import { formatBytes } from './utils/format'
import {
  inspectPdf, compressPdf, resizePdfPages, isPdfFile, pdfOutputName, PAGE_SIZES,
} from './utils/pdfTools'

const KB_PRESETS = [
  { kb: 300, label: '300 KB' },
  { kb: 500, label: '500 KB' },
  { kb: 1024, label: '1 MB' },
]
const MODES = [
  { id: 'compress', icon: Minimize2, title: 'Kecilkan Ukuran File', desc: 'Agar muat batas unggah (KB/MB).' },
  { id: 'resize', icon: Ruler, title: 'Ubah Ukuran Halaman', desc: 'Jadikan A4, F4, Letter, atau kustom.' },
]

function download(blob, name) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url; a.download = name
  document.body.appendChild(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}

const inputCls = 'w-full rounded-lg border border-line bg-surface px-3 py-2.5 text-sm focus:border-orchid focus:outline-none focus:ring-2 focus:ring-iris/40'

export default function PdfTool({ incoming }) {
  const [doc, setDoc] = useState(null) // { file, pages, thumb }
  const [loadErr, setLoadErr] = useState('')
  const [checking, setChecking] = useState(false)
  const [mode, setMode] = useState('compress')
  const [s, setS] = useState({
    preset: 500, customKB: 800,
    sizeId: 'a4', unit: 'mm', customW: '210', customH: '297', keepRatio: true, autoOrient: true,
  })
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState(null)
  const [result, setResult] = useState(null) // { blob, pages, thumb, note, reachedTarget, method }
  const [runErr, setRunErr] = useState('')
  const set = (p) => setS((x) => ({ ...x, ...p }))
  const runId = useRef(0)

  const onFiles = async (files) => {
    const file = files[0]
    setResult(null); setRunErr(''); setLoadErr(''); setDoc(null)
    if (files.length > 1) setLoadErr('Hanya satu PDF yang diproses sekali waktu, jadi file pertama yang dipakai.')
    if (!isPdfFile(file)) {
      setLoadErr(`"${file.name}" bukan file PDF. Pilih file berekstensi .pdf (untuk foto, gunakan tab Gambar).`)
      return
    }
    setChecking(true)
    try {
      const info = await inspectPdf(file)
      setDoc({ file, ...info })
      setLoadErr('')
    } catch (e) {
      setLoadErr(e.message)
    } finally {
      setChecking(false)
    }
  }

  // File kiriman dari tab "Gabung PDF"
  useEffect(() => {
    if (incoming?.file) onFiles([incoming.file])
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [incoming?.n])

  const targetKB = s.preset === 'custom' ? Math.min(10240, Math.max(50, +s.customKB || 0)) : s.preset

  const process = async () => {
    if (!doc || busy) return
    const id = ++runId.current
    setBusy(true); setRunErr(''); setResult(null)
    setProgress({ done: 0, total: 1, label: 'Memulai…' })
    try {
      const onProgress = (p) => runId.current === id && setProgress(p)
      const r = mode === 'compress'
        ? await compressPdf(doc.file, targetKB, onProgress)
        : await resizePdfPages(doc.file, s, onProgress)
      let info = { pages: doc.pages, thumb: doc.thumb }
      if (r.blob !== doc.file) {
        try { info = await inspectPdf(r.blob) } catch { /* pratinjau opsional */ }
      }
      setResult({ ...r, pages: info.pages, thumb: info.thumb })
    } catch (e) {
      setRunErr(e.message || 'Terjadi kesalahan saat memproses PDF.')
    } finally {
      setBusy(false); setProgress(null)
    }
  }

  const reset = () => { setDoc(null); setResult(null); setRunErr(''); setLoadErr('') }
  const pct = progress ? Math.round((progress.done / Math.max(1, progress.total)) * 100) : 0
  const saved = result && doc ? Math.round((1 - result.blob.size / doc.file.size) * 100) : 0

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
      {/* Langkah 1: Unggah */}
      {!doc ? (
        <div className="space-y-3">
          <Dropzone
            onFiles={onFiles}
            multiple={false}
            accept=".pdf,application/pdf"
            badges={['PDF']}
            buttonLabel="Pilih File PDF"
            title="Tarik & lepas file PDF ke sini"
            subtitle="atau pilih dari perangkat Anda — maksimal 100 MB"
          />
          {checking && (
            <div className="flex items-center gap-2 rounded-xl bg-surface p-4 text-sm text-ink2 shadow-sm ring-1 ring-linemuted">
              <Loader2 className="h-4 w-4 animate-spin text-lv" /> Memeriksa file PDF…
            </div>
          )}
          {loadErr && (
            <div role="alert" data-testid="pdf-error" className="fade-up flex items-start gap-2 rounded-xl bg-errbg p-4 text-sm text-err ring-1 ring-err/30">
              <AlertCircle className="mt-0.5 h-4 w-4 flex-none" /> <span>{loadErr}</span>
            </div>
          )}
        </div>
      ) : (
        <div className="fade-up flex items-center gap-4 rounded-2xl bg-surface p-4 shadow-sm ring-1 ring-linemuted" data-testid="pdf-file-card">
          <div className="h-20 w-16 flex-none overflow-hidden rounded-lg bg-deep ring-1 ring-linemuted">
            {doc.thumb && <img src={doc.thumb} alt="Halaman pertama" className="h-full w-full object-contain object-top" />}
          </div>
          <div className="min-w-0 flex-1">
            <div className="truncate font-medium text-ink" title={doc.file.name}>{doc.file.name}</div>
            <div className="mt-0.5 text-sm text-ink2">{formatBytes(doc.file.size)} • {doc.pages} halaman</div>
            <button onClick={reset} className="mt-1 text-xs font-medium text-lv hover:underline">Ganti file</button>
          </div>
          <button onClick={reset} className="rounded-lg p-2 text-muted hover:bg-raised" aria-label="Hapus file"><X className="h-4 w-4" /></button>
        </div>
      )}

      {/* Langkah 2: Pengaturan */}
      {doc && (
        <div className="fade-up rounded-2xl bg-surface p-5 shadow-sm ring-1 ring-linemuted sm:p-6">
          <h3 className="font-semibold text-ink">Apa yang ingin Anda lakukan?</h3>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {MODES.map(({ id, icon: Icon, title, desc }) => (
              <button
                key={id}
                onClick={() => { setMode(id); setResult(null); setRunErr('') }}
                className={`rounded-xl border-2 p-4 text-left transition ${mode === id ? 'border-orchid bg-tagiris/30' : 'border-line hover:border-orchid'}`}
              >
                <div className="flex items-center gap-2">
                  <Icon className={`h-5 w-5 ${mode === id ? 'text-lv' : 'text-muted'}`} />
                  <span className="font-medium text-ink">{title}</span>
                </div>
                <p className="mt-1 text-xs text-ink2">{desc}</p>
              </button>
            ))}
          </div>

          {mode === 'compress' ? (
            <div className="mt-5">
              <label className="text-sm font-medium text-ink">Ukuran maksimal hasil</label>
              <div className="mt-2 flex flex-wrap gap-2">
                {KB_PRESETS.map((p) => (
                  <button key={p.kb} onClick={() => set({ preset: p.kb })}
                    className={`rounded-full px-4 py-2 text-sm font-medium transition ${s.preset === p.kb ? 'bg-iris text-white' : 'bg-deep text-ink hover:bg-raised'}`}>
                    {p.label}
                  </button>
                ))}
                <button onClick={() => set({ preset: 'custom' })}
                  className={`rounded-full px-4 py-2 text-sm font-medium transition ${s.preset === 'custom' ? 'bg-iris text-white' : 'bg-deep text-ink hover:bg-raised'}`}>
                  Kustom
                </button>
              </div>
              {s.preset === 'custom' && (
                <div className="fade-up mt-3 flex items-center gap-2">
                  <input type="number" min="50" max="10240" value={s.customKB} onChange={(e) => set({ customKB: e.target.value })} className={`${inputCls} max-w-[10rem]`} aria-label="Target kustom dalam KB" />
                  <span className="text-sm text-ink2">KB <span className="text-muted">(50 – 10.240)</span></span>
                </div>
              )}
              <p className="mt-3 flex items-start gap-1.5 text-xs text-ink2">
                <Info className="mt-0.5 h-3.5 w-3.5 flex-none" />
                Hasil dibuat paling mendekati dan tidak melebihi {targetKB >= 1024 ? `${(targetKB / 1024).toFixed(1)} MB` : `${targetKB} KB`}. Jika perlu, halaman akan diubah menjadi gambar tajam (teks tidak bisa disalin).
              </p>
            </div>
          ) : (
            <div className="mt-5 space-y-4">
              <div>
                <label className="text-sm font-medium text-ink" htmlFor="pdf-size">Ukuran halaman baru</label>
                <select id="pdf-size" value={s.sizeId} onChange={(e) => set({ sizeId: e.target.value })} className={`${inputCls} mt-1.5`}>
                  {Object.entries(PAGE_SIZES).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                  <option value="custom">Ukuran kustom…</option>
                </select>
              </div>
              {s.sizeId === 'custom' && (
                <div className="fade-up">
                  <div className="flex flex-wrap items-center gap-2">
                    <input type="number" min="1" value={s.customW} onChange={(e) => set({ customW: e.target.value })} placeholder="Lebar" className={`${inputCls} max-w-[8rem]`} aria-label="Lebar" />
                    <span className="text-muted">×</span>
                    <input type="number" min="1" value={s.customH} onChange={(e) => set({ customH: e.target.value })} placeholder="Tinggi" className={`${inputCls} max-w-[8rem]`} aria-label="Tinggi" />
                    <div className="flex rounded-lg bg-deep p-1">
                      {['mm', 'px'].map((u) => (
                        <button key={u} onClick={() => set({ unit: u })} className={`rounded-md px-3 py-1.5 text-sm font-medium ${s.unit === u ? 'bg-surface text-lv shadow-sm' : 'text-ink2'}`}>{u}</button>
                      ))}
                    </div>
                  </div>
                </div>
              )}
              <div className="grid gap-3 sm:grid-cols-2">
                <button onClick={() => set({ keepRatio: !s.keepRatio })} title="Isi halaman diperkecil/diperbesar tanpa gepeng dan tanpa terpotong"
                  className={`flex items-start gap-2 rounded-xl border-2 p-3 text-left text-sm transition ${s.keepRatio ? 'border-orchid bg-tagiris/30' : 'border-line'}`}>
                  {s.keepRatio ? <Lock className="mt-0.5 h-4 w-4 flex-none text-lv" /> : <Unlock className="mt-0.5 h-4 w-4 flex-none text-muted" />}
                  <span><b className="block text-ink">Jaga rasio (pas di halaman)</b><span className="text-xs text-ink2">Isi tidak gepeng & tidak terpotong.</span></span>
                </button>
                <button onClick={() => set({ autoOrient: !s.autoOrient })} title="Halaman mendatar tetap mendatar, halaman tegak tetap tegak"
                  className={`flex items-start gap-2 rounded-xl border-2 p-3 text-left text-sm transition ${s.autoOrient ? 'border-orchid bg-tagiris/30' : 'border-line'}`}>
                  <RefreshCw className={`mt-0.5 h-4 w-4 flex-none ${s.autoOrient ? 'text-lv' : 'text-muted'}`} />
                  <span><b className="block text-ink">Ikuti arah halaman</b><span className="text-xs text-ink2">Tegak/mendatar disesuaikan otomatis.</span></span>
                </button>
              </div>
              <p className="flex items-start gap-1.5 text-xs text-ink2">
                <Info className="mt-0.5 h-3.5 w-3.5 flex-none" /> Teks dan gambar tetap tajam karena hanya ukuran halamannya yang diubah. Ukuran file kurang lebih sama.
              </p>
            </div>
          )}

          <button
            onClick={process}
            disabled={busy}
            data-testid="pdf-process"
            className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-iris px-6 py-3.5 font-medium text-white shadow-sm transition hover:bg-violet active:scale-[.98] disabled:opacity-60 sm:w-auto"
          >
            {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : result ? <RefreshCw className="h-5 w-5" /> : <Play className="h-5 w-5" />}
            {busy ? 'Memproses…' : result ? 'Proses Ulang dengan Pengaturan Ini' : 'Proses PDF'}
          </button>

          {busy && progress && (
            <div className="fade-up mt-4" role="status" aria-live="polite">
              <div className="flex items-center justify-between text-xs text-ink2">
                <span>{progress.label}</span><span>{pct}%</span>
              </div>
              <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-deep">
                <div className="h-full rounded-full bg-grad transition-all duration-300" style={{ width: `${Math.max(4, pct)}%` }} />
              </div>
            </div>
          )}
          {runErr && (
            <div role="alert" data-testid="pdf-error" className="fade-up mt-4 flex items-start gap-2 rounded-xl bg-errbg p-4 text-sm text-err ring-1 ring-err/30">
              <AlertCircle className="mt-0.5 h-4 w-4 flex-none" /> <span>{runErr}</span>
            </div>
          )}
        </div>
      )}

      {/* Langkah 3: Unduh */}
      {result && doc && (
        <div className="fade-up rounded-2xl bg-surface p-5 shadow-sm ring-1 ring-linemuted sm:p-6" data-testid="pdf-result">
          <div className="flex gap-4">
            <div className="h-28 w-20 flex-none overflow-hidden rounded-lg bg-deep ring-1 ring-linemuted sm:h-36 sm:w-28">
              {result.thumb && <img src={result.thumb} alt="Pratinjau hasil" className="h-full w-full object-contain object-top" />}
            </div>
            <div className="min-w-0 flex-1">
              <h3 className="font-semibold text-ink">Selesai!</h3>
              <span className="mt-1.5 inline-flex flex-wrap items-center gap-1 rounded-full bg-okbg px-2.5 py-1 text-xs font-semibold text-ok" data-testid="pdf-badge">
                <CheckCircle2 className="h-3.5 w-3.5" />
                {formatBytes(doc.file.size)} → {formatBytes(result.blob.size)}
                {mode === 'compress' && <> • {saved > 0 ? `Hemat ${saved}%` : 'Tidak berubah'}</>}
              </span>
              <p className="mt-2 text-sm text-ink2">{result.pages} halaman</p>
              <p className="mt-1 text-xs text-ink2">{result.note}</p>
              {mode === 'compress' && !result.reachedTarget && (
                <p className="mt-1 text-xs text-warn">Belum mencapai target. Coba target yang lebih besar.</p>
              )}
            </div>
          </div>
          <button
            onClick={() => download(result.blob, pdfOutputName(doc.file.name))}
            data-testid="pdf-download"
            className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-iris px-6 py-3.5 font-medium text-white transition hover:bg-violet active:scale-[.98] sm:w-auto"
          >
            <Download className="h-5 w-5" /> Unduh PDF ({pdfOutputName(doc.file.name)})
          </button>
        </div>
      )}

      <p className="pb-6 pt-2 text-center text-xs text-muted">
        <FileText className="mr-1 inline h-3.5 w-3.5" />
        File PDF diproses di browser Anda dan tidak diunggah ke server mana pun.
      </p>
    </div>
  )
}

