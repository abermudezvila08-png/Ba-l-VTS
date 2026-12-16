import React, { useEffect, useRef, useState } from 'react';
import {
  Play,
  Pause,
  ExternalLink,
  Sliders,
  Upload,
  Lock,
  Unlock,
  Download,
  Search,
  ShieldCheck,
  Film,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { VideoArchiveItem } from '../types';
import { formatBytes, formatDuration, getVideoBlob, isSafeHttpUrl } from '../lib/vaultStorage';
import { deobfuscateVtsMetadata, transformCanvasTiles } from '../lib/obfuscation';

interface PlayerViewProps {
  item: VideoArchiveItem | null;
  allItems: VideoArchiveItem[];
  onSelectItem: (item: VideoArchiveItem) => void;
  onEditItem: (item: VideoArchiveItem) => void;
  onAttachLocalFile: (itemId: string, file: File) => Promise<void>;
  onOpenProModal: (item: VideoArchiveItem) => void;
  onVoiceCommandPlay: (query: string) => Promise<void>;
}

export const PlayerView: React.FC<PlayerViewProps> = ({
  item,
  allItems,
  onSelectItem,
  onEditItem,
  onAttachLocalFile,
  onOpenProModal,
  onVoiceCommandPlay,
}) => {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [quickPrompt, setQuickPrompt] = useState('');
  const [unlockKey, setUnlockKey] = useState('');
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [decodedVtsInfo, setDecodedVtsInfo] = useState<string | null>(null);
  const [isPlayingCanvas, setIsPlayingCanvas] = useState(false);
  const [isMuted, setIsMuted] = useState(false);

  const hiddenVideoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number>(0);

  const isScrambled = Boolean(
    item?.hasLocalBlob &&
      (item.obfuscationMode === 'tile-scramble' || item.obfuscationMode === 'hybrid')
  );

  useEffect(() => {
    let activeUrl: string | null = null;
    setBlobUrl(null);
    setIsUnlocked(false);
    setDecodedVtsInfo(null);
    setIsPlayingCanvas(false);

    if (!item) return;

    if (item.hasLocalBlob) {
      getVideoBlob(item.id).then((blob) => {
        if (blob) {
          activeUrl = URL.createObjectURL(blob);
          setBlobUrl(activeUrl);
        }
      });
    } else if (isSafeHttpUrl(item.sourceUrl) && /\.(mp4|webm|ogg)(\?.*)?$/i.test(item.sourceUrl || '')) {
      setBlobUrl(item.sourceUrl ?? null);
    }

    return () => {
      if (activeUrl && activeUrl.startsWith('blob:')) {
        URL.revokeObjectURL(activeUrl);
      }
    };
  }, [item]);

  // Real-time canvas descrambler loop for scrambled VTS videos
  useEffect(() => {
    if (!isScrambled || !blobUrl) {
      cancelAnimationFrame(rafRef.current);
      return;
    }

    const renderFrame = () => {
      const video = hiddenVideoRef.current;
      const canvas = canvasRef.current;
      if (video && canvas && video.readyState >= 2) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          if (canvas.width !== video.videoWidth && video.videoWidth > 0) {
            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;
          }
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          if (isUnlocked && unlockKey.trim()) {
            transformCanvasTiles(ctx, canvas.width, canvas.height, unlockKey.trim(), true);
          }
        }
      }
      rafRef.current = requestAnimationFrame(renderFrame);
    };

    rafRef.current = requestAnimationFrame(renderFrame);
    return () => cancelAnimationFrame(rafRef.current);
  }, [isScrambled, blobUrl, isUnlocked, unlockKey]);

  const handleToggleCanvasPlay = () => {
    const video = hiddenVideoRef.current;
    if (!video) return;
    if (video.paused) {
      video.play();
      setIsPlayingCanvas(true);
    } else {
      video.pause();
      setIsPlayingCanvas(false);
    }
  };

  const handleUnlockCheck = (e: React.FormEvent) => {
    e.preventDefault();
    if (!item) return;
    const key = unlockKey.trim();
    if (!key) return;
    setIsUnlocked(true);
    if (item.obfuscatedPayload) {
      const res = deobfuscateVtsMetadata(item.obfuscatedPayload, key);
      if (res.ok) {
        setDecodedVtsInfo(JSON.stringify(res.data));
      } else {
        setDecodedVtsInfo(res.error);
      }
    }
  };

  const handleQuickPlay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickPrompt.trim()) return;
    await onVoiceCommandPlay(quickPrompt.trim());
    setQuickPrompt('');
  };

  if (!item) {
    return (
      <div className="rounded-xl border border-[#232D3F] bg-[#131924] p-12 text-center">
        <Film className="w-10 h-10 text-slate-500 mx-auto mb-3" />
        <h2 className="text-lg font-semibold text-slate-100">Selecciona un video del archivo</h2>
        <p className="text-sm text-slate-400 mt-1">
          Elige cualquier video archivado o pide uno por nombre para reproducirlo aquí.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Quick request bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-[#232D3F] pb-4">
        <div>
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <span className="text-amber-400 font-medium">{item.topic}</span>
            <span aria-hidden="true">·</span>
            <span>{item.subtopic}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-tabular">
              {item.durationSec > 0 ? formatDuration(item.durationSec) : 'Enlace externo'}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-tabular">
              {formatBytes(item.blobSizeBytes + item.metadataSizeBytes)}
            </span>
          </div>
          <h1 className="text-2xl font-semibold text-slate-50 mt-1">{item.title}</h1>
        </div>

        <form onSubmit={handleQuickPlay} className="flex items-center gap-2 md:w-96">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={quickPrompt}
              onChange={(e) => setQuickPrompt(e.target.value)}
              placeholder="Pedir otro video (ej: GitHub, Office, Nehemías)..."
              className="w-full h-10 pl-9 pr-3 rounded-lg bg-[#131924] border border-[#232D3F] text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-500"
            />
          </div>
          <button
            type="submit"
            className="h-10 px-4 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs whitespace-nowrap shrink-0 cursor-pointer"
          >
            Cargar
          </button>
        </form>
      </div>

      {/* Main Split: Player + Contextual Details */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 space-y-4">
          <div className="rounded-xl border border-[#232D3F] bg-[#070A10] overflow-hidden">
            {blobUrl ? (
              isScrambled ? (
                <div className="space-y-0">
                  <video
                    ref={hiddenVideoRef}
                    src={blobUrl}
                    muted={isMuted}
                    loop
                    playsInline
                    className="hidden"
                    onEnded={() => setIsPlayingCanvas(false)}
                  />
                  <canvas
                    ref={canvasRef}
                    className="w-full aspect-video bg-black object-contain"
                  />
                  <div className="p-4 bg-[#131924] border-t border-[#232D3F] flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleToggleCanvasPlay}
                        className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs flex items-center gap-1.5 cursor-pointer"
                      >
                        {isPlayingCanvas ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                        <span>{isPlayingCanvas ? 'Pausar' : 'Reproducir'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsMuted(!isMuted)}
                        className="p-2 rounded-lg bg-[#0B0F17] border border-[#232D3F] text-slate-300 hover:text-white cursor-pointer"
                      >
                        {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                      </button>
                    </div>

                    <form onSubmit={handleUnlockCheck} className="flex items-center gap-2">
                      <Lock className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                      <input
                        type="text"
                        value={unlockKey}
                        onChange={(e) => setUnlockKey(e.target.value)}
                        placeholder="Llave para desofuscar video"
                        className="h-9 px-3 rounded-lg bg-[#0B0F17] border border-[#232D3F] text-xs text-slate-100 w-48 focus:outline-none focus:border-sky-400"
                      />
                      <button
                        type="submit"
                        className="h-9 px-3 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs flex items-center gap-1 cursor-pointer whitespace-nowrap"
                      >
                        <Unlock className="w-3.5 h-3.5" />
                        <span>{isUnlocked ? 'Activo' : 'Desofuscar'}</span>
                      </button>
                    </form>
                  </div>
                </div>
              ) : (
                <video
                  src={blobUrl}
                  controls
                  autoPlay
                  playsInline
                  className="w-full aspect-video bg-black"
                />
              )
            ) : (
              /* Contextual External Source Stage */
              <div className="relative aspect-video flex flex-col justify-between p-6 md:p-8 bg-[#0D131F]">
                {item.thumbnailUrl && (
                  <>
                    <img
                      src={item.thumbnailUrl}
                      alt={item.title}
                      referrerPolicy="no-referrer"
                      className="absolute inset-0 w-full h-full object-cover opacity-35"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#0B0F17] via-[#0B0F17]/70 to-[#0B0F17]/40" />
                  </>
                )}

                <div className="relative z-10 flex items-center justify-between text-xs text-slate-300">
                  <span>Origen archivado: {item.platformLabel}</span>
                  {item.localRef && (
                    <span className="font-mono-tabular text-amber-300">{item.localRef}</span>
                  )}
                </div>

                <div className="relative z-10 max-w-2xl space-y-3">
                  <h2 className="text-xl md:text-2xl font-semibold text-white">{item.title}</h2>
                  <p className="text-sm text-slate-300 leading-relaxed">{item.summary}</p>
                </div>

                <div className="relative z-10 flex flex-wrap items-center gap-3 pt-4">
                  {isSafeHttpUrl(item.sourceUrl) && (
                    <a
                      href={item.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-4 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs flex items-center gap-2 transition-colors whitespace-nowrap"
                    >
                      <ExternalLink className="w-4 h-4" />
                      <span>Reproducir en {item.platformLabel}</span>
                    </a>
                  )}

                  <label className="px-4 py-2.5 rounded-lg bg-[#1C2434] hover:bg-[#253044] border border-[#2D384D] text-slate-100 font-medium text-xs flex items-center gap-2 cursor-pointer whitespace-nowrap">
                    <Upload className="w-4 h-4 text-amber-400" />
                    <span>Vincular archivo local descargado</span>
                    <input
                      type="file"
                      accept="video/*"
                      className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (file) await onAttachLocalFile(item.id, file);
                      }}
                    />
                  </label>

                  <button
                    type="button"
                    onClick={() => onOpenProModal(item)}
                    className="px-4 py-2.5 rounded-lg bg-[#131924] hover:bg-[#1C2434] border border-amber-500/40 text-amber-300 font-medium text-xs flex items-center gap-2 cursor-pointer whitespace-nowrap"
                  >
                    <Download className="w-4 h-4" />
                    <span>Bajar y Editar con IA (Pro)</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {decodedVtsInfo && (
            <div className="rounded-lg border border-sky-500/30 bg-[#131924] p-4 text-xs">
              <div className="font-semibold text-sky-300 mb-1">Metadatos VTS Desofuscados</div>
              <div className="font-mono-tabular text-slate-300 break-all">{decodedVtsInfo}</div>
            </div>
          )}

          {/* Action strip below player */}
          <div className="rounded-xl border border-[#232D3F] bg-[#131924] p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1 max-w-xl">
              <div className="text-xs font-medium text-slate-300">Parte del contenido archivado</div>
              <p className="text-xs text-slate-400 leading-relaxed">{item.summary}</p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onEditItem(item)}
                className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Sliders className="w-3.5 h-3.5" />
                <span>Editar en Estudio VTS</span>
              </button>
            </div>
          </div>
        </div>

        {/* Right Queue: Other archived items */}
        <aside className="lg:col-span-4 rounded-xl border border-[#232D3F] bg-[#131924] overflow-hidden">
          <div className="px-4 py-3.5 border-b border-[#232D3F] flex items-center justify-between">
            <span className="text-sm font-semibold text-slate-100">En tu Archivo</span>
            <span className="font-mono-tabular text-xs text-slate-400">{allItems.length} videos</span>
          </div>
          <div className="divide-y divide-[#232D3F] max-h-[540px] overflow-y-auto">
            {allItems.map((entry) => {
              const active = entry.id === item.id;
              return (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => onSelectItem(entry)}
                  className={`w-full text-left p-4 transition-colors flex items-start gap-3 cursor-pointer ${
                    active ? 'bg-[#1A2232]' : 'hover:bg-[#171F2D]'
                  }`}
                >
                  <div className="w-16 aspect-video rounded bg-[#0B0F17] border border-[#232D3F] overflow-hidden shrink-0 flex items-center justify-center">
                    {entry.thumbnailUrl ? (
                      <img
                        src={entry.thumbnailUrl}
                        alt={entry.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <Play className="w-4 h-4 text-slate-500" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="text-xs font-medium text-slate-100 line-clamp-2">{entry.title}</div>
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                      <span className="text-amber-400">{entry.topic}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-tabular">
                        {entry.durationSec > 0 ? formatDuration(entry.durationSec) : 'Enlace'}
                      </span>
                      {entry.vtsStamped && <ShieldCheck className="w-3 h-3 text-amber-400 ml-auto shrink-0" />}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </aside>
      </div>
    </div>
  );
};
