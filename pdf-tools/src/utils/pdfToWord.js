// Konversi PDF ke Word (.docx) + Ekstraksi Gambar/Tanda Tangan 100% di browser:
// pdfjs-dist (ekstraksi teks, operator gambar & render) + docx (penyusunan OOXML).
import * as pdfjs from 'pdfjs-dist'
import {
  AlignmentType,
  BorderStyle,
  Document,
  HeadingLevel,
  ImageRun,
  Packer,
  PageOrientation,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx'
import { openPdf, FriendlyError } from './pdfTools'

// Karakter kontrol ilegal di XML 1.0 yang bisa membuat Microsoft Word menampilkan peringatan korup
const ILLEGAL_XML = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\uFFFE\uFFFF]/g
const BULLET_RE = /^([•●◦▪▫‣⁃\-–—*]|\(?\d+[.)]|\(?[a-zA-Z][.)])\s+/

export const docxOutputName = (name) => {
  const base = (name || 'dokumen').replace(/\.pdf$/i, '').replace(/[\\/:*?"<>|]+/g, '').trim() || 'dokumen'
  return `${base}.docx`
}

export const imageExtractName = (pdfName, pageNo, idx, transparent = false) => {
  const base = (pdfName || 'dokumen').replace(/\.pdf$/i, '').replace(/[\\/:*?"<>|]+/g, '').trim() || 'dokumen'
  return `${base}_hal${pageNo}_gambar${idx}${transparent ? '_transparan' : ''}.png`
}

function cleanText(s) {
  return String(s || '')
    .replace(ILLEGAL_XML, '')
    .replace(/\u00A0/g, ' ')
    .replace(/\u00AD/g, '') // soft hyphen
}

function pickFont(fontFamily = '', fontName = '') {
  const f = `${fontFamily} ${fontName}`.toLowerCase()
  if (/courier|mono|consolas|code/.test(f)) return 'Courier New'
  if (/times|georgia|garamond|cambria|serif/.test(f) && !/sans/.test(f)) return 'Times New Roman'
  return 'Calibri'
}

function detectStyle(fontName = '', fontFamily = '') {
  const f = `${fontName} ${fontFamily}`
  return {
    bold: /bold|black|heavy|semibold|demi|extrab|ultrab/i.test(f),
    italic: /italic|oblique|slant/i.test(f),
    font: pickFont(fontFamily, fontName),
  }
}

async function renderPagePng(page, scale) {
  const vp = page.getViewport({ scale })
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.floor(vp.width))
  c.height = Math.max(1, Math.floor(vp.height))
  await page.render({ canvasContext: c.getContext('2d'), viewport: vp, background: '#ffffff' }).promise
  const blob = await new Promise((resolve) => c.toBlob(resolve, 'image/png'))
  const w = c.width
  const h = c.height
  c.width = 0
  c.height = 0
  if (!blob) throw new FriendlyError('Gagal merender halaman PDF menjadi gambar.')
  return { bytes: new Uint8Array(await blob.arrayBuffer()), width: w, height: h }
}

/* ===== Ekstraksi Gambar Tertanam (Tanda Tangan PNG/JPG, Logo, Foto) ===== */

function mulMatrix(m1, m2) {
  return [
    m1[0] * m2[0] + m1[2] * m2[1],
    m1[1] * m2[0] + m1[3] * m2[1],
    m1[0] * m2[2] + m1[2] * m2[3],
    m1[1] * m2[2] + m1[3] * m2[3],
    m1[0] * m2[4] + m1[2] * m2[5] + m1[4],
    m1[1] * m2[4] + m1[3] * m2[5] + m1[5],
  ]
}

function ctmBounds(ctm) {
  const pts = [
    [ctm[4], ctm[5]],
    [ctm[0] + ctm[4], ctm[1] + ctm[5]],
    [ctm[2] + ctm[4], ctm[3] + ctm[5]],
    [ctm[0] + ctm[2] + ctm[4], ctm[1] + ctm[3] + ctm[5]],
  ]
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (const [x, y] of pts) {
    if (x < x0) x0 = x
    if (x > x1) x1 = x
    if (y < y0) y0 = y
    if (y > y1) y1 = y
  }
  return { x0, y0, x1, y1, widthPt: x1 - x0, heightPt: y1 - y0 }
}

function resolvePdfObj(page, objId, timeoutMs = 2500) {
  const primary = String(objId).startsWith('g_') ? page.commonObjs : page.objs
  const secondary = primary === page.objs ? page.commonObjs : page.objs

  const tryStore = (store) =>
    new Promise((resolve) => {
      if (!store) return resolve(null)
      let done = false
      const timer = setTimeout(() => {
        if (!done) {
          done = true
          resolve(null)
        }
      }, timeoutMs)
      try {
        store.get(objId, (data) => {
          if (!done) {
            done = true
            clearTimeout(timer)
            resolve(data || null)
          }
        })
      } catch {
        if (!done) {
          done = true
          clearTimeout(timer)
          resolve(null)
        }
      }
    })

  return tryStore(primary).then((res) => (res ? res : secondary.has?.(objId) ? tryStore(secondary) : null))
}

/** Konversi objek gambar pdfjs (ImageBitmap / RGBA / RGB / 1BPP / Stencil Mask) ke PNG bytes + metadata. */
async function decodePdfImageToPng(imgObj, { isMask = false, flipX = false, flipY = false } = {}) {
  if (!imgObj) return null
  const w = imgObj.width || imgObj.bitmap?.width || 0
  const h = imgObj.height || imgObj.bitmap?.height || 0
  if (w < 8 || h < 8 || w * h > 25_000_000) return null

  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d', { willReadFrequently: true })
  if (!ctx) return null

  if (flipX || flipY) {
    ctx.save()
    ctx.translate(flipX ? w : 0, flipY ? h : 0)
    ctx.scale(flipX ? -1 : 1, flipY ? -1 : 1)
  }

  if (imgObj.bitmap) {
    ctx.drawImage(imgObj.bitmap, 0, 0, w, h)
  } else if (imgObj.data) {
    const src = imgObj.data
    const kind = imgObj.kind
    const rgba = new Uint8ClampedArray(w * h * 4)

    if (kind === 3 || (!kind && src.length === w * h * 4)) {
      rgba.set(src.subarray(0, rgba.length))
    } else if (kind === 2 || (!kind && src.length === w * h * 3)) {
      for (let i = 0, j = 0; i < w * h * 3; i += 3, j += 4) {
        rgba[j] = src[i]
        rgba[j + 1] = src[i + 1]
        rgba[j + 2] = src[i + 2]
        rgba[j + 3] = 255
      }
    } else if (kind === 1 || isMask) {
      // 1 bit per piksel (baris dibulatkan ke kelipatan 8 bit)
      const rowBytes = Math.ceil(w / 8)
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const byte = src[y * rowBytes + (x >> 3)] || 0
          const bit = (byte >> (7 - (x & 7))) & 1
          const j = (y * w + x) * 4
          if (isMask) {
            // Stencil mask PDF: 0 = tinta (hitam), 1 = transparan
            const ink = bit === 0
            rgba[j] = 18
            rgba[j + 1] = 18
            rgba[j + 2] = 24
            rgba[j + 3] = ink ? 255 : 0
          } else {
            const v = bit ? 255 : 0
            rgba[j] = v
            rgba[j + 1] = v
            rgba[j + 2] = v
            rgba[j + 3] = 255
          }
        }
      }
    } else {
      c.width = c.height = 0
      return null
    }

    if (flipX || flipY) {
      // putImageData mengabaikan transformasi ctx, jadi gambar lewat canvas sementara
      const tmp = document.createElement('canvas')
      tmp.width = w
      tmp.height = h
      tmp.getContext('2d').putImageData(new ImageData(rgba, w, h), 0, 0)
      ctx.drawImage(tmp, 0, 0)
      tmp.width = tmp.height = 0
    } else {
      ctx.putImageData(new ImageData(rgba, w, h), 0, 0)
    }
  } else {
    c.width = c.height = 0
    return null
  }

  if (flipX || flipY) ctx.restore()

  // Analisis piksel: abaikan gambar kosong/kotak satu warna polos, deteksi transparansi & latar putih
  const pixels = ctx.getImageData(0, 0, w, h).data
  const totalPx = w * h
  const step = Math.max(1, Math.floor(totalPx / 20000))
  let sampled = 0
  let transparentPx = 0
  let opaquePx = 0
  let nearWhiteOpaque = 0
  let minLum = 255
  let maxLum = 0

  for (let p = 0; p < totalPx; p += step) {
    const i = p * 4
    const a = pixels[i + 3]
    sampled++
    if (a < 245) transparentPx++
    if (a >= 16) {
      opaquePx++
      const lum = 0.299 * pixels[i] + 0.587 * pixels[i + 1] + 0.114 * pixels[i + 2]
      if (lum < minLum) minLum = lum
      if (lum > maxLum) maxLum = lum
      if (lum >= 238) nearWhiteOpaque++
    }
  }

  // Skip jika seluruh gambar transparan penuh atau putih polos tanpa isi
  if (opaquePx === 0) {
    c.width = c.height = 0
    return null
  }
  if (maxLum - minLum < 4 && minLum > 246 && transparentPx / sampled < 0.01) {
    c.width = c.height = 0
    return null
  }

  const hasTransparency = transparentPx / sampled >= 0.02

  // Cek tepi gambar apakah dominan putih (kandidat kuat tanda tangan/logo dari JPG)
  let borderWhite = 0
  let borderTotal = 0
  if (!hasTransparency) {
    const bStepX = Math.max(1, Math.floor(w / 60))
    const bStepY = Math.max(1, Math.floor(h / 60))
    const checkPx = (x, y) => {
      const i = (y * w + x) * 4
      const lum = 0.299 * pixels[i] + 0.587 * pixels[i + 1] + 0.114 * pixels[i + 2]
      const chroma = Math.max(pixels[i], pixels[i + 1], pixels[i + 2]) - Math.min(pixels[i], pixels[i + 1], pixels[i + 2])
      borderTotal++
      if (lum >= 235 && chroma <= 22) borderWhite++
    }
    for (let x = 0; x < w; x += bStepX) { checkPx(x, 0); checkPx(x, h - 1) }
    for (let y = 0; y < h; y += bStepY) { checkPx(0, y); checkPx(w - 1, y) }
  }
  const hasWhiteBg = !hasTransparency && borderTotal > 0 && borderWhite / borderTotal >= 0.65 && nearWhiteOpaque / opaquePx >= 0.35

  const blob = await new Promise((resolve) => c.toBlob(resolve, 'image/png'))
  c.width = c.height = 0
  if (!blob) return null

  return {
    blob,
    bytes: new Uint8Array(await blob.arrayBuffer()),
    pixelWidth: w,
    pixelHeight: h,
    hasTransparency,
    hasWhiteBg,
  }
}

/**
 * Ekstrak semua gambar tertanam (tanda tangan PNG/JPG, logo, stempel, foto) pada satu halaman PDF
 * beserta koordinat dan ukurannya di halaman.
 */
async function extractPageImages(page, base, pageNo) {
  const OPS = pdfjs.OPS
  const opList = await page.getOperatorList()
  let ctm = [1, 0, 0, 1, 0, 0]
  const stack = []
  const candidates = []

  for (let i = 0; i < opList.fnArray.length; i++) {
    const fn = opList.fnArray[i]
    const args = opList.argsArray[i]

    if (fn === OPS.save) {
      stack.push(ctm.slice())
    } else if (fn === OPS.restore) {
      ctm = stack.pop() || [1, 0, 0, 1, 0, 0]
    } else if (fn === OPS.transform && Array.isArray(args) && args.length === 6) {
      ctm = mulMatrix(ctm, args)
    } else if (fn === OPS.paintFormXObjectBegin) {
      stack.push(ctm.slice())
      if (Array.isArray(args?.[0]) && args[0].length === 6) {
        ctm = mulMatrix(ctm, args[0])
      }
    } else if (fn === OPS.paintFormXObjectEnd) {
      ctm = stack.pop() || [1, 0, 0, 1, 0, 0]
    } else if (
      fn === OPS.paintImageXObject ||
      fn === OPS.paintImageXObjectRepeat ||
      fn === OPS.paintInlineImageXObject ||
      fn === OPS.paintImageMaskXObject
    ) {
      const box = ctmBounds(ctm)
      if (box.widthPt < 10 || box.heightPt < 10) continue
      const axisAligned = Math.abs(ctm[1]) < 0.05 && Math.abs(ctm[2]) < 0.05
      const flipX = axisAligned && ctm[0] < 0
      const flipY = axisAligned && ctm[3] < 0

      // Deduplikasi jika gambar persis sama muncul dua kali di posisi yang sama
      const dup = candidates.some(
        (c) =>
          Math.abs(c.box.x0 - box.x0) < 2 &&
          Math.abs(c.box.y0 - box.y0) < 2 &&
          Math.abs(c.box.widthPt - box.widthPt) < 2 &&
          Math.abs(c.box.heightPt - box.heightPt) < 2,
      )
      if (dup) continue

      candidates.push({
        fn,
        arg0: args?.[0],
        box,
        flipX,
        flipY,
        isMask: fn === OPS.paintImageMaskXObject,
        isInline: fn === OPS.paintInlineImageXObject || fn === OPS.paintImageMaskXObject,
      })
    }
  }

  const images = []
  const pageArea = Math.max(1, base.width * base.height)

  for (const cand of candidates) {
    let imgObj = null
    if (cand.isInline) {
      imgObj = cand.arg0
    } else if (cand.arg0) {
      imgObj = await resolvePdfObj(page, cand.arg0)
    }
    if (!imgObj) continue

    const decoded = await decodePdfImageToPng(imgObj, {
      isMask: cand.isMask,
      flipX: cand.flipX,
      flipY: cand.flipY,
    })
    if (!decoded) continue

    const areaRatio = (cand.box.widthPt * cand.box.heightPt) / pageArea
    const isFullBackdrop =
      areaRatio >= 0.78 && cand.box.widthPt >= base.width * 0.85 && cand.box.heightPt >= base.height * 0.8

    images.push({
      pageNo,
      ...cand.box,
      yTop: cand.box.y1,
      yBottom: cand.box.y0,
      isFullBackdrop,
      ...decoded,
    })
  }

  return images
}

/**
 * Hapus latar belakang putih dari gambar PNG/JPG (sangat cocok untuk tanda tangan atau stempel
 * yang sebelumnya berupa JPG berlatar putih di Word lalu diekspor ke PDF).
 * Menggunakan peralihan alpha halus + un-premultiply matte putih agar tepi goresan tetap tajam.
 */
export async function removeWhiteBackground(pngBlob) {
  const url = URL.createObjectURL(pngBlob)
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = () => reject(new Error('Gagal memuat gambar untuk diproses.'))
      el.src = url
    })
    const w = img.naturalWidth || img.width
    const h = img.naturalHeight || img.height
    const c = document.createElement('canvas')
    c.width = w
    c.height = h
    const ctx = c.getContext('2d', { willReadFrequently: true })
    ctx.drawImage(img, 0, 0)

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
    const blob = await new Promise((resolve) => c.toBlob(resolve, 'image/png'))
    c.width = c.height = 0
    if (!blob) throw new Error('Gagal menyimpan PNG transparan.')
    return blob
  } finally {
    URL.revokeObjectURL(url)
  }
}

/* ===== Ekstraksi Teks & Tata Letak ===== */

/** Ekstrak item teks berposisi per halaman menjadi baris-baris dan segmen kolom. */
function extractLines(content) {
  const styles = content.styles || {}
  const raw = []

  for (const it of content.items || []) {
    if (!('str' in it)) continue
    const str = cleanText(it.str)
    if (!str.trim()) continue
    const tr = it.transform || [11, 0, 0, 11, 0, 0]
    const fontSize = Math.hypot(tr[0], tr[1]) || Math.abs(tr[3]) || it.height || 11
    // Lewati teks vertikal ekstrem (biasanya watermark tepi) agar tidak mengacaukan baris utama
    if (Math.abs(tr[1]) > Math.abs(tr[0]) * 2 && str.trim().length <= 40) continue
    const x = tr[4]
    const y = tr[5]
    const width = Math.max(0, it.width || 0)
    const st = detectStyle(it.fontName, styles[it.fontName]?.fontFamily)
    raw.push({ str, x, y, width, fontSize: Math.max(6, Math.min(72, fontSize)), ...st })
  }

  if (!raw.length) return []

  // Urutkan atas ke bawah (y PDF dari bawah ke atas), lalu kiri ke kanan
  raw.sort((a, b) => b.y - a.y || a.x - b.x)

  const lines = []
  for (const it of raw) {
    let target = null
    for (let i = lines.length - 1; i >= Math.max(0, lines.length - 6); i--) {
      const l = lines[i]
      const tol = Math.max(2.5, Math.min(it.fontSize, l.fontSize) * 0.45)
      if (Math.abs(l.y - it.y) <= tol) {
        target = l
        break
      }
    }
    if (!target) {
      lines.push({ y: it.y, fontSize: it.fontSize, items: [it] })
    } else {
      target.items.push(it)
      target.y = (target.y * (target.items.length - 1) + it.y) / target.items.length
    }
  }

  // Rapikan tiap baris: urutkan x, bangun segmen kolom, hitung metrik
  lines.sort((a, b) => b.y - a.y)
  const out = []

  for (const l of lines) {
    l.items.sort((a, b) => a.x - b.x)
    const segments = []
    let curSeg = null

    for (const it of l.items) {
      if (!curSeg) {
        curSeg = { minX: it.x, maxX: it.x + it.width, runs: [it] }
        segments.push(curSeg)
        continue
      }
      const prev = curSeg.runs[curSeg.runs.length - 1]
      const prevEnd = prev.x + prev.width
      const gap = it.x - prevEnd
      const refSize = Math.max(prev.fontSize, it.fontSize)

      if (gap > Math.max(18, refSize * 1.85)) {
        curSeg = { minX: it.x, maxX: it.x + it.width, runs: [it] }
        segments.push(curSeg)
      } else {
        if (gap > refSize * 0.2 && !/\s$/.test(prev.str) && !/^\s/.test(it.str)) {
          curSeg.runs.push({ ...prev, str: ' ', width: gap })
        }
        curSeg.runs.push(it)
        curSeg.maxX = Math.max(curSeg.maxX, it.x + it.width)
      }
    }

    const cleanedSegments = segments
      .map((seg) => {
        const text = seg.runs.map((r) => r.str).join('').replace(/\s+/g, ' ').trim()
        return { ...seg, text }
      })
      .filter((seg) => seg.text.length > 0)

    if (!cleanedSegments.length) continue

    const fullText = cleanedSegments.map((s) => s.text).join('  ')
    let chars = 0
    let weightedSize = 0
    let boldChars = 0
    for (const seg of cleanedSegments) {
      for (const r of seg.runs) {
        const n = r.str.trim().length
        if (!n) continue
        chars += n
        weightedSize += r.fontSize * n
        if (r.bold) boldChars += n
      }
    }
    if (!chars) continue

    out.push({
      y: l.y,
      minX: cleanedSegments[0].minX,
      maxX: cleanedSegments[cleanedSegments.length - 1].maxX,
      fontSize: weightedSize / chars,
      boldRatio: boldChars / chars,
      chars,
      text: fullText,
      segments: cleanedSegments,
    })
  }

  return out
}

/** Hitung ukuran font isi (median berbobot jumlah huruf) & margin dominan dokumen. */
function computeDocMetrics(allPageLines) {
  const buckets = new Map()
  let totalChars = 0
  const lefts = []
  const rights = []

  for (const lines of allPageLines) {
    for (const l of lines) {
      const sz = Math.round(l.fontSize * 2) / 2
      buckets.set(sz, (buckets.get(sz) || 0) + l.chars)
      totalChars += l.chars
      if (l.chars >= 15) {
        lefts.push(l.minX)
        rights.push(l.maxX)
      }
    }
  }

  let bodySize = 11
  if (totalChars > 0) {
    const sorted = [...buckets.entries()].sort((a, b) => a[0] - b[0])
    let acc = 0
    for (const [sz, count] of sorted) {
      acc += count
      if (acc >= totalChars / 2) {
        bodySize = Math.max(8, Math.min(16, sz))
        break
      }
    }
  }

  lefts.sort((a, b) => a - b)
  rights.sort((a, b) => a - b)
  const leftMargin = lefts.length ? lefts[Math.floor(lefts.length * 0.15)] : 56
  const rightMargin = rights.length ? rights[Math.floor(rights.length * 0.85)] : 540

  return { bodySize, leftMargin, rightMargin, contentWidth: Math.max(180, rightMargin - leftMargin) }
}

/** Gabungkan runs berurutan dengan gaya sama menjadi TextRun[] yang rapi. */
function buildTextRuns(rawRuns, overrideSize) {
  const merged = []
  for (const r of rawRuns) {
    const text = cleanText(r.str)
    if (!text) continue
    const sizePt = overrideSize || Math.max(8, Math.min(36, Math.round(r.fontSize * 2) / 2))
    const key = `${r.bold ? 1 : 0}|${r.italic ? 1 : 0}|${sizePt}|${r.font}`
    const prev = merged[merged.length - 1]
    if (prev && prev.key === key) {
      prev.text += text
    } else {
      merged.push({ key, text, bold: !!r.bold, italic: !!r.italic, sizePt, font: r.font || 'Calibri' })
    }
  }
  return merged.map(
    (m) =>
      new TextRun({
        text: m.text,
        bold: m.bold || undefined,
        italics: m.italic || undefined,
        size: Math.round(m.sizePt * 2), // OOXML memakai half-points
        font: m.font,
      }),
  )
}

function detectBoxAlignment(minX, maxX, pageWidth, metrics) {
  const boxW = maxX - minX
  if (boxW >= metrics.contentWidth * 0.78) return AlignmentType.LEFT
  const mid = (minX + maxX) / 2
  const centerDiff = Math.abs(mid - pageWidth / 2)
  if (centerDiff <= Math.max(26, pageWidth * 0.06) && minX > metrics.leftMargin + 20) {
    return AlignmentType.CENTER
  }
  if (minX > pageWidth * 0.42 && mid > pageWidth * 0.56) {
    return AlignmentType.RIGHT
  }
  return AlignmentType.LEFT
}

function detectHeading(line, metrics) {
  if (line.segments.length > 1 || line.text.length > 180) return null
  if (BULLET_RE.test(line.text)) return null
  const ratio = line.fontSize / metrics.bodySize
  if (ratio >= 1.55) return HeadingLevel.HEADING_1
  if (ratio >= 1.25) return HeadingLevel.HEADING_2
  if (ratio >= 1.12 && line.boldRatio >= 0.65) return HeadingLevel.HEADING_3
  return null
}

/** Bangun tabel Word dari sekelompok baris multi-kolom. */
function buildWordTable(tableLines) {
  const xs = tableLines.flatMap((l) => l.segments.map((s) => s.minX)).sort((a, b) => a - b)
  const anchors = []
  for (const x of xs) {
    const last = anchors[anchors.length - 1]
    if (last === undefined || x - last.avg > 28) {
      anchors.push({ sum: x, n: 1, avg: x })
    } else {
      last.sum += x
      last.n += 1
      last.avg = last.sum / last.n
    }
  }
  const colAnchors = anchors.slice(0, 8).map((a) => a.avg)
  const colCount = Math.max(2, colAnchors.length)

  const border = { style: BorderStyle.SINGLE, size: 4, color: 'C8BCD8' }
  const borders = { top: border, bottom: border, left: border, right: border, insideHorizontal: border, insideVertical: border }

  const rows = tableLines.map((line, rIdx) => {
    const buckets = Array.from({ length: colCount }, () => [])
    for (const seg of line.segments) {
      let best = 0
      let bestDist = Infinity
      for (let c = 0; c < colCount; c++) {
        const d = Math.abs(seg.minX - colAnchors[c])
        if (d < bestDist) {
          bestDist = d
          best = c
        }
      }
      if (buckets[best].length) buckets[best].push({ str: ' ', bold: false, italic: false, fontSize: line.fontSize, font: 'Calibri' })
      buckets[best].push(...seg.runs)
    }

    const isHeader = rIdx === 0 && (line.boldRatio >= 0.55 || tableLines.length >= 3)
    return new TableRow({
      tableHeader: rIdx === 0,
      children: buckets.map(
        (runs) =>
          new TableCell({
            width: { size: Math.floor(100 / colCount), type: WidthType.PERCENTAGE },
            margins: { top: 80, bottom: 80, left: 110, right: 110 },
            shading: isHeader ? { type: ShadingType.CLEAR, color: 'auto', fill: 'F3EEFA' } : undefined,
            children: [
              new Paragraph({
                spacing: { before: 0, after: 0 },
                children: runs.length ? buildTextRuns(runs) : [new TextRun('')],
              }),
            ],
          }),
      ),
    })
  })

  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders,
    rows,
  })
}

/** Susun blok Word (Heading, Tabel, Paragraf, serta Gambar/TTD pada posisi vertikal aslinya). */
function buildPageChildren(lines, inlineImages, base, marginTwips, metrics) {
  const blocks = [] // { yOrder, nodes: (Paragraph|Table)[] }
  let tablesDetected = 0
  let i = 0

  const isTableCandidate = (l) => l && l.segments.length >= 2 && l.segments.length <= 8

  while (i < lines.length) {
    // 1. Cek kelompok baris tabel (minimal 2 baris berturut-turut dengan >= 2 segmen)
    if (isTableCandidate(lines[i]) && isTableCandidate(lines[i + 1])) {
      const group = [lines[i]]
      let j = i + 1
      while (j < lines.length && isTableCandidate(lines[j])) {
        const dy = lines[j - 1].y - lines[j].y
        if (dy > Math.max(lines[j - 1].fontSize, lines[j].fontSize) * 3.5) break
        group.push(lines[j])
        j++
      }
      if (group.length >= 2) {
        blocks.push({
          yOrder: group[0].y,
          nodes: [buildWordTable(group), new Paragraph({ spacing: { before: 0, after: 100 }, children: [] })],
        })
        tablesDetected++
        i = j
        continue
      }
    }

    const line = lines[i]
    const heading = detectHeading(line, metrics)
    const alignment = detectBoxAlignment(line.minX, line.maxX, base.width, metrics)

    // 2. Heading
    if (heading) {
      const runs = line.segments.flatMap((s) => s.runs)
      blocks.push({
        yOrder: line.y,
        nodes: [
          new Paragraph({
            heading,
            alignment,
            spacing: { before: heading === HeadingLevel.HEADING_1 ? 220 : 160, after: 90 },
            children: buildTextRuns(runs),
          }),
        ],
      })
      i++
      continue
    }

    // 3. Paragraf isi (gabungkan baris yang terbungkus otomatis, berhenti jika ada gambar di antaranya)
    const paraLines = [line]
    let j = i + 1
    while (j < lines.length) {
      const prev = paraLines[paraLines.length - 1]
      const next = lines[j]
      if (isTableCandidate(next) && isTableCandidate(lines[j + 1])) break
      if (detectHeading(next, metrics)) break
      if (BULLET_RE.test(next.text)) break

      // Jika ada gambar (mis. TTD) terletak di antara prev.y dan next.y, jangan gabung paragraf
      const imageBetween = inlineImages.some((img) => {
        const midY = (img.yTop + img.yBottom) / 2
        return midY < prev.y && midY > next.y
      })
      if (imageBetween) break

      const nextAlign = detectBoxAlignment(next.minX, next.maxX, base.width, metrics)
      if (alignment !== AlignmentType.LEFT || nextAlign !== AlignmentType.LEFT) break

      const dy = prev.y - next.y
      const maxGap = Math.max(prev.fontSize, next.fontSize) * 1.65
      if (dy < 0 || dy > maxGap) break
      if (next.minX - prev.minX > metrics.bodySize * 1.3) break

      const prevFill = (prev.maxX - metrics.leftMargin) / metrics.contentWidth
      const endsSentence = /[.!?:"”)]$/.test(prev.text.trim())
      if (endsSentence && prevFill < 0.72) break
      if (!endsSentence && prevFill < 0.45 && prev.text.length < 40) break

      paraLines.push(next)
      j++
    }

    const mergedRuns = []
    for (let k = 0; k < paraLines.length; k++) {
      const curRuns = paraLines[k].segments.flatMap((s, idx) =>
        idx === 0 ? s.runs : [{ str: '   ', bold: false, italic: false, fontSize: paraLines[k].fontSize, font: 'Calibri' }, ...s.runs],
      )
      if (k > 0 && mergedRuns.length && curRuns.length) {
        const lastRun = mergedRuns[mergedRuns.length - 1]
        const firstNext = curRuns[0]
        if (/[a-zA-Z]-$/.test(lastRun.str) && /^[a-z]/.test(firstNext.str)) {
          mergedRuns[mergedRuns.length - 1] = { ...lastRun, str: lastRun.str.slice(0, -1) }
        } else if (!/\s$/.test(lastRun.str) && !/^\s/.test(firstNext.str)) {
          mergedRuns.push({ str: ' ', bold: false, italic: false, fontSize: lastRun.fontSize, font: lastRun.font })
        }
      }
      mergedRuns.push(...curRuns)
    }

    const isList = BULLET_RE.test(line.text)
    blocks.push({
      yOrder: paraLines[0].y,
      nodes: [
        new Paragraph({
          alignment,
          indent: isList ? { left: 360, hanging: 180 } : undefined,
          spacing: { before: 0, after: isList ? 70 : 120, line: 276 },
          children: buildTextRuns(mergedRuns),
        }),
      ],
    })
    i = j
  }

  // 4. Sisipkan gambar (tanda tangan, logo, foto) sesuai posisi vertikal & perataan aslinya di halaman
  const printableWpx = Math.max(120, (base.width * 20 - marginTwips * 2) / 15)
  const printableHpx = Math.max(120, (base.height * 20 - marginTwips * 2) / 15 - 24)
  let embeddedImagesCount = 0

  for (const img of inlineImages) {
    // 1 pt = 96/72 = 4/3 CSS px (unit transformation docx)
    let wPx = img.widthPt * (4 / 3)
    let hPx = img.heightPt * (4 / 3)
    const scaleDown = Math.min(1, printableWpx / wPx, printableHpx / hPx)
    wPx = Math.max(16, Math.round(wPx * scaleDown))
    hPx = Math.max(16, Math.round(hPx * scaleDown))

    const align = detectBoxAlignment(img.x0, img.x1, base.width, metrics)
    blocks.push({
      yOrder: (img.yTop + img.yBottom) / 2,
      nodes: [
        new Paragraph({
          alignment: align,
          spacing: { before: 80, after: 80 },
          children: [new ImageRun({ data: img.bytes, transformation: { width: wPx, height: hPx } })],
        }),
      ],
    })
    embeddedImagesCount++
  }

  // Urutkan seluruh blok (teks + gambar) dari atas ke bawah halaman (y PDF menurun)
  blocks.sort((a, b) => b.yOrder - a.yOrder)

  return {
    children: blocks.flatMap((b) => b.nodes),
    tablesDetected,
    embeddedImagesCount,
  }
}

function makePageProps(baseWidth, baseHeight, marginTwips) {
  const isLandscape = baseWidth > baseHeight
  const shortTwip = Math.round(Math.min(baseWidth, baseHeight) * 20)
  const longTwip = Math.round(Math.max(baseWidth, baseHeight) * 20)
  return {
    page: {
      size: {
        width: shortTwip,
        height: longTwip,
        orientation: isLandscape ? PageOrientation.LANDSCAPE : PageOrientation.PORTRAIT,
      },
      margin: {
        top: marginTwips,
        bottom: marginTwips,
        left: marginTwips,
        right: marginTwips,
      },
    },
  }
}

function fitImageToBox(imgW, imgH, maxW, maxH) {
  const k = Math.min(maxW / imgW, maxH / imgH)
  return { width: Math.max(1, Math.round(imgW * k)), height: Math.max(1, Math.round(imgH * k)) }
}

/**
 * Konversi file PDF menjadi file Word (.docx) di browser + ekstrak seluruh gambar tertanam (TTD/logo/foto).
 * @param {File} file
 * @param {{ mode?: 'text'|'layout', includeImages?: boolean, fallbackScanned?: boolean, quality?: 'standard'|'high', pageNumbers?: number[] }} opts
 * @param {(p: { done: number, total: number, label: string }) => void} onProgress
 */
export async function convertPdfToWord(file, opts = {}, onProgress = () => {}) {
  const {
    mode = 'text',
    includeImages = true,
    fallbackScanned = true,
    quality = 'standard',
    pageNumbers = null,
  } = opts
  const { pdf, pages: totalPdfPages } = await openPdf(file)

  try {
    const selected =
      pageNumbers && pageNumbers.length
        ? pageNumbers.filter((n) => n >= 1 && n <= totalPdfPages)
        : Array.from({ length: totalPdfPages }, (_, idx) => idx + 1)

    if (!selected.length) throw new FriendlyError('Tidak ada halaman yang dipilih untuk dikonversi.')

    const N = selected.length
    const sections = []
    const extractedImages = [] // daftar gambar (TTD, logo, foto) untuk diunduh terpisah sebagai PNG
    let textPages = 0
    let imagePages = 0
    let tablesDetected = 0
    let embeddedImagesCount = 0
    let totalWords = 0
    const previewChunks = []

    if (mode === 'text') {
      // Tahap 1: baca teks & gambar tertanam per halaman
      const extracted = []
      for (let idx = 0; idx < N; idx++) {
        const pageNo = selected[idx]
        onProgress({ done: idx, total: N * 2, label: `Membaca teks & gambar halaman ${pageNo} (${idx + 1}/${N})…` })
        await new Promise((r) => setTimeout(r, 0))
        const page = await pdf.getPage(pageNo)
        const base = page.getViewport({ scale: 1 })
        const content = await page.getTextContent()
        const lines = extractLines(content)
        let pageImages = []
        try {
          pageImages = await extractPageImages(page, base, pageNo)
        } catch {
          pageImages = []
        }
        extracted.push({ pageNo, base, lines, pageImages })
        page.cleanup()
      }

      const metrics = computeDocMetrics(extracted.map((e) => e.lines))
      const marginTwips = 1080 // 0,75 inci

      // Tahap 2: susun section Word per halaman (teks + gambar/TTD di posisi aslinya)
      for (let idx = 0; idx < N; idx++) {
        const { pageNo, base, lines, pageImages } = extracted[idx]
        onProgress({ done: N + idx, total: N * 2, label: `Menyusun halaman ${pageNo} ke Word (${idx + 1}/${N})…` })
        await new Promise((r) => setTimeout(r, 0))

        // Kumpulkan gambar untuk galeri unduh (TTD/logo/foto)
        pageImages.forEach((img, imgIdx) => {
          extractedImages.push({
            id: `p${pageNo}_${imgIdx + 1}`,
            pageNo,
            indexInPage: imgIdx + 1,
            blob: img.blob,
            pixelWidth: img.pixelWidth,
            pixelHeight: img.pixelHeight,
            hasTransparency: img.hasTransparency,
            hasWhiteBg: img.hasWhiteBg,
            isFullBackdrop: img.isFullBackdrop,
          })
        })

        const charCount = lines.reduce((sum, l) => sum + l.text.replace(/\s+/g, '').length, 0)
        const pageProps = makePageProps(base.width, base.height, marginTwips)
        const inlineImages = includeImages ? pageImages.filter((im) => !im.isFullBackdrop) : []

        if (charCount < 15 && fallbackScanned && inlineImages.length === 0) {
          // Halaman hasil scan murni tanpa teks -> sisipkan render penuh halaman
          const page = await pdf.getPage(pageNo)
          const scale = Math.min(2, 1600 / Math.max(base.width, base.height))
          const png = await renderPagePng(page, scale)
          page.cleanup()

          const printableWpx = Math.max(120, (base.width * 20 - marginTwips * 2) / 15)
          const printableHpx = Math.max(120, (base.height * 20 - marginTwips * 2) / 15 - 10)
          const dim = fitImageToBox(png.width, png.height, printableWpx, printableHpx)

          sections.push({
            properties: pageProps,
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 0 },
                children: [new ImageRun({ data: png.bytes, transformation: dim })],
              }),
            ],
          })
          imagePages++
        } else if (lines.length === 0 && inlineImages.length === 0) {
          sections.push({
            properties: pageProps,
            children: [
              new Paragraph({
                children: [new TextRun({ text: `[Halaman ${pageNo} tidak memuat teks yang dapat diekstrak]`, italics: true, color: '777777' })],
              }),
            ],
          })
        } else {
          const { children, tablesDetected: tbl, embeddedImagesCount: emb } = buildPageChildren(
            lines,
            inlineImages,
            base,
            marginTwips,
            metrics,
          )
          tablesDetected += tbl
          embeddedImagesCount += emb
          const pageText = lines.map((l) => l.text).join('\n')
          totalWords += pageText.split(/\s+/).filter(Boolean).length
          if (previewChunks.length < 3 && pageText.trim()) previewChunks.push(pageText)
          sections.push({
            properties: pageProps,
            children: children.length ? children : [new Paragraph('')],
          })
          textPages++
        }
      }
    } else {
      // Mode Pertahankan Tata Letak: render halaman + tetap ekstrak gambar tertanam agar TTD tetap bisa diunduh
      const marginTwips = 288
      const targetScale = quality === 'high' ? 2.1 : 1.5
      const maxDim = quality === 'high' ? 2100 : 1550

      for (let idx = 0; idx < N; idx++) {
        const pageNo = selected[idx]
        onProgress({ done: idx, total: N, label: `Merender tata letak halaman ${pageNo} (${idx + 1}/${N})…` })
        await new Promise((r) => setTimeout(r, 0))

        const page = await pdf.getPage(pageNo)
        const base = page.getViewport({ scale: 1 })
        try {
          const pageImages = await extractPageImages(page, base, pageNo)
          pageImages.forEach((img, imgIdx) => {
            extractedImages.push({
              id: `p${pageNo}_${imgIdx + 1}`,
              pageNo,
              indexInPage: imgIdx + 1,
              blob: img.blob,
              pixelWidth: img.pixelWidth,
              pixelHeight: img.pixelHeight,
              hasTransparency: img.hasTransparency,
              hasWhiteBg: img.hasWhiteBg,
              isFullBackdrop: img.isFullBackdrop,
            })
          })
        } catch {
          /* ekstraksi gambar tambahan opsional */
        }

        const scale = Math.min(targetScale, maxDim / Math.max(base.width, base.height))
        const png = await renderPagePng(page, scale)
        page.cleanup()

        const printableWpx = Math.max(120, (base.width * 20 - marginTwips * 2) / 15)
        const printableHpx = Math.max(120, (base.height * 20 - marginTwips * 2) / 15 - 12)
        const dim = fitImageToBox(png.width, png.height, printableWpx, printableHpx)

        sections.push({
          properties: makePageProps(base.width, base.height, marginTwips),
          children: [
            new Paragraph({
              alignment: AlignmentType.CENTER,
              spacing: { before: 0, after: 0 },
              children: [new ImageRun({ data: png.bytes, transformation: dim })],
            }),
          ],
        })
        imagePages++
      }
    }

    onProgress({ done: 1, total: 1, label: 'Menyusun file Word (.docx)…' })
    const wordDoc = new Document({
      creator: 'Alat Dokumen - lucasapr.vercel.app',
      title: docxOutputName(file.name).replace(/\.docx$/i, ''),
      sections,
    })

    const rawBlob = await Packer.toBlob(wordDoc)
    const blob = new Blob([rawBlob], {
      type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    })

    return {
      blob,
      filename: docxOutputName(file.name),
      pages: N,
      textPages,
      imagePages,
      tablesDetected,
      embeddedImagesCount,
      extractedImages,
      totalWords,
      mode,
      previewText: previewChunks.join('\n\n---\n\n').slice(0, 1800),
    }
  } finally {
    pdf.destroy()
  }
}
