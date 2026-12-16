import { useRef, useState } from 'react'
import { UploadCloud, ShieldCheck } from 'lucide-react'

const FORMATS = ['JPG', 'PNG', 'WebP', 'BMP', 'GIF', 'AVIF', 'HEIC']

export default function Dropzone({
  onFiles, compact,
  multiple = true,
  accept = '.jpg,.jpeg,.png,.webp,.bmp,.gif,.avif,.heic,.heif,image/*',
  badges = FORMATS,
  buttonLabel = 'Pilih Gambar',
  title = 'Tarik & lepas gambar ke sini',
  subtitle = 'atau pilih dari perangkat Anda — bisa banyak gambar sekaligus',
}) {
  const input = useRef(null)
  const [drag, setDrag] = useState(false)

  const handle = (list) => {
    const files = Array.from(list || [])
    if (files.length) onFiles(files)
  }

  return (
    <div
      onDragOver={(e) => { e.preventDefault(); setDrag(true) }}
      onDragLeave={() => setDrag(false)}
      onDrop={(e) => { e.preventDefault(); setDrag(false); handle(e.dataTransfer.files) }}
      className={`rounded-2xl border-2 border-dashed bg-surface shadow-sm transition-[border-color,transform] duration-200 text-center
        ${compact ? 'p-6' : 'p-8 sm:p-12'}
        ${drag ? 'border-orchid bg-tagiris/40 scale-[1.01]' : 'border-line hover:border-orchid'}`}
    >
      <div className={`mx-auto flex items-center justify-center rounded-2xl bg-tagiris/40 text-lv ${compact ? 'h-12 w-12' : 'h-16 w-16'}`}>
        <UploadCloud className={compact ? 'h-6 w-6' : 'h-8 w-8'} />
      </div>
      <h2 className="mt-4 text-lg font-semibold text-ink sm:text-xl">
        {drag ? 'Lepaskan file di sini' : title}
      </h2>
      <p className="mt-1 text-sm text-ink2">{subtitle}</p>
      <button
        onClick={() => input.current?.click()}
        className="mt-5 inline-flex items-center gap-2 rounded-xl bg-iris px-6 py-3 font-medium text-white shadow-sm transition hover:bg-violet active:scale-95"
      >
        {buttonLabel}
      </button>
      <input
        ref={input}
        type="file"
        multiple={multiple}
        hidden
        data-testid="file-input"
        accept={accept}
        onChange={(e) => { handle(e.target.files); e.target.value = '' }}
      />
      {!compact && (
        <>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            {badges.map((f) => (
              <span key={f} className="rounded-full bg-deep px-3 py-1 text-xs font-medium text-ink2">{f}</span>
            ))}
          </div>
          <p className="mt-5 inline-flex items-center gap-1.5 text-xs text-ink2">
            <ShieldCheck className="h-4 w-4 text-ok" />
            Diproses langsung di perangkat Anda, file tidak diunggah ke server.
          </p>
        </>
      )}
    </div>
  )
}
