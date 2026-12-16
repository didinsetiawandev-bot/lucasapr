// Konversi PDF ke Word (.docx) 100% di browser: pdfjs-dist (ekstraksi teks & render) + docx (penyusunan OOXML).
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
      // Rata-rata halus baseline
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

function detectAlignment(line, pageWidth, metrics) {
  const lineW = line.maxX - line.minX
  if (lineW >= metrics.contentWidth * 0.78) return AlignmentType.LEFT
  const centerDiff = Math.abs((line.minX + line.maxX) / 2 - pageWidth / 2)
  if (centerDiff <= Math.max(24, pageWidth * 0.05) && line.minX > metrics.leftMargin + 20) {
    return AlignmentType.CENTER
  }
  if (Math.abs(line.maxX - metrics.rightMargin) <= 24 && line.minX > pageWidth * 0.45) {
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
  // Tentukan posisi awal kolom dengan mengelompokkan minX segmen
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

/** Susun blok Word (Heading, Tabel, Paragraf) dari baris-baris satu halaman. */
function buildPageChildren(lines, pageWidth, metrics) {
  const children = []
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
        children.push(buildWordTable(group))
        children.push(new Paragraph({ spacing: { before: 0, after: 100 }, children: [] }))
        tablesDetected++
        i = j
        continue
      }
    }

    const line = lines[i]
    const heading = detectHeading(line, metrics)
    const alignment = detectAlignment(line, pageWidth, metrics)

    // 2. Heading
    if (heading) {
      const runs = line.segments.flatMap((s) => s.runs)
      children.push(
        new Paragraph({
          heading,
          alignment,
          spacing: { before: heading === HeadingLevel.HEADING_1 ? 220 : 160, after: 90 },
          children: buildTextRuns(runs),
        }),
      )
      i++
      continue
    }

    // 3. Paragraf isi (gabungkan baris yang terbungkus otomatis)
    const paraLines = [line]
    let j = i + 1
    while (j < lines.length) {
      const prev = paraLines[paraLines.length - 1]
      const next = lines[j]
      if (isTableCandidate(next) && isTableCandidate(lines[j + 1])) break
      if (detectHeading(next, metrics)) break
      if (BULLET_RE.test(next.text)) break

      const nextAlign = detectAlignment(next, pageWidth, metrics)
      if (alignment !== AlignmentType.LEFT || nextAlign !== AlignmentType.LEFT) break

      const dy = prev.y - next.y
      const maxGap = Math.max(prev.fontSize, next.fontSize) * 1.65
      if (dy < 0 || dy > maxGap) break

      // Jika baris baru menjorok ke kanan signifikan, mulai paragraf baru
      if (next.minX - prev.minX > metrics.bodySize * 1.3) break

      // Cek apakah baris sebelumnya kemungkinan terbungkus (wrapped)
      const prevFill = (prev.maxX - metrics.leftMargin) / metrics.contentWidth
      const endsSentence = /[.!?:"”)]$/.test(prev.text.trim())
      if (endsSentence && prevFill < 0.72) break
      if (!endsSentence && prevFill < 0.45 && prev.text.length < 40) break

      paraLines.push(next)
      j++
    }

    // Gabungkan runs seluruh baris dalam satu paragraf
    const mergedRuns = []
    for (let k = 0; k < paraLines.length; k++) {
      const curRuns = paraLines[k].segments.flatMap((s, idx) =>
        idx === 0 ? s.runs : [{ str: '   ', bold: false, italic: false, fontSize: paraLines[k].fontSize, font: 'Calibri' }, ...s.runs],
      )
      if (k > 0 && mergedRuns.length && curRuns.length) {
        const lastRun = mergedRuns[mergedRuns.length - 1]
        const firstNext = curRuns[0]
        if (/[a-zA-Z]-$/.test(lastRun.str) && /^[a-z]/.test(firstNext.str)) {
          // Sambungkan kata terpenggal tanda hubung di akhir baris
          mergedRuns[mergedRuns.length - 1] = { ...lastRun, str: lastRun.str.slice(0, -1) }
        } else if (!/\s$/.test(lastRun.str) && !/^\s/.test(firstNext.str)) {
          mergedRuns.push({ str: ' ', bold: false, italic: false, fontSize: lastRun.fontSize, font: lastRun.font })
        }
      }
      mergedRuns.push(...curRuns)
    }

    const isList = BULLET_RE.test(line.text)
    children.push(
      new Paragraph({
        alignment,
        indent: isList ? { left: 360, hanging: 180 } : undefined,
        spacing: { before: 0, after: isList ? 70 : 120, line: 276 },
        children: buildTextRuns(mergedRuns),
      }),
    )
    i = j
  }

  return { children, tablesDetected }
}

function makePageProps(baseWidth, baseHeight, marginTwips) {
  const isLandscape = baseWidth > baseHeight
  // docx@8 menukar width & height saat orientation = LANDSCAPE, jadi kirim dimensi portrait (short x long)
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
 * Konversi file PDF menjadi file Word (.docx) di browser.
 * @param {File} file
 * @param {{ mode?: 'text'|'layout', fallbackScanned?: boolean, quality?: 'standard'|'high', pageNumbers?: number[] }} opts
 * @param {(p: { done: number, total: number, label: string }) => void} onProgress
 */
export async function convertPdfToWord(file, opts = {}, onProgress = () => {}) {
  const { mode = 'text', fallbackScanned = true, quality = 'standard', pageNumbers = null } = opts
  const { pdf, pages: totalPdfPages } = await openPdf(file)

  try {
    const selected = pageNumbers && pageNumbers.length
      ? pageNumbers.filter((n) => n >= 1 && n <= totalPdfPages)
      : Array.from({ length: totalPdfPages }, (_, idx) => idx + 1)

    if (!selected.length) throw new FriendlyError('Tidak ada halaman yang dipilih untuk dikonversi.')

    const N = selected.length
    const sections = []
    let textPages = 0
    let imagePages = 0
    let tablesDetected = 0
    let totalWords = 0
    const previewChunks = []

    if (mode === 'text') {
      // Tahap 1: baca teks & dimensi seluruh halaman terpilih agar metrik ukuran font akurat
      const extracted = []
      for (let idx = 0; idx < N; idx++) {
        const pageNo = selected[idx]
        onProgress({ done: idx, total: N * 2, label: `Membaca teks halaman ${pageNo} (${idx + 1}/${N})…` })
        await new Promise((r) => setTimeout(r, 0))
        const page = await pdf.getPage(pageNo)
        const base = page.getViewport({ scale: 1 })
        const content = await page.getTextContent()
        const lines = extractLines(content)
        extracted.push({ pageNo, base, lines })
        page.cleanup()
      }

      const metrics = computeDocMetrics(extracted.map((e) => e.lines))
      const marginTwips = 1080 // 0,75 inci

      // Tahap 2: susun section Word per halaman
      for (let idx = 0; idx < N; idx++) {
        const { pageNo, base, lines } = extracted[idx]
        onProgress({ done: N + idx, total: N * 2, label: `Menyusun halaman ${pageNo} ke Word (${idx + 1}/${N})…` })
        await new Promise((r) => setTimeout(r, 0))

        const charCount = lines.reduce((sum, l) => sum + l.text.replace(/\s+/g, '').length, 0)
        const pageProps = makePageProps(base.width, base.height, marginTwips)

        if (charCount < 15 && fallbackScanned) {
          // Halaman hasil scan / hampir tanpa teks -> sisipkan gambar halaman agar tidak kosong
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
        } else if (lines.length === 0) {
          sections.push({
            properties: pageProps,
            children: [
              new Paragraph({
                children: [new TextRun({ text: `[Halaman ${pageNo} tidak memuat teks yang dapat diekstrak]`, italics: true, color: '777777' })],
              }),
            ],
          })
        } else {
          const { children, tablesDetected: tbl } = buildPageChildren(lines, base.width, metrics)
          tablesDetected += tbl
          const pageText = lines.map((l) => l.text).join('\n')
          totalWords += pageText.split(/\s+/).filter(Boolean).length
          if (previewChunks.length < 3) previewChunks.push(pageText)
          sections.push({
            properties: pageProps,
            children: children.length ? children : [new Paragraph('')],
          })
          textPages++
        }
      }
    } else {
      // Mode Pertahankan Tata Letak: render setiap halaman sebagai gambar tajam pas halaman
      const marginTwips = 288 // 0,2 inci agar tata letak asli nyaris penuh halaman
      const targetScale = quality === 'high' ? 2.1 : 1.5
      const maxDim = quality === 'high' ? 2100 : 1550

      for (let idx = 0; idx < N; idx++) {
        const pageNo = selected[idx]
        onProgress({ done: idx, total: N, label: `Merender tata letak halaman ${pageNo} (${idx + 1}/${N})…` })
        await new Promise((r) => setTimeout(r, 0))

        const page = await pdf.getPage(pageNo)
        const base = page.getViewport({ scale: 1 })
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
      totalWords,
      mode,
      previewText: previewChunks.join('\n\n---\n\n').slice(0, 1800),
    }
  } finally {
    pdf.destroy()
  }
}
