// Pembubuhan tanda tangan pada PDF 100% di browser:
// pdfjs-dist (pratinjau halaman) + pdf-lib (menanamkan PNG TTD langsung tanpa merusak teks asli).
import { PDFDocument, degrees } from 'pdf-lib'
import { FriendlyError } from './pdfTools'

export const signedOutputName = (name) => {
  const base = (name || 'dokumen').replace(/\.pdf$/i, '').replace(/[\\/:*?"<>|]+/g, '').trim() || 'dokumen'
  return `${base}_bertandatangan.pdf`
}

/** Normalisasi sudut derajat ke rentang (-180, 180]. */
export function normalizeAngle(deg) {
  let a = ((Number(deg) || 0) % 360 + 360) % 360
  if (a > 180) a -= 360
  return Math.round(a)
}

/** Putar sebuah canvas sebesar angleDeg (searah jarum jam, sama seperti CSS rotate). */
function rotateCanvas(srcCanvas, angleDeg) {
  const norm = normalizeAngle(angleDeg)
  if (norm === 0) return srcCanvas

  const rad = (norm * Math.PI) / 180
  const cos = Math.abs(Math.cos(rad))
  const sin = Math.abs(Math.sin(rad))
  const sw = srcCanvas.width
  const sh = srcCanvas.height
  const ow = Math.max(2, Math.ceil(sw * cos + sh * sin))
  const oh = Math.max(2, Math.ceil(sw * sin + sh * cos))

  const out = document.createElement('canvas')
  out.width = ow
  out.height = oh
  const ctx = out.getContext('2d', { willReadFrequently: true })
  ctx.translate(ow / 2, oh / 2)
  ctx.rotate(rad)
  ctx.drawImage(srcCanvas, -sw / 2, -sh / 2)
  return out
}

/** Putar PNG bytes sebesar angleDeg (searah jarum jam) untuk ditanam presisi ke PDF. */
async function rotatePngBytes(pngBytes, angleDeg) {
  const norm = normalizeAngle(angleDeg)
  if (norm === 0) return pngBytes

  const blob = new Blob([pngBytes], { type: 'image/png' })
  const url = URL.createObjectURL(blob)
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = () => reject(new FriendlyError('Gagal memutar gambar tanda tangan.'))
      el.src = url
    })
    const sw = img.naturalWidth || img.width
    const sh = img.naturalHeight || img.height
    const src = document.createElement('canvas')
    src.width = sw
    src.height = sh
    src.getContext('2d').drawImage(img, 0, 0)

    const rotated = rotateCanvas(src, norm)
    src.width = src.height = 0
    const outBlob = await new Promise((resolve) => rotated.toBlob(resolve, 'image/png'))
    rotated.width = rotated.height = 0
    if (!outBlob) throw new FriendlyError('Gagal menyimpan hasil rotasi tanda tangan.')
    return new Uint8Array(await outBlob.arrayBuffer())
  } finally {
    URL.revokeObjectURL(url)
  }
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

/**
 * Estimasi warna latar kertas lokal (tahan bayangan, kertas abu-abu, pencahayaan tidak merata)
 * lalu ekstrak tinta tanda tangan menjadi PNG transparan bertepi halus.
 */
function removeBackgroundInPlace(ctx, w, h, { sensitivity = 50, inkMode = 'original' } = {}) {
  const imgData = ctx.getImageData(0, 0, w, h)
  const d = imgData.data

  // 1. Bangun peta latar lokal (grid sel ~4% dimensi gambar) menggunakan persentil ke-80 kecerahan per sel.
  // Karena goresan tinta jauh lebih sempit dibanding ukuran sel, persentil 80 selalu menangkap warna kertas lokal.
  const cellSize = Math.max(18, Math.round(Math.max(w, h) / 26))
  const gw = Math.max(4, Math.ceil(w / cellSize))
  const gh = Math.max(4, Math.ceil(h / cellSize))
  let bgR = new Float32Array(gw * gh)
  let bgG = new Float32Array(gw * gh)
  let bgB = new Float32Array(gw * gh)

  const samples = []
  for (let gy = 0; gy < gh; gy++) {
    const y0 = Math.floor((gy * h) / gh)
    const y1 = Math.min(h, Math.floor(((gy + 1) * h) / gh))
    const stepY = Math.max(1, Math.floor((y1 - y0) / 8))
    for (let gx = 0; gx < gw; gx++) {
      const x0 = Math.floor((gx * w) / gw)
      const x1 = Math.min(w, Math.floor(((gx + 1) * w) / gw))
      const stepX = Math.max(1, Math.floor((x1 - x0) / 8))
      samples.length = 0

      for (let y = y0; y < y1; y += stepY) {
        for (let x = x0; x < x1; x += stepX) {
          const i = (y * w + x) * 4
          if (d[i + 3] < 20) continue
          const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]
          samples.push({ lum, r: d[i], g: d[i + 1], b: d[i + 2] })
        }
      }

      const idx = gy * gw + gx
      if (!samples.length) {
        bgR[idx] = bgG[idx] = bgB[idx] = 255
      } else {
        samples.sort((a, b) => a.lum - b.lum)
        const pick = samples[Math.min(samples.length - 1, Math.floor(samples.length * 0.8))]
        bgR[idx] = pick.r
        bgG[idx] = pick.g
        bgB[idx] = pick.b
      }
    }
  }

  // Haluskan peta latar lokal (2 pass box-blur 3x3) agar gradien bayangan mulus tanpa batas kotak
  for (let pass = 0; pass < 2; pass++) {
    const nR = new Float32Array(gw * gh)
    const nG = new Float32Array(gw * gh)
    const nB = new Float32Array(gw * gh)
    for (let gy = 0; gy < gh; gy++) {
      for (let gx = 0; gx < gw; gx++) {
        let sr = 0, sg = 0, sb = 0, cnt = 0
        for (let dy = -1; dy <= 1; dy++) {
          const ny = gy + dy
          if (ny < 0 || ny >= gh) continue
          for (let dx = -1; dx <= 1; dx++) {
            const nx = gx + dx
            if (nx < 0 || nx >= gw) continue
            const k = ny * gw + nx
            sr += bgR[k]; sg += bgG[k]; sb += bgB[k]; cnt++
          }
        }
        const k = gy * gw + gx
        nR[k] = sr / cnt; nG[k] = sg / cnt; nB[k] = sb / cnt
      }
    }
    bgR = nR; bgG = nG; bgB = nB
  }

  // Helper interpolasi bilinear peta latar pada posisi piksel (x, y)
  const sampleBg = (x, y) => {
    const fx = (x / Math.max(1, w - 1)) * (gw - 1)
    const fy = (y / Math.max(1, h - 1)) * (gh - 1)
    const x0 = Math.floor(fx), y0 = Math.floor(fy)
    const x1 = Math.min(gw - 1, x0 + 1), y1 = Math.min(gh - 1, y0 + 1)
    const tx = fx - x0, ty = fy - y0
    const i00 = y0 * gw + x0, i10 = y0 * gw + x1, i01 = y1 * gw + x0, i11 = y1 * gw + x1
    const w00 = (1 - tx) * (1 - ty), w10 = tx * (1 - ty), w01 = (1 - tx) * ty, w11 = tx * ty
    return [
      bgR[i00] * w00 + bgR[i10] * w10 + bgR[i01] * w01 + bgR[i11] * w11,
      bgG[i00] * w00 + bgG[i10] * w10 + bgG[i01] * w01 + bgG[i11] * w11,
      bgB[i00] * w00 + bgB[i10] * w10 + bgB[i01] * w01 + bgB[i11] * w11,
    ]
  }

  // 2. Hitung skor tinta (relatif terhadap latar lokal) untuk tiap piksel & kalibrasi noise kertas tepi
  const inkMap = new Float32Array(w * h)
  const borderInks = []
  const padX = Math.max(4, Math.floor(w * 0.05))
  const padY = Math.max(4, Math.floor(h * 0.05))

  for (let y = 0; y < h; y++) {
    const onBorderY = y < padY || y >= h - padY
    for (let x = 0; x < w; x++) {
      const p = y * w + x
      const i = p * 4
      if (d[i + 3] === 0) continue

      const [lr, lg, lb] = sampleBg(x, y)
      const bgLum = Math.max(32, 0.299 * lr + 0.587 * lg + 0.114 * lb)
      const r = d[i], g = d[i + 1], b = d[i + 2]
      const pxLum = 0.299 * r + 0.587 * g + 0.114 * b

      const relDark = Math.max(0, bgLum - pxLum) / bgLum
      const colorDist = Math.hypot(r - lr, g - lg, b - lb) / 255
      const ink = Math.max(relDark, colorDist * 0.9)
      inkMap[p] = ink

      if ((onBorderY || x < padX || x >= w - padX) && (p & 3) === 0 && ink < 0.35) {
        borderInks.push(ink)
      }
    }
  }

  // Persentil ke-92 noise kertas di tepi gambar menjadi lantai dasar pembersihan otomatis
  let noiseFloor = 0.05
  if (borderInks.length >= 16) {
    borderInks.sort((a, b) => a - b)
    noiseFloor = Math.max(0.04, Math.min(0.22, borderInks[Math.floor(borderInks.length * 0.92)]))
  }

  const sens = Math.max(0, Math.min(100, Number(sensitivity) ?? 50))
  const shift = ((sens - 50) / 50) * 0.20
  const lo = Math.max(0.03, Math.min(0.58, noiseFloor + 0.055 + shift))
  const hi = Math.min(0.90, lo + 0.14)
  const span = Math.max(0.02, hi - lo)

  // 3. Terapkan alpha halus + pulihkan warna tinta asli tanpa halo abu-abu
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = y * w + x
      const i = p * 4
      const a = d[i + 3]
      if (a === 0) continue

      const ink = inkMap[p]
      if (ink <= lo) {
        d[i + 3] = 0
        continue
      }

      const t = ink >= hi ? 1 : (ink - lo) / span
      const newA = Math.max(0, Math.min(255, Math.round(a * t)))
      d[i + 3] = newA

      if (inkMode === 'black') {
        d[i] = 17; d[i + 1] = 24; d[i + 2] = 39
      } else if (inkMode === 'blue') {
        d[i] = 29; d[i + 1] = 78; d[i + 2] = 216
      } else if (t < 1) {
        // Hilangkan campuran warna latar kertas lokal (un-premultiply) di tepi anti-alias
        const [lr, lg, lb] = sampleBg(x, y)
        const denom = Math.max(0.22, t)
        d[i] = Math.max(0, Math.min(255, Math.round((d[i] - lr * (1 - t)) / denom)))
        d[i + 1] = Math.max(0, Math.min(255, Math.round((d[i + 1] - lg * (1 - t)) / denom)))
        d[i + 2] = Math.max(0, Math.min(255, Math.round((d[i + 2] - lb * (1 - t)) / denom)))
      }
    }
  }

  // 4. Bersihkan bintik noise tunggal 1px (debu kamera/artefak JPEG) tanpa menghapus titik tanda tangan asli
  const alphaCopy = new Uint8Array(w * h)
  for (let p = 0; p < w * h; p++) alphaCopy[p] = d[p * 4 + 3]
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const p = y * w + x
      if (alphaCopy[p] === 0) continue
      let nb = 0
      if (alphaCopy[p - w - 1] > 20) nb++
      if (alphaCopy[p - w] > 20) nb++
      if (alphaCopy[p - w + 1] > 20) nb++
      if (alphaCopy[p - 1] > 20) nb++
      if (alphaCopy[p + 1] > 20) nb++
      if (alphaCopy[p + w - 1] > 20) nb++
      if (alphaCopy[p + w] > 20) nb++
      if (alphaCopy[p + w + 1] > 20) nb++
      if (nb <= 1) d[p * 4 + 3] = 0
    }
  }

  ctx.putImageData(imgData, 0, 0)
}

/** Deteksi apakah gambar unggahan memiliki latar belakang tidak transparan (kertas putih, abu-abu, atau foto kamera). */
function detectOpaqueBg(ctx, w, h) {
  const d = ctx.getImageData(0, 0, w, h).data
  const stepX = Math.max(1, Math.floor(w / 50))
  const stepY = Math.max(1, Math.floor(h / 50))
  let borderTotal = 0, transparentPx = 0

  const check = (x, y) => {
    borderTotal++
    if (d[(y * w + x) * 4 + 3] < 240) transparentPx++
  }
  for (let x = 0; x < w; x += stepX) { check(x, 0); check(x, h - 1) }
  for (let y = 0; y < h; y += stepY) { check(0, y); check(w - 1, y) }

  // Jika kurang dari 15% piksel tepi yang transparan -> gambar belum transparan (punya background)
  return borderTotal > 0 && transparentPx / borderTotal < 0.15
}

export const UPLOAD_INK_MODES = [
  { id: 'original', label: 'Asli' },
  { id: 'black', label: 'Hitam Pekat' },
  { id: 'blue', label: 'Biru Tinta' },
]

/** Muat gambar tanda tangan unggahan pengguna (PNG/JPG/WebP) dengan hapus background adaptif & rotasi. */
export async function prepareUploadedSignature(
  file,
  { removeBg = null, sensitivity = 50, inkMode = 'original', angle = 0 } = {},
) {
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

    const hasOpaqueBg = detectOpaqueBg(ctx, w, h)
    const shouldStrip = removeBg === null ? hasOpaqueBg : removeBg
    if (shouldStrip) removeBackgroundInPlace(ctx, w, h, { sensitivity, inkMode })

    const normAngle = normalizeAngle(angle)
    const workCanvas = normAngle !== 0 ? rotateCanvas(c, normAngle) : c
    if (workCanvas !== c) c.width = c.height = 0

    const cropped = await cropCanvasToPng(workCanvas, 8)
    workCanvas.width = workCanvas.height = 0
    if (!cropped) {
      throw new FriendlyError('Gambar tampak kosong setelah penghapusan background. Coba turunkan slider Kepekaan atau matikan Hapus Background.')
    }

    return {
      ...cropped,
      hasOpaqueBg,
      removedBg: shouldStrip,
      sensitivity,
      inkMode,
      angle: normAngle,
    }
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
 * Terapkan seluruh tanda tangan (termasuk rotasi sudut bebas) ke file PDF asli tanpa merusak teks/vektor.
 * @param {File} file
 * @param {Array<{ pageNo: number, x: number, y: number, w: number, h: number, rotation?: number, opacity?: number, sigId: string, bytes: Uint8Array }>} placements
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

    // Embed setiap variasi (aset + sudut rotasi) sekali saja agar ukuran PDF tetap ringan
    const embeddedByKey = new Map()
    const signedPageSet = new Set()

    for (let i = 0; i < placements.length; i++) {
      const p = placements[i]
      onProgress({ done: i + 1, total: placements.length + 1, label: `Membubuhkan tanda tangan ${i + 1} dari ${placements.length}…` })
      await new Promise((r) => setTimeout(r, 0))

      const pageIdx = p.pageNo - 1
      if (pageIdx < 0 || pageIdx >= totalPages) continue

      const sigAngle = normalizeAngle(p.rotation || 0)
      const cacheKey = `${p.sigId}@${sigAngle}`
      let pdfImg = embeddedByKey.get(cacheKey)
      if (!pdfImg) {
        const finalPng = sigAngle !== 0 ? await rotatePngBytes(p.bytes, sigAngle) : p.bytes
        pdfImg = await out.embedPng(finalPng)
        embeddedByKey.set(cacheKey, pdfImg)
      }

      const page = out.getPage(pageIdx)
      const rot = ((page.getRotation().angle % 360) + 360) % 360
      const crop = page.getCropBox()

      // Jika TTD diputar, hitung kotak pembatas hasil rotasi berpusat pada titik tengah (cx, cy) yang sama
      let nx = p.x, ny = p.y, nw = p.w, nh = p.h
      if (sigAngle !== 0) {
        const visPageW = rot === 90 || rot === 270 ? crop.height : crop.width
        const visPageH = rot === 90 || rot === 270 ? crop.width : crop.height
        const visW = p.w * visPageW
        const visH = p.h * visPageH
        const rad = (sigAngle * Math.PI) / 180
        const cos = Math.abs(Math.cos(rad))
        const sin = Math.abs(Math.sin(rad))
        const rotVisW = visW * cos + visH * sin
        const rotVisH = visW * sin + visH * cos
        const cxNorm = p.x + p.w / 2
        const cyNorm = p.y + p.h / 2
        nw = rotVisW / visPageW
        nh = rotVisH / visPageH
        nx = cxNorm - nw / 2
        ny = cyNorm - nh / 2
      }

      const box = mapNormalizedBoxToPdf(crop, rot, nx, ny, nw, nh)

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
