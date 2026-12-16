import React, { useEffect, useMemo, useState } from 'react';
import { Trash2, HardDrive, Clock, FileVideo, CheckSquare, Square, Eye, AlertTriangle } from 'lucide-react';
import type { VideoArchiveItem } from '../types';
import { formatBytes, formatDuration } from '../lib/vaultStorage';
import { CrystalButton } from './CrystalButton';

interface CleanupViewProps {
  items: VideoArchiveItem[];
  onDeleteItems: (ids: string[]) => Promise<void>;
  onStripLocalBlobsOnly: (ids: string[]) => Promise<void>;
  onPlayItem: (item: VideoArchiveItem) => void;
}

export const CleanupView: React.FC<CleanupViewProps> = ({
  items,
  onDeleteItems,
  onStripLocalBlobsOnly,
  onPlayItem,
}) => {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [confirmDeleteItem, setConfirmDeleteItem] = useState<VideoArchiveItem | null>(null);
  const [quotaInfo, setQuotaInfo] = useState<{ usage: number; quota: number } | null>(null);

  useEffect(() => {
    if (navigator.storage?.estimate) {
      navigator.storage
        .estimate()
        .then((est) => {
          setQuotaInfo({
            usage: est.usage ?? 0,
            quota: est.quota ?? 0,
          });
        })
        .catch(() => {});
    }
  }, [items]);

  const stats = useMemo(() => {
    let totalBlobBytes = 0;
    let totalMetaBytes = 0;
    let totalDuration = 0;
    let localVideoCount = 0;

    for (const item of items) {
      totalBlobBytes += item.blobSizeBytes;
      totalMetaBytes += item.metadataSizeBytes;
      totalDuration += item.durationSec;
      if (item.hasLocalBlob) localVideoCount += 1;
    }

    return {
      totalBytes: totalBlobBytes + totalMetaBytes,
      totalBlobBytes,
      totalMetaBytes,
      totalDuration,
      localVideoCount,
    };
  }, [items]);

  const selectedBytes = useMemo(() => {
    const set = new Set(selectedIds);
    return items
      .filter((i) => set.has(i.id))
      .reduce((acc, i) => acc + i.blobSizeBytes + i.metadataSizeBytes, 0);
  }, [items, selectedIds]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const toggleSelectAll = () => {
    if (selectedIds.length === items.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(items.map((i) => i.id));
    }
  };

  const handleConfirmSingleDelete = async () => {
    if (!confirmDeleteItem) return;
    const idToDelete = confirmDeleteItem.id;
    setConfirmDeleteItem(null);
    await onDeleteItems([idToDelete]);
    setSelectedIds((prev) => prev.filter((x) => x !== idToDelete));
  };

  const handleBulkDelete = async () => {
    if (selectedIds.length === 0) return;
    await onDeleteItems(selectedIds);
    setSelectedIds([]);
  };

  const handleBulkStripBlobs = async () => {
    if (selectedIds.length === 0) return;
    await onStripLocalBlobsOnly(selectedIds);
    setSelectedIds([]);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#232D3F] pb-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-50">
            Limpieza Manual y Control de Espacio
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Revisa parte del contenido, duración y datos exactos que ocupa cada video antes de decidir qué borrar.
          </p>
        </div>

        {selectedIds.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono-tabular text-xs text-amber-300">
              {selectedIds.length} seleccionados ({formatBytes(selectedBytes)})
            </span>
            <CrystalButton
              type="button"
              ledState="active"
              ledColor="sky"
              onClick={handleBulkStripBlobs}
            >
              <span>Borrar solo video (dejar enlace)</span>
            </CrystalButton>
            <CrystalButton
              type="button"
              ledState="active"
              ledColor="amber"
              activeHighlight
              onClick={handleBulkDelete}
              className="border-rose-400/40 text-rose-200"
            >
              <Trash2 className="w-3.5 h-3.5 text-rose-300" />
              <span>Eliminar seleccionados</span>
            </CrystalButton>
          </div>
        )}
      </div>

      {/* Metrics Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-[#232D3F] bg-[#131924] p-4">
          <div className="text-xs text-slate-400 flex items-center gap-1.5">
            <HardDrive className="w-3.5 h-3.5 text-amber-400" />
            <span>Datos ocupados en archivo</span>
          </div>
          <div className="text-2xl font-semibold font-mono-tabular text-slate-50 mt-2">
            {formatBytes(stats.totalBytes)}
          </div>
        </div>

        <div className="rounded-xl border border-[#232D3F] bg-[#131924] p-4">
          <div className="text-xs text-slate-400 flex items-center gap-1.5">
            <FileVideo className="w-3.5 h-3.5 text-sky-400" />
            <span>Videos binarios locales</span>
          </div>
          <div className="text-2xl font-semibold font-mono-tabular text-slate-50 mt-2">
            {stats.localVideoCount} / {items.length}
          </div>
        </div>

        <div className="rounded-xl border border-[#232D3F] bg-[#131924] p-4">
          <div className="text-xs text-slate-400 flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-emerald-400" />
            <span>Duración total catalogada</span>
          </div>
          <div className="text-2xl font-semibold font-mono-tabular text-slate-50 mt-2">
            {formatDuration(stats.totalDuration)}
          </div>
        </div>

        <div className="rounded-xl border border-[#232D3F] bg-[#131924] p-4">
          <div className="text-xs text-slate-400">Cuota disponible del navegador</div>
          <div className="text-2xl font-semibold font-mono-tabular text-slate-50 mt-2">
            {quotaInfo ? formatBytes(quotaInfo.quota) : '—'}
          </div>
        </div>
      </div>

      {/* Confirmation Banner when clicking Delete on a single item */}
      {confirmDeleteItem && (
        <div className="rounded-xl border border-rose-500/40 bg-[#1A1218] p-5 space-y-3">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
              <div className="space-y-1.5">
                <h2 className="text-sm font-semibold text-rose-200">
                  Confirmar limpieza manual: {confirmDeleteItem.title}
                </h2>
                <p className="text-xs text-slate-300 leading-relaxed">
                  <strong>Parte del contenido:</strong> {confirmDeleteItem.summary}
                </p>
                <div className="flex flex-wrap items-center gap-3 text-xs font-mono-tabular text-slate-300 pt-1">
                  <span>Tema: {confirmDeleteItem.topic}</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    Duración:{' '}
                    {confirmDeleteItem.durationSec > 0
                      ? formatDuration(confirmDeleteItem.durationSec)
                      : 'Enlace'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="text-emerald-300">
                    Espacio a liberar:{' '}
                    {formatBytes(confirmDeleteItem.blobSizeBytes + confirmDeleteItem.metadataSizeBytes)}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setConfirmDeleteItem(null)}
                className="px-3.5 py-2 rounded-lg bg-[#131924] border border-[#232D3F] text-xs text-slate-200 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmSingleDelete}
                className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold cursor-pointer"
              >
                Confirmar borrado
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Inspection Table */}
      <div className="rounded-xl border border-[#232D3F] bg-[#131924] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#232D3F] bg-[#0F141D] text-xs text-slate-400">
                <th className="py-3 px-4 w-10">
                  <button
                    type="button"
                    onClick={toggleSelectAll}
                    className="text-slate-400 hover:text-white cursor-pointer"
                    aria-label="Seleccionar todos"
                  >
                    {selectedIds.length === items.length && items.length > 0 ? (
                      <CheckSquare className="w-4 h-4 text-amber-400" />
                    ) : (
                      <Square className="w-4 h-4" />
                    )}
                  </button>
                </th>
                <th className="py-3 px-4 font-medium">Video y parte del contenido</th>
                <th className="py-3 px-4 font-medium">Tema</th>
                <th className="py-3 px-4 font-medium text-right">Duración</th>
                <th className="py-3 px-4 font-medium text-right">Datos que ocupa</th>
                <th className="py-3 px-4 font-medium text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#232D3F] text-xs">
              {items.map((item) => {
                const isSelected = selectedIds.includes(item.id);
                const isExpanded = expandedId === item.id;
                const totalBytes = item.blobSizeBytes + item.metadataSizeBytes;
                return (
                  <React.Fragment key={item.id}>
                    <tr className="hover:bg-[#171F2D] transition-colors">
                      <td className="py-3.5 px-4 align-top">
                        <button
                          type="button"
                          onClick={() => toggleSelect(item.id)}
                          className="text-slate-400 hover:text-white cursor-pointer mt-0.5"
                        >
                          {isSelected ? (
                            <CheckSquare className="w-4 h-4 text-amber-400" />
                          ) : (
                            <Square className="w-4 h-4" />
                          )}
                        </button>
                      </td>
                      <td className="py-3.5 px-4 max-w-md">
                        <div className="font-semibold text-slate-100">{item.title}</div>
                        <div className="text-slate-400 mt-1 line-clamp-2 leading-relaxed">
                          {item.summary}
                        </div>
                        {item.localRef && (
                          <div className="font-mono-tabular text-[11px] text-amber-300/80 mt-1 truncate">
                            {item.localRef}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 align-top whitespace-nowrap">
                        <span className="text-amber-400 font-medium">{item.topic}</span>
                        <div className="text-[11px] text-slate-400 mt-0.5">{item.platformLabel}</div>
                      </td>
                      <td className="py-3.5 px-4 align-top text-right font-mono-tabular text-slate-200 whitespace-nowrap">
                        {item.durationSec > 0 ? formatDuration(item.durationSec) : 'Enlace'}
                      </td>
                      <td className="py-3.5 px-4 align-top text-right font-mono-tabular whitespace-nowrap">
                        <div className="text-slate-100 font-medium">{formatBytes(totalBytes)}</div>
                        <div className="text-[11px] text-slate-500">
                          {item.hasLocalBlob ? 'Video + meta' : 'Solo ficha'}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 align-top text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setExpandedId(isExpanded ? null : item.id)}
                            className="px-2.5 py-1.5 rounded bg-[#0B0F17] border border-[#232D3F] text-slate-300 hover:text-white cursor-pointer"
                          >
                            {isExpanded ? 'Ocultar' : 'Ver muestra'}
                          </button>
                          <button
                            type="button"
                            onClick={() => onPlayItem(item)}
                            className="p-1.5 rounded bg-[#0B0F17] border border-[#232D3F] text-slate-300 hover:text-amber-400 cursor-pointer"
                            title="Reproducir"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteItem(item)}
                            className="px-2.5 py-1.5 rounded bg-rose-500/15 border border-rose-500/30 text-rose-300 hover:bg-rose-500/25 cursor-pointer flex items-center gap-1"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Borrar</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                    {isExpanded && (
                      <tr className="bg-[#0D131D]">
                        <td colSpan={6} className="px-6 py-4">
                          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                            <div className="md:col-span-2 space-y-1.5">
                              <div className="text-slate-300 font-medium">Detalle completo del contenido</div>
                              <p className="text-slate-400 leading-relaxed">{item.summary}</p>
                              {item.sourceUrl && (
                                <div className="font-mono-tabular text-[11px] text-slate-500 break-all">
                                  URL: {item.sourceUrl}
                                </div>
                              )}
                              {item.obfuscatedPayload && (
                                <div className="font-mono-tabular text-[11px] text-sky-400 break-all">
                                  Firma VTS Ofuscada: {item.obfuscatedPayload.slice(0, 72)}...
                                </div>
                              )}
                            </div>
                            <div className="space-y-1 font-mono-tabular text-slate-300 border-l border-[#232D3F] pl-4">
                              <div>Blob binario: {formatBytes(item.blobSizeBytes)}</div>
                              <div>Metadatos ficha: {formatBytes(item.metadataSizeBytes)}</div>
                              <div>Etiquetas: {item.tags.join(', ')}</div>
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
