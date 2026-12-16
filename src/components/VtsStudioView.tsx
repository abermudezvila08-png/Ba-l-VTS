import React, { useEffect, useRef, useState } from 'react';
import {
  Upload,
  Sparkles,
  ShieldCheck,
  Lock,
  Unlock,
  Layers,
  Type,
  Sliders,
  Download,
  Play,
  Pause,
  Save,
  Image as ImageIcon,
  Check,
  RefreshCw,
} from 'lucide-react';
import type {
  CanvaOverlayLayer,
  EditorSettings,
  EffectPreset,
  ObfuscationMode,
  ProAiEditPlan,
  VideoArchiveItem,
  WatermarkPosition,
  WatermarkStyle,
} from '../types';
import { formatBytes, formatDuration, getVideoBlob } from '../lib/vaultStorage';
import {
  applyAntiAiLattice,
  deobfuscateVtsMetadata,
  obfuscateVtsMetadata,
  transformCanvasTiles,
} from '../lib/obfuscation';
import { CrystalButton } from './CrystalButton';

interface VtsStudioViewProps {
  selectedItem: VideoArchiveItem | null;
  allItems: VideoArchiveItem[];
  proActive: boolean;
  canvaCoupled: boolean;
  initialSubTab?: 'vts' | 'canva' | 'text' | 'obfuscate';
  onToggleCanvaCoupled: () => void;
  onSelectItem: (item: VideoArchiveItem) => void;
  onOpenProModal: (item?: VideoArchiveItem) => void;
  onSaveExportedVideo: (payload: {
    baseItem: VideoArchiveItem | null;
    blob: Blob;
    durationSec: number;
    title: string;
    topic: string;
    summary: string;
    vtsSignature: string;
    obfuscatedPayload?: string;
    obfuscationMode: ObfuscationMode;
    obfuscationKeyHint?: string;
    thumbnailDataUrl: string;
  }) => Promise<void>;
}

const BUILTIN_DESIGN_OVERLAYS: CanvaOverlayLayer[] = [
  {
    id: 'canva-editorial-frame',
    name: 'Marco Editorial Canva',
    source: 'Canva Template',
    previewUrl: '/src/assets/images/canva_overlay_badge_1797402578951.jpg',
    opacity: 0.28,
    scale: 1,
    xPercent: 50,
    yPercent: 50,
  },
  {
    id: 'svg-lower-third-amber',
    name: 'Barra Inferior Dorada',
    source: 'SVG Vector',
    svgMarkup: `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="120" viewBox="0 0 800 120"><rect x="20" y="20" width="760" height="80" rx="8" fill="#0B0F17" fill-opacity="0.78" stroke="#F59E0B" stroke-width="2"/><rect x="20" y="20" width="12" height="80" rx="4" fill="#F59E0B"/></svg>`,
    opacity: 0.92,
    scale: 0.88,
    xPercent: 50,
    yPercent: 84,
  },
  {
    id: 'svg-broadcast-corners',
    name: 'Esquinas Cinemáticas',
    source: 'Editorial Frame',
    svgMarkup: `<svg xmlns="http://www.w3.org/2000/svg" width="960" height="540" viewBox="0 0 960 540"><g stroke="#F8FAFC" stroke-width="3" fill="none" opacity="0.85"><path d="M36 86 V36 H86"/><path d="M874 36 H924 V86"/><path d="M36 454 V504 H86"/><path d="M874 504 H924 V454"/></g></svg>`,
    opacity: 0.85,
    scale: 1,
    xPercent: 50,
    yPercent: 50,
  },
  {
    id: 'svg-badge-crest',
    name: 'Emblema Escudo Dorada',
    source: 'SVG Vector',
    svgMarkup: `<svg xmlns="http://www.w3.org/2000/svg" width="180" height="180" viewBox="0 0 180 180"><circle cx="90" cy="90" r="76" fill="#0B0F17" fill-opacity="0.75" stroke="#F59E0B" stroke-width="4"/><circle cx="90" cy="90" r="62" fill="none" stroke="#F59E0B" stroke-width="1.5" stroke-dasharray="6 4"/><text x="90" y="98" text-anchor="middle" fill="#F8FAFC" font-family="sans-serif" font-size="28" font-weight="bold">STUDIO</text></svg>`,
    opacity: 0.9,
    scale: 0.35,
    xPercent: 14,
    yPercent: 18,
  },
];

const DEFAULT_SETTINGS: EditorSettings = {
  effectPreset: 'cinematic',
  brightness: 102,
  contrast: 108,
  saturation: 106,
  vignette: 28,
  vtsEnabled: true,
  vtsStyle: 'seal',
  vtsPosition: 'bottom-right',
  vtsOpacity: 0.85,
  vtsScale: 1,
  vtsSubLabel: 'ARCHIVO VERIFICADO',
  obfuscationMode: 'anti-ai-lattice',
  obfuscationKey: 'VTS-2026-KEY',
  obfuscateMetadata: true,
  headlineText: '',
  headlineColor: '#F8FAFC',
  subtitle: {
    id: 'sub-1',
    text: '',
    fontFamily: 'Outfit',
    fontSize: 28,
    color: '#FFFFFF',
    bgEnabled: true,
    yPercent: 84,
  },
  activeOverlay: null,
};

export const VtsStudioView: React.FC<VtsStudioViewProps> = ({
  selectedItem,
  allItems,
  proActive,
  canvaCoupled,
  initialSubTab,
  onToggleCanvaCoupled,
  onSelectItem,
  onOpenProModal,
  onSaveExportedVideo,
}) => {
  const [studioTab, setStudioTab] = useState<'vts' | 'canva' | 'text' | 'obfuscate'>(
    initialSubTab ?? 'vts'
  );
  const [settings, setSettings] = useState<EditorSettings>(DEFAULT_SETTINGS);
  const [localVideoFile, setLocalVideoFile] = useState<File | null>(null);
  const [localVideoUrl, setLocalVideoUrl] = useState<string | null>(null);
  const [sourceMode, setSourceMode] = useState<'video' | 'canvas-demo'>('canvas-demo');
  const [isPlaying, setIsPlaying] = useState(true);
  const [isRecording, setIsRecording] = useState(false);
  const [recordProgress, setRecordProgress] = useState(0);
  const [exportSuccessMsg, setExportSuccessMsg] = useState<string | null>(null);
  const [lastExportBlobUrl, setLastExportBlobUrl] = useState<string | null>(null);
  const [exportTitle, setExportTitle] = useState('');

  // Canva API status & custom overlay assets
  const [canvaConnected, setCanvaConnected] = useState(false);
  const [overlayLibrary, setOverlayLibrary] = useState<CanvaOverlayLayer[]>(BUILTIN_DESIGN_OVERLAYS);
  const [overlayImagesMap, setOverlayImagesMap] = useState<Record<string, HTMLImageElement>>({});

  // AI Edit Plan state
  const [aiGoalPrompt, setAiGoalPrompt] = useState('');
  const [isGeneratingPlan, setIsGeneratingPlan] = useState(false);
  const [aiPlan, setAiPlan] = useState<ProAiEditPlan | null>(null);

  // De-obfuscation inspector
  const [inspectToken, setInspectToken] = useState('');
  const [inspectKey, setInspectKey] = useState('VTS-2026-KEY');
  const [inspectResult, setInspectResult] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const bgImgRef = useRef<HTMLImageElement | null>(null);
  const tickRef = useRef(0);

  // Sync initialSubTab when navigated from interactive guide
  useEffect(() => {
    if (initialSubTab) {
      setStudioTab(initialSubTab);
    }
  }, [initialSubTab]);

  // Clear Canva overlay when user decouples Canva
  useEffect(() => {
    if (!canvaCoupled && settings.activeOverlay) {
      setSettings((prev) => ({ ...prev, activeOverlay: null }));
    }
  }, [canvaCoupled, settings.activeOverlay]);

  // Check Canva API status only when coupled
  useEffect(() => {
    if (!canvaCoupled) {
      setCanvaConnected(false);
      return;
    }
    fetch('/api/canva/status')
      .then((r) => r.json())
      .then((data) => setCanvaConnected(Boolean(data?.connected)))
      .catch(() => setCanvaConnected(false));
  }, [canvaCoupled]);

  // Preload overlay image elements when library changes
  useEffect(() => {
    for (const layer of overlayLibrary) {
      if (overlayImagesMap[layer.id]) continue;
      const img = new Image();
      img.crossOrigin = 'anonymous';
      if (layer.previewUrl) {
        img.src = layer.previewUrl;
      } else if (layer.svgMarkup) {
        img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(layer.svgMarkup)}`;
      }
      img.onload = () => {
        setOverlayImagesMap((prev) => ({ ...prev, [layer.id]: img }));
      };
    }
  }, [overlayLibrary, overlayImagesMap]);

  // Sync selected archive item into Studio
  useEffect(() => {
    let urlToRevoke: string | null = null;
    setExportSuccessMsg(null);
    setAiPlan(null);

    if (selectedItem) {
      setExportTitle(`${selectedItem.title} (VTS)`);
      setSettings((prev) => ({
        ...prev,
        headlineText: prev.headlineText || selectedItem.title.slice(0, 42),
      }));

      if (selectedItem.thumbnailUrl) {
        const bg = new Image();
        bg.crossOrigin = 'anonymous';
        bg.src = selectedItem.thumbnailUrl;
        bg.onload = () => {
          bgImgRef.current = bg;
        };
      } else {
        bgImgRef.current = null;
      }

      if (selectedItem.hasLocalBlob && !localVideoFile) {
        getVideoBlob(selectedItem.id).then((blob) => {
          if (blob) {
            urlToRevoke = URL.createObjectURL(blob);
            setLocalVideoUrl(urlToRevoke);
            setSourceMode('video');
          } else {
            setSourceMode('canvas-demo');
          }
        });
      } else if (!localVideoFile) {
        setLocalVideoUrl(null);
        setSourceMode('canvas-demo');
      }
    }

    return () => {
      if (urlToRevoke) URL.revokeObjectURL(urlToRevoke);
    };
  }, [selectedItem]);

  const handleUploadLocalVideo = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (localVideoUrl && localVideoUrl.startsWith('blob:')) {
      URL.revokeObjectURL(localVideoUrl);
    }
    const url = URL.createObjectURL(file);
    setLocalVideoFile(file);
    setLocalVideoUrl(url);
    setSourceMode('video');
    setExportTitle(file.name.replace(/\.[^.]+$/, '') + ' (VTS)');
  };

  const handleUploadCanvaOverlay = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) return;
      const customLayer: CanvaOverlayLayer = {
        id: `custom-${Date.now()}`,
        name: file.name.replace(/\.[^.]+$/, ''),
        source: 'Local PNG/SVG',
        previewUrl: dataUrl,
        opacity: 0.9,
        scale: 0.45,
        xPercent: 50,
        yPercent: 50,
      };
      setOverlayLibrary((prev) => [customLayer, ...prev]);
      setSettings((prev) => ({ ...prev, activeOverlay: customLayer }));
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  // Real-time Studio Canvas Compositor Loop
  useEffect(() => {
    let rafId = 0;

    const drawVtsStamp = (ctx: CanvasRenderingContext2D, w: number, h: number) => {
      if (!settings.vtsEnabled) return;
      ctx.save();
      ctx.globalAlpha = settings.vtsOpacity;

      const scale = settings.vtsScale;
      const pad = 34;
      let cx = w - 110 * scale - pad;
      let cy = h - 54 * scale - pad;

      if (settings.vtsPosition === 'top-left') {
        cx = 110 * scale + pad;
        cy = 54 * scale + pad;
      } else if (settings.vtsPosition === 'top-right') {
        cx = w - 110 * scale - pad;
        cy = 54 * scale + pad;
      } else if (settings.vtsPosition === 'bottom-left') {
        cx = 110 * scale + pad;
        cy = h - 54 * scale - pad;
      } else if (settings.vtsPosition === 'center') {
        cx = w / 2;
        cy = h / 2;
      }

      if (settings.vtsStyle === 'diagonal') {
        ctx.translate(w / 2, h / 2);
        ctx.rotate(-0.42);
        ctx.font = `700 ${Math.round(32 * scale)}px Outfit, sans-serif`;
        ctx.fillStyle = 'rgba(245, 158, 11, 0.35)';
        ctx.textAlign = 'center';
        for (let y = -h; y <= h; y += 160) {
          for (let x = -w; x <= w; x += 280) {
            ctx.fillText('VTS', x, y);
          }
        }
      } else if (settings.vtsStyle === 'seal') {
        const r = 46 * scale;
        ctx.translate(cx, cy);
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(11, 15, 23, 0.78)';
        ctx.fill();
        ctx.lineWidth = 3 * scale;
        ctx.strokeStyle = '#F59E0B';
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(0, 0, r - 6 * scale, 0, Math.PI * 2);
        ctx.lineWidth = 1.2 * scale;
        ctx.setLineDash([4 * scale, 3 * scale]);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.fillStyle = '#F8FAFC';
        ctx.font = `700 ${Math.round(24 * scale)}px Outfit, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('VTS', 0, -4 * scale);

        ctx.fillStyle = '#F59E0B';
        ctx.font = `600 ${Math.round(8 * scale)}px "JetBrains Mono", monospace`;
        ctx.fillText((settings.vtsSubLabel || 'OFICIAL').slice(0, 14), 0, 18 * scale);
      } else if (settings.vtsStyle === 'notarial') {
        const bw = 200 * scale;
        const bh = 66 * scale;
        ctx.translate(cx - bw / 2, cy - bh / 2);
        ctx.fillStyle = 'rgba(11, 15, 23, 0.84)';
        ctx.strokeStyle = '#F59E0B';
        ctx.lineWidth = 2 * scale;
        ctx.fillRect(0, 0, bw, bh);
        ctx.strokeRect(0, 0, bw, bh);

        ctx.fillStyle = '#F59E0B';
        ctx.font = `700 ${Math.round(20 * scale)}px Outfit, sans-serif`;
        ctx.fillText('CUÑO VTS', 14 * scale, 28 * scale);

        ctx.fillStyle = '#CBD5E1';
        ctx.font = `500 ${Math.round(10 * scale)}px "JetBrains Mono", monospace`;
        ctx.fillText((settings.vtsSubLabel || '2026-SEAL').slice(0, 22), 14 * scale, 48 * scale);
      } else {
        // corner clean badge
        ctx.translate(cx, cy);
        ctx.fillStyle = 'rgba(11, 15, 23, 0.72)';
        const bw = 118 * scale;
        const bh = 42 * scale;
        ctx.fillRect(-bw / 2, -bh / 2, bw, bh);
        ctx.strokeStyle = 'rgba(245, 158, 11, 0.85)';
        ctx.lineWidth = 1.5 * scale;
        ctx.strokeRect(-bw / 2, -bh / 2, bw, bh);

        ctx.fillStyle = '#F8FAFC';
        ctx.font = `700 ${Math.round(20 * scale)}px Outfit, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('VTS', 0, 1);
      }

      ctx.restore();
    };

    const render = () => {
      const canvas = canvasRef.current;
      if (!canvas) {
        rafId = requestAnimationFrame(render);
        return;
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const w = canvas.width;
      const h = canvas.height;
      tickRef.current += 1;

      // Build CSS filter from preset + sliders
      let presetFilter = '';
      if (settings.effectPreset === 'cinematic') presetFilter = 'contrast(112%) saturate(118%) sepia(8%)';
      if (settings.effectPreset === 'editorial') presetFilter = 'contrast(106%) saturate(88%)';
      if (settings.effectPreset === 'noir') presetFilter = 'grayscale(100%) contrast(125%)';
      if (settings.effectPreset === 'golden') presetFilter = 'sepia(32%) saturate(135%) brightness(104%)';
      if (settings.effectPreset === 'crisp') presetFilter = 'contrast(116%) brightness(105%) saturate(110%)';

      ctx.save();
      ctx.filter = `${presetFilter} brightness(${settings.brightness}%) contrast(${settings.contrast}%) saturate(${settings.saturation}%)`.trim();

      const video = videoRef.current;
      if (sourceMode === 'video' && video && video.readyState >= 2) {
        ctx.drawImage(video, 0, 0, w, h);
      } else {
        // Animated Studio Canvas Backdrop
        const grad = ctx.createLinearGradient(0, 0, w, h);
        grad.addColorStop(0, '#0E1726');
        grad.addColorStop(0.55, '#162033');
        grad.addColorStop(1, '#090D16');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);

        if (bgImgRef.current) {
          ctx.globalAlpha = 0.72;
          ctx.drawImage(bgImgRef.current, 0, 0, w, h);
          ctx.globalAlpha = 1;
        } else {
          // Subtle moving ambient light sweep
          const sweepX = ((tickRef.current * 2) % (w + 300)) - 150;
          const radial = ctx.createRadialGradient(sweepX, h * 0.4, 20, sweepX, h * 0.4, 340);
          radial.addColorStop(0, 'rgba(245, 158, 11, 0.22)');
          radial.addColorStop(1, 'rgba(245, 158, 11, 0)');
          ctx.fillStyle = radial;
          ctx.fillRect(0, 0, w, h);
        }
      }
      ctx.restore();

      // Vignette overlay
      if (settings.vignette > 0) {
        const vGrad = ctx.createRadialGradient(w / 2, h / 2, w * 0.25, w / 2, h / 2, w * 0.72);
        vGrad.addColorStop(0, 'rgba(0,0,0,0)');
        vGrad.addColorStop(1, `rgba(0,0,0,${(settings.vignette / 100) * 0.85})`);
        ctx.fillStyle = vGrad;
        ctx.fillRect(0, 0, w, h);
      }

      // Canva / Design Overlay Layer (only when Canva coupling is enabled by client)
      if (canvaCoupled && settings.activeOverlay) {
        const img = overlayImagesMap[settings.activeOverlay.id];
        if (img) {
          ctx.save();
          ctx.globalAlpha = settings.activeOverlay.opacity;
          const targetW = w * settings.activeOverlay.scale;
          const aspect = img.naturalHeight > 0 ? img.naturalWidth / img.naturalHeight : 1;
          const targetH = targetW / aspect;
          const dx = (w * settings.activeOverlay.xPercent) / 100 - targetW / 2;
          const dy = (h * settings.activeOverlay.yPercent) / 100 - targetH / 2;
          ctx.drawImage(img, dx, dy, targetW, targetH);
          ctx.restore();
        }
      }

      // Headline text overlay
      if (settings.headlineText.trim()) {
        ctx.save();
        ctx.font = '700 30px Outfit, sans-serif';
        ctx.fillStyle = 'rgba(11, 15, 23, 0.65)';
        const textWidth = ctx.measureText(settings.headlineText).width;
        ctx.fillRect(36, 32, textWidth + 32, 48);
        ctx.fillStyle = settings.headlineColor;
        ctx.textBaseline = 'middle';
        ctx.fillText(settings.headlineText, 52, 56);
        ctx.restore();
      }

      // Subtitle / Lyrics ("Letras")
      if (settings.subtitle.text.trim()) {
        ctx.save();
        const sub = settings.subtitle;
        ctx.font = `600 ${sub.fontSize}px ${sub.fontFamily}, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const yPos = (h * sub.yPercent) / 100;
        const metrics = ctx.measureText(sub.text);
        if (sub.bgEnabled) {
          ctx.fillStyle = 'rgba(7, 10, 16, 0.78)';
          ctx.fillRect(w / 2 - metrics.width / 2 - 20, yPos - sub.fontSize * 0.75, metrics.width + 40, sub.fontSize * 1.5);
        }
        ctx.fillStyle = sub.color;
        ctx.fillText(sub.text, w / 2, yPos);
        ctx.restore();
      }

      // Cuño Marca de Agua VTS
      drawVtsStamp(ctx, w, h);

      // Obfuscation / Counter-Obfuscation ("Ofuscar la Ofuscación")
      if (settings.obfuscationMode === 'anti-ai-lattice' || settings.obfuscationMode === 'hybrid') {
        applyAntiAiLattice(ctx, w, h, settings.obfuscationKey, tickRef.current);
      }
      if (settings.obfuscationMode === 'tile-scramble' || settings.obfuscationMode === 'hybrid') {
        transformCanvasTiles(ctx, w, h, settings.obfuscationKey, false);
      }

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [settings, sourceMode, overlayImagesMap, canvaCoupled]);

  const handleTogglePlay = () => {
    const video = videoRef.current;
    if (video && sourceMode === 'video') {
      if (video.paused) {
        video.play();
        setIsPlaying(true);
      } else {
        video.pause();
        setIsPlaying(false);
      }
    } else {
      setIsPlaying((p) => !p);
    }
  };

  const handleRunAiEditPlan = async () => {
    if (!proActive) {
      onOpenProModal(selectedItem ?? undefined);
      return;
    }
    setIsGeneratingPlan(true);
    try {
      const resp = await fetch('/api/pro/ai-edit-plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: selectedItem?.title || exportTitle || 'Video local',
          topic: selectedItem?.topic || 'General',
          summary: selectedItem?.summary || '',
          goalPrompt: aiGoalPrompt,
          durationSec: selectedItem?.durationSec || 15,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'No se pudo generar el plan.');
      const plan = data.plan as ProAiEditPlan;
      setAiPlan(plan);
      setSettings((prev) => ({
        ...prev,
        effectPreset: plan.effectPreset || 'cinematic',
        headlineText: plan.headlineOverlay || prev.headlineText,
        vtsSubLabel: plan.vtsSubLabel || prev.vtsSubLabel,
        subtitle: {
          ...prev.subtitle,
          text: plan.subtitleText || prev.subtitle.text,
        },
      }));
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Error al generar edición IA');
    } finally {
      setIsGeneratingPlan(false);
    }
  };

  const handleExportAndArchive = async () => {
    const canvas = canvasRef.current;
    if (!canvas || isRecording) return;

    setExportSuccessMsg(null);
    setIsRecording(true);
    setRecordProgress(0);

    try {
      const stream = canvas.captureStream(30);
      const video = videoRef.current;
      if (sourceMode === 'video' && video) {
        try {
          video.currentTime = 0;
          await video.play();
          const captureFn = (video as HTMLVideoElement & { captureStream?: () => MediaStream }).captureStream;
          if (typeof captureFn === 'function') {
            const vStream = captureFn.call(video);
            for (const track of vStream.getAudioTracks()) {
              stream.addTrack(track);
            }
          }
        } catch {
          // Continue with video-only canvas stream if audio capture blocked
        }
      }

      const mimeCandidate = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
        ? 'video/webm;codecs=vp9'
        : 'video/webm';
      const recorder = new MediaRecorder(stream, { mimeType: mimeCandidate });
      const chunks: BlobPart[] = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };

      const targetDurationMs =
        sourceMode === 'video' && video && Number.isFinite(video.duration) && video.duration > 0
          ? Math.min(Math.round(video.duration * 1000), 12000)
          : 5000;

      const startTime = Date.now();
      const progressTimer = setInterval(() => {
        const pct = Math.min(99, Math.round(((Date.now() - startTime) / targetDurationMs) * 100));
        setRecordProgress(pct);
      }, 150);

      await new Promise<void>((resolve) => {
        recorder.onstop = () => resolve();
        recorder.start(250);
        setTimeout(() => {
          if (recorder.state !== 'inactive') {
            recorder.stop();
          }
        }, targetDurationMs);
      });

      clearInterval(progressTimer);
      setRecordProgress(100);

      const finalBlob = new Blob(chunks, { type: 'video/webm' });
      const thumbnailDataUrl = canvas.toDataURL('image/jpeg', 0.82);

      if (lastExportBlobUrl) URL.revokeObjectURL(lastExportBlobUrl);
      const downloadUrl = URL.createObjectURL(finalBlob);
      setLastExportBlobUrl(downloadUrl);

      const vtsSignature = `VTS-${Date.now().toString(36).toUpperCase()}`;
      const obfuscatedPayload = settings.obfuscateMetadata
        ? obfuscateVtsMetadata(
            {
              vts: vtsSignature,
              title: exportTitle || selectedItem?.title || 'Video VTS',
              mode: settings.obfuscationMode,
              createdAt: new Date().toISOString(),
            },
            settings.obfuscationKey
          )
        : undefined;

      await onSaveExportedVideo({
        baseItem: selectedItem,
        blob: finalBlob,
        durationSec: Math.round(targetDurationMs / 1000),
        title: exportTitle.trim() || `${selectedItem?.title || 'Producción'} (Cuño VTS)`,
        topic: selectedItem?.topic || 'Diseño',
        summary: `Video procesado en Estudio VTS con cuño oficial (${settings.vtsStyle}), efecto ${settings.effectPreset} y protección ${settings.obfuscationMode}.`,
        vtsSignature,
        obfuscatedPayload,
        obfuscationMode: settings.obfuscationMode,
        obfuscationKeyHint: settings.obfuscationKey.slice(0, 4) + '***',
        thumbnailDataUrl,
      });

      setExportSuccessMsg(
        `Video renderizado (${formatBytes(finalBlob.size)}, ${Math.round(targetDurationMs / 1000)}s) y guardado en el archivo.`
      );
    } finally {
      setIsRecording(false);
    }
  };

  const handleInspectToken = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inspectToken.trim()) return;
    const res = deobfuscateVtsMetadata(inspectToken.trim(), inspectKey.trim());
    if (res.ok) {
      setInspectResult(JSON.stringify(res.data, null, 2));
    } else {
      setInspectResult(res.error);
    }
  };

  return (
    <div className="space-y-6">
      {/* Studio Top Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[#232D3F] pb-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-50">
            Estudio VTS — Editor Local, Canva y Ofuscación
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Sube videos locales o edita elementos del archivo, añade plantillas de diseño, letras, efectos, cuño VTS y capa de ofuscación.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedItem?.id || ''}
            onChange={(e) => {
              const found = allItems.find((i) => i.id === e.target.value);
              if (found) onSelectItem(found);
            }}
            className="h-10 px-3 rounded-lg bg-[#131924] border border-[#232D3F] text-xs text-slate-100 max-w-[230px]"
          >
            <option value="">Lienzo de Estudio (Demo)</option>
            {allItems.map((i) => (
              <option key={i.id} value={i.id}>
                {i.title}
              </option>
            ))}
          </select>

          <CrystalButton
            type="button"
            ledState={canvaCoupled ? 'active' : 'standby'}
            ledColor="sky"
            activeHighlight={canvaCoupled}
            onClick={onToggleCanvaCoupled}
          >
            <Layers className="w-3.5 h-3.5 text-sky-300" />
            <span>{canvaCoupled ? 'Canva Acoplado' : 'Acoplar Canva'}</span>
          </CrystalButton>

          <label className="h-9 px-3.5 rounded-lg backdrop-blur-md bg-white/[0.05] hover:bg-white/[0.11] border border-white/15 text-xs font-medium text-slate-100 flex items-center gap-2 cursor-pointer whitespace-nowrap">
            <span className={`w-2 h-2 rounded-full ${localVideoFile ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.85)]' : 'bg-slate-600/70'}`} />
            <Upload className="w-3.5 h-3.5 text-amber-400" />
            <span>{localVideoFile ? localVideoFile.name : 'Subir video local'}</span>
            <input type="file" accept="video/*" className="hidden" onChange={handleUploadLocalVideo} />
          </label>

          <CrystalButton
            type="button"
            ledState={isRecording ? 'busy' : 'active'}
            ledColor="amber"
            activeHighlight
            onClick={handleExportAndArchive}
            disabled={isRecording}
          >
            {isRecording ? (
              <>
                <RefreshCw className="w-3.5 h-3.5 animate-spin text-amber-300" />
                <span>Grabando {recordProgress}%</span>
              </>
            ) : (
              <>
                <Save className="w-3.5 h-3.5 text-amber-300" />
                <span>Exportar y Archivar</span>
              </>
            )}
          </CrystalButton>
        </div>
      </div>

      {/* Main Split: Canvas Stage (Left) + Studio Controls (Right) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-7 space-y-4">
          <div className="rounded-xl border border-[#232D3F] bg-[#070A10] overflow-hidden">
            {localVideoUrl && (
              <video
                ref={videoRef}
                src={localVideoUrl}
                loop
                muted
                playsInline
                autoPlay
                className="hidden"
              />
            )}
            <canvas
              ref={canvasRef}
              width={960}
              height={540}
              className="w-full aspect-video bg-black block"
            />
            <div className="px-4 py-3 bg-[#131924] border-t border-[#232D3F] flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleTogglePlay}
                  className="px-3.5 py-1.5 rounded-lg bg-[#1C2434] hover:bg-[#253044] text-xs font-medium text-slate-100 flex items-center gap-1.5 cursor-pointer"
                >
                  {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  <span>{isPlaying ? 'Pausar vista' : 'Reanudar'}</span>
                </button>
                <span className="text-xs text-slate-400 font-mono-tabular">
                  960×540 · {settings.vtsEnabled ? 'Cuño VTS activo' : 'Sin cuño'} · {settings.obfuscationMode}
                </span>
              </div>

              {lastExportBlobUrl && (
                <a
                  href={lastExportBlobUrl}
                  download={`${(exportTitle || 'video_vts').replace(/\s+/g, '_')}.webm`}
                  className="px-3.5 py-1.5 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-medium flex items-center gap-1.5 hover:bg-emerald-500/25"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Descargar .webm</span>
                </a>
              )}
            </div>
          </div>

          {exportSuccessMsg && (
            <div className="rounded-lg border border-emerald-500/30 bg-[#131924] px-4 py-3 text-xs text-emerald-300 flex items-center gap-2">
              <Check className="w-4 h-4 shrink-0" />
              <span>{exportSuccessMsg}</span>
            </div>
          )}

          {/* Pro AI Edit Assistant Strip */}
          <div className="rounded-xl border border-[#232D3F] bg-[#131924] p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-slate-100 flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-amber-400" />
                  <span>Asistente de Edición con IA (Función Paga Pro)</span>
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Describe el estilo o deja que la IA cree titular, letras, preset visual y recomendación de cortes.
                </p>
              </div>
              <span className="font-mono-tabular text-xs text-amber-400">
                {proActive ? 'Plan Pro Activo' : 'Requiere Pro'}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <input
                type="text"
                value={aiGoalPrompt}
                onChange={(e) => setAiGoalPrompt(e.target.value)}
                placeholder="Ej: estilo documental bíblico sobrio con subtítulos claros y cuño VTS"
                className="flex-1 h-10 px-3.5 rounded-lg bg-[#0B0F17] border border-[#232D3F] text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-500"
              />
              <button
                type="button"
                onClick={handleRunAiEditPlan}
                disabled={isGeneratingPlan}
                className="h-10 px-4 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{isGeneratingPlan ? 'Generando...' : proActive ? 'Aplicar Edición IA' : 'Activar Pro'}</span>
              </button>
            </div>

            {aiPlan && (
              <div className="pt-2 border-t border-[#232D3F] grid grid-cols-1 md:grid-cols-3 gap-2 text-xs">
                {aiPlan.cutRecommendations.slice(0, 3).map((cut, idx) => (
                  <div key={idx} className="p-2.5 rounded-lg bg-[#0B0F17] border border-[#232D3F]">
                    <div className="font-mono-tabular text-amber-400">{cut.timestamp} · {cut.action}</div>
                    <div className="text-slate-400 mt-0.5">{cut.reason}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right Inspector Sidebar */}
        <div className="xl:col-span-5 rounded-xl border border-[#232D3F] bg-[#131924] overflow-hidden">
          {/* Inspector Tabs */}
          <div className="grid grid-cols-4 border-b border-[#232D3F] bg-[#0F141D]">
            {(
              [
                { id: 'vts', label: 'Cuño VTS', icon: ShieldCheck },
                { id: 'canva', label: 'Canva/Diseño', icon: Layers },
                { id: 'text', label: 'Letras/Efecto', icon: Type },
                { id: 'obfuscate', label: 'Ofuscación', icon: Lock },
              ] as const
            ).map((t) => {
              const Icon = t.icon;
              const active = studioTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setStudioTab(t.id)}
                  className={`py-3 px-2 text-xs font-medium flex items-center justify-center gap-1.5 border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'border-amber-500 text-amber-400 bg-[#131924]'
                      : 'border-transparent text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{t.label}</span>
                </button>
              );
            })}
          </div>

          <div className="p-5 space-y-5 max-h-[600px] overflow-y-auto">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Nombre del archivo al exportar
              </label>
              <input
                type="text"
                value={exportTitle}
                onChange={(e) => setExportTitle(e.target.value)}
                placeholder="Título de salida"
                className="w-full h-9 px-3 rounded-lg bg-[#0B0F17] border border-[#232D3F] text-xs text-slate-100"
              />
            </div>

            {studioTab === 'vts' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-200">Activar Cuño Marca de Agua VTS</span>
                  <button
                    type="button"
                    onClick={() => setSettings((s) => ({ ...s, vtsEnabled: !s.vtsEnabled }))}
                    className={`px-3 py-1 rounded text-xs font-semibold cursor-pointer ${
                      settings.vtsEnabled
                        ? 'bg-amber-500 text-slate-950'
                        : 'bg-[#0B0F17] text-slate-400 border border-[#232D3F]'
                    }`}
                  >
                    {settings.vtsEnabled ? 'Activo' : 'Desactivado'}
                  </button>
                </div>

                <div>
                  <label className="block text-xs text-slate-400 mb-1.5">Diseño del cuño VTS</label>
                  <div className="grid grid-cols-2 gap-2">
                    {(
                      [
                        { id: 'seal', label: 'Sello Circular VTS' },
                        { id: 'notarial', label: 'Cuño Notarial VTS' },
                        { id: 'corner', label: 'Esquina Limpia VTS' },
                        { id: 'diagonal', label: 'Malla Diagonal VTS' },
                      ] as Array<{ id: WatermarkStyle; label: string }>
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setSettings((s) => ({ ...s, vtsStyle: opt.id }))}
                        className={`px-3 py-2 rounded-lg text-xs text-left border transition-colors cursor-pointer ${
                          settings.vtsStyle === opt.id
                            ? 'border-amber-500 bg-amber-500/10 text-amber-300 font-medium'
                            : 'border-[#232D3F] bg-[#0B0F17] text-slate-300'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-slate-400 mb-1.5">Posición</label>
                    <select
                      value={settings.vtsPosition}
                      onChange={(e) =>
                        setSettings((s) => ({ ...s, vtsPosition: e.target.value as WatermarkPosition }))
                      }
                      className="w-full h-9 px-2.5 rounded-lg bg-[#0B0F17] border border-[#232D3F] text-xs text-slate-100"
                    >
                      <option value="bottom-right">Inferior Derecha</option>
                      <option value="bottom-left">Inferior Izquierda</option>
                      <option value="top-right">Superior Derecha</option>
                      <option value="top-left">Superior Izquierda</option>
                      <option value="center">Centro</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs text-slate-400 mb-1.5">Sub-etiqueta del cuño</label>
                    <input
                      type="text"
                      value={settings.vtsSubLabel}
                      onChange={(e) => setSettings((s) => ({ ...s, vtsSubLabel: e.target.value }))}
                      className="w-full h-9 px-2.5 rounded-lg bg-[#0B0F17] border border-[#232D3F] text-xs text-slate-100"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="flex justify-between text-xs text-slate-400 mb-1">
                      <span>Opacidad</span>
                      <span className="font-mono-tabular">{Math.round(settings.vtsOpacity * 100)}%</span>
                    </label>
                    <input
                      type="range"
                      min={0.15}
                      max={1}
                      step={0.05}
                      value={settings.vtsOpacity}
                      onChange={(e) => setSettings((s) => ({ ...s, vtsOpacity: Number(e.target.value) }))}
                      className="w-full accent-amber-500"
                    />
                  </div>
                  <div>
                    <label className="flex justify-between text-xs text-slate-400 mb-1">
                      <span>Escala</span>
                      <span className="font-mono-tabular">{settings.vtsScale.toFixed(1)}×</span>
                    </label>
                    <input
                      type="range"
                      min={0.6}
                      max={1.8}
                      step={0.1}
                      value={settings.vtsScale}
                      onChange={(e) => setSettings((s) => ({ ...s, vtsScale: Number(e.target.value) }))}
                      className="w-full accent-amber-500"
                    />
                  </div>
                </div>
              </div>
            )}

            {studioTab === 'canva' && (
              !canvaCoupled ? (
                <div className="p-5 rounded-xl border border-white/15 bg-white/[0.03] backdrop-blur-md text-center space-y-3">
                  <Layers className="w-8 h-8 text-sky-400 mx-auto" />
                  <div className="text-sm font-semibold text-slate-100">
                    Acople de Canva Desactivado
                  </div>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    El acople de Canva es opcional para el cliente. Actívalo solo cuando quieras usar plantillas, marcos de diseño o importar gráficos PNG/SVG.
                  </p>
                  <CrystalButton
                    type="button"
                    ledState="standby"
                    ledColor="sky"
                    onClick={onToggleCanvaCoupled}
                    className="mx-auto"
                  >
                    <Layers className="w-3.5 h-3.5 text-sky-300" />
                    <span>Acoplar Canva ahora</span>
                  </CrystalButton>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="p-3 rounded-lg bg-[#0B0F17] border border-[#232D3F] flex items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-medium text-slate-200">Canva Connect & Fuentes de Diseño</div>
                      <div className="text-[11px] text-slate-400 mt-0.5">
                        {canvaConnected
                          ? 'API Canva Connect conectada en servidor'
                          : 'Biblioteca local Canva-compatible + carga PNG/SVG'}
                      </div>
                    </div>
                    <label className="px-3 py-1.5 rounded-lg backdrop-blur-md bg-white/[0.06] hover:bg-white/[0.12] border border-white/15 text-xs font-medium text-amber-300 cursor-pointer whitespace-nowrap flex items-center gap-1.5">
                      <ImageIcon className="w-3.5 h-3.5" />
                      <span>Importar PNG/SVG</span>
                      <input
                        type="file"
                        accept="image/png,image/svg+xml,image/jpeg,image/webp"
                        className="hidden"
                        onChange={handleUploadCanvaOverlay}
                      />
                    </label>
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-slate-400">Capas y diseños disponibles</span>
                      {settings.activeOverlay && (
                        <button
                          type="button"
                          onClick={() => setSettings((s) => ({ ...s, activeOverlay: null }))}
                          className="text-xs text-rose-400 hover:underline cursor-pointer"
                        >
                          Quitar capa
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      {overlayLibrary.map((layer) => {
                        const active = settings.activeOverlay?.id === layer.id;
                        return (
                          <button
                            key={layer.id}
                            type="button"
                            onClick={() => setSettings((s) => ({ ...s, activeOverlay: layer }))}
                            className={`p-3 rounded-lg border text-left transition-colors cursor-pointer ${
                              active
                                ? 'border-amber-500 bg-amber-500/10'
                                : 'border-[#232D3F] bg-[#0B0F17] hover:border-slate-500'
                            }`}
                          >
                            <div className="text-xs font-medium text-slate-100 truncate">{layer.name}</div>
                            <div className="text-[11px] text-slate-400 mt-0.5">{layer.source}</div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {settings.activeOverlay && (
                    <div className="grid grid-cols-2 gap-3 pt-2 border-t border-[#232D3F]">
                      <div>
                        <label className="flex justify-between text-xs text-slate-400 mb-1">
                          <span>Tamaño capa</span>
                          <span className="font-mono-tabular">
                            {Math.round(settings.activeOverlay.scale * 100)}%
                          </span>
                        </label>
                        <input
                          type="range"
                          min={0.15}
                          max={1}
                          step={0.05}
                          value={settings.activeOverlay.scale}
                          onChange={(e) =>
                            setSettings((s) =>
                              s.activeOverlay
                                ? { ...s, activeOverlay: { ...s.activeOverlay, scale: Number(e.target.value) } }
                                : s
                            )
                          }
                          className="w-full accent-amber-500"
                        />
                      </div>
                      <div>
                        <label className="flex justify-between text-xs text-slate-400 mb-1">
                          <span>Opacidad capa</span>
                          <span className="font-mono-tabular">
                            {Math.round(settings.activeOverlay.opacity * 100)}%
                          </span>
                        </label>
                        <input
                          type="range"
                          min={0.1}
                          max={1}
                          step={0.05}
                          value={settings.activeOverlay.opacity}
                          onChange={(e) =>
                            setSettings((s) =>
                              s.activeOverlay
                                ? { ...s, activeOverlay: { ...s.activeOverlay, opacity: Number(e.target.value) } }
                                : s
                            )
                          }
                          className="w-full accent-amber-500"
                        />
                      </div>
                    </div>
                  )}
                </div>
              )
            )}

            {studioTab === 'text' && (
              <div className="space-y-4">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Titular superior</label>
                  <input
                    type="text"
                    value={settings.headlineText}
                    onChange={(e) => setSettings((s) => ({ ...s, headlineText: e.target.value }))}
                    placeholder="Ej: Las puertas y los 52 días"
                    className="w-full h-9 px-3 rounded-lg bg-[#0B0F17] border border-[#232D3F] text-xs text-slate-100"
                  />
                </div>

                <div>
                  <label className="block text-xs text-slate-400 mb-1">Letras / Subtítulo en pantalla</label>
                  <input
                    type="text"
                    value={settings.subtitle.text}
                    onChange={(e) =>
                      setSettings((s) => ({
                        ...s,
                        subtitle: { ...s.subtitle, text: e.target.value },
                      }))
                    }
                    placeholder="Escribe la letra o frase destacada..."
                    className="w-full h-9 px-3 rounded-lg bg-[#0B0F17] border border-[#232D3F] text-xs text-slate-100"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Tipografía</label>
                    <select
                      value={settings.subtitle.fontFamily}
                      onChange={(e) =>
                        setSettings((s) => ({
                          ...s,
                          subtitle: {
                            ...s.subtitle,
                            fontFamily: e.target.value as EditorSettings['subtitle']['fontFamily'],
                          },
                        }))
                      }
                      className="w-full h-9 px-2.5 rounded-lg bg-[#0B0F17] border border-[#232D3F] text-xs text-slate-100"
                    >
                      <option value="Outfit">Outfit (Moderna)</option>
                      <option value="Plus Jakarta Sans">Jakarta Sans (Editorial)</option>
                      <option value="JetBrains Mono">JetBrains Mono (Técnica)</option>
                      <option value="Georgia">Georgia (Clásica)</option>
                      <option value="Impact">Impact (Titular fuerte)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Efecto visual</label>
                    <select
                      value={settings.effectPreset}
                      onChange={(e) =>
                        setSettings((s) => ({ ...s, effectPreset: e.target.value as EffectPreset }))
                      }
                      className="w-full h-9 px-2.5 rounded-lg bg-[#0B0F17] border border-[#232D3F] text-xs text-slate-100"
                    >
                      <option value="none">Original</option>
                      <option value="cinematic">Cinematográfico</option>
                      <option value="editorial">Editorial Sobrio</option>
                      <option value="golden">Dorado Cálido</option>
                      <option value="noir">Blanco y Negro</option>
                      <option value="crisp">Nítido Alto Contraste</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="flex justify-between text-xs text-slate-400 mb-1">
                      <span>Brillo</span>
                      <span className="font-mono-tabular">{settings.brightness}%</span>
                    </label>
                    <input
                      type="range"
                      min={60}
                      max={150}
                      value={settings.brightness}
                      onChange={(e) => setSettings((s) => ({ ...s, brightness: Number(e.target.value) }))}
                      className="w-full accent-amber-500"
                    />
                  </div>
                  <div>
                    <label className="flex justify-between text-xs text-slate-400 mb-1">
                      <span>Contraste</span>
                      <span className="font-mono-tabular">{settings.contrast}%</span>
                    </label>
                    <input
                      type="range"
                      min={60}
                      max={160}
                      value={settings.contrast}
                      onChange={(e) => setSettings((s) => ({ ...s, contrast: Number(e.target.value) }))}
                      className="w-full accent-amber-500"
                    />
                  </div>
                </div>
              </div>
            )}

            {studioTab === 'obfuscate' && (
              <div className="space-y-4">
                <div>
                  <label className="block text-xs text-slate-400 mb-1.5">
                    Modo de Ofuscación / Contra-Ofuscación VTS
                  </label>
                  <div className="grid grid-cols-1 gap-2">
                    {(
                      [
                        {
                          id: 'none',
                          label: 'Sin ofuscación visual',
                          desc: 'Solo exporta el video y cuño VTS visible.',
                        },
                        {
                          id: 'anti-ai-lattice',
                          label: 'Malla Anti-IA (Ofuscar la Ofuscación)',
                          desc: 'Inyecta retícula cromática anti-raspado que protege el cuño VTS contra borrado automático.',
                        },
                        {
                          id: 'tile-scramble',
                          label: 'Ofuscación por Bloques con Llave',
                          desc: 'Permuta cuadros del video con semilla secreta; solo reproducible claro con la llave.',
                        },
                        {
                          id: 'hybrid',
                          label: 'Híbrido (Bloques + Anti-IA + Metadatos)',
                          desc: 'Máxima protección visual y firma VTS cifrada en doble capa.',
                        },
                      ] as Array<{ id: ObfuscationMode; label: string; desc: string }>
                    ).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setSettings((s) => ({ ...s, obfuscationMode: m.id }))}
                        className={`p-3 rounded-lg border text-left transition-colors cursor-pointer ${
                          settings.obfuscationMode === m.id
                            ? 'border-sky-400 bg-sky-500/10'
                            : 'border-[#232D3F] bg-[#0B0F17] hover:border-slate-500'
                        }`}
                      >
                        <div className="text-xs font-medium text-slate-100">{m.label}</div>
                        <div className="text-[11px] text-slate-400 mt-0.5">{m.desc}</div>
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs text-slate-400 mb-1">Llave secreta de ofuscación</label>
                  <input
                    type="text"
                    value={settings.obfuscationKey}
                    onChange={(e) => setSettings((s) => ({ ...s, obfuscationKey: e.target.value }))}
                    className="w-full h-9 px-3 rounded-lg bg-[#0B0F17] border border-[#232D3F] font-mono-tabular text-xs text-sky-300"
                  />
                </div>

                {/* Metadata De-obfuscation Inspector */}
                <form onSubmit={handleInspectToken} className="pt-3 border-t border-[#232D3F] space-y-2">
                  <div className="text-xs font-medium text-slate-200 flex items-center gap-1.5">
                    <Unlock className="w-3.5 h-3.5 text-sky-400" />
                    <span>Inspector / Desofuscador de Firma VTS</span>
                  </div>
                  <input
                    type="text"
                    value={inspectToken}
                    onChange={(e) => setInspectToken(e.target.value)}
                    placeholder="Pega firma VTS ofuscada (VTS2::...)"
                    className="w-full h-9 px-3 rounded-lg bg-[#0B0F17] border border-[#232D3F] font-mono-tabular text-xs text-slate-200"
                  />
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={inspectKey}
                      onChange={(e) => setInspectKey(e.target.value)}
                      placeholder="Llave"
                      className="flex-1 h-9 px-3 rounded-lg bg-[#0B0F17] border border-[#232D3F] font-mono-tabular text-xs text-slate-200"
                    />
                    <button
                      type="submit"
                      className="h-9 px-3 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs cursor-pointer"
                    >
                      Revelar
                    </button>
                  </div>
                  {inspectResult && (
                    <pre className="p-2.5 rounded bg-[#0B0F17] border border-[#232D3F] font-mono-tabular text-[11px] text-sky-300 overflow-x-auto">
                      {inspectResult}
                    </pre>
                  )}
                </form>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
