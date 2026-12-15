// Mesin kompresi gambar 100% di browser.
export const ACCEPT_EXT = ['jpg', 'jpeg', 'png', 'webp', 'bmp', 'gif', 'avif', 'heic', 'heif']

const MIN_Q = 0.35 // kualitas minimum "nyaman" sebelum dimensi diperkecil
const ABS_MIN_Q = 0.1
const MAX_Q = 0.95
const MAX_ITER = 7
const WIDTH_STEPS = [1920, 1440, 1080, 800, 640, 480, 360]

export const getExt = (name = '') => (name.split('.').pop() || '').toLowerCase()

export function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

export function isSupported(file) {
  return ACCEPT_EXT.includes(getExt(file.name)) || /^image\/(jpeg|png|webp|bmp|gif|avif|heic|heif)$/.test(file.type)
}

const isHeic = (file) => ['heic', 'heif'].includes(getExt(file.name)) || /heic|heif/.test(file.type)

async function decode(blob) {
  if (typeof createImageBitmap === 'function') {
    try {
      return await createImageBitmap(blob)
    } catch { /* fallback ke <img> */ }
  }
  const url = URL.createObjectURL(blob)
  try {
    return await new Promise((res, rej) => {
      const img = new Image()
      img.onload = () => res(img)
      img.onerror = () => rej(new Error('decode'))
      img.src = url
    })
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
}

function hasTransparency(src, w, h) {
  const s = Math.min(1, 512 / Math.max(w, h))
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.round(w * s))
  c.height = Math.max(1, Math.round(h * s))
  const ctx = c.getContext('2d', { willReadFrequently: true })
  ctx.drawImage(src, 0, 0, c.width, c.height)
  const d = ctx.getImageData(0, 0, c.width, c.height).data
  for (let i = 3; i < d.length; i += 4) if (d[i] < 250) return true
  return false
}

function toBlob(canvas, type, q) {
  return new Promise((res) => canvas.toBlob(res, type, q))
}

function render(src, w, h, opaque) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d')
  if (opaque) {
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, w, h)
  }
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(src, 0, 0, w, h)
  return c
}

/** Pilih format output. */
async function pickFormat(choice, alpha) {
  const mime = { jpg: 'image/jpeg', webp: 'image/webp', png: 'image/png' }
  if (choice !== 'auto') return mime[choice]
  if (alpha) return 'image/png' // pertahankan transparansi
  // gambar tanpa alpha -> JPEG (paling kompatibel; WebP dicoba jika didukung & lebih kecil tidak perlu)
  return 'image/jpeg'
}

/** Binary search kualitas: ukuran terbesar yang masih <= target. */
async function searchQuality(canvas, type, target, lo, hi) {
  let best = null
  for (let i = 0; i < MAX_ITER; i++) {
    const q = (lo + hi) / 2
    const blob = await toBlob(canvas, type, q)
    if (!blob) break
    if (blob.size <= target) {
      if (!best || blob.size > best.blob.size) best = { blob, q }
      lo = q
    } else hi = q
  }
  return best
}

/**
 * Kompres satu file.
 * opts: { targetKB, format: 'auto'|'jpg'|'webp'|'png', maxW, maxH, lockRatio }
 * return: { blob, width, height, origWidth, origHeight, type, quality, transparent, converted }
 */
export async function compressImage(file, opts, onStage = () => {}) {
  const { targetKB, format = 'auto', maxW, maxH, lockRatio = true } = opts
  const target = targetKB * 1024

  let input = file
  if (isHeic(file)) {
    onStage('Mengonversi HEIC…')
    const { default: heic2any } = await import('heic2any')
    const out = await heic2any({ blob: file, toType: 'image/jpeg', quality: 0.95 })
    input = Array.isArray(out) ? out[0] : out
  }

  onStage('Membaca gambar…')
  let bmp
  try {
    bmp = await decode(input)
  } catch {
    throw new Error('File rusak atau format tidak dapat dibaca.')
  }
  const ow = bmp.width || bmp.naturalWidth
  const oh = bmp.height || bmp.naturalHeight
  if (!ow || !oh) throw new Error('Gambar tidak valid (dimensi kosong).')

  const alpha = hasTransparency(bmp, ow, oh)
  const type = await pickFormat(format, alpha)
  const lossy = type !== 'image/png'
  const opaque = type === 'image/jpeg' || !alpha

  // dimensi awal sesuai batas pengguna
  let bw = ow, bh = oh
  if (maxW || maxH) {
    if (lockRatio) {
      const r = Math.min(maxW ? maxW / ow : Infinity, maxH ? maxH / oh : Infinity, 1)
      bw = Math.round(ow * r); bh = Math.round(oh * r)
    } else {
      bw = Math.min(maxW || ow, ow); bh = Math.min(maxH || oh, oh)
    }
  }
  bw = Math.max(1, bw); bh = Math.max(1, bh)

  // tangga dimensi: ukuran awal, lalu langkah lebar yang lebih kecil
  // tanpa batas dari pengguna: mulai dari maks 1920px agar hasil tetap tajam & ringan
  if (!maxW && !maxH && bw > WIDTH_STEPS[0]) {
    bh = Math.max(1, Math.round((bh * WIDTH_STEPS[0]) / bw)); bw = WIDTH_STEPS[0]
  }
  const sizes = [[bw, bh]]
  for (const sw of WIDTH_STEPS) {
    if (sw < sizes[sizes.length - 1][0]) sizes.push([sw, Math.max(1, Math.round((bh * sw) / bw))])
  }

  let result = null
  let lastCanvas = null
  for (let i = 0; i < sizes.length; i++) {
    const [w, h] = sizes[i]
    onStage(`Mengompres (${w}×${h})…`)
    await new Promise((r) => setTimeout(r, 0)) // beri napas UI
    const canvas = render(bmp, w, h, opaque)
    lastCanvas = canvas
    if (lossy) {
      // uji cepat di kualitas minimum
      const probe = await toBlob(canvas, type, MIN_Q)
      if (!probe) throw new Error('Browser tidak mendukung format keluaran ini.')
      if (probe.size > target) continue
      const best = await searchQuality(canvas, type, target, MIN_Q, MAX_Q)
      const pick = best || { blob: probe, q: MIN_Q }
      result = { blob: pick.blob, q: pick.q, w, h }
      break
    } else {
      const blob = await toBlob(canvas, type)
      if (blob && blob.size <= target) {
        result = { blob, q: 1, w, h }
        break
      }
    }
  }

  let finalType = type
  if (!result) {
    // Upaya terakhir: dimensi terkecil dengan kualitas serendah mungkin
    const [w, h] = sizes[sizes.length - 1]
    let t = type
    if (!lossy) t = format === 'png' ? 'image/png' : 'image/webp' // PNG otomatis: transparan -> WebP
    onStage('Upaya terakhir…')
    if (t === 'image/png') {
      const blob = await toBlob(lastCanvas, t)
      result = { blob, q: 1, w, h }
    } else {
      const best = await searchQuality(lastCanvas, t, target, ABS_MIN_Q, MAX_Q)
      const blob = best ? best.blob : await toBlob(lastCanvas, t, ABS_MIN_Q)
      result = { blob, q: best ? best.q : ABS_MIN_Q, w, h }
      finalType = t
    }
  }

  if (bmp.close) bmp.close()

  // Jangan lebih besar dari file asli
  const sameFmt = file.type === finalType
  if (result.blob.size >= file.size && sameFmt && result.w === ow && result.h === oh && file.size <= target) {
    result.blob = file
  }

  return {
    blob: result.blob,
    width: result.w,
    height: result.h,
    origWidth: ow,
    origHeight: oh,
    type: finalType,
    quality: result.q,
    transparent: alpha,
    reachedTarget: result.blob.size <= target,
  }
}

export function extFromType(type) {
  return { 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/png': 'png' }[type] || 'jpg'
}

export function outputName(name, type) {
  const base = name.replace(/\.[^.]+$/, '')
  return `${base}-kecil.${extFromType(type)}`
}
