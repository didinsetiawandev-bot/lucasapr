import { lazy, Suspense, useState } from 'react'
import { ArrowLeft, FileOutput, FileText, Image as ImageIcon, Layers, LayoutGrid, Loader2, Moon, PenTool, ShieldCheck, Sun } from 'lucide-react'

// Setiap alat dimuat saat pertama dibuka (code-splitting) — pdfjs / pdf-lib / jszip / docx
// hanya diunduh ketika benar-benar diperlukan.
const ImageTool = lazy(() => import('./ImageTool'))
const PdfTool = lazy(() => import('./PdfTool'))
const MergeTool = lazy(() => import('./MergeTool'))
const PagesTool = lazy(() => import('./PagesTool'))
const PdfToWordTool = lazy(() => import('./PdfToWordTool'))
const SignTool = lazy(() => import('./SignTool'))

const TABS = [
  { id: 'gambar', label: 'Resize Gambar', short: 'Gambar', icon: ImageIcon },
  { id: 'pdf', label: 'Kompres & Resize', short: 'Kompres', icon: FileText },
  { id: 'gabung', label: 'Gabung PDF', short: 'Gabung', icon: Layers },
  { id: 'kelola', label: 'Pisah & Atur', short: 'Pisah', icon: LayoutGrid },
  { id: 'word', label: 'PDF ke Word', short: 'Ke Word', icon: FileOutput },
  { id: 'ttd', label: 'Tanda Tangan', short: 'TTD PDF', icon: PenTool },
]

const Loading = () => (
  <div className="flex items-center justify-center gap-2 py-24 text-ink2">
    <Loader2 className="h-5 w-5 animate-spin" /> Memuat alat…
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
  // /tools/image/ -> tab gambar; /tools/pdf-to-word/ -> tab PDF ke Word; selain itu tab PDF
  const [tab, setTab] = useState(initialTab)
  const [visited, setVisited] = useState(() => new Set([initialTab]))
  const [handoff, setHandoff] = useState(null) // PDF hasil gabungan -> alat kompres/resize
  const [light, setLight] = useState(() => document.documentElement.classList.contains('light-theme'))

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

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-30 border-b border-line bg-bg/80 backdrop-blur">
        <div className="mx-auto flex max-w-4xl items-center gap-3 px-4 py-3">
          <a
            href="/"
            className="inline-flex items-center gap-1.5 rounded-full border border-iris px-3.5 py-1.5 text-sm font-medium text-lv transition hover:border-orchid hover:bg-iris/15 hover:text-orchid"
          >
            <ArrowLeft className="h-4 w-4" /> Beranda
          </a>
          <span className="ml-auto font-mono text-[11px] uppercase tracking-[0.25em] text-orchid">Tools</span>
          <button
            onClick={toggleTheme}
            aria-label={light ? 'Ganti ke mode gelap' : 'Ganti ke mode terang'}
            className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-line text-lv transition hover:border-orchid hover:text-orchid"
          >
            {light ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
          </button>
        </div>
      </header>

      <div className="mx-auto max-w-4xl px-4 pt-8">
        <h1 className="font-display text-4xl font-semibold leading-tight text-ink sm:text-5xl">
          Alat <span className="text-grad">Dokumen</span>
        </h1>
        <p className="mt-2 text-sm text-ink2 sm:text-base">
          Resize gambar, kompres, gabung, pisah, konversi PDF ke Word, dan bubuhkan tanda tangan PDF langsung di perangkat Anda.
        </p>
        <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-okbg px-3 py-1 text-xs font-medium text-ok">
          <ShieldCheck className="h-4 w-4" /> 100% diproses di browser — file tidak pernah diunggah ke server
        </p>

        <nav className="mt-6 grid grid-cols-3 gap-1 rounded-2xl border border-line bg-deep p-1 sm:inline-flex sm:flex-wrap" role="tablist" aria-label="Fitur Alat Dokumen">
          {TABS.map(({ id, label, short, icon: Icon }) => (
            <button
              key={id}
              role="tab"
              aria-selected={tab === id}
              onClick={() => open(id)}
              className={`inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-2 py-2 text-xs font-medium transition sm:px-3.5 sm:py-2.5 sm:text-sm ${
                tab === id ? 'bg-grad text-white shadow-sm' : 'text-ink2 hover:bg-raised hover:text-ink'
              }`}
            >
              <Icon className="h-4 w-4 flex-none" />
              <span className="sm:hidden">{short}</span>
              <span className="hidden sm:inline">{label}</span>
            </button>
          ))}
        </nav>
      </div>

      {/* alat yang sudah dibuka tetap terpasang agar progres tidak hilang saat berpindah tab */}
      <Suspense fallback={<Loading />}>
        <div hidden={tab !== 'gambar'}>{visited.has('gambar') && <ImageTool />}</div>
        <div hidden={tab !== 'pdf'}>{visited.has('pdf') && <PdfTool incoming={handoff} />}</div>
        <div hidden={tab !== 'gabung'}>{visited.has('gabung') && <MergeTool onCompress={sendToPdfTool} />}</div>
        <div hidden={tab !== 'kelola'}>{visited.has('kelola') && <PagesTool />}</div>
        <div hidden={tab !== 'word'}>{visited.has('word') && <PdfToWordTool />}</div>
        <div hidden={tab !== 'ttd'}>{visited.has('ttd') && <SignTool />}</div>
      </Suspense>

      <footer className="mx-auto mt-16 max-w-4xl border-t border-line px-4 py-8 text-center text-xs text-muted">
        <a href="/" className="text-lv hover:text-orchid">← Kembali ke portofolio Puspa</a>
      </footer>
    </div>
  )
}
