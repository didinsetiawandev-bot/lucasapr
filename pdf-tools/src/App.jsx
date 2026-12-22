import { lazy, Suspense, useRef, useState } from 'react'
import {
  ArrowLeft,
  FileOutput,
  FileText,
  Image as ImageIcon,
  Layers,
  LayoutGrid,
  Loader2,
  Moon,
  PenTool,
  ShieldCheck,
  Sun,
} from 'lucide-react'

// Setiap alat dimuat saat pertama dibuka (code-splitting) — pdfjs / pdf-lib / jszip / docx / heic2any
// hanya diunduh ketika benar-benar diperlukan.
const ImageTool = lazy(() => import('./ImageTool'))
const PdfTool = lazy(() => import('./PdfTool'))
const MergeTool = lazy(() => import('./MergeTool'))
const PagesTool = lazy(() => import('./PagesTool'))
const PdfToWordTool = lazy(() => import('./PdfToWordTool'))
const SignTool = lazy(() => import('./SignTool'))

const TABS = [
  {
    id: 'gambar',
    label: 'Resize Gambar',
    short: 'Resize Gambar',
    icon: ImageIcon,
    desc: 'Perkecil foto JPG, PNG, WebP, atau HEIC berukuran besar (4 MB+) ke 50–200 KB dengan ketajaman terjaga.',
  },
  {
    id: 'pdf',
    label: 'Kompres PDF',
    short: 'Kompres PDF',
    icon: FileText,
    desc: 'Kecilkan ukuran file PDF sesuai target KB/MB atau ubah ukuran kertas ke A4, F4, dan Letter.',
  },
  {
    id: 'gabung',
    label: 'Gabung PDF',
    short: 'Gabung PDF',
    icon: Layers,
    desc: 'Satukan banyak dokumen PDF sekaligus sesuai urutan yang Anda atur tanpa menurunkan kualitas.',
  },
  {
    id: 'kelola',
    label: 'Pisah & Atur',
    short: 'Pisah & Atur',
    icon: LayoutGrid,
    desc: 'Pisahkan rentang halaman tertentu, putar, hapus, atau susun ulang urutan halaman PDF.',
  },
  {
    id: 'word',
    label: 'PDF ke Word',
    short: 'PDF ke Word',
    icon: FileOutput,
    desc: 'Konversi PDF menjadi Word (.docx) yang dapat diedit serta ekstrak gambar tanda tangan (PNG transparan).',
  },
  {
    id: 'ttd',
    label: 'Tanda Tangan',
    short: 'Tanda Tangan',
    icon: PenTool,
    desc: 'Bubuhkan tanda tangan (gambar langsung, unggah PNG/JPG, atau ketik), putar, geser, dan atur ukurannya pada PDF.',
  },
]

const Loading = () => (
  <div className="flex items-center justify-center gap-2 py-24 text-sm text-ink2" role="status" aria-live="polite">
    <Loader2 className="h-5 w-5 animate-spin text-lv" aria-hidden="true" /> Memuat alat…
  </div>
)

const route = location.pathname + location.hash
const initialTab = /\/tools\/image|#gambar/.test(route)
  ? 'gambar'
  : /\/tools\/pdf-to-word|\/pdf-to-word|#word/.test(route)
    ? 'word'
    : /\/tools\/sign|\/sign-pdf|#ttd|#sign/.test(route)
      ? 'ttd'
      : /#gabung/.test(route)
        ? 'gabung'
        : /#kelola/.test(route)
          ? 'kelola'
          : 'pdf'

export default function App() {
  const [tab, setTab] = useState(initialTab)
  const [visited, setVisited] = useState(() => new Set([initialTab]))
  const [handoff, setHandoff] = useState(null) // PDF hasil gabungan -> alat kompres/resize
  const [light, setLight] = useState(() => document.documentElement.classList.contains('light-theme'))
  const tabRefs = useRef([])

  const toggleTheme = () => {
    const next = !light
    document.documentElement.classList.toggle('light-theme', next)
    try { localStorage.setItem('theme', next ? 'light' : 'dark') } catch (e) { /* abaikan */ }
    setLight(next)
  }

  const open = (id) => {
    setVisited((v) => (v.has(id) ? v : new Set(v).add(id)))
    setTab(id)
  }

  const sendToPdfTool = (file) => {
    setHandoff({ file, n: Date.now() })
    open('pdf')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const onTabKeyDown = (e, idx) => {
    let nextIdx = null
    if (e.key === 'ArrowRight') nextIdx = (idx + 1) % TABS.length
    else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + TABS.length) % TABS.length
    else if (e.key === 'Home') nextIdx = 0
    else if (e.key === 'End') nextIdx = TABS.length - 1
    if (nextIdx !== null) {
      e.preventDefault()
      open(TABS[nextIdx].id)
      tabRefs.current[nextIdx]?.focus()
    }
  }

  const activeTabMeta = TABS.find((t) => t.id === tab) || TABS[0]

  return (
    <div className="flex min-h-screen flex-col">
      <a
        href="#main-tool"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-iris focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-white focus:shadow-lg"
      >
        Lewati ke alat utama
      </a>

      <header className="sticky top-0 z-30 border-b border-line border-t-[3px] border-t-iris bg-surface">
        <div className="mx-auto flex max-w-5xl items-center gap-3 px-4 py-2.5 sm:px-6">
          <a
            href="/"
            className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-lg border border-line bg-deep px-3.5 py-1.5 text-sm font-semibold text-ink transition-colors duration-200 hover:border-orchid hover:text-orchid"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Beranda
          </a>

          <span className="hidden h-4 w-px bg-line sm:block" aria-hidden="true" />
          <span className="hidden font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-orchid sm:inline">
            Alat Dokumen
          </span>

          <div className="ml-auto flex items-center gap-2.5">
            <span className="hidden items-center gap-1.5 rounded-full bg-okbg px-3 py-1 text-xs font-semibold text-ok md:inline-flex">
              <ShieldCheck className="h-3.5 w-3.5 flex-none" aria-hidden="true" />
              100% di browser · Tanpa upload
            </span>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={light ? 'Ganti ke mode gelap' : 'Ganti ke mode terang'}
              className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-line bg-deep text-ink transition-colors duration-200 hover:border-orchid hover:text-orchid"
            >
              {light ? <Moon className="h-4 w-4" aria-hidden="true" /> : <Sun className="h-4 w-4" aria-hidden="true" />}
            </button>
          </div>
        </div>
      </header>

      <section className="border-b border-line bg-surface">
        <div className="mx-auto max-w-5xl px-4 pb-4 pt-5 sm:px-6 sm:pb-5 sm:pt-6">
          <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
            <div>
              <h1
                className="font-display font-semibold leading-[1.08] tracking-[-0.02em] text-ink"
                style={{ fontSize: 'clamp(2rem, 1.5rem + 1.8vw, 2.75rem)' }}
              >
                Alat <span className="text-grad">Dokumen</span>
              </h1>
              <p className="mt-1.5 max-w-[64ch] text-sm leading-relaxed text-ink2">
                {activeTabMeta.desc}
              </p>
            </div>
            <p className="inline-flex w-fit items-center gap-1.5 rounded-full bg-okbg px-3 py-1 text-xs font-medium text-ok md:hidden">
              <ShieldCheck className="h-3.5 w-3.5 flex-none" aria-hidden="true" />
              100% di browser — file tidak diunggah
            </p>
          </div>

          {/* Grid simetris 6 kolom di desktop (1 baris utuh tanpa orphan), 3×2 di tablet, 2×3 di mobile */}
          <nav
            className="mt-5 grid grid-cols-2 gap-1.5 rounded-2xl border border-line bg-deep p-1.5 sm:grid-cols-3 lg:grid-cols-6"
            role="tablist"
            aria-label="Fitur Alat Dokumen"
          >
            {TABS.map(({ id, label, icon: Icon }, idx) => {
              const selected = tab === id
              return (
                <button
                  key={id}
                  ref={(el) => { tabRefs.current[idx] = el }}
                  id={`tab-${id}`}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  aria-controls={`panel-${id}`}
                  tabIndex={selected ? 0 : -1}
                  onClick={() => open(id)}
                  onKeyDown={(e) => onTabKeyDown(e, idx)}
                  className={`inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-xl px-2.5 py-2 text-[13px] font-medium transition-colors duration-200 ${
                    selected
                      ? 'bg-grad text-white shadow-sm'
                      : 'text-ink2 hover:bg-raised hover:text-ink'
                  }`}
                >
                  <Icon className="h-4 w-4 flex-none" aria-hidden="true" />
                  <span>{label}</span>
                </button>
              )
            })}
          </nav>
        </div>
      </section>

      {/* Alat yang sudah dibuka tetap terpasang agar progres tidak hilang saat berpindah tab */}
      <main id="main-tool" className="flex-1">
        <Suspense fallback={<Loading />}>
          <div id="panel-gambar" role="tabpanel" aria-labelledby="tab-gambar" hidden={tab !== 'gambar'}>
            {visited.has('gambar') && <ImageTool />}
          </div>
          <div id="panel-pdf" role="tabpanel" aria-labelledby="tab-pdf" hidden={tab !== 'pdf'}>
            {visited.has('pdf') && <PdfTool incoming={handoff} />}
          </div>
          <div id="panel-gabung" role="tabpanel" aria-labelledby="tab-gabung" hidden={tab !== 'gabung'}>
            {visited.has('gabung') && <MergeTool onCompress={sendToPdfTool} />}
          </div>
          <div id="panel-kelola" role="tabpanel" aria-labelledby="tab-kelola" hidden={tab !== 'kelola'}>
            {visited.has('kelola') && <PagesTool />}
          </div>
          <div id="panel-word" role="tabpanel" aria-labelledby="tab-word" hidden={tab !== 'word'}>
            {visited.has('word') && <PdfToWordTool />}
          </div>
          <div id="panel-ttd" role="tabpanel" aria-labelledby="tab-ttd" hidden={tab !== 'ttd'}>
            {visited.has('ttd') && <SignTool />}
          </div>
        </Suspense>
      </main>

      <footer className="mx-auto mt-12 w-full max-w-5xl border-t border-line px-4 py-8 text-center text-xs text-muted sm:px-6">
        <a href="/" className="text-lv transition-colors hover:text-orchid">← Kembali ke portofolio Puspa</a>
      </footer>
    </div>
  )
}
