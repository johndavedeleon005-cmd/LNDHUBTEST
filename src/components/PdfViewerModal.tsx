import React, { useEffect, useState } from 'react';
import { FoodSafetyDoc } from '../types/foodSafety';
import { X, Lock, FileText, ShieldAlert, Loader2, AlertCircle } from 'lucide-react';
import { fetchAuthenticatedBlobUrl } from '../services/authAndUploadService';

interface PdfViewerModalProps {
  doc: FoodSafetyDoc | null;
  onClose: () => void;
}

export const PdfViewerModal: React.FC<PdfViewerModalProps> = ({ doc, onClose }) => {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!doc || !doc.pdfUrl) {
      setBlobUrl(null);
      setError(null);
      return;
    }

    let revokedUrl: string | null = null;
    let cancelled = false;

    setLoading(true);
    setError(null);
    setBlobUrl(null);

    fetchAuthenticatedBlobUrl(doc.pdfUrl)
      .then((objectUrl) => {
        if (cancelled) {
          URL.revokeObjectURL(objectUrl);
          return;
        }
        revokedUrl = objectUrl;
        setBlobUrl(objectUrl);
      })
      .catch((err: any) => {
        if (!cancelled) {
          setError(err?.message || 'Unable to load confidential PDF document.');
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
      if (revokedUrl) {
        URL.revokeObjectURL(revokedUrl);
      }
    };
  }, [doc]);

  if (!doc) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/75 dark:bg-black/85 backdrop-blur-sm flex flex-col p-2 sm:p-4 animate-fadeIn select-none">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-4xl mx-auto flex-1 flex flex-col overflow-hidden shadow-2xl">
        {/* Modal Top Bar */}
        <div className="p-3 sm:p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-950/80">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-red-50 dark:bg-red-600/20 border border-red-200 dark:border-red-500/30 flex items-center justify-center flex-shrink-0">
              <FileText className="w-4 h-4 text-red-600 dark:text-red-400" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="font-mono text-xs font-bold text-red-700 dark:text-red-400">
                  {doc.code}
                </span>
                <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                  {doc.title}
                </span>
              </div>
              <span className="text-[10px] text-slate-500 dark:text-slate-400 flex items-center gap-1">
                <Lock className="w-3 h-3 text-amber-600 dark:text-amber-400" />
                <span>Server-Authenticated Confidential Material • Rev {doc.revision}</span>
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-shrink-0">
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-50 border border-amber-300 text-amber-800 dark:bg-amber-950/60 dark:border-amber-800/40 dark:text-amber-300 text-xs font-semibold select-none">
              <Lock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              <span className="hidden sm:inline">Protected Document</span>
            </div>

            <button
              onClick={onClose}
              className="p-1.5 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Confidential Watermark Bar */}
        <div className="bg-red-50 dark:bg-red-950/40 border-b border-red-200 dark:border-red-900/40 px-4 py-1.5 text-center text-[10px] text-red-800 dark:text-red-300 font-mono font-bold uppercase tracking-wider flex items-center justify-center gap-2">
          <ShieldAlert className="w-3.5 h-3.5 text-red-600 dark:text-red-400" />
          <span>Confidential &amp; Proprietary • Imperial Kitchen Group Inc. • Authorized Personnel Only</span>
        </div>

        {/* Authenticated PDF Viewer Body */}
        <div
          className="flex-1 w-full bg-slate-100 dark:bg-slate-950 relative flex items-center justify-center"
          onContextMenu={(e) => e.preventDefault()}
        >
          {loading && (
            <div className="flex flex-col items-center gap-3 text-slate-600 dark:text-slate-300 p-6">
              <Loader2 className="w-8 h-8 animate-spin text-red-600 dark:text-amber-400" />
              <p className="text-xs font-semibold">
                Verifying authorization &amp; decrypting confidential PDF...
              </p>
            </div>
          )}

          {!loading && error && (
            <div className="max-w-md mx-auto p-6 rounded-xl bg-white dark:bg-slate-900 border border-red-200 dark:border-red-800/60 text-center space-y-3 shadow-sm">
              <div className="w-10 h-10 rounded-lg bg-red-50 dark:bg-red-950/60 text-red-600 dark:text-red-400 flex items-center justify-center mx-auto">
                <AlertCircle className="w-5 h-5" />
              </div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Unable to Open Protected Document
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{error}</p>
            </div>
          )}

          {!loading && !error && blobUrl && (
            <iframe
              src={`${blobUrl}#toolbar=0&navpanes=0&scrollbar=1`}
              className="w-full h-full border-0"
              title={`PDF for ${doc.code}`}
            />
          )}
        </div>
      </div>
    </div>
  );
};
