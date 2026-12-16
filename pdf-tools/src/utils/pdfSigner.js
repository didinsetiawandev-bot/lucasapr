// Pembubuhan tanda tangan pada PDF 100% di browser:
// pdfjs-dist (pratinjau halaman) + pdf-lib (menanamkan PNG TTD langsung tanpa merusak teks asli).
import { PDFDocument, degrees } from 'pdf-lib'
import { FriendlyError } from './pdfTools'

export const signedOutputName = (name) => {
  const base = (name || 'dokumen').replace(/\.pdf$/i, '').replace(/[\\/:*?"<>|]+/g, '').trim() || 'dokumen'
  return `${base}_bertandatangan.pdf`
}

/** Potong ruang transparan berlebih di sekeliling gambar/goresan TTD agar kotak pas dengan tinta. */
export async function cropCanvasToPng(srcCanvas, pad = 10) {
  const w = srcCanvas.width
  const h = srcCanvas.height
  const ctx = srcCanvas.getContext('2d', { willReadFrequently: true })
  const data = ctx.getImageData(0, 0, w, h).data

  let minX = w, minY = h, maxX = -1, maxY = -1
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (data[(y * w + x) * 4 + 3] > 10) {
        if (x < minX) minX = x
        if (x > maxX) maxX = x
        if (y < minY) minY = y
        if (y > maxY) maxY = y
      }
    }
  }
  if (maxX < minX || maxY < minY) return null

  const sx = Math.max(0, minX - pad)
  const sy = Math.max(0, minY - pad)
  const sw = Math.min(w - sx, maxX - minX + 1 + pad * 2)
  const sh = Math.min(h - sy, maxY - minY + 1 + pad * 2)

  const out = document.createElement('canvas')
  out.width = Math.max(2, sw)
  out.height = Math.max(2, sh)
  out.getContext('2d').drawImage(srcCanvas, sx, sy, sw, sh, 0, 0, sw, sh)

  const blob = await new Promise((resolve) => out.toBlob(resolve, 'image/png'))
  out.width = out.height = 0
  if (!blob) throw new FriendlyError('Gagal menyimpan gambar tanda tangan.')
  const bytes = new Uint8Array(await blob.arrayBuffer())
  return { blob, bytes, width: sw, height: sh, aspect: sw / sh }
}

/** Hapus latar belakang putih dari canvas gambar TTD menjadi transparan halus. */
function stripWhiteInPlace(ctx, w, h) {
  const imgData = ctx.getImageData(0, 0, w, h)
  const d = imgData.data
  const WHITE_CUT = 240
  const SOFT_START = 195
  const SPAN = WHITE_CUT - SOFT_START

  for (let i = 0; i < d.length; i += 4) {
    const a = d[i + 3]
    if (a === 0) continue
    const r = d[i], g = d[i + 1], b = d[i + 2]
    const lum = 0.299 * r + 0.587 * g + 0.114 * b
    const chroma = Math.max(r, g, b) - Math.min(r, g, b)

    if (lum >= WHITE_CUT && chroma <= 22) {
      d[i + 3] = 0
    } else if (lum > SOFT_START && chroma <= 28) {
      const t = (WHITE_CUT - lum) / SPAN
      const newA = Math.max(0, Math.min(255, Math.round(a * t)))
      const denom = Math.max(0.15, t)
      d[i] = Math.max(0, Math.min(255, Math.round((r - 255 * (1 - t)) / denom)))
      d[i + 1] = Math.max(0, Math.min(255, Math.round((g - 255 * (1 - t)) / denom)))
      d[i + 2] = Math.max(0, Math.min(255, Math.round((b - 255 * (1 - t)) / denom)))
      d[i + 3] = newA
    }
  }
  ctx.putImageData(imgData, 0, 0)
}

/** Analisis apakah gambar TTD yang diunggah memiliki latar belakang putih polos (mis. dari JPG / foto kertas). */
function detectWhiteBg(ctx, w, h) {
  const d = ctx.getImageData(0, 0, w, h).data
  const stepX = Math.max(1, Math.floor(w / 50))
  const stepY = Math.max(1, Math.floor(h / 50))
  let borderWhite = 0, borderTotal = 0, transparentPx = 0

  const check = (x, y) => {
    const i = (y * w + x) * 4
    borderTotal++
    if (d[i + 3] < 240) { transparentPx++; return }
    const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]
    const chroma = Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2])
    if (lum >= 232 && chroma <= 24) borderWhite++
  }
  for (let x = 0; x < w; x += stepX) { check(x, 0); check(x, h - 1) }
  for (let y = 0; y < h; y += stepY) { check(0, y); check(w - 1, y) }

  if (borderTotal > 0 && transparentPx / borderTotal >= 0.15) return false
  return borderTotal > 0 && borderWhite / borderTotal >= 0.65
}

/** Muat gambar tanda tangan unggahan pengguna (PNG/JPG/WebP) dengan opsi hapus latar putih. */
export async function prepareUploadedSignature(file, { removeWhite = null } = {}) {
  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = () => reject(new FriendlyError('File gambar tidak dapat dibaca. Pilih gambar PNG, JPG, atau WebP yang valid.'))
      el.src = url
    })
    const maxDim = 1400
    const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1))
    const w = Math.max(2, Math.round((img.naturalWidth || img.width) * scale))
    const h = Math.max(2, Math.round((img.naturalHeight || img.height) * scale))

    const c = document.createElement('canvas')
    c.width = w
    c.height = h
    const ctx = c.getContext('2d', { willReadFrequently: true })
    ctx.drawImage(img, 0, 0, w, h)

    const hasWhiteBg = detectWhiteBg(ctx, w, h)
    const shouldStrip = removeWhite === null ? hasWhiteBg : removeWhite
    if (shouldStrip) stripWhiteInPlace(ctx, w, h)

    const cropped = await cropCanvasToPng(c, 8)
    c.width = c.height = 0
    if (!cropped) throw new FriendlyError('Gambar tampak kosong setelah diproses. Coba matikan opsi hapus latar putih atau pilih gambar lain.')

    return { ...cropped, hasWhiteBg, removedWhite: shouldStrip }
  } finally {
    URL.revokeObjectURL(url)
  }
}

export const TYPED_STYLES = [
  { id: 'caligraphy', label: 'Kaligrafi', fontCss: "italic 600 92px 'Cormorant Garamond', Georgia, serif" },
  { id: 'hand', label: 'Tulis Tangan', fontCss: "italic 400 84px 'Segoe Script', 'Brush Script MT', 'Comic Sans MS', cursive" },
  { id: 'formal', label: 'Teks Resmi', fontCss: "500 58px 'Plus Jakarta Sans', system-ui, sans-serif" },
]

/** Render tanda tangan / nama / tanggal ketikan menjadi PNG transparan resolusi tinggi. */
export async function renderTypedSignature(text, styleId = 'caligraphy', color = '#111827') {
  const clean = (text || '').trim()
  if (!clean) return null
  const style = TYPED_STYLES.find((s) => s.id === styleId) || TYPED_STYLES[0]

  const measureCanvas = document.createElement('canvas')
  const mctx = measureCanvas.getContext('2d')
  mctx.font = style.fontCss
  const metrics = mctx.measureText(clean)
  const w = Math.max(120, Math.min(2200, Math.ceil(metrics.width + 90)))
  const h = 190

  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d', { willReadFrequently: true })
  ctx.font = style.fontCss
  ctx.fillStyle = color
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'center'
  ctx.fillText(clean, w / 2, h / 2)

  const cropped = await cropCanvasToPng(c, 12)
  c.width = c.height = 0
  return cropped
}

/** Render halaman PDF aktif ke canvas pratinjau dengan ketajaman HiDPI. */
export async function renderPageToCanvas(pdf, pageNo, canvas, maxCssWidth = 760) {
  const page = await pdf.getPage(pageNo)
  const base = page.getViewport({ scale: 1 })
  const cssWidth = Math.max(240, Math.min(maxCssWidth, base.width * 1.4))
  const dpr = Math.min(2, window.devicePixelRatio || 1)
  const scale = (cssWidth / base.width) * dpr
  const vp = page.getViewport({ scale })

  canvas.width = Math.max(1, Math.floor(vp.width))
  canvas.height = Math.max(1, Math.floor(vp.height))

  const task = page.render({ canvasContext: canvas.getContext('2d'), viewport: vp, background: '#ffffff' })
  await task.promise
  page.cleanup()
  return { aspect: base.width / base.height, widthPt: base.width, heightPt: base.height }
}

/**
 * Konversi kotak ternormalisasi visual (nx, ny dari kiri-atas 0..1) ke koordinat pdf-lib
 * dengan memperhitungkan rotasi halaman (0/90/180/270) dan CropBox.
 */
function mapNormalizedBoxToPdf(crop, rot, nx, ny, nw, nh) {
  const { x: cx, y: cy, width: cw, height: ch } = crop
  if (rot === 90) {
    return { x: cx + (ny + nh) * cw, y: cy + nx * ch, width: nw * ch, height: nh * cw, rotate: degrees(90) }
  }
  if (rot === 180) {
    return { x: cx + (1 - nx) * cw, y: cy + (ny + nh) * ch, width: nw * cw, height: nh * ch, rotate: degrees(180) }
  }
  if (rot === 270) {
    return { x: cx + (1 - ny - nh) * cw, y: cy + (1 - nx) * ch, width: nw * ch, height: nh * cw, rotate: degrees(270) }
  }
  return { x: cx + nx * cw, y: cy + (1 - ny - nh) * ch, width: nw * cw, height: nh * ch, rotate: degrees(0) }
}

/**
 * Terapkan seluruh tanda tangan yang dipasang pengguna ke file PDF asli (tanpa merusak teks/vektor).
 * @param {File} file
 * @param {Array<{ pageNo: number, x: number, y: number, w: number, h: number, opacity?: number, sigId: string, bytes: Uint8Array }>} placements
 * @param {(p: { done: number, total: number, label: string }) => void} onProgress
 */
export async function signPdf(file, placements, onProgress = () => {}) {
  if (!placements.length) {
    throw new FriendlyError('Belum ada tanda tangan yang dipasang pada halaman PDF.')
  }
  try {
    onProgress({ done: 0, total: placements.length + 1, label: 'Membaca file PDF…' })
    const srcBytes = new Uint8Array(await file.arrayBuffer())
    const out = await PDFDocument.load(srcBytes)
    const totalPages = out.getPageCount()

    // Embed setiap aset PNG tanda tangan sekali saja agar ukuran PDF tetap ringan
    const embeddedBySig = new Map()
    const signedPageSet = new Set()

    for (let i = 0; i < placements.length; i++) {
      const p = placements[i]
      onProgress({ done: i + 1, total: placements.length + 1, label: `Membubuhkan tanda tangan ${i + 1} dari ${placements.length}…` })
      await new Promise((r) => setTimeout(r, 0))

      const pageIdx = p.pageNo - 1
      if (pageIdx < 0 || pageIdx >= totalPages) continue

      let pdfImg = embeddedBySig.get(p.sigId)
      if (!pdfImg) {
        pdfImg = await out.embedPng(p.bytes)
        embeddedBySig.set(p.sigId, pdfImg)
      }

      const page = out.getPage(pageIdx)
      const rot = ((page.getRotation().angle % 360) + 360) % 360
      const crop = page.getCropBox()
      const box = mapNormalizedBoxToPdf(crop, rot, p.x, p.y, p.w, p.h)

      page.drawImage(pdfImg, {
        ...box,
        opacity: p.opacity ?? 1,
      })
      signedPageSet.add(p.pageNo)
    }

    onProgress({ done: placements.length + 1, total: placements.length + 1, label: 'Menyusun PDF bertanda tangan…' })
    const savedBytes = await out.save({ useObjectStreams: true })
    const blob = new Blob([savedBytes], { type: 'application/pdf' })

    return {
      blob,
      filename: signedOutputName(file.name),
      pages: totalPages,
      signedCount: placements.length,
      signedPages: [...signedPageSet].sort((a, b) => a - b),
    }
  } catch (e) {
    if (e instanceof FriendlyError) throw e
    if (/encrypt|password/i.test(String(e?.message || ''))) {
      throw new FriendlyError('PDF ini dikunci dengan password sehingga tidak bisa dibubuhi tanda tangan.')
    }
    throw new FriendlyError('Gagal menyimpan PDF bertanda tangan. Pastikan file PDF tidak rusak, lalu coba lagi.')
  }
}
