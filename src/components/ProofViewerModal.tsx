import { useEffect, useState } from 'react';
import { Download, FileText, Loader2, X } from 'lucide-react';

interface ProofViewerModalProps {
  buktiId: number | null;
  fileName: string | null;
  mimeType: string | null;
  token: string;
  onClose: () => void;
}

export function ProofViewerModal({
  buktiId,
  fileName,
  mimeType,
  token,
  onClose,
}: ProofViewerModalProps) {
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!buktiId) {
      setObjectUrl(null);
      return;
    }

    let active = true;
    let createdUrl: string | null = null;
    setLoading(true);
    setError(null);

    fetch(`/api/bukti/${buktiId}`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then(async (res) => {
        if (!res.ok) {
          throw new Error('Gagal membuka file bukti pembayaran.');
        }
        return await res.blob();
      })
      .then((blob) => {
        if (!active) return;
        createdUrl = URL.createObjectURL(blob);
        setObjectUrl(createdUrl);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Terjadi kesalahan.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [buktiId, token]);

  if (!buktiId) return null;

  const isPdf = mimeType === 'application/pdf' || fileName?.toLowerCase().endsWith('.pdf');

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 dark:bg-slate-950/80 p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden shadow-xl">
        <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2.5 min-w-0">
            <FileText className="w-5 h-5 text-[#0F294A] dark:text-sky-400 shrink-0" />
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                Bukti Pembayaran
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {fileName || 'Lampiran'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {objectUrl && (
              <a
                href={objectUrl}
                download={fileName || 'bukti-pembayaran'}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0F294A] dark:text-sky-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                Unduh
              </a>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors"
              aria-label="Tutup"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-auto bg-slate-50 dark:bg-slate-950 p-4 flex items-center justify-center min-h-[320px]">
          {loading ? (
            <div className="flex flex-col items-center gap-2 text-slate-500 dark:text-slate-400">
              <Loader2 className="w-6 h-6 animate-spin text-[#0F294A] dark:text-sky-400" />
              <span className="text-sm">Memuat dokumen bukti transfer...</span>
            </div>
          ) : error ? (
            <div className="text-sm text-rose-700 dark:text-rose-200 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 rounded-lg px-4 py-3">
              {error}
            </div>
          ) : objectUrl ? (
            isPdf ? (
              <iframe
                src={objectUrl}
                title={fileName || 'Bukti Pembayaran PDF'}
                className="w-full h-[65vh] rounded-lg border border-slate-200 dark:border-slate-800 bg-white"
              />
            ) : (
              <img
                src={objectUrl}
                alt={fileName || 'Bukti Transfer'}
                referrerPolicy="no-referrer"
                className="max-h-[68vh] w-auto object-contain rounded-lg border border-slate-200 dark:border-slate-800 bg-white"
              />
            )
          ) : null}
        </div>
      </div>
    </div>
  );
}
