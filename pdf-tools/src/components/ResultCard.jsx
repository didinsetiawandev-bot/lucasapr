import { AlertCircle, Download, Loader2, Eye, X, CheckCircle2 } from 'lucide-react'
import { formatBytes } from '../utils/imageCompressor'

export default function ResultCard({ item, onCompare, onDownload, onRemove }) {
  const { status, file, result, stage, error, thumb } = item
  const saved = result ? Math.max(0, Math.round((1 - result.blob.size / file.size) * 100)) : 0

  return (
    <div className="fade-up flex items-center gap-4 rounded-2xl bg-surface p-4 shadow-sm ring-1 ring-linemuted" data-testid="result-card">
      <div className="h-16 w-16 flex-none overflow-hidden rounded-xl bg-deep sm:h-20 sm:w-20">
        {thumb && status !== 'error' ? <img src={thumb} alt="" className="h-full w-full object-cover" onError={(e) => { e.currentTarget.style.display = 'none' }} /> : null}
      </div>

      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-medium text-ink" title={file.name}>{file.name}</div>

        {status === 'processing' && (
          <div className="mt-2">
            <div className="flex items-center gap-1.5 text-xs text-ink2">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-lv" /> {stage || 'Memproses…'}
            </div>
            <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-deep">
              <div className="indeterminate h-full rounded-full bg-grad" />
            </div>
          </div>
        )}
        {status === 'queued' && <div className="mt-1 text-xs text-muted">Menunggu giliran…</div>}

        {status === 'error' && (
          <div className="mt-1 flex items-start gap-1.5 text-xs text-err">
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 flex-none" /> <span>{error}</span>
          </div>
        )}

        {status === 'done' && (
          <>
            <div className="mt-1.5 flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-okbg px-2.5 py-1 text-xs font-semibold text-ok" data-testid="saving-badge">
                <CheckCircle2 className="h-3.5 w-3.5" />
                {formatBytes(file.size)} → {formatBytes(result.blob.size)} • Hemat {saved}%
              </span>
            </div>
            <div className="mt-1 text-xs text-muted">
              {result.origWidth}×{result.origHeight} → {result.width}×{result.height} px • {result.type.split('/')[1].toUpperCase()}
              {!result.reachedTarget && <span className="text-warn"> • Belum mencapai target (gambar sangat detail)</span>}
            </div>
          </>
        )}
      </div>

      <div className="flex flex-none flex-col gap-2 sm:flex-row">
        {status === 'done' && (
          <>
            <button onClick={onCompare} className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-line px-3 py-2 text-sm font-medium text-ink hover:bg-raised" aria-label="Bandingkan">
              <Eye className="h-4 w-4" /> <span className="hidden sm:inline">Bandingkan</span>
            </button>
            <button onClick={onDownload} className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-iris px-3 py-2 text-sm font-medium text-white hover:bg-violet" aria-label="Unduh">
              <Download className="h-4 w-4" /> <span className="hidden sm:inline">Unduh</span>
            </button>
          </>
        )}
        <button onClick={onRemove} className="inline-flex items-center justify-center rounded-lg p-2 text-muted hover:bg-raised hover:text-ink" aria-label="Hapus">
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  )
}
