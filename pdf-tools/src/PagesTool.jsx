import { useEffect, useMemo, useRef, useState } from 'react'
import JSZip from 'jszip'
import {
  RotateCcw, RotateCw, Trash2, Undo2, ArrowLeft, ArrowRight, GripVertical, Check, Loader2, Download,
  AlertCircle, X, LayoutGrid, Scissors, Info, RefreshCw, CheckCircle2, FileText, Package,
} from 'lucide-react'
import Dropzone from './components/Dropzone'
import { formatBytes } from './utils/format'
import { openPdf, renderThumb, buildPdfGroups, parseRanges, isPdfFile, editedName } from './utils/pdfTools'

function download(blob, name) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url; a.download = name
  document.body.appendChild(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}

const initialPages = (n) => Array.from({ length: n }, (_, i) => ({ id: i + 1, idx: i, rot: 0, deleted: false }))
const BOX = 4 / 3 // tinggi kotak thumbnail relatif terhadap lebarnya

/** Thumbnail dimuat malas: hanya saat kartu terlihat di layar. */
function Thumb({ thumb, rot, onVisible }) {
  const ref = useRef(null)
  useEffect(() => {
    if (thumb || !ref.current) return
    const io = new IntersectionObserver((es) => {
      if (es.some((e) => e.isIntersecting)) { onVisible(); io.disconnect() }
    }, { rootMargin: '300px' })
    io.observe(ref.current)
    return () => io.disconnect()
  }, [thumb])

  let style = {}
  if (thumb) {
    const a = thumb.a
    const p = Math.min(1, BOX * a) // lebar gambar relatif terhadap lebar kotak
    const swap = rot % 180 !== 0
    const scale = swap ? Math.min(1, a / p, BOX / p) : 1
    style = { width: `${p * 100}%`, transform: `rotate(${rot}deg) scale(${scale})`, transition: 'transform .25s ease' }
  }
  return (
    <div ref={ref} className="relative flex items-center justify-center overflow-hidden rounded-lg bg-deep" style={{ aspectRatio: `1 / ${BOX}` }}>
      {thumb
        ? <img src={thumb.url} alt="" draggable={false} style={style} className="max-w-none bg-surface shadow-sm ring-1 ring-linemuted" />
        : <Loader2 className="h-5 w-5 animate-spin text-faint" />}
    </div>
  )
}

export default function PagesTool() {
  const [doc, setDoc] = useState(null) // { file, pdf, total }
  const [loadErr, setLoadErr] = useState('')
  const [checking, setChecking] = useState(false)
  const [pages, setPages] = useState([])
  const [thumbs, setThumbs] = useState({}) // idx -> { url, a }
  const [view, setView] = useState('organize') // organize | split
  const [splitMode, setSplitMode] = useState('select') // select | range | each
  const [selected, setSelected] = useState(new Set())
  const [rangeText, setRangeText] = useState('')
  const [rangeOne, setRangeOne] = useState(false)
  const [perN, setPerN] = useState(1)
  const [undoStack, setUndoStack] = useState([])
  const [dragId, setDragId] = useState(null)
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState(null)
  const [result, setResult] = useState(null)
  const [runErr, setRunErr] = useState('')
  const gridRef = useRef(null)
  const queue = useRef(Promise.resolve())
  const requested = useRef(new Set())
  const pdfRef = useRef(null)

  useEffect(() => () => { pdfRef.current?.destroy() }, [])

  const reset = () => {
    pdfRef.current?.destroy(); pdfRef.current = null
    requested.current = new Set()
    setDoc(null); setPages([]); setThumbs({}); setSelected(new Set()); setUndoStack([]); setResult(null); setRunErr('')
    setRangeText('')
  }

  const onFiles = async (files) => {
    const file = files[0]
    reset(); setLoadErr('')
    if (files.length > 1) setLoadErr('Hanya satu PDF yang dibuka sekali waktu, jadi file pertama yang dipakai.')
    if (!isPdfFile(file)) {
      setLoadErr(`"${file.name}" bukan file PDF. Pilih file berekstensi .pdf.`)
      return
    }
    setChecking(true)
    try {
      const { pdf, pages: n } = await openPdf(file)
      pdfRef.current = pdf
      setDoc({ file, total: n })
      setPages(initialPages(n))
      setLoadErr((e) => (files.length > 1 ? e : ''))
    } catch (e) {
      setLoadErr(e.message)
    } finally {
      setChecking(false)
    }
  }

  const requestThumb = (idx) => {
    if (requested.current.has(idx) || !pdfRef.current) return
    requested.current.add(idx)
    const pdf = pdfRef.current
    queue.current = queue.current.then(async () => {
      if (pdfRef.current !== pdf) return
      try {
        const t = await renderThumb(pdf, idx + 1)
        setThumbs((m) => ({ ...m, [idx]: t }))
      } catch { /* abaikan: kartu tetap menampilkan spinner */ }
    })
  }

  const touch = () => { setResult(null); setRunErr('') }
  const active = useMemo(() => pages.filter((p) => !p.deleted), [pages])
  const posOf = useMemo(() => Object.fromEntries(active.map((p, i) => [p.id, i + 1])), [active])
  const dirty = useMemo(
    () => pages.length !== doc?.total || pages.some((p, i) => p.id !== i + 1 || p.rot || p.deleted),
    [pages, doc],
  )

  const rotate = (id, d) => { setPages((l) => l.map((p) => (p.id === id ? { ...p, rot: (p.rot + d + 360) % 360 } : p))); touch() }
  const rotateAll = (d) => { setPages((l) => l.map((p) => (p.deleted ? p : { ...p, rot: (p.rot + d + 360) % 360 }))); touch() }
  const del = (id) => {
    if (active.length <= 1) { setRunErr('Minimal harus ada 1 halaman yang tersisa.'); return }
    setPages((l) => l.map((p) => (p.id === id ? { ...p, deleted: true } : p)))
    setUndoStack((s) => [...s, id]); setSelected((s) => { const n = new Set(s); n.delete(id); return n }); touch()
  }
  const restore = (id) => {
    setPages((l) => l.map((p) => (p.id === id ? { ...p, deleted: false } : p)))
    setUndoStack((s) => s.filter((x) => x !== id)); touch()
  }
  const undo = () => { const id = undoStack[undoStack.length - 1]; if (id) restore(id) }
  const moveBy = (id, delta) => {
    setPages((l) => {
      const i = l.findIndex((p) => p.id === id)
      // lompati halaman terhapus agar gerakan terasa wajar
      let j = i + delta
      while (j >= 0 && j < l.length && l[j].deleted) j += delta
      if (j < 0 || j >= l.length) return l
      const n = [...l]; const [x] = n.splice(i, 1); n.splice(j, 0, x); return n
    })
    touch()
  }
  const resetAll = () => { setPages(initialPages(doc.total)); setUndoStack([]); setSelected(new Set()); touch() }

  const toggleSel = (id) => {
    setSelected((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n })
    touch()
  }

  // seret dengan pointer (mouse & sentuh)
  const onDown = (e, id) => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); setDragId(id) }
  const onMove = (e, id) => {
    if (dragId !== id) return
    const card = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-page-id]')
    if (!card || !gridRef.current?.contains(card)) return
    const over = +card.dataset.pageId
    if (over === id) return
    setPages((l) => {
      const from = l.findIndex((p) => p.id === id), to = l.findIndex((p) => p.id === over)
      if (from < 0 || to < 0) return l
      const n = [...l]; const [x] = n.splice(from, 1); n.splice(to, 0, x); return n
    })
    touch()
  }

  // ----- Split: hitung kelompok halaman -----
  const spec = (p) => ({ idx: p.idx, rot: p.rot })
  const plan = useMemo(() => {
    if (view !== 'split') return null
    const M = active.length
    if (splitMode === 'select') {
      const g = active.filter((p) => selected.has(p.id)).map(spec)
      return g.length ? { groups: [g], names: ['halaman-terpilih'] } : { error: 'Klik halaman yang ingin diambil (bisa lebih dari satu).' }
    }
    if (splitMode === 'range') {
      const r = parseRanges(rangeText, M)
      if (r.error) return { error: r.error }
      const groups = r.ranges.map((x) => active.slice(x.from - 1, x.to).map(spec))
      if (rangeOne) return { groups: [groups.flat()], names: ['rentang'] }
      return { groups, names: r.ranges.map((x) => `hal-${x.label}`) }
    }
    const n = Math.max(1, Math.floor(+perN) || 0)
    if (!n) return { error: 'Isi jumlah halaman per file (minimal 1).' }
    const groups = []
    for (let i = 0; i < M; i += n) groups.push(active.slice(i, i + n).map(spec))
    return { groups, names: groups.map((_, i) => `bagian-${String(i + 1).padStart(String(groups.length).length, '0')}`) }
  }, [view, splitMode, active, selected, rangeText, rangeOne, perN])

  const run = async () => {
    if (busy) return
    setRunErr(''); setResult(null)
    let groups, names
    if (view === 'organize') {
      if (!active.length) { setRunErr('Tidak ada halaman tersisa.'); return }
      groups = [active.map(spec)]; names = ['edited']
    } else {
      if (!plan || plan.error) { setRunErr(plan?.error || 'Pengaturan belum lengkap.'); return }
      groups = plan.groups; names = plan.names
    }
    setBusy(true); setProgress({ done: 0, total: groups.length, label: 'Memulai…' })
    try {
      const outs = await buildPdfGroups(doc.file, groups, setProgress)
      const base = doc.file.name.replace(/\.pdf$/i, '')
      if (outs.length === 1) {
        setResult({ kind: 'pdf', blob: outs[0].blob, name: editedName(doc.file.name), files: 1, pages: outs[0].pages })
      } else {
        setProgress({ done: groups.length, total: groups.length, label: 'Mengemas ZIP…' })
        const zip = new JSZip()
        outs.forEach((o, i) => zip.file(`${base}_${names[i]}.pdf`, o.blob))
        const blob = await zip.generateAsync({ type: 'blob' })
        setResult({ kind: 'zip', blob, name: `${base}_split.zip`, files: outs.length, pages: outs.reduce((a, o) => a + o.pages, 0) })
      }
    } catch (e) {
      setRunErr(e.message || 'Gagal memproses PDF.')
    } finally {
      setBusy(false); setProgress(null)
    }
  }

  const shown = view === 'split' ? active : pages
  const pct = progress ? Math.round((progress.done / Math.max(1, progress.total)) * 100) : 0
  const planInfo = plan && !plan.error ? `${plan.groups.length} file • ${plan.groups.reduce((a, g) => a + g.length, 0)} halaman` : null

  return (
    <div className="mx-auto max-w-5xl space-y-5 px-4 py-6 sm:py-8">
      {!doc ? (
        <div className="mx-auto max-w-4xl space-y-3">
          <Dropzone
            onFiles={onFiles} multiple={false} accept=".pdf,application/pdf" badges={['PDF']}
            buttonLabel="Pilih File PDF" title="Tarik & lepas file PDF ke sini"
            subtitle="untuk memutar, menghapus, mengurutkan, atau memisah halaman — maksimal 100 MB"
          />
          {checking && (
            <div className="flex items-center gap-2 rounded-xl bg-surface p-4 text-sm text-ink2 shadow-sm ring-1 ring-linemuted">
              <Loader2 className="h-4 w-4 animate-spin text-lv" /> Memeriksa file PDF…
            </div>
          )}
          {loadErr && (
            <div role="alert" data-testid="pages-error" className="fade-up flex items-start gap-2 rounded-xl bg-errbg p-4 text-sm text-err ring-1 ring-err/30">
              <AlertCircle className="mt-0.5 h-4 w-4 flex-none" /> <span>{loadErr}</span>
            </div>
          )}
        </div>
      ) : (
        <>
          <div className="fade-up flex items-center gap-3 rounded-2xl bg-surface p-4 shadow-sm ring-1 ring-linemuted">
            <div className="flex h-11 w-11 flex-none items-center justify-center rounded-xl bg-tagiris/40 text-lv"><FileText className="h-5 w-5" /></div>
            <div className="min-w-0 flex-1">
              <div className="truncate font-medium text-ink" title={doc.file.name}>{doc.file.name}</div>
              <div className="text-sm text-ink2">{formatBytes(doc.file.size)} • {doc.total}&nbsp;halaman</div>
            </div>
            <button onClick={reset} className="rounded-lg border border-line px-3 py-2 text-sm text-ink2 hover:bg-raised">Ganti file</button>
          </div>
          {loadErr && <p className="text-xs text-warn">{loadErr}</p>}

          {/* Pilih kegiatan */}
          <div className="grid grid-cols-2 gap-3">
            {[
              { id: 'organize', icon: LayoutGrid, t: 'Susun Halaman', d: 'Putar, hapus, urutkan' },
              { id: 'split', icon: Scissors, t: 'Pisah / Ambil Halaman', d: 'Jadikan file terpisah' },
            ].map(({ id, icon: Icon, t, d }) => (
              <button key={id} onClick={() => { setView(id); touch() }}
                className={`rounded-xl border-2 p-3 text-left transition sm:p-4 ${view === id ? 'border-orchid bg-tagiris/30' : 'border-line bg-surface hover:border-orchid'}`}>
                <div className="flex items-center gap-2"><Icon className={`h-5 w-5 ${view === id ? 'text-lv' : 'text-muted'}`} /><span className="text-sm font-medium text-ink sm:text-base">{t}</span></div>
                <p className="mt-0.5 text-xs text-ink2">{d}</p>
              </button>
            ))}
          </div>

          <section className="rounded-2xl bg-surface p-4 shadow-sm ring-1 ring-linemuted sm:p-6">
            {view === 'organize' ? (
              <>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="w-full text-sm text-ink2 sm:mr-auto sm:w-auto"><b>{active.length}</b> dari {doc.total} halaman akan disimpan</span>
                  <button onClick={() => rotateAll(-90)} className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-line px-3 text-sm text-ink hover:bg-raised" title="Putar semua ke kiri"><RotateCcw className="h-4 w-4" /> Semua</button>
                  <button onClick={() => rotateAll(90)} className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-line px-3 text-sm text-ink hover:bg-raised" title="Putar semua ke kanan"><RotateCw className="h-4 w-4" /> Semua</button>
                  <button onClick={undo} disabled={!undoStack.length} data-testid="undo-btn" className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-warnbg px-3 text-sm font-medium text-warn hover:bg-warnbg/70 disabled:opacity-40"><Undo2 className="h-4 w-4" /> Urungkan hapus{undoStack.length ? ` (${undoStack.length})` : ''}</button>
                  <button onClick={resetAll} disabled={!dirty} data-testid="reset-btn" className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-line px-3 text-sm text-ink hover:bg-raised disabled:opacity-40"><RefreshCw className="h-4 w-4" /> Reset</button>
                </div>
                <p className="mt-2 flex items-start gap-1.5 text-xs text-ink2"><Info className="mt-0.5 h-3.5 w-3.5 flex-none" /><span>Putar, hapus, atau pindahkan halaman. Tahan & geser ikon <GripVertical className="inline h-3.5 w-3.5" /> atau gunakan tombol panah untuk mengurutkan.</span></p>
              </>
            ) : (
              <>
                <div className="grid gap-2 sm:grid-cols-3">
                  {[
                    { id: 'select', t: 'Pilih halaman', d: 'Klik halaman yang diambil' },
                    { id: 'range', t: 'Rentang halaman', d: 'Mis. 1-3, 5, 7-10' },
                    { id: 'each', t: 'Per N halaman', d: 'Pecah otomatis' },
                  ].map((m) => (
                    <button key={m.id} onClick={() => { setSplitMode(m.id); touch() }}
                      className={`rounded-xl border-2 p-3 text-left transition ${splitMode === m.id ? 'border-orchid bg-tagiris/30' : 'border-line hover:border-orchid'}`}>
                      <div className="text-sm font-medium text-ink">{m.t}</div><div className="text-xs text-ink2">{m.d}</div>
                    </button>
                  ))}
                </div>

                {splitMode === 'select' && (
                  <div className="fade-up mt-3 flex flex-wrap items-center gap-2 text-sm text-ink2">
                    <span className="mr-auto"><b>{[...selected].filter((id) => posOf[id]).length}</b> halaman dipilih</span>
                    <button onClick={() => { setSelected(new Set(active.map((p) => p.id))); touch() }} className="rounded-lg border border-line px-3 py-2 hover:bg-raised">Pilih semua</button>
                    <button onClick={() => { setSelected(new Set()); touch() }} className="rounded-lg border border-line px-3 py-2 hover:bg-raised">Kosongkan</button>
                  </div>
                )}
                {splitMode === 'range' && (
                  <div className="fade-up mt-3">
                    <label htmlFor="range-in" className="text-sm font-medium text-ink">Rentang halaman (total {active.length})</label>
                    <input id="range-in" value={rangeText} onChange={(e) => { setRangeText(e.target.value); touch() }} placeholder="1-3, 5, 7-10" inputMode="text"
                      className="mt-1.5 w-full rounded-lg border border-line px-3 py-2.5 text-sm focus:border-orchid focus:outline-none focus:ring-2 focus:ring-iris/40 sm:max-w-md" />
                    <label className="mt-2 flex items-center gap-2 text-sm text-ink2">
                      <input type="checkbox" checked={rangeOne} onChange={(e) => { setRangeOne(e.target.checked); touch() }} className="h-4 w-4 accent-iris" />
                      Gabungkan semua rentang menjadi satu file
                    </label>
                  </div>
                )}
                {splitMode === 'each' && (
                  <div className="fade-up mt-3 flex flex-wrap items-center gap-2 text-sm text-ink2">
                    Pisah setiap
                    <input type="number" min="1" max={active.length} value={perN} onChange={(e) => { setPerN(e.target.value); touch() }} aria-label="Jumlah halaman per file"
                      className="w-20 rounded-lg border border-line px-3 py-2 text-center focus:border-orchid focus:outline-none focus:ring-2 focus:ring-iris/40" />
                    halaman menjadi 1 file <span className="text-xs text-muted">(isi 1 untuk satu halaman per file)</span>
                  </div>
                )}
                <p className={`mt-3 text-xs ${plan?.error ? 'text-warn' : 'text-ok'}`} data-testid="plan-info">
                  {plan?.error || `Akan menghasilkan ${planInfo}${plan?.groups.length > 1 ? ' (dikemas dalam ZIP)' : ''}.`}
                </p>
              </>
            )}

            {/* Grid halaman */}
            <div ref={gridRef} data-testid="page-grid" className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
              {shown.map((p) => {
                const pos = posOf[p.id]
                const sel = selected.has(p.id)
                return (
                  <div
                    key={p.id} data-page-id={p.id} data-testid="page-card"
                    onClick={view === 'split' && splitMode === 'select' ? () => toggleSel(p.id) : undefined}
                    className={`relative rounded-xl border-2 p-1.5 transition ${
                      p.deleted ? 'border-dashed border-err/40 bg-errbg/40'
                        : dragId === p.id ? 'border-orchid bg-tagiris/40 shadow-lg'
                          : sel && view === 'split' && splitMode === 'select' ? 'border-orchid bg-tagiris/30 ring-2 ring-iris/40'
                            : 'border-line bg-surface'} ${view === 'split' && splitMode === 'select' ? 'cursor-pointer hover:border-orchid' : ''}`}
                  >
                    <div className={p.deleted ? 'opacity-30 grayscale' : ''}>
                      <Thumb thumb={thumbs[p.idx]} rot={p.rot} onVisible={() => requestThumb(p.idx)} />
                    </div>

                    {/* badge nomor */}
                    {!p.deleted && (
                      <span className="absolute left-2.5 top-2.5 rounded-full bg-iris/90 px-2 py-0.5 text-xs font-semibold text-white" data-testid="page-badge">{pos}</span>
                    )}
                    {!p.deleted && pos !== p.idx + 1 && view === 'organize' && (
                      <span className="absolute left-2.5 top-9 rounded bg-iris px-1.5 py-0.5 text-[10px] font-medium text-white">asli {p.idx + 1}</span>
                    )}
                    {!p.deleted && p.rot !== 0 && (
                      <span className="absolute right-2.5 top-2.5 rounded-full bg-warmrose px-1.5 py-0.5 text-[10px] font-semibold text-white">{p.rot}°</span>
                    )}
                    {sel && view === 'split' && splitMode === 'select' && (
                      <span className="absolute bottom-2.5 right-2.5 flex h-6 w-6 items-center justify-center rounded-full bg-iris text-white"><Check className="h-4 w-4" /></span>
                    )}

                    {p.deleted && (
                      <div className="absolute inset-x-1.5 top-1.5 flex flex-col items-center justify-center gap-2" style={{ aspectRatio: `1 / ${BOX}` }}>
                        <span className="rounded-full bg-warmmid px-2.5 py-1 text-xs font-semibold text-white">Dihapus (hal. {p.idx + 1})</span>
                        <button onClick={() => restore(p.id)} className="inline-flex h-9 items-center gap-1 rounded-lg bg-surface px-3 text-xs font-medium text-ink shadow ring-1 ring-linemuted hover:bg-raised">
                          <Undo2 className="h-3.5 w-3.5" /> Pulihkan
                        </button>
                      </div>
                    )}

                    {view === 'organize' && !p.deleted && (
                      <div className="mt-1.5 space-y-1">
                        <div className="flex gap-1">
                          <button onClick={() => rotate(p.id, -90)} aria-label={`Putar kiri halaman ${pos}`} title="Putar ke kiri" className="flex h-10 flex-1 items-center justify-center rounded-lg bg-deep text-ink hover:bg-raised"><RotateCcw className="h-4 w-4" /></button>
                          <button onClick={() => rotate(p.id, 90)} aria-label={`Putar kanan halaman ${pos}`} title="Putar ke kanan" className="flex h-10 flex-1 items-center justify-center rounded-lg bg-deep text-ink hover:bg-raised"><RotateCw className="h-4 w-4" /></button>
                          <button onClick={() => del(p.id)} aria-label={`Hapus halaman ${pos}`} title="Hapus halaman" className="flex h-10 flex-1 items-center justify-center rounded-lg bg-errbg text-err hover:bg-errbg/70"><Trash2 className="h-4 w-4" /></button>
                        </div>
                        <div className="flex gap-1">
                          <button onClick={() => moveBy(p.id, -1)} aria-label={`Majukan halaman ${pos}`} title="Pindah maju" className="flex h-10 flex-1 items-center justify-center rounded-lg bg-deep text-ink hover:bg-raised"><ArrowLeft className="h-4 w-4" /></button>
                          <button
                            onPointerDown={(e) => onDown(e, p.id)} onPointerMove={(e) => onMove(e, p.id)}
                            onPointerUp={() => setDragId(null)} onPointerCancel={() => setDragId(null)}
                            style={{ touchAction: 'none' }} aria-label={`Seret halaman ${pos}`} title="Tahan & geser"
                            className="flex h-10 flex-1 cursor-grab items-center justify-center rounded-lg bg-deep text-ink2 hover:bg-raised active:cursor-grabbing"
                          ><GripVertical className="h-4 w-4" /></button>
                          <button onClick={() => moveBy(p.id, 1)} aria-label={`Mundurkan halaman ${pos}`} title="Pindah mundur" className="flex h-10 flex-1 items-center justify-center rounded-lg bg-deep text-ink hover:bg-raised"><ArrowRight className="h-4 w-4" /></button>
                        </div>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>

            <div className="mt-5 border-t border-linemuted pt-5">
              <button onClick={run} disabled={busy || (view === 'split' && (!plan || !!plan.error))} data-testid="pages-run"
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-iris px-6 py-3.5 font-medium text-white shadow-sm transition hover:bg-violet active:scale-[.98] disabled:opacity-60 sm:w-auto">
                {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : view === 'organize' ? <Check className="h-5 w-5" /> : <Scissors className="h-5 w-5" />}
                {busy ? 'Memproses…' : view === 'organize' ? 'Simpan Hasil Susunan' : 'Pisahkan PDF'}
              </button>
              {busy && progress && (
                <div className="fade-up mt-4" role="status" aria-live="polite">
                  <div className="flex justify-between gap-3 text-xs text-ink2"><span className="truncate">{progress.label}</span><span>{pct}%</span></div>
                  <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-deep"><div className="h-full rounded-full bg-grad transition-all duration-300" style={{ width: `${Math.max(4, pct)}%` }} /></div>
                </div>
              )}
              {runErr && (
                <div role="alert" data-testid="pages-run-error" className="fade-up mt-4 flex items-start gap-2 rounded-xl bg-errbg p-4 text-sm text-err ring-1 ring-err/30">
                  <AlertCircle className="mt-0.5 h-4 w-4 flex-none" /> <span className="flex-1">{runErr}</span>
                  <button onClick={() => setRunErr('')} aria-label="Tutup"><X className="h-4 w-4" /></button>
                </div>
              )}
            </div>
          </section>

          {result && (
            <section className="fade-up mx-auto max-w-4xl rounded-2xl bg-surface p-5 shadow-sm ring-1 ring-linemuted sm:p-6" data-testid="pages-result">
              <h3 className="font-semibold text-ink">Selesai!</h3>
              <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-okbg px-2.5 py-1 text-xs font-semibold text-ok" data-testid="pages-badge">
                <CheckCircle2 className="h-3.5 w-3.5" />
                {result.kind === 'zip' ? `${result.files} file PDF • ${result.pages} halaman • ZIP ${formatBytes(result.blob.size)}` : `1 file PDF • ${result.pages} halaman • ${formatBytes(result.blob.size)}`}
              </span>
              <div className="mt-4">
                <button onClick={() => download(result.blob, result.name)} data-testid="pages-download"
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-iris px-6 py-3.5 font-medium text-white transition hover:bg-violet active:scale-[.98] sm:w-auto">
                  {result.kind === 'zip' ? <Package className="h-5 w-5" /> : <Download className="h-5 w-5" />} Unduh {result.name}
                </button>
              </div>
            </section>
          )}
        </>
      )}
      <p className="pb-4 text-center text-xs text-muted">File PDF diproses di browser Anda dan tidak diunggah ke server mana pun.</p>
    </div>
  )
}
