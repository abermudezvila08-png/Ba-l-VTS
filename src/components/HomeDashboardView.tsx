import React, { useEffect, useMemo, useState } from 'react';
import {
  Compass,
  FolderPlus,
  Play,
  ShieldCheck,
  Lock,
  Trash2,
  Layers,
  Sparkles,
  HardDrive,
  Activity,
  BarChart3,
  ArrowRight,
  EyeOff,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type { AppTab, VideoArchiveItem } from '../types';
import { formatBytes, formatDuration } from '../lib/vaultStorage';
import { CrystalButton } from './CrystalButton';
import { AuthPanel } from './AuthPanel';

export interface GuideTargetAction {
  stepId: string;
  title: string;
  tab: AppTab;
  studioSubTab?: 'vts' | 'canva' | 'text' | 'obfuscate';
  focusIntake?: boolean;
  openPro?: boolean;
}

interface HomeDashboardViewProps {
  items: VideoArchiveItem[];
  user: User | null;
  authReady: boolean;
  canvaCoupled: boolean;
  proActive: boolean;
  guideDismissed: boolean;
  onToggleCanvaCoupled: () => void;
  onToggleGuideDismissed: (dismissed: boolean) => void;
  onLaunchGuideStep: (action: GuideTargetAction) => void;
  onNavigateDirect: (tab: AppTab) => void;
}

export const GUIDE_OPPORTUNITIES: Array<
  GuideTargetAction & { description: string; badgeText: string; icon: 'archive' | 'play' | 'vts' | 'canva' | 'obfuscate' | 'cleanup' | 'pro' }
> = [
  {
    stepId: 'step-archive',
    title: 'Enviar y Clasificar con IA',
    description:
      'Pega un enlace (Facebook, X, Dropbox) o sube un video local. La aplicación detecta el tema y lo archiva sola.',
    badgeText: 'Archivo',
    tab: 'archive',
    focusIntake: true,
    icon: 'archive',
  },
  {
    stepId: 'step-play',
    title: 'Pedir Reproducción por Tema',
    description:
      'Escribe lo que buscas (ej: "las puertas y 52 días" o "N8N") y la app abre y reproduce el video exacto.',
    badgeText: 'Reproductor',
    tab: 'player',
    icon: 'play',
  },
  {
    stepId: 'step-vts',
    title: 'Poner Cuño Marca de Agua VTS',
    description:
      'Estampa el sello circular, notarial o diagonal VTS sobre tus videos locales y expórtalos a tu bóveda.',
    badgeText: 'Estudio VTS',
    tab: 'studio',
    studioSubTab: 'vts',
    icon: 'vts',
  },
  {
    stepId: 'step-canva',
    title: 'Acople Opcional Canva y Diseños',
    description:
      'Activa el acoplamiento de Canva cuando lo necesites para añadir marcos, letras, PNG/SVG y efectos.',
    badgeText: 'Canva Opcional',
    tab: 'studio',
    studioSubTab: 'canva',
    icon: 'canva',
  },
  {
    stepId: 'step-obfuscate',
    title: 'Ofuscar la Ofuscación',
    description:
      'Protege el video con permutación de bloques por llave o malla anti-IA y verifica firmas VTS cifradas.',
    badgeText: 'Protección',
    tab: 'studio',
    studioSubTab: 'obfuscate',
    icon: 'obfuscate',
  },
  {
    stepId: 'step-cleanup',
    title: 'Limpieza Manual por Peso y Duración',
    description:
      'Inspecciona parte del contenido, duración exacta y MB ocupados antes de liberar espacio manualmente.',
    badgeText: 'Limpieza',
    tab: 'cleanup',
    icon: 'cleanup',
  },
];

export const HomeDashboardView: React.FC<HomeDashboardViewProps> = ({
  items,
  user,
  authReady,
  canvaCoupled,
  proActive,
  guideDismissed,
  onToggleCanvaCoupled,
  onToggleGuideDismissed,
  onLaunchGuideStep,
  onNavigateDirect,
}) => {
  const [storageEstimate, setStorageEstimate] = useState<{ usage: number; quota: number } | null>(null);

  useEffect(() => {
    if (navigator.storage?.estimate) {
      navigator.storage
        .estimate()
        .then((est) => setStorageEstimate({ usage: est.usage ?? 0, quota: est.quota ?? 0 }))
        .catch(() => {});
    }
  }, [items]);

  const metrics = useMemo(() => {
    let totalBlobBytes = 0;
    let totalMetaBytes = 0;
    let totalDurationSec = 0;
    let localBlobs = 0;
    let vtsStampedCount = 0;
    let obfuscatedCount = 0;

    const topicMap = new Map<string, { count: number; bytes: number; duration: number }>();
    const dayCounts = new Map<string, number>();

    for (const item of items) {
      const bytes = item.blobSizeBytes + item.metadataSizeBytes;
      totalBlobBytes += item.blobSizeBytes;
      totalMetaBytes += item.metadataSizeBytes;
      totalDurationSec += item.durationSec;
      if (item.hasLocalBlob) localBlobs += 1;
      if (item.vtsStamped) vtsStampedCount += 1;
      if (item.obfuscatedPayload || (item.obfuscationMode && item.obfuscationMode !== 'none')) {
        obfuscatedCount += 1;
      }

      const prevTopic = topicMap.get(item.topic) ?? { count: 0, bytes: 0, duration: 0 };
      topicMap.set(item.topic, {
        count: prevTopic.count + 1,
        bytes: prevTopic.bytes + bytes,
        duration: prevTopic.duration + item.durationSec,
      });

      const dayKey = item.createdAt.slice(0, 10);
      dayCounts.set(dayKey, (dayCounts.get(dayKey) ?? 0) + 1);
    }

    const topicList = Array.from(topicMap.entries())
      .map(([topic, data]) => ({ topic, ...data }))
      .sort((a, b) => b.count - a.count);

    const frequencyDays = Array.from(dayCounts.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .slice(-7);

    const totalBytes = totalBlobBytes + totalMetaBytes;
    const quotaBytes = storageEstimate?.quota || 1;
    const usedRatioPct = Math.min(100, Math.max(1, (totalBytes / quotaBytes) * 100));

    return {
      totalItems: items.length,
      totalBytes,
      totalBlobBytes,
      totalMetaBytes,
      totalDurationSec,
      localBlobs,
      linkOnlyCount: items.length - localBlobs,
      vtsStampedCount,
      obfuscatedCount,
      topicList,
      frequencyDays,
      usedRatioPct,
    };
  }, [items, storageEstimate]);

  const maxTopicCount = metrics.topicList[0]?.count || 1;
  const maxDayCount = Math.max(1, ...metrics.frequencyDays.map((d) => d[1]));

  return (
    <div className="space-y-8">
      {/* Top Hero Header & Quick Client Controls */}
      <section className="rounded-xl border border-[#232D3F] bg-[#131924] p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <h1 className="text-2xl md:text-3xl font-semibold tracking-tight text-slate-50">
              Centro de Control y Guía de Creación VTS
            </h1>
            <p className="text-sm text-slate-400 leading-relaxed">
              Explora tus métricas ergonómicas de contenido, frecuencias y almacenamiento, acopla Canva si lo necesitas o salta directo a cualquier módulo de trabajo.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Explicit Client Canva Coupling Crystal Button with LED */}
            <CrystalButton
              type="button"
              ledState={canvaCoupled ? 'active' : 'standby'}
              ledColor="sky"
              activeHighlight={canvaCoupled}
              onClick={onToggleCanvaCoupled}
            >
              <Layers className="w-3.5 h-3.5 text-sky-300" />
              <span>{canvaCoupled ? 'Canva Acoplado' : 'Acoplar Canva (Opcional)'}</span>
            </CrystalButton>

            {/* Dismiss or Reopen Guide Crystal Button */}
            <CrystalButton
              type="button"
              ledState={!guideDismissed ? 'active' : 'standby'}
              ledColor="amber"
              onClick={() => onToggleGuideDismissed(!guideDismissed)}
            >
              {guideDismissed ? (
                <>
                  <Compass className="w-3.5 h-3.5 text-amber-300" />
                  <span>Mostrar Guía</span>
                </>
              ) : (
                <>
                  <EyeOff className="w-3.5 h-3.5 text-slate-300" />
                  <span>Prescindir de guía</span>
                </>
              )}
            </CrystalButton>

            <CrystalButton
              type="button"
              ledState="active"
              ledColor="emerald"
              onClick={() => onNavigateDirect('archive')}
            >
              <span>Entrar directo al Archivo</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </CrystalButton>
          </div>
        </div>
      </section>

      {/* Interactive User Guide Grid (Hideable / Prescindible) */}
      {!guideDismissed && (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-100 flex items-center gap-2">
                <Compass className="w-4 h-4 text-amber-400" />
                <span>Guía Interactiva de Oportunidades</span>
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Haz clic en cualquier tarjeta para ir al lugar exacto; la guía quedará flotando en la esquina por si deseas saltar a otro paso.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {GUIDE_OPPORTUNITIES.map((op) => {
              const isCanvaDisabled = op.stepId === 'step-canva' && !canvaCoupled;
              return (
                <div
                  key={op.stepId}
                  className="rounded-xl border border-[#232D3F] bg-[#131924] p-5 flex flex-col justify-between gap-4 hover:border-slate-600 transition-colors"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs text-slate-400">
                      <span className="text-amber-400 font-medium">{op.badgeText}</span>
                      {op.stepId === 'step-canva' && (
                        <span className="font-mono-tabular text-[11px]">
                          {canvaCoupled ? 'Acoplado' : 'Opcional'}
                        </span>
                      )}
                    </div>
                    <h3 className="text-base font-semibold text-slate-100">{op.title}</h3>
                    <p className="text-xs text-slate-400 leading-relaxed">{op.description}</p>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#232D3F]">
                    <CrystalButton
                      type="button"
                      ledState={isCanvaDisabled ? 'standby' : 'active'}
                      ledColor={op.stepId === 'step-obfuscate' || op.stepId === 'step-canva' ? 'sky' : 'amber'}
                      onClick={() => onLaunchGuideStep(op)}
                      className="w-full justify-between"
                    >
                      <span className="flex items-center gap-2">
                        {op.icon === 'archive' && <FolderPlus className="w-3.5 h-3.5 text-amber-300" />}
                        {op.icon === 'play' && <Play className="w-3.5 h-3.5 text-emerald-300" />}
                        {op.icon === 'vts' && <ShieldCheck className="w-3.5 h-3.5 text-amber-300" />}
                        {op.icon === 'canva' && <Layers className="w-3.5 h-3.5 text-sky-300" />}
                        {op.icon === 'obfuscate' && <Lock className="w-3.5 h-3.5 text-sky-300" />}
                        {op.icon === 'cleanup' && <Trash2 className="w-3.5 h-3.5 text-rose-300" />}
                        <span>
                          {isCanvaDisabled ? 'Acoplar e ir a Diseño' : `Ir a ${op.badgeText}`}
                        </span>
                      </span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </CrystalButton>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Ergonomic Dashboard + Auth Split */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left 8 Columns: Ergonomic Content, Frequencies, Storage & Cleanup Dashboard */}
        <div className="xl:col-span-8 space-y-5">
          {/* 4 KPI Summary Cards */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="rounded-xl border border-[#232D3F] bg-[#131924] p-4">
              <div className="text-xs text-slate-400">Contenido archivado</div>
              <div className="text-2xl font-semibold font-mono-tabular text-slate-50 mt-1.5">
                {metrics.totalItems}
              </div>
              <div className="text-[11px] text-slate-400 mt-1 font-mono-tabular">
                {metrics.localBlobs} locales · {metrics.linkOnlyCount} enlaces
              </div>
            </div>

            <div className="rounded-xl border border-[#232D3F] bg-[#131924] p-4">
              <div className="text-xs text-slate-400">Uso de almacenamiento</div>
              <div className="text-2xl font-semibold font-mono-tabular text-slate-50 mt-1.5">
                {formatBytes(metrics.totalBytes)}
              </div>
              <div className="text-[11px] text-slate-400 mt-1 font-mono-tabular">
                {storageEstimate ? `Cuota ${formatBytes(storageEstimate.quota)}` : 'IndexedDB local'}
              </div>
            </div>

            <div className="rounded-xl border border-[#232D3F] bg-[#131924] p-4">
              <div className="text-xs text-slate-400">Duración acumulada</div>
              <div className="text-2xl font-semibold font-mono-tabular text-slate-50 mt-1.5">
                {formatDuration(metrics.totalDurationSec)}
              </div>
              <div className="text-[11px] text-slate-400 mt-1 font-mono-tabular">
                {metrics.vtsStampedCount} con cuño VTS
              </div>
            </div>

            <div className="rounded-xl border border-[#232D3F] bg-[#131924] p-4">
              <div className="text-xs text-slate-400">Protección y limpieza</div>
              <div className="text-2xl font-semibold font-mono-tabular text-slate-50 mt-1.5">
                {metrics.obfuscatedCount}
              </div>
              <div className="text-[11px] text-slate-400 mt-1 font-mono-tabular">
                ofuscados · {metrics.localBlobs} limpiables
              </div>
            </div>
          </div>

          {/* Content Topics & Archiving Frequencies */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {/* Content Breakdown by Topic */}
            <div className="rounded-xl border border-[#232D3F] bg-[#131924] p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-100 flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-amber-400" />
                  <span>Contenido por Tema</span>
                </h3>
                <span className="font-mono-tabular text-xs text-slate-400">
                  {metrics.topicList.length} temas
                </span>
              </div>

              <div className="space-y-3">
                {metrics.topicList.map((entry) => {
                  const widthPct = Math.round((entry.count / maxTopicCount) * 100);
                  return (
                    <div key={entry.topic} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-200 font-medium">{entry.topic}</span>
                        <span className="font-mono-tabular text-slate-400">
                          {entry.count} · {formatBytes(entry.bytes)}
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-[#0B0F17] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-amber-500 transition-all duration-300"
                          style={{ width: `${widthPct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Archiving Frequencies & Storage Health */}
            <div className="rounded-xl border border-[#232D3F] bg-[#131924] p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-100 flex items-center gap-2">
                  <Activity className="w-4 h-4 text-sky-400" />
                  <span>Frecuencia de Archivo y Limpieza</span>
                </h3>
                <span className="font-mono-tabular text-xs text-slate-400">Últimos días</span>
              </div>

              <div className="flex items-end gap-2 h-28 pt-2">
                {metrics.frequencyDays.map(([day, count]) => {
                  const heightPct = Math.max(18, Math.round((count / maxDayCount) * 100));
                  return (
                    <div key={day} className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end">
                      <span className="font-mono-tabular text-[10px] text-slate-400">{count}</span>
                      <div
                        className="w-full rounded-t bg-sky-500/80 transition-all"
                        style={{ height: `${heightPct}%` }}
                      />
                      <span className="font-mono-tabular text-[10px] text-slate-500">
                        {day.slice(5)}
                      </span>
                    </div>
                  );
                })}
              </div>

              <div className="pt-3 border-t border-[#232D3F] space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-300 flex items-center gap-1.5">
                    <HardDrive className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Salud de almacenamiento</span>
                  </span>
                  <span className="font-mono-tabular text-slate-400">
                    {formatBytes(metrics.totalBlobBytes)} en videos
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 pt-1">
                  <CrystalButton
                    type="button"
                    ledState={metrics.localBlobs > 0 ? 'active' : 'standby'}
                    ledColor="amber"
                    onClick={() => onNavigateDirect('cleanup')}
                  >
                    <Trash2 className="w-3.5 h-3.5 text-amber-300" />
                    <span>Auditar y Limpiar ({metrics.localBlobs} pesados)</span>
                  </CrystalButton>

                  <CrystalButton
                    type="button"
                    ledState={proActive ? 'active' : 'standby'}
                    ledColor="emerald"
                    onClick={() => onNavigateDirect('studio')}
                  >
                    <Sparkles className="w-3.5 h-3.5 text-emerald-300" />
                    <span>{proActive ? 'Estudio Pro Listo' : 'Abrir Estudio VTS'}</span>
                  </CrystalButton>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right 4 Columns: Google & Email Authentication */}
        <div className="xl:col-span-4 space-y-4">
          <AuthPanel user={user} authReady={authReady} />
        </div>
      </section>
    </div>
  );
};
