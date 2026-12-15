import { useState } from 'react'
import { ChevronDown, FileText, Scale, SlidersHorizontal, Lock, Unlock } from 'lucide-react'

export const PRESETS = [
  { id: 'small', kb: 80, icon: FileText, title: 'Sangat Kecil', range: '~50–100 KB', desc: 'Cocok untuk unggah formulir/dokumen online.' },
  { id: 'balanced', kb: 190, icon: Scale, title: 'Seimbang', range: '~150–200 KB', desc: 'Cocok untuk website, WhatsApp, dan email.', badge: 'Default' },
  { id: 'manual', kb: null, icon: SlidersHorizontal, title: 'Target Manual', range: '50–500 KB', desc: 'Tentukan sendiri ukuran maksimalnya.' },
]

export default function Settings({ s, set }) {
  const [open, setOpen] = useState(false)
  const kb = s.preset === 'manual' ? s.manualKB : PRESETS.find((p) => p.id === s.preset).kb

  return (
    <div className="rounded-2xl bg-surface p-5 shadow-sm ring-1 ring-linemuted sm:p-6">
      <h3 className="font-semibold text-ink">Pilih ukuran hasil</h3>
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        {PRESETS.map((p) => {
          const active = s.preset === p.id
          const Icon = p.icon
          return (
            <button
              key={p.id}
              onClick={() => set({ preset: p.id })}
              className={`relative rounded-xl border-2 p-4 text-left transition ${active ? 'border-orchid bg-tagiris/30' : 'border-line hover:border-orchid'}`}
            >
              <div className="flex items-center gap-2">
                <Icon className={`h-5 w-5 ${active ? 'text-lv' : 'text-muted'}`} />
                <span className="font-medium text-ink">{p.title}</span>
                {p.badge && <span className="ml-auto rounded-full bg-iris px-2 py-0.5 text-[10px] font-semibold text-white">{p.badge}</span>}
              </div>
              <div className="mt-1 text-sm font-semibold text-lv">{p.range}</div>
              <p className="mt-1 text-xs text-ink2">{p.desc}</p>
            </button>
          )
        })}
      </div>

      {s.preset === 'manual' && (
        <div className="fade-up mt-4 rounded-xl bg-deep p-4">
          <div className="flex items-baseline justify-between">
            <span className="text-sm text-ink2">Ukuran maksimal</span>
            <span className="text-2xl font-bold text-lv">{s.manualKB} KB</span>
          </div>
          <input
            type="range" min={50} max={500} step={10}
            value={s.manualKB}
            onChange={(e) => set({ manualKB: +e.target.value })}
            className="mt-2 w-full accent-iris"
            aria-label="Target ukuran dalam KB"
          />
          <div className="flex justify-between text-xs text-muted"><span>50 KB</span><span>500 KB</span></div>
        </div>
      )}

      <p className="mt-3 text-xs text-ink2">Hasil akan dibuat paling mendekati dan tidak melebihi <b>{kb} KB</b>.</p>

      <button
        onClick={() => setOpen(!open)}
        className="mt-4 flex items-center gap-1.5 text-sm font-medium text-ink2 hover:text-orchid"
        aria-expanded={open}
      >
        <ChevronDown className={`h-4 w-4 transition ${open ? 'rotate-180' : ''}`} />
        Pengaturan lanjutan
      </button>

      {open && (
        <div className="fade-up mt-3 grid gap-5 border-t border-linemuted pt-4 sm:grid-cols-2">
          <div>
            <label className="text-sm font-medium text-ink">Format hasil</label>
            <select
              value={s.format}
              onChange={(e) => set({ format: e.target.value })}
              className="mt-1.5 w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm focus:border-orchid focus:outline-none focus:ring-2 focus:ring-iris/40"
            >
              <option value="auto">Otomatis (Disarankan)</option>
              <option value="jpg">JPG</option>
              <option value="webp">WebP</option>
              <option value="png">PNG</option>
            </select>
            <p className="mt-1 text-xs text-ink2">PNG tanpa transparansi diubah ke JPG agar jauh lebih kecil.</p>
          </div>
          <div>
            <div className="flex items-center justify-between">
              <label className="text-sm font-medium text-ink">Batas lebar × tinggi (px)</label>
              <button
                onClick={() => set({ lockRatio: !s.lockRatio })}
                className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs ${s.lockRatio ? 'bg-tagiris/40 text-lv' : 'bg-deep text-ink2'}`}
                title="Kunci rasio"
              >
                {s.lockRatio ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />} Kunci rasio
              </button>
            </div>
            <div className="mt-1.5 flex items-center gap-2">
              <input type="number" min="1" placeholder="Lebar" value={s.maxW}
                onChange={(e) => set({ maxW: e.target.value })}
                className="w-full rounded-lg border border-line px-3 py-2 text-sm focus:border-orchid focus:outline-none focus:ring-2 focus:ring-iris/40" />
              <span className="text-muted">×</span>
              <input type="number" min="1" placeholder="Tinggi" value={s.maxH}
                onChange={(e) => set({ maxH: e.target.value })}
                className="w-full rounded-lg border border-line px-3 py-2 text-sm focus:border-orchid focus:outline-none focus:ring-2 focus:ring-iris/40" />
            </div>
            <p className="mt-1 text-xs text-ink2">
              {s.lockRatio ? 'Gambar diperkecil proporsional agar muat dalam batas ini.' : 'Gambar dipaksa ke ukuran ini (rasio bisa berubah).'} Kosongkan = otomatis.
            </p>
          </div>
        </div>
      )}
    </div>
  )
}
