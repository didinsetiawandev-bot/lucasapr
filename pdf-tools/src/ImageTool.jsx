import { useCallback, useEffect, useRef, useState } from 'react'
import JSZip from 'jszip'
import { Package, RefreshCw, Trash2 } from 'lucide-react'
import Dropzone from './components/Dropzone'
import Settings, { PRESETS } from './components/Settings'
import ResultCard from './components/ResultCard'
import CompareModal from './components/CompareModal'
import { compressImage, isSupported, outputName, getExt, formatBytes } from './utils/imageCompressor'

let uid = 0

function download(blob, name) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url; a.download = name
  document.body.appendChild(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}

export default function ImageTool() {
  const [settings, setSettings] = useState({ preset: 'balanced', manualKB: 150, format: 'auto', maxW: '', maxH: '', lockRatio: true })
  const [items, setItems] = useState([])
  const [compare, setCompare] = useState(null)
  const [dirty, setDirty] = useState(false)
  const [zipping, setZipping] = useState(false)
  const running = useRef(false)
  const settingsRef = useRef(settings)
  settingsRef.current = settings

  const patch = (id, p) => setItems((l) => l.map((i) => (i.id === id ? { ...i, ...p } : i)))

  const updateSettings = (p) => {
    setSettings((s) => ({ ...s, ...p }))
    setDirty(true)
  }

  const currentOpts = () => {
    const s = settingsRef.current
    const kb = s.preset === 'manual' ? s.manualKB : PRESETS.find((x) => x.id === s.preset).kb
    return { targetKB: kb, format: s.format, maxW: +s.maxW || 0, maxH: +s.maxH || 0, lockRatio: s.lockRatio }
  }

  // Antrian: proses satu per satu agar tidak membebani memori
  const itemsRef = useRef(items)
  itemsRef.current = items
  const pump = useCallback(async () => {
    if (running.current) return
    running.current = true
    try {
      for (;;) {
        const next = itemsRef.current.find((i) => i.status === 'queued')
        if (!next) break
        patch(next.id, { status: 'processing', stage: 'Memulai…' })
        try {
          const result = await compressImage(next.file, currentOpts(), (stage) => patch(next.id, { stage }))
          patch(next.id, { status: 'done', result })
        } catch (e) {
          patch(next.id, { status: 'error', error: e?.message || 'Gagal memproses gambar ini.' })
        }
        await new Promise((r) => setTimeout(r, 0))
      }
    } finally {
      running.current = false
    }
  }, [])

  useEffect(() => {
    if (items.some((i) => i.status === 'queued')) pump()
  }, [items, pump])

  const addFiles = (files) => {
    setDirty(false)
    const added = files.map((file) => {
      const id = ++uid
      if (!isSupported(file)) {
        return { id, file, status: 'error', error: `Format ".${getExt(file.name) || '?'}" tidak didukung. Gunakan JPG, PNG, WebP, BMP, GIF, AVIF, atau HEIC.` }
      }
      const heic = ['heic', 'heif'].includes(getExt(file.name))
      return { id, file, status: 'queued', thumb: heic ? null : URL.createObjectURL(file), beforeUrl: heic ? null : undefined }
    })
    setItems((l) => [...l, ...added])
  }

  const reprocess = () => {
    setDirty(false)
    setItems((l) => l.map((i) => (i.status === 'error' && !i.thumb ? i : i.file && isSupported(i.file) ? { ...i, status: 'queued', result: undefined, error: undefined } : i)))
  }

  const remove = (id) => setItems((l) => l.filter((i) => i.id !== id))
  const clearAll = () => { setItems([]); setDirty(false) }

  const done = items.filter((i) => i.status === 'done')
  const busy = items.some((i) => i.status === 'queued' || i.status === 'processing')
  const totalBefore = done.reduce((a, i) => a + i.file.size, 0)
  const totalAfter = done.reduce((a, i) => a + i.result.blob.size, 0)

  const downloadZip = async () => {
    setZipping(true)
    try {
      const zip = new JSZip()
      const used = new Set()
      for (const i of done) {
        let n = outputName(i.file.name, i.result.type), k = 1
        while (used.has(n)) n = outputName(i.file.name, i.result.type).replace(/(\.\w+)$/, `-${k++}$1`)
        used.add(n)
        zip.file(n, i.result.blob)
      }
      const blob = await zip.generateAsync({ type: 'blob' })
      download(blob, 'gambar-kecil.zip')
    } finally {
      setZipping(false)
    }
  }

  return (
    <div>
      <div className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
        <Dropzone onFiles={addFiles} compact={items.length > 0} />
        <Settings s={settings} set={updateSettings} />

        {items.length > 0 && (
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-semibold text-ink">Hasil ({done.length}/{items.length})</h3>
                {done.length > 0 && !busy && (
                  <p className="text-xs text-ink2">Total {formatBytes(totalBefore)} → {formatBytes(totalAfter)}</p>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                {dirty && (
                  <button onClick={reprocess} disabled={busy} className="inline-flex items-center gap-1.5 rounded-lg bg-warnbg px-3 py-2 text-sm font-medium text-warn hover:bg-warnbg/70 disabled:opacity-50">
                    <RefreshCw className="h-4 w-4" /> Terapkan pengaturan baru
                  </button>
                )}
                <button onClick={clearAll} className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink2 hover:bg-raised">
                  <Trash2 className="h-4 w-4" /> Hapus semua
                </button>
                {done.length > 0 && (
                  <button onClick={downloadZip} disabled={zipping || busy} data-testid="zip-btn" className="inline-flex items-center gap-1.5 rounded-lg bg-iris px-4 py-2 text-sm font-medium text-white hover:bg-violet disabled:opacity-50">
                    <Package className="h-4 w-4" /> {zipping ? 'Menyiapkan…' : `Unduh Semua (ZIP)`}
                  </button>
                )}
              </div>
            </div>
            {items.map((i) => (
              <ResultCard
                key={i.id}
                item={i}
                onCompare={() => setCompare(i)}
                onDownload={() => download(i.result.blob, outputName(i.file.name, i.result.type))}
                onRemove={() => remove(i.id)}
              />
            ))}
          </section>
        )}

        <footer className="pb-6 pt-2 text-center text-xs text-muted">
          Metadata foto (lokasi GPS, info kamera) otomatis dihapus. Semua proses terjadi di browser Anda.
        </footer>
      </div>

      {compare && compare.result && <CompareModal item={compare} onClose={() => setCompare(null)} />}
    </div>
  )
}

