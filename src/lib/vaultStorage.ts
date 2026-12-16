import type { VideoArchiveItem } from '../types';

const CATALOG_KEY = 'vts_boveda_archive_v1';
const PRO_KEY = 'vts_boveda_pro_active_v1';
const DB_NAME = 'vts_boveda_media_db';
const STORE_NAME = 'video_blobs';
const DB_VERSION = 1;

export const INITIAL_ARCHIVE_ITEMS: VideoArchiveItem[] = [
  {
    id: 'init-dropbox-1',
    title: 'Carpeta Compartida Dropbox — Recursos Multimedia',
    topic: 'Productividad',
    subtopic: 'Nube / Dropbox',
    summary:
      'Carpeta compartida en Dropbox con archivos multimedia y recursos de trabajo. Permite acceso directo al repositorio en la nube o descarga manual de archivos locales.',
    tags: ['Dropbox', 'Nube', 'Compartido', 'Archivo'],
    sourceUrl:
      'https://www.dropbox.com/scl/fo/4nzfi4f5pvwf1zs3qcj0s/AG55efeI6ySaMh5gfVeXgiQ?rlkey=57z5kev30ios5ecfn3hc9bv3h&st=v4kf9zbm&dl=0',
    platformLabel: 'Dropbox',
    durationSec: 0,
    metadataSizeBytes: 1840,
    blobSizeBytes: 0,
    hasLocalBlob: false,
    createdAt: '2026-12-15T20:00:00.000Z',
    vtsStamped: false,
  },
  {
    id: 'init-x-2',
    title: 'Publicación en X — Fatemeh Ghanji',
    topic: 'Tecnología',
    subtopic: 'Social / X',
    summary:
      'Publicación audiovisual compartida desde X (Twitter) por @Fatemeh_ghanji. Archivada con referencia de origen para clasificación y reproducción rápida.',
    tags: ['X', 'Social', 'Clip', 'Referencia'],
    sourceUrl: 'https://x.com/Fatemeh_ghanji/status/2132479175474770395?a=6NaPn7kr5kWqzgn_GD4&s=08',
    platformLabel: 'X / Twitter',
    durationSec: 45,
    metadataSizeBytes: 1420,
    blobSizeBytes: 0,
    hasLocalBlob: false,
    createdAt: '2026-12-15T20:02:00.000Z',
    vtsStamped: false,
  },
  {
    id: 'init-fb-n8n-3',
    title: 'N8N — Automatización de Flujos y Nodos',
    topic: 'Tecnología',
    subtopic: 'Automatización n8n',
    summary:
      'Video tutorial o demostración sobre N8N, orquestación de nodos, webhooks y flujos automatizados entre APIs y aplicaciones sin fricción.',
    tags: ['N8N', 'Automatización', 'Flujos', 'APIs'],
    sourceUrl: 'https://www.facebook.com/share/v/14wWijjmkJN/',
    platformLabel: 'Facebook',
    durationSec: 185,
    metadataSizeBytes: 2150,
    blobSizeBytes: 0,
    hasLocalBlob: false,
    thumbnailUrl: '/src/assets/images/thumb_n8n_automation_1797402579856.jpg',
    createdAt: '2026-12-15T20:04:00.000Z',
    vtsStamped: false,
  },
  {
    id: 'init-fb-github-4',
    title: 'Gitub+++ — Repositorios, Código y Herramientas',
    topic: 'Tecnología',
    subtopic: 'GitHub & Desarrollo',
    summary:
      'Reel técnico centrado en GitHub (Gitub+++), gestión de repositorios, flujos de código abierto y recursos clave para programadores.',
    tags: ['GitHub', 'Código', 'Desarrollo', 'Reels'],
    sourceUrl: 'https://www.facebook.com/share/r/1FNFerfBMq/',
    platformLabel: 'Facebook Reels',
    durationSec: 68,
    metadataSizeBytes: 1960,
    blobSizeBytes: 0,
    hasLocalBlob: false,
    thumbnailUrl: '/src/assets/images/thumb_github_dev_1797402578785.jpg',
    createdAt: '2026-12-15T20:06:00.000Z',
    vtsStamped: false,
  },
  {
    id: 'init-fb-puertas-5',
    title: 'Las puertas, el muro y los 52 días',
    topic: 'Cristianos',
    subtopic: 'Estudio Bíblico / Nehemías',
    summary:
      'Enseñanza cristiana sobre la reconstrucción de las puertas y el muro de Jerusalén en 52 días (libro de Nehemías), enfoque espiritual y perseverancia. Incluye vínculo al archivo local en descargas.',
    tags: ['Cristianos', 'Nehemías', '52 días', 'Muro y Puertas'],
    sourceUrl: 'https://www.facebook.com/share/v/1A4ntJPEcL/',
    localRef: 'content://media/external/downloads/1000876839',
    platformLabel: 'Facebook + Android Descargas',
    durationSec: 840,
    metadataSizeBytes: 2480,
    blobSizeBytes: 0,
    hasLocalBlob: false,
    thumbnailUrl: '/src/assets/images/thumb_nehemiah_wall_1797402577904.jpg',
    createdAt: '2026-12-15T20:08:00.000Z',
    vtsStamped: false,
  },
  {
    id: 'init-fb-office-6',
    title: 'Office en laptop — Suite Ofimática y Configuración',
    topic: 'Productividad',
    subtopic: 'Microsoft Office / Laptop',
    summary:
      'Video práctico sobre instalación, uso y optimización de herramientas Office en laptop para trabajo diario, documentos y hojas de cálculo.',
    tags: ['Office', 'Laptop', 'Ofimática', 'Productividad'],
    sourceUrl: 'https://www.facebook.com/share/v/1HudRqhNBF/',
    platformLabel: 'Facebook',
    durationSec: 230,
    metadataSizeBytes: 1790,
    blobSizeBytes: 0,
    hasLocalBlob: false,
    createdAt: '2026-12-15T20:10:00.000Z',
    vtsStamped: false,
  },
];

function openMediaDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveVideoBlob(id: string, blob: Blob): Promise<void> {
  const db = await openMediaDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(blob, id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getVideoBlob(id: string): Promise<Blob | null> {
  const db = await openMediaDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).get(id);
    req.onsuccess = () => resolve((req.result as Blob | undefined) ?? null);
    req.onerror = () => reject(req.error);
  });
}

export async function deleteVideoBlob(id: string): Promise<void> {
  const db = await openMediaDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export function loadArchiveCatalog(): VideoArchiveItem[] {
  try {
    const raw = localStorage.getItem(CATALOG_KEY);
    if (!raw) {
      localStorage.setItem(CATALOG_KEY, JSON.stringify(INITIAL_ARCHIVE_ITEMS));
      return INITIAL_ARCHIVE_ITEMS;
    }
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed;
    }
    return [];
  } catch {
    return INITIAL_ARCHIVE_ITEMS;
  }
}

export function saveArchiveCatalog(items: VideoArchiveItem[]): void {
  localStorage.setItem(CATALOG_KEY, JSON.stringify(items));
}

export function loadProActive(): boolean {
  return localStorage.getItem(PRO_KEY) === 'true';
}

export function saveProActive(active: boolean): void {
  localStorage.setItem(PRO_KEY, active ? 'true' : 'false');
}

export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 KB';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function formatDuration(seconds: number): string {
  if (!seconds || seconds <= 0) return '00:00';
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = Math.floor(seconds % 60);
  const pad = (n: number) => String(n).padStart(2, '0');
  if (hrs > 0) {
    return `${hrs}:${pad(mins)}:${pad(secs)}`;
  }
  return `${pad(mins)}:${pad(secs)}`;
}

export function measureVideoFileMetadata(file: File | Blob): Promise<{ durationSec: number; width: number; height: number }> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.onloadedmetadata = () => {
      const durationSec = Number.isFinite(video.duration) ? Math.round(video.duration) : 0;
      const width = video.videoWidth || 1280;
      const height = video.videoHeight || 720;
      URL.revokeObjectURL(url);
      resolve({ durationSec, width, height });
    };
    video.onerror = () => {
      URL.revokeObjectURL(url);
      resolve({ durationSec: 0, width: 1280, height: 720 });
    };
    video.src = url;
  });
}

export function isSafeHttpUrl(raw?: string): boolean {
  if (!raw) return false;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}
