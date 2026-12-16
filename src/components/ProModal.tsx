import React, { useState } from 'react';
import { X, Download, Sparkles, Check, AlertCircle, RefreshCw, Sliders } from 'lucide-react';
import type { VideoArchiveItem } from '../types';
import { formatBytes, measureVideoFileMetadata } from '../lib/vaultStorage';

interface ProModalProps {
  isOpen: boolean;
  targetItem: VideoArchiveItem | null;
  proActive: boolean;
  onActivatePro: (active: boolean) => void;
  onClose: () => void;
  onDownloadedBlob: (itemId: string, blob: Blob, durationSec: number) => Promise<void>;
  onOpenInStudio: (item: VideoArchiveItem) => void;
}

export const ProModal: React.FC<ProModalProps> = ({
  isOpen,
  targetItem,
  proActive,
  onActivatePro,
  onClose,
  onDownloadedBlob,
  onOpenInStudio,
}) => {
  const [urlToFetch, setUrlToFetch] = useState(targetItem?.sourceUrl || '');
  const [isDownloading, setIsDownloading] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'info' | 'err'; text: string } | null>(null);

  React.useEffect(() => {
    setUrlToFetch(targetItem?.sourceUrl || '');
    setStatusMsg(null);
  }, [targetItem, isOpen]);

  if (!isOpen) return null;

  const handleDownloadAndEdit = async () => {
    if (!proActive) {
      setStatusMsg({
        type: 'info',
        text: 'Activa el Plan Pro abajo para habilitar la descarga directa y edición automática con IA.',
      });
      return;
    }

    if (!urlToFetch.trim()) {
      setStatusMsg({ type: 'err', text: 'Ingresa una URL de video para intentar bajarla.' });
      return;
    }

    setIsDownloading(true);
    setStatusMsg(null);

    try {
      const resp = await fetch('/api/pro/download-media', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: urlToFetch.trim() }),
      });

      const contentType = resp.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        const data = await resp.json();
        if (!resp.ok) {
          setStatusMsg({ type: 'err', text: data.error || 'Error al consultar el enlace.' });
        } else if (data.downloadableDirectly === false) {
          setStatusMsg({
            type: 'info',
            text: `${data.reason} Puedes subir el archivo descargado desde tu dispositivo en Estudio VTS o usar el Asistente IA sobre la ficha.`,
          });
        }
        return;
      }

      if (!resp.ok) {
        setStatusMsg({ type: 'err', text: `Error HTTP ${resp.status} al descargar el video.` });
        return;
      }

      const blob = await resp.blob();
      const meta = await measureVideoFileMetadata(blob);

      if (targetItem) {
        await onDownloadedBlob(targetItem.id, blob, meta.durationSec);
        setStatusMsg({
          type: 'ok',
          text: `Video descargado (${formatBytes(blob.size)}) y guardado en tu bóveda. Ya puedes editarlo con IA en Estudio VTS.`,
        });
      }
    } catch (err) {
      setStatusMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Fallo de red al descargar el video.',
      });
    } finally {
      setIsDownloading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
      <div className="w-full max-w-xl rounded-xl border border-[#232D3F] bg-[#131924] overflow-hidden">
        <div className="px-6 py-4 border-b border-[#232D3F] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-amber-400" />
            <h2 className="text-base font-semibold text-slate-50">
              Función Paga: Bajar Video y Editar con IA
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-[#1C2434] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {/* Plan Pro Card */}
          <div className="p-4 rounded-lg bg-[#0B0F17] border border-[#232D3F] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="text-sm font-semibold text-slate-100">
                VTS Bóveda Pro — $12 / mes
              </div>
              <p className="text-xs text-slate-400">
                Incluye motor de descarga directa desde URLs públicas/Dropbox, generación automática de subtítulos y plan de edición con Gemini IA.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onActivatePro(!proActive)}
              className={`px-4 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                proActive
                  ? 'bg-emerald-500/20 border border-emerald-500/40 text-emerald-300'
                  : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
              }`}
            >
              {proActive ? 'Pro Activo (Modo Demo)' : 'Activar Acceso Pro'}
            </button>
          </div>

          {/* Direct Download Test */}
          <div className="space-y-2">
            <label className="block text-xs font-medium text-slate-300">
              URL del video a bajar para edición local con IA
            </label>
            <div className="flex gap-2">
              <input
                type="url"
                value={urlToFetch}
                onChange={(e) => setUrlToFetch(e.target.value)}
                placeholder="https://... (MP4 directo o enlace de archivo Dropbox)"
                className="flex-1 h-10 px-3 rounded-lg bg-[#0B0F17] border border-[#232D3F] text-xs text-slate-100 placeholder:text-slate-500"
              />
              <button
                type="button"
                onClick={handleDownloadAndEdit}
                disabled={isDownloading}
                className="h-10 px-4 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-semibold text-xs flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                {isDownloading ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Bajando...</span>
                  </>
                ) : (
                  <>
                    <Download className="w-3.5 h-3.5" />
                    <span>Bajar Video</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {statusMsg && (
            <div
              className={`p-3 rounded-lg border text-xs flex items-start gap-2 ${
                statusMsg.type === 'ok'
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                  : statusMsg.type === 'info'
                    ? 'border-amber-500/30 bg-amber-500/10 text-amber-200'
                    : 'border-rose-500/30 bg-rose-500/10 text-rose-300'
              }`}
            >
              {statusMsg.type === 'ok' ? (
                <Check className="w-4 h-4 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <span className="leading-relaxed">{statusMsg.text}</span>
            </div>
          )}

          {targetItem && (
            <div className="pt-3 border-t border-[#232D3F] flex items-center justify-between">
              <span className="text-xs text-slate-400 truncate max-w-xs">
                Ficha: {targetItem.title}
              </span>
              <button
                type="button"
                onClick={() => {
                  onOpenInStudio(targetItem);
                  onClose();
                }}
                className="px-4 py-2 rounded-lg bg-[#1C2434] hover:bg-[#253044] border border-[#2D384D] text-xs font-medium text-slate-100 flex items-center gap-1.5 cursor-pointer"
              >
                <Sliders className="w-3.5 h-3.5 text-amber-400" />
                <span>Abrir en Estudio VTS</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
