export type AppTab = 'home' | 'archive' | 'player' | 'studio' | 'cleanup';

export type EffectPreset = 'none' | 'cinematic' | 'editorial' | 'noir' | 'golden' | 'crisp';

export type WatermarkStyle = 'seal' | 'corner' | 'diagonal' | 'notarial';

export type WatermarkPosition = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right' | 'center';

export type ObfuscationMode = 'none' | 'tile-scramble' | 'anti-ai-lattice' | 'hybrid';

export interface VideoArchiveItem {
  id: string;
  title: string;
  topic: string;
  subtopic: string;
  summary: string;
  tags: string[];
  sourceUrl?: string;
  localRef?: string;
  platformLabel: string;
  durationSec: number;
  metadataSizeBytes: number;
  blobSizeBytes: number;
  hasLocalBlob: boolean;
  mimeType?: string;
  thumbnailUrl?: string;
  createdAt: string;
  vtsStamped: boolean;
  vtsSignature?: string;
  obfuscatedPayload?: string;
  obfuscationMode?: ObfuscationMode;
  obfuscationKeyHint?: string;
}

export interface CanvaOverlayLayer {
  id: string;
  name: string;
  source: 'Canva Template' | 'SVG Vector' | 'Local PNG/SVG' | 'Editorial Frame';
  previewUrl?: string;
  svgMarkup?: string;
  opacity: number;
  scale: number;
  xPercent: number;
  yPercent: number;
}

export interface SubtitleCue {
  id: string;
  text: string;
  fontFamily: 'Plus Jakarta Sans' | 'Outfit' | 'JetBrains Mono' | 'Georgia' | 'Impact';
  fontSize: number;
  color: string;
  bgEnabled: boolean;
  yPercent: number;
}

export interface EditorSettings {
  effectPreset: EffectPreset;
  brightness: number;
  contrast: number;
  saturation: number;
  vignette: number;
  vtsEnabled: boolean;
  vtsStyle: WatermarkStyle;
  vtsPosition: WatermarkPosition;
  vtsOpacity: number;
  vtsScale: number;
  vtsSubLabel: string;
  obfuscationMode: ObfuscationMode;
  obfuscationKey: string;
  obfuscateMetadata: boolean;
  headlineText: string;
  headlineColor: string;
  subtitle: SubtitleCue;
  activeOverlay: CanvaOverlayLayer | null;
}

export interface ProAiEditPlan {
  headlineOverlay: string;
  subtitleText: string;
  effectPreset: EffectPreset;
  vtsSubLabel: string;
  cutRecommendations: Array<{
    timestamp: string;
    action: string;
    reason: string;
  }>;
}
