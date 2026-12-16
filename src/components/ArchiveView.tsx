import React, { useState, useMemo, useRef } from 'react';
import {
  Search,
  Play,
  Sliders,
  Trash2,
  Upload,
  Link2,
  Sparkles,
  Download,
  RefreshCw,
  FolderOpen,
  ShieldCheck,
  Lock,
  ExternalLink,
  Check,
  AlertCircle,
} from 'lucide-react';
import type { VideoArchiveItem } from '../types';
import { formatBytes, formatDuration, isSafeHttpUrl } from '../lib/vaultStorage';
import { CrystalButton } from './CrystalButton';

interface ArchiveViewProps {
  items: VideoArchiveItem[];
  onPlayItem: (item: VideoArchiveItem) => void;
  onEditItem: (item: VideoArchiveItem) => void;
  onDeleteRequest: (item: VideoArchiveItem) => void;
  onOpenProModal: (item?: VideoArchiveItem) => void;
  onArchiveNew: (payload: {
    url?: string;
    note?: string;
    file?: File;
    localRef?: string;
  }) => Promise<void>;
  onAttachLocalFile: (itemId: string, file: File) => Promise<void>;
  onReclassify: (item: VideoArchiveItem) => Promise<void>;
  onVoiceCommandPlay: (query: string) => Promise<void>;
  isClassifying: boolean;
  isMatching: boolean;
  intakeRef: React.RefObject<HTMLInputElement | null>;
}

export const ArchiveView: React.FC<ArchiveViewProps> = ({
  items,
  onPlayItem,
  onEditItem,
  onDeleteRequest,
  onOpenProModal,
  onArchiveNew,
  onAttachLocalFile,
  onReclassify,
  onVoiceCommandPlay,
  isClassifying,
  isMatching,
  intakeRef,
}) => {
  const [urlInput, setUrlInput] = useState('');
  const [noteInput, setNoteInput] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTopic, setActiveTopic] = useState<string>('Todos');
  const [reclassifyingId, setReclassifyingId] = useState<string | null>(null);
  const [intakeFeedback, setIntakeFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);
  const attachFileInputRef = useRef<HTMLInputElement | null>(null);
  const [attachingForId, setAttachingForId] = useState<string | null>(null);

  const topics = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of items) {
      counts.set(item.topic, (counts.get(item.topic) ?? 0) + 1);
    }
    return ['Todos', ...Array.from(counts.keys()).sort((a, b) => a.localeCompare(b, 'es'))];
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      const matchesTopic = activeTopic === 'Todos' || item.topic === activeTopic;
      if (!matchesTopic) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.topic.toLowerCase().includes(q) ||
        item.subtopic.toLowerCase().includes(q) ||
        item.summary.toLowerCase().includes(q) ||
        item.tags.some((t) => t.toLowerCase().includes(q)) ||
        (item.sourceUrl ?? '').toLowerCase().includes(q) ||
        (item.localRef ?? '').toLowerCase().includes(q)
      );
    });
  }, [items, activeTopic, searchQuery]);

  const handleSubmitIntake = async (e: React.FormEvent) => {
    e.preventDefault();
    setIntakeFeedback(null);
    if (!urlInput.trim() && !noteInput.trim() && !selectedFile) {
      setIntakeFeedback({
        type: 'err',
        msg: 'Pega un enlace, escribe el tema o selecciona un video local para archivarlo.',
      });
      return;
    }

    try {
      const isContentUri = urlInput.trim().startsWith('content://');
      await onArchiveNew({
        url: isContentUri ? undefined : urlInput.trim() || undefined,
        localRef: isContentUri ? urlInput.trim() : undefined,
        note: noteInput.trim() || undefined,
        file: selectedFile || undefined,
      });
      setUrlInput('');
      setNoteInput('');
      setSelectedFile(null);
      setIntakeFeedback({
        type: 'ok',
        msg: 'Video clasificado automáticamente y guardado en tu archivo.',
      });
    } catch (err) {
      setIntakeFeedback({
        type: 'err',
        msg: err instanceof Error ? err.message : 'No se pudo clasificar el envío.',
      });
    }
  };

  const handleTriggerAttach = (itemId: string) => {
    setAttachingForId(itemId);
    attachFileInputRef.current?.click();
  };

  const handleFileAttachChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file && attachingForId) {
      await onAttachLocalFile(attachingForId, file);
    }
    setAttachingForId(null);
    e.target.value = '';
  };

  const handleReclassifyClick = async (item: VideoArchiveItem) => {
    setReclassifyingId(item.id);
    try {
      await onReclassify(item);
    } finally {
      setReclassifyingId(null);
    }
  };

  const handleCommandSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    await onVoiceCommandPlay(searchQuery.trim());
  };

  return (
    <div className="space-y-8">
      <input
        ref={attachFileInputRef}
        type="file"
        accept="video/*"
        className="hidden"
        onChange={handleFileAttachChange}
      />

      {/* Section 1: Smart Intake ("Solo envíalo y la app lo clasifica y archiva") */}
      <section className="rounded-xl border border-[#232D3F] bg-[#131924] p-6">
        <div className="flex flex-col gap-2 md:flex-row md:items-end md:justify-between mb-5">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-50">
              Archivo Inteligente de Videos
            </h1>
            <p className="text-sm text-slate-400 mt-1">
              Envía un enlace (Facebook, X, Dropbox, web o ruta Android) o sube un video local. La IA lo clasifica por tema y lo archiva al instante.
            </p>
          </div>
          <div className="font-mono-tabular text-xs text-slate-400 whitespace-nowrap shrink-0">
            {items.length} elementos archivados
          </div>
        </div>

        <form onSubmit={handleSubmitIntake} className="grid grid-cols-1 lg:grid-cols-12 gap-3">
          <div className="lg:col-span-5 relative">
            <Link2 className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={intakeRef}
              type="text"
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder="Pega enlace (https://... o content://media/...)"
              className="w-full h-11 pl-10 pr-4 rounded-lg bg-[#0B0F17] border border-[#232D3F] text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-500 transition-colors"
            />
          </div>

          <div className="lg:col-span-4">
            <input
              type="text"
              value={noteInput}
              onChange={(e) => setNoteInput(e.target.value)}
              placeholder="Nota o título breve (ej: Las puertas y los 52 días)"
              className="w-full h-11 px-4 rounded-lg bg-[#0B0F17] border border-[#232D3F] text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-500 transition-colors"
            />
          </div>

          <div className="lg:col-span-3 flex items-center gap-2">
            <label className="flex-1 h-11 px-3 rounded-lg bg-[#0B0F17] border border-[#232D3F] hover:border-slate-500 text-xs font-medium text-slate-300 flex items-center justify-center gap-2 cursor-pointer transition-colors whitespace-nowrap overflow-hidden">
              <Upload className="w-4 h-4 text-amber-400 shrink-0" />
              <span className="truncate">{selectedFile ? selectedFile.name : 'Video local'}</span>
              <input
                type="file"
                accept="video/*"
                className="hidden"
                onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
              />
            </label>

            <CrystalButton
              type="submit"
              disabled={isClassifying}
              ledState={isClassifying ? 'busy' : 'active'}
              ledColor="amber"
              activeHighlight
              className="h-11 px-4"
            >
              {isClassifying ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin text-amber-300" />
                  <span>Clasificando...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4 text-amber-300" />
                  <span>Archivar</span>
                </>
              )}
            </CrystalButton>
          </div>
        </form>

        {intakeFeedback && (
          <div
            className={`mt-3 flex items-center gap-2 text-xs ${
              intakeFeedback.type === 'ok' ? 'text-emerald-400' : 'text-rose-400'
            }`}
          >
            {intakeFeedback.type === 'ok' ? (
              <Check className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{intakeFeedback.msg}</span>
          </div>
        )}
      </section>

      {/* Section 2: Topic Filters & Natural-Language Playback Request */}
      <section className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between border-b border-[#232D3F] pb-5">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0">
          {topics.map((topic) => {
            const active = activeTopic === topic;
            return (
              <button
                key={topic}
                type="button"
                onClick={() => setActiveTopic(topic)}
                className={`px-3.5 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-amber-500 text-slate-950 font-semibold'
                    : 'bg-[#131924] text-slate-300 border border-[#232D3F] hover:border-slate-500'
                }`}
              >
                {topic}
              </button>
            );
          })}
        </div>

        <form onSubmit={handleCommandSubmit} className="flex items-center gap-2 w-full md:w-auto md:min-w-[380px]">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar o pedir reproducción (ej: pon las puertas y 52 días)"
              className="w-full h-10 pl-9 pr-3 rounded-lg bg-[#131924] border border-[#232D3F] text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-500"
            />
          </div>
          <CrystalButton
            type="submit"
            disabled={isMatching || !searchQuery.trim()}
            ledState={isMatching ? 'busy' : searchQuery.trim() ? 'active' : 'standby'}
            ledColor="emerald"
            className="h-10"
          >
            <Play className="w-3.5 h-3.5 fill-current text-emerald-300" />
            <span>{isMatching ? 'Buscando...' : 'Reproducir'}</span>
          </CrystalButton>
        </form>
      </section>

      {/* Section 3: Archived Videos Grid */}
      {filteredItems.length === 0 ? (
        <div className="rounded-xl border border-[#232D3F] bg-[#131924] p-12 text-center">
          <FolderOpen className="w-8 h-8 text-slate-500 mx-auto mb-3" />
          <h2 className="text-base font-semibold text-slate-200">No hay videos en esta vista</h2>
          <p className="text-sm text-slate-400 mt-1 max-w-md mx-auto">
            Cambia el filtro de tema o envía un nuevo enlace o video local en el buzón superior.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {filteredItems.map((item) => {
            const totalBytes = item.blobSizeBytes + item.metadataSizeBytes;
            return (
              <article
                key={item.id}
                className="group rounded-xl border border-[#232D3F] bg-[#131924] overflow-hidden flex flex-col justify-between hover:border-slate-600 transition-colors"
              >
                <div>
                  {/* Visual Preview Frame */}
                  <div
                    onClick={() => onPlayItem(item)}
                    className="relative aspect-video bg-[#0B0F17] border-b border-[#232D3F] overflow-hidden cursor-pointer"
                  >
                    {item.thumbnailUrl ? (
                      <img
                        src={item.thumbnailUrl}
                        alt={item.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover opacity-90 group-hover:scale-[1.02] transition-transform duration-200"
                      />
                    ) : (
                      <div className="w-full h-full flex flex-col justify-between p-5 bg-gradient-to-br from-[#161E2E] via-[#0F1521] to-[#0B0F17]">
                        <div className="flex items-center justify-between text-xs text-slate-400">
                          <span>{item.platformLabel}</span>
                          <span className="font-mono-tabular">{item.subtopic}</span>
                        </div>
                        <div className="text-lg font-display font-semibold text-slate-100 line-clamp-2 leading-snug">
                          {item.title}
                        </div>
                        <div className="text-xs text-amber-400/90 font-mono-tabular">
                          {item.hasLocalBlob ? 'Archivo almacenado localmente' : 'Referencia archivada'}
                        </div>
                      </div>
                    )}

                    <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent opacity-90" />

                    <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between text-xs text-slate-200">
                      <span className="flex items-center gap-1.5 font-medium">
                        <Play className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                        <span>{item.hasLocalBlob ? 'Reproducir local' : 'Abrir visor'}</span>
                      </span>
                      <span className="font-mono-tabular">
                        {item.durationSec > 0 ? formatDuration(item.durationSec) : 'Enlace'}
                      </span>
                    </div>

                    {item.vtsStamped && (
                      <div className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded bg-black/75 border border-amber-500/40 text-[11px] font-mono-tabular text-amber-300 flex items-center gap-1">
                        <ShieldCheck className="w-3 h-3" />
                        <span>VTS</span>
                        {item.obfuscatedPayload && <Lock className="w-3 h-3 text-sky-300" />}
                      </div>
                    )}
                  </div>

                  {/* Card Content — Zero-pill metadata */}
                  <div className="p-5 space-y-2.5">
                    <div className="flex items-center gap-2 text-xs text-slate-400 truncate">
                      <span className="text-amber-400 font-medium">{item.topic}</span>
                      <span aria-hidden="true">·</span>
                      <span className="truncate">{item.subtopic}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-tabular shrink-0">{formatBytes(totalBytes)}</span>
                    </div>

                    <h2
                      onClick={() => onPlayItem(item)}
                      className="text-base font-semibold text-slate-100 leading-snug line-clamp-2 cursor-pointer hover:text-amber-400 transition-colors"
                    >
                      {item.title}
                    </h2>

                    <p className="text-xs text-slate-400 leading-relaxed line-clamp-3">
                      {item.summary}
                    </p>

                    {item.localRef && !item.hasLocalBlob && (
                      <div className="pt-1 flex items-center justify-between gap-2 text-[11px] text-amber-300/90 border-t border-[#232D3F]">
                        <span className="truncate font-mono-tabular" title={item.localRef}>
                          Ref: {item.localRef}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleTriggerAttach(item.id)}
                          className="text-amber-400 hover:underline font-medium whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          Vincular MP4
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Card Footer Actions */}
                <div className="px-5 py-3 border-t border-[#232D3F] bg-[#0F141D] flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onPlayItem(item)}
                      className="px-2.5 py-1.5 rounded text-xs font-medium text-slate-200 hover:bg-[#1C2434] flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5 text-amber-400" />
                      <span>Reproducir</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onEditItem(item)}
                      className="px-2.5 py-1.5 rounded text-xs font-medium text-slate-300 hover:bg-[#1C2434] flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Sliders className="w-3.5 h-3.5 text-sky-400" />
                      <span>Estudio VTS</span>
                    </button>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      title="Función Paga: Bajar y editar con IA"
                      onClick={() => onOpenProModal(item)}
                      className="p-1.5 rounded text-amber-400 hover:bg-[#1C2434] transition-colors cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                    </button>

                    <button
                      type="button"
                      title="Reclasificar tema con IA"
                      onClick={() => handleReclassifyClick(item)}
                      disabled={reclassifyingId === item.id}
                      className="p-1.5 rounded text-slate-400 hover:text-slate-100 hover:bg-[#1C2434] transition-colors cursor-pointer"
                    >
                      <RefreshCw
                        className={`w-3.5 h-3.5 ${reclassifyingId === item.id ? 'animate-spin text-amber-400' : ''}`}
                      />
                    </button>

                    {isSafeHttpUrl(item.sourceUrl) && (
                      <a
                        href={item.sourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        title="Abrir enlace original"
                        className="p-1.5 rounded text-slate-400 hover:text-slate-100 hover:bg-[#1C2434] transition-colors"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}

                    <button
                      type="button"
                      title="Limpieza manual (ver detalles antes de borrar)"
                      onClick={() => onDeleteRequest(item)}
                      className="p-1.5 rounded text-slate-400 hover:text-rose-400 hover:bg-[#1C2434] transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
