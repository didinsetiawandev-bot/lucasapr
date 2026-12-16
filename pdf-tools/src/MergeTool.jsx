import { useRef, useState } from 'react'
import {
  ArrowUp, ArrowDown, GripVertical, X, Trash2, Loader2, Download, AlertCircle, CheckCircle2, Layers, Minimize2, Plus, Info,
} from 'lucide-react'
import Dropzone from './components/Dropzone'
import { formatBytes } from './utils/format'
import { inspectPdf, isPdfFile, mergePdfs, mergedFileName } from './utils/pdfTools'

let uid = 0

function download(blob, name) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url; a.download = name
  document.body.appendChild(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}

export default function MergeTool({ onCompress }) {
  const [items, setItems] = useState([]) // { id, file, pages, thumb }
  const [errors, setErrors] = useState([]) // { id, msg }
  const [checking, setChecking] = useState(0)
  const [name, setName] = useState('dokumen_gabungan')
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState(null)
  const [result, setResult] = useState(null) // { blob, pages, fileName }
  const [runErr, setRunErr] = useState('')
  const [dragId, setDragId] = useState(null)
  const listRef = useRef(null)

  const addFiles = async (files) => {
    setResult(null); setRunErr('')
    setChecking((c) => c + files.length)
    for (const file of files) {
      const id = ++uid
      try {
        if (!isPdfFile(file)) throw new Error(`"${file.name}" bukan file PDF. Hanya file berekstensi .pdf yang bisa digabung.`)
        const info = await inspectPdf(file)
        setItems((l) => [...l, { id, file, pages: info.pages, thumb: info.thumb }])
      } catch (e) {
        const msg = e.message.startsWith('"') ? e.message : `"${file.name}": ${e.message}`
        setErrors((l) => [...l, { id, msg }])
      } finally {
        setChecking((c) => c - 1)
      }
    }
  }

  const changed = () => { setResult(null); setRunErr('') }
  const move = (from, to) => {
    if (to < 0 || to >= items.length || from === to) return
    setItems((l) => { const n = [...l]; const [x] = n.splice(from, 1); n.splice(to, 0, x); return n })
    changed()
  }
  const remove = (id) => { setItems((l) => l.filter((i) => i.id !== id)); changed() }
  const clearAll = () => { setItems([]); setErrors([]); changed() }

  // Seret dengan pointer (mouse & sentuh) lewat pegangan ⋮⋮
  const onHandleDown = (e, id) => {
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    setDragId(id)
  }
  const onHandleMove = (e, id) => {
    if (dragId !== id) return
    const row = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-row-id]')
    if (!row || !listRef.current?.contains(row)) return
    const overId = +row.dataset.rowId
    if (overId === id) return
    setItems((l) => {
      const from = l.findIndex((i) => i.id === id)
      const to = l.findIndex((i) => i.id === overId)
      if (from < 0 || to < 0) return l
      const n = [...l]; const [x] = n.splice(from, 1); n.splice(to, 0, x); return n
    })
    changed()
  }
  const onHandleUp = () => setDragId(null)

  const totalPages = items.reduce((a, i) => a + i.pages, 0)
  const totalSize = items.reduce((a, i) => a + i.file.size, 0)
  const outName = mergedFileName(name)

  const merge = async () => {
    if (items.length < 2 || busy) return
    setBusy(true); setRunErr(''); setResult(null)
    setProgress({ done: 0, total: items.length, label: 'Memulai…' })
    try {
      const r = await mergePdfs(items.map((i) => i.file), setProgress)
      setResult({ ...r, fileName: outName })
    } catch (e) {
      setRunErr(e.message || 'Gagal menggabungkan PDF.')
    } finally {
      setBusy(false); setProgress(null)
    }
  }

  const pct = progress ? Math.round((progress.done / Math.max(1, progress.total)) * 100) : 0

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
      {/* Langkah 1: Unggah */}
      <Dropzone
        onFiles={addFiles}
        compact={items.length > 0}
        multiple
        accept=".pdf,application/pdf"
        badges={['PDF']}
        buttonLabel={items.length ? 'Tambah PDF Lagi' : 'Pilih File PDF'}
        title={items.length ? 'Tambahkan PDF lainnya' : 'Tarik & lepas beberapa file PDF ke sini'}
        subtitle="Bisa banyak file sekaligus, atau ditambah bertahap — maksimal 100 MB per file"
      />

      {checking > 0 && (
        <div className="flex items-center gap-2 rounded-xl bg-surface p-4 text-sm text-ink2 shadow-sm ring-1 ring-linemuted">
          <Loader2 className="h-4 w-4 animate-spin text-lv" /> Memeriksa {checking} file…
        </div>
      )}

      {errors.map((er) => (
        <div key={er.id} role="alert" data-testid="merge-error" className="fade-up flex items-start gap-2 rounded-xl bg-errbg p-4 text-sm text-err ring-1 ring-err/30">
          <AlertCircle className="mt-0.5 h-4 w-4 flex-none" />
          <span className="flex-1">{er.msg} <span className="text-err">File ini dilewati; file lain tetap aman.</span></span>
          <button onClick={() => setErrors((l) => l.filter((x) => x.id !== er.id))} aria-label="Tutup pesan" className="rounded p-1 hover:bg-errbg/70"><X className="h-4 w-4" /></button>
        </div>
      ))}

      {/* Langkah 2: Atur urutan */}
      {items.length > 0 && (
        <section className="fade-up rounded-2xl bg-surface p-5 shadow-sm ring-1 ring-linemuted sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-semibold text-ink">Atur urutan ({items.length} file)</h3>
              <p className="text-xs text-ink2">Total {totalPages} halaman • {formatBytes(totalSize)}</p>
            </div>
            <button onClick={clearAll} className="inline-flex items-center gap-1.5 rounded-lg border border-line px-3 py-2 text-sm text-ink2 hover:bg-raised">
              <Trash2 className="h-4 w-4" /> Bersihkan semua
            </button>
          </div>
          <p className="mt-2 flex items-start gap-1.5 text-xs text-ink2">
            <Info className="mt-0.5 h-3.5 w-3.5 flex-none" /> <span>Geser pegangan <GripVertical className="inline h-3.5 w-3.5" /> atau tekan tombol panah untuk mengubah urutan. File teratas menjadi halaman pertama.</span>
          </p>

          <ol ref={listRef} className="mt-4 space-y-2" data-testid="merge-list">
            {items.map((it, idx) => (
              <li
                key={it.id}
                data-row-id={it.id}
                className={`flex items-center gap-2 rounded-xl border p-2 transition sm:gap-3 sm:p-3 ${dragId === it.id ? 'border-orchid bg-tagiris/40 shadow-md' : 'border-line bg-surface'}`}
              >
                <button
                  onPointerDown={(e) => onHandleDown(e, it.id)}
                  onPointerMove={(e) => onHandleMove(e, it.id)}
                  onPointerUp={onHandleUp}
                  onPointerCancel={onHandleUp}
                  style={{ touchAction: 'none' }}
                  className="flex h-11 w-9 flex-none cursor-grab items-center justify-center rounded-lg text-muted hover:bg-raised active:cursor-grabbing"
                  aria-label={`Seret ${it.file.name}`}
                  title="Tahan & geser"
                >
                  <GripVertical className="h-5 w-5" />
                </button>
                <span className="flex h-6 w-6 flex-none items-center justify-center rounded-full bg-tagiris text-xs font-semibold text-lv">{idx + 1}</span>
                <div className="hidden h-14 w-11 flex-none overflow-hidden rounded bg-deep ring-1 ring-linemuted sm:block">
                  {it.thumb && <img src={it.thumb} alt="" className="h-full w-full object-contain" />}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium text-ink" title={it.file.name}>{it.file.name}</div>
                  <div className="text-xs text-ink2">{formatBytes(it.file.size)} • {it.pages}&nbsp;halaman</div>
                </div>
                <div className="flex flex-none items-center">
                  <button onClick={() => move(idx, idx - 1)} disabled={idx === 0} aria-label="Naikkan" className="flex h-11 w-9 items-center justify-center rounded-lg text-ink2 hover:bg-raised disabled:opacity-25 sm:w-10"><ArrowUp className="h-5 w-5" /></button>
                  <button onClick={() => move(idx, idx + 1)} disabled={idx === items.length - 1} aria-label="Turunkan" className="flex h-11 w-9 items-center justify-center rounded-lg text-ink2 hover:bg-raised disabled:opacity-25 sm:w-10"><ArrowDown className="h-5 w-5" /></button>
                  <button onClick={() => remove(it.id)} aria-label={`Hapus ${it.file.name}`} className="flex h-11 w-9 items-center justify-center rounded-lg text-muted hover:bg-errbg hover:text-err sm:w-10"><X className="h-5 w-5" /></button>
                </div>
              </li>
            ))}
          </ol>

          {/* Langkah 3: Gabungkan */}
          <div className="mt-5 border-t border-linemuted pt-5">
            <label htmlFor="merge-name" className="text-sm font-medium text-ink">Nama file hasil (opsional)</label>
            <div className="mt-1.5 flex max-w-md items-center gap-2">
              <input
                id="merge-name" value={name}
                onChange={(e) => { setName(e.target.value); setResult(null) }}
                placeholder="dokumen_gabungan"
                className="w-full rounded-lg border border-line px-3 py-2.5 text-sm focus:border-orchid focus:outline-none focus:ring-2 focus:ring-iris/40"
              />
              <span className="text-sm text-ink2">.pdf</span>
            </div>

            <button
              onClick={merge}
              disabled={busy || items.length < 2}
              data-testid="merge-btn"
              className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-iris px-6 py-3.5 font-medium text-white shadow-sm transition hover:bg-violet active:scale-[.98] disabled:opacity-60 sm:w-auto"
            >
              {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <Layers className="h-5 w-5" />}
              {busy ? 'Menggabungkan…' : 'Gabungkan PDF'}
            </button>
            {items.length < 2 && <p className="mt-2 text-xs text-warn">Tambahkan minimal 2 file PDF untuk digabungkan.</p>}

            {busy && progress && (
              <div className="fade-up mt-4" role="status" aria-live="polite">
                <div className="flex justify-between gap-3 text-xs text-ink2"><span className="truncate">{progress.label}</span><span>{pct}%</span></div>
                <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-deep">
                  <div className="h-full rounded-full bg-grad transition-all duration-300" style={{ width: `${Math.max(4, pct)}%` }} />
                </div>
              </div>
            )}
            {runErr && (
              <div role="alert" data-testid="merge-run-error" className="fade-up mt-4 flex items-start gap-2 rounded-xl bg-errbg p-4 text-sm text-err ring-1 ring-err/30">
                <AlertCircle className="mt-0.5 h-4 w-4 flex-none" /> <span>{runErr}</span>
              </div>
            )}
          </div>
        </section>
      )}

      {result && (
        <section className="fade-up rounded-2xl bg-surface p-5 shadow-sm ring-1 ring-linemuted sm:p-6" data-testid="merge-result">
          <h3 className="font-semibold text-ink">Berhasil digabung!</h3>
          <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-okbg px-2.5 py-1 text-xs font-semibold text-ok" data-testid="merge-badge">
            <CheckCircle2 className="h-3.5 w-3.5" /> {items.length} file → {result.pages} halaman • {formatBytes(result.blob.size)}
          </span>
          <p className="mt-2 text-xs text-ink2">Kualitas asli dipertahankan; teks tetap bisa diseleksi.</p>
          <div className="mt-4 flex flex-col gap-2 sm:flex-row">
            <button
              onClick={() => download(result.blob, result.fileName)}
              data-testid="merge-download"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-iris px-6 py-3.5 font-medium text-white transition hover:bg-violet active:scale-[.98]"
            >
              <Download className="h-5 w-5" /> Unduh {result.fileName}
            </button>
            <button
              onClick={() => onCompress(new File([result.blob], result.fileName, { type: 'application/pdf' }))}
              data-testid="merge-to-compress"
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-line px-6 py-3.5 font-medium text-ink transition hover:bg-raised"
            >
              <Minimize2 className="h-5 w-5" /> Kecilkan / Ubah Ukuran Hasil
            </button>
          </div>
        </section>
      )}

      {items.length === 0 && checking === 0 && (
        <p className="flex items-center justify-center gap-1.5 text-center text-xs text-muted">
          <Plus className="h-3.5 w-3.5" /> File diproses di browser Anda dan tidak diunggah ke server mana pun.
        </p>
      )}
    </div>
  )
}
