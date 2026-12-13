// Pemrosesan PDF 100% di browser: pdfjs-dist (membaca/render) + pdf-lib (menyusun PDF).
import * as pdfjs from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.js?url'
import { PDFDocument, degrees } from 'pdf-lib'

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl

export const MAX_PDF_MB = 100
export const PAGE_SIZES = {
  a4: { label: 'A4 (210 × 297 mm)', w: 595.28, h: 841.89 },
  f4: { label: 'F4 / Folio (215 × 330 mm)', w: 609.45, h: 935.43 },
  letter: { label: 'Letter (8,5 × 11 in)', w: 612, h: 792 },
}
const MM = 72 / 25.4

export const isPdfFile = (f) => /\.pdf$/i.test(f.name) || f.type === 'application/pdf'

export class FriendlyError extends Error {}

function friendly(e) {
  if (e instanceof FriendlyError) return e
  const n = e?.name || ''
  const m = String(e?.message || '')
  if (n === 'PasswordException' || /password|encrypt/i.test(m))
    return new FriendlyError('PDF ini dikunci dengan password. Buka kuncinya dulu (mis. lewat "Print → Save as PDF" setelah memasukkan password), lalu unggah lagi.')
  if (n === 'InvalidPDFException' || n === 'FormatError' || /invalid pdf|no pdf header|xref|trailer/i.test(m))
    return new FriendlyError('File PDF ini rusak atau tidak lengkap. Coba unduh ulang file aslinya atau ekspor ulang dari aplikasi pembuatnya.')
  if (/memory|allocation|canvas/i.test(m))
    return new FriendlyError('Memori perangkat tidak cukup untuk memproses PDF ini. Coba tutup tab lain, atau gunakan target ukuran yang lebih besar.')
  return new FriendlyError('PDF ini tidak dapat diproses. Pastikan file tidak rusak, lalu coba lagi.')
}

async function readBytes(file) {
  return new Uint8Array(await file.arrayBuffer())
}

function checkHeader(bytes) {
  const head = new TextDecoder('latin1').decode(bytes.subarray(0, 1024))
  if (!head.includes('%PDF-')) throw new FriendlyError('File ini bukan PDF yang valid. Pastikan Anda memilih file berekstensi .pdf yang asli (bukan hanya diganti namanya).')
}

async function renderToCanvas(page, scale) {
  const vp = page.getViewport({ scale })
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.floor(vp.width))
  c.height = Math.max(1, Math.floor(vp.height))
  await page.render({ canvasContext: c.getContext('2d'), viewport: vp, background: '#ffffff' }).promise
  return c
}

const toBlob = (c, q) => new Promise((r) => c.toBlob(r, 'image/jpeg', q))

/** Validasi + info (jumlah halaman, thumbnail halaman 1). */
export async function inspectPdf(file) {
  try {
    if (!file.size) throw new FriendlyError('File ini kosong (0 KB). Pilih file PDF yang lain.')
    if (file.size > MAX_PDF_MB * 1024 * 1024)
      throw new FriendlyError(`File terlalu besar (maks. ${MAX_PDF_MB} MB). Pisahkan PDF menjadi beberapa bagian lebih dulu.`)
    const bytes = await readBytes(file)
    checkHeader(bytes)
    const doc = await pdfjs.getDocument({ data: bytes }).promise
    try {
      const page = await doc.getPage(1)
      const base = page.getViewport({ scale: 1 })
      const canvas = await renderToCanvas(page, Math.min(1.2, 360 / base.width))
      return { pages: doc.numPages, thumb: canvas.toDataURL('image/jpeg', 0.8), width: base.width, height: base.height }
    } finally {
      doc.destroy()
    }
  } catch (e) {
    throw friendly(e)
  }
}

/** Mode 1: kompres ke target ukuran. */
export async function compressPdf(file, targetKB, onProgress = () => {}) {
  try {
    const target = targetKB * 1024
    const bytes = await readBytes(file)
    checkHeader(bytes)

    if (file.size <= target) {
      return { blob: file, method: 'asli', reachedTarget: true, note: 'File sudah lebih kecil dari target, jadi tidak diubah.' }
    }

    // Tahap 1: optimasi tanpa kehilangan kualitas (teks tetap bisa diseleksi)
    onProgress({ done: 0, total: 1, label: 'Mengoptimalkan struktur PDF…' })
    let lossless = null
    try {
      const src = await PDFDocument.load(bytes)
      src.setTitle(''); src.setAuthor(''); src.setSubject(''); src.setKeywords([]); src.setProducer(''); src.setCreator('')
      const out = await src.save({ useObjectStreams: true })
      lossless = new Blob([out], { type: 'application/pdf' })
    } catch (e) {
      if (/encrypt/i.test(String(e?.message))) throw e
      /* lanjut ke tahap 2 */
    }
    if (lossless && lossless.size <= target) {
      return { blob: lossless, method: 'lossless', reachedTarget: true, note: 'Dioptimalkan tanpa mengubah tampilan; teks tetap bisa diseleksi.' }
    }

    // Tahap 2: render ulang tiap halaman sebagai gambar JPEG yang dikompres adaptif
    const doc = await pdfjs.getDocument({ data: bytes.slice() }).promise
    const out = await PDFDocument.create()
    const N = doc.numPages
    let remaining = target * 0.97 - 1500
    const SCALES = [1.8, 1.4, 1.1, 0.9, 0.7, 0.55]
    let allFit = true
    try {
      for (let i = 1; i <= N; i++) {
        onProgress({ done: i - 1, total: N, label: `Mengompres halaman ${i} dari ${N}…` })
        await new Promise((r) => setTimeout(r, 0))
        const page = await doc.getPage(i)
        const base = page.getViewport({ scale: 1 })
        const budget = Math.max(2000, remaining / (N - i + 1) - 300)
        let chosen = null
        for (let si = 0; si < SCALES.length; si++) {
          const last = si === SCALES.length - 1
          const scale = Math.min(SCALES[si], 2200 / Math.max(base.width, base.height))
          const canvas = await renderToCanvas(page, scale)
          const floor = last ? 0.1 : 0.4
          const probe = await toBlob(canvas, floor)
          if (probe.size > budget && !last) { canvas.width = canvas.height = 0; continue }
          let best = probe.size <= budget ? probe : null
          let lo = floor, hi = 0.9
          for (let k = 0; k < 6 && probe.size <= budget; k++) {
            const q = (lo + hi) / 2
            const b = await toBlob(canvas, q)
            if (b.size <= budget) { best = b; lo = q } else hi = q
          }
          chosen = best || probe
          canvas.width = canvas.height = 0
          break
        }
        if (chosen.size > budget) allFit = false
        remaining -= chosen.size + 300
        const img = await out.embedJpg(new Uint8Array(await chosen.arrayBuffer()))
        const p = out.addPage([base.width, base.height])
        p.drawImage(img, { x: 0, y: 0, width: base.width, height: base.height })
        page.cleanup()
      }
    } finally {
      doc.destroy()
    }
    onProgress({ done: N, total: N, label: 'Menyusun file PDF…' })
    const raster = new Blob([await out.save({ useObjectStreams: true })], { type: 'application/pdf' })

    // pilih yang terkecil di antara dua cara (selama lossless tidak lebih baik)
    let pick = { blob: raster, method: 'raster' }
    if (lossless && lossless.size <= raster.size) pick = { blob: lossless, method: 'lossless' }
    if (pick.blob.size >= file.size) pick = { blob: file, method: 'asli' }
    return {
      ...pick,
      reachedTarget: pick.blob.size <= target,
      note: pick.method === 'raster'
        ? 'Halaman diubah menjadi gambar tajam agar ukurannya kecil, jadi teks tidak lagi bisa diseleksi/disalin.'
        : pick.method === 'asli' ? 'PDF ini sudah sangat efisien dan tidak bisa diperkecil lagi.' : 'Dioptimalkan tanpa mengubah tampilan.',
      allFit,
    }
  } catch (e) {
    throw friendly(e)
  }
}

export function computeTargetSize(opts) {
  if (opts.sizeId !== 'custom') return PAGE_SIZES[opts.sizeId]
  const f = opts.unit === 'mm' ? MM : 0.75
  const w = (+opts.customW || 0) * f
  const h = (+opts.customH || 0) * f
  if (w < 20 || h < 20 || w > 14400 || h > 14400)
    throw new FriendlyError('Ukuran kustom tidak valid. Isi lebar dan tinggi yang masuk akal (mis. 210 × 297 mm).')
  return { w, h }
}

/** Mode 2: ubah ukuran halaman. */
export async function resizePdfPages(file, opts, onProgress = () => {}) {
  try {
    const t = computeTargetSize(opts)
    const bytes = await readBytes(file)
    checkHeader(bytes)
    const src = await PDFDocument.load(bytes)
    const out = await PDFDocument.create()
    const N = src.getPageCount()
    onProgress({ done: 0, total: N, label: 'Menyiapkan halaman…' })
    const embedded = await out.embedPdf(src, src.getPageIndices())
    for (let i = 0; i < N; i++) {
      onProgress({ done: i, total: N, label: `Mengubah ukuran halaman ${i + 1} dari ${N}…` })
      await new Promise((r) => setTimeout(r, 0))
      const ep = embedded[i]
      const rot = ((src.getPage(i).getRotation().angle % 360) + 360) % 360
      const swap = rot === 90 || rot === 270
      const ew = swap ? ep.height : ep.width // ukuran yang terlihat
      const eh = swap ? ep.width : ep.height
      let tw = t.w, th = t.h
      if (opts.autoOrient && (ew > eh) !== (tw > th)) [tw, th] = [th, tw]
      let dw, dh // ukuran tampilan konten di halaman baru
      if (opts.keepRatio) {
        const k = Math.min(tw / ew, th / eh)
        dw = ew * k; dh = eh * k
      } else { dw = tw; dh = th }
      const ox = (tw - dw) / 2, oy = (th - dh) / 2
      const page = out.addPage([tw, th])
      const sw = swap ? dh : dw // ukuran dalam kerangka sumber
      const sh = swap ? dw : dh
      const pos = { 0: [ox, oy], 90: [ox, oy + dh], 180: [ox + dw, oy + dh], 270: [ox + dw, oy] }[rot] || [ox, oy]
      page.drawPage(ep, { x: pos[0], y: pos[1], width: sw, height: sh, rotate: degrees(rot ? -rot : 0) })
    }
    onProgress({ done: N, total: N, label: 'Menyusun file PDF…' })
    const blob = new Blob([await out.save({ useObjectStreams: true })], { type: 'application/pdf' })
    return { blob, method: 'resize', reachedTarget: true, note: opts.keepRatio ? 'Isi halaman diskalakan proporsional dan diletakkan di tengah, tidak ada yang terpotong.' : 'Isi halaman direntangkan memenuhi ukuran baru (rasio bisa berubah).' }
  } catch (e) {
    throw friendly(e)
  }
}

/** Gabungkan beberapa PDF sesuai urutan (tanpa render ulang: kualitas & teks tetap asli). */
export async function mergePdfs(files, onProgress = () => {}) {
  const out = await PDFDocument.create()
  for (let i = 0; i < files.length; i++) {
    const f = files[i]
    onProgress({ done: i, total: files.length, label: `Menggabungkan ${i + 1} dari ${files.length}: ${f.name}` })
    await new Promise((r) => setTimeout(r, 0))
    try {
      const src = await PDFDocument.load(await readBytes(f))
      const pages = await out.copyPages(src, src.getPageIndices())
      pages.forEach((p) => out.addPage(p))
    } catch (e) {
      const fe = friendly(e)
      throw new FriendlyError(`File "${f.name}" tidak bisa digabung. ${fe.message}`)
    }
    await new Promise((r) => setTimeout(r, 0)) // beri kesempatan GC melepas dokumen sumber
  }
  onProgress({ done: files.length, total: files.length, label: 'Menyusun file gabungan…' })
  const blob = new Blob([await out.save({ useObjectStreams: true })], { type: 'application/pdf' })
  return { blob, pages: out.getPageCount() }
}

export const mergedFileName = (name) => {
  const base = (name || '').replace(/\.pdf$/i, '').replace(/[\\/:*?"<>|]+/g, '').trim() || 'dokumen_gabungan'
  return `${base}.pdf`
}

export const pdfOutputName = (name) => name.replace(/\.pdf$/i, '') + '_resized.pdf'

/* ===== Kelola halaman & pisah PDF ===== */

/** Buka PDF untuk pratinjau halaman. Pemanggil wajib memanggil pdf.destroy() setelah selesai. */
export async function openPdf(file) {
  try {
    if (!file.size) throw new FriendlyError('File ini kosong (0 KB). Pilih file PDF yang lain.')
    if (file.size > MAX_PDF_MB * 1024 * 1024)
      throw new FriendlyError(`File terlalu besar (maks. ${MAX_PDF_MB} MB). Pisahkan PDF menjadi beberapa bagian lebih dulu.`)
    const bytes = await readBytes(file)
    checkHeader(bytes)
    const pdf = await pdfjs.getDocument({ data: bytes }).promise
    return { pdf, pages: pdf.numPages }
  } catch (e) {
    throw friendly(e)
  }
}

/** Thumbnail satu halaman (nomor mulai dari 1). */
export async function renderThumb(pdf, pageNo, width = 220) {
  const page = await pdf.getPage(pageNo)
  const base = page.getViewport({ scale: 1 })
  const c = await renderToCanvas(page, width / base.width)
  const url = c.toDataURL('image/jpeg', 0.72)
  c.width = c.height = 0
  page.cleanup()
  return { url, a: base.width / base.height }
}

/**
 * Bangun satu atau beberapa PDF dari file sumber.
 * groups: array of array of { idx, rot }  (idx dimulai dari 0, rot tambahan: 0/90/180/270)
 */
export async function buildPdfGroups(file, groups, onProgress = () => {}) {
  try {
    const src = await PDFDocument.load(await readBytes(file))
    const outs = []
    for (let g = 0; g < groups.length; g++) {
      onProgress({ done: g, total: groups.length, label: `Menyusun file ${g + 1} dari ${groups.length}…` })
      await new Promise((r) => setTimeout(r, 0))
      const specs = groups[g]
      const out = await PDFDocument.create()
      const copied = await out.copyPages(src, specs.map((s) => s.idx))
      copied.forEach((p, i) => {
        const r = specs[i].rot || 0
        if (r) p.setRotation(degrees((((p.getRotation().angle + r) % 360) + 360) % 360))
        out.addPage(p)
      })
      outs.push({ blob: new Blob([await out.save({ useObjectStreams: true })], { type: 'application/pdf' }), pages: specs.length })
    }
    onProgress({ done: groups.length, total: groups.length, label: 'Selesai menyusun…' })
    return outs
  } catch (e) {
    throw friendly(e)
  }
}

/**
 * Parse "1-3, 5, 7-10" terhadap total halaman.
 * return { error } atau { ranges: [{from,to,label}] } (nomor mulai 1)
 */
export function parseRanges(text, total) {
  const t = (text || '').trim()
  if (!t) return { error: 'Isi rentang halaman, contoh: 1-3, 5, 7-10.' }
  const ranges = []
  for (const raw of t.split(',')) {
    const part = raw.trim()
    if (!part) continue
    const m = part.match(/^(\d+)\s*(?:[-–]\s*(\d+))?$/)
    if (!m) return { error: `"${part}" tidak dikenali. Gunakan angka dan tanda minus, contoh: 1-3, 5, 7-10.` }
    const from = +m[1]
    const to = m[2] ? +m[2] : from
    if (from < 1 || to < 1) return { error: 'Nomor halaman dimulai dari 1.' }
    if (from > to) return { error: `Rentang "${part}" terbalik. Tulis dari angka kecil ke besar, mis. ${to}-${from}.` }
    if (to > total) return { error: `Halaman ${to} tidak ada. Dokumen ini hanya punya ${total} halaman.` }
    ranges.push({ from, to, label: from === to ? `${from}` : `${from}-${to}` })
  }
  if (!ranges.length) return { error: 'Isi rentang halaman, contoh: 1-3, 5, 7-10.' }
  return { ranges }
}

export const editedName = (name) => name.replace(/\.pdf$/i, '') + '_edited.pdf'
