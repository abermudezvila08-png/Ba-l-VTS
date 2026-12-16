import React, { useEffect, useRef, useState } from 'react';
import { Plus } from 'lucide-react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import type { AppTab, ObfuscationMode, VideoArchiveItem } from './types';
import {
  deleteVideoBlob,
  loadArchiveCatalog,
  loadProActive,
  measureVideoFileMetadata,
  saveArchiveCatalog,
  saveProActive,
  saveVideoBlob,
} from './lib/vaultStorage';
import {
  auth,
  deleteArchiveEntryFromFirestore,
  ensureUserProfile,
  loadUserArchives,
  syncArchiveEntryToFirestore,
  updateUserPreferences,
} from './lib/firebaseClient';
import { HomeDashboardView, type GuideTargetAction } from './components/HomeDashboardView';
import { ArchiveView } from './components/ArchiveView';
import { PlayerView } from './components/PlayerView';
import { VtsStudioView } from './components/VtsStudioView';
import { CleanupView } from './components/CleanupView';
import { ProModal } from './components/ProModal';
import { FloatingGuide } from './components/FloatingGuide';
import { CrystalButton } from './components/CrystalButton';

const CANVA_COUPLED_KEY = 'vts_boveda_canva_coupled_v1';
const GUIDE_DISMISSED_KEY = 'vts_boveda_guide_dismissed_v1';

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error.message };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#0B0F17] text-slate-100 flex items-center justify-center p-6">
          <div className="max-w-md rounded-xl border border-rose-500/30 bg-[#131924] p-6 space-y-3">
            <h1 className="text-lg font-semibold text-rose-300">Se produjo un error inesperado</h1>
            <p className="text-xs text-slate-300 break-words">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 rounded-lg bg-amber-500 text-slate-950 font-semibold text-xs cursor-pointer"
            >
              Recargar aplicación
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function VtsBovedaShell() {
  const [activeTab, setActiveTab] = useState<AppTab>('home');
  const [items, setItems] = useState<VideoArchiveItem[]>(() => loadArchiveCatalog());
  const [selectedItemId, setSelectedItemId] = useState<string | null>(
    () => loadArchiveCatalog()[0]?.id ?? null
  );
  const [proActive, setProActive] = useState<boolean>(() => loadProActive());
  const [canvaCoupled, setCanvaCoupled] = useState<boolean>(
    () => localStorage.getItem(CANVA_COUPLED_KEY) === 'true'
  );
  const [guideDismissed, setGuideDismissed] = useState<boolean>(
    () => localStorage.getItem(GUIDE_DISMISSED_KEY) === 'true'
  );
  const [floatingGuideOpen, setFloatingGuideOpen] = useState<boolean>(false);
  const [activeGuideStepId, setActiveGuideStepId] = useState<string | null>(null);
  const [studioSubTab, setStudioSubTab] = useState<'vts' | 'canva' | 'text' | 'obfuscate' | undefined>(
    undefined
  );

  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const [proModalOpen, setProModalOpen] = useState(false);
  const [proTargetItem, setProTargetItem] = useState<VideoArchiveItem | null>(null);
  const [isClassifying, setIsClassifying] = useState(false);
  const [isMatching, setIsMatching] = useState(false);
  const [bannerMessage, setBannerMessage] = useState<string | null>(null);

  const intakeInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    saveArchiveCatalog(items);
  }, [items]);

  // Subscribe to Firebase Auth & sync Firestore profile + archives
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);

      if (currentUser && currentUser.emailVerified) {
        try {
          const profile = await ensureUserProfile(currentUser, {
            canvaCoupled,
            proActive,
          });
          if (profile) {
            setCanvaCoupled(profile.canvaCoupled);
            localStorage.setItem(CANVA_COUPLED_KEY, profile.canvaCoupled ? 'true' : 'false');
            setProActive(profile.proActive);
            saveProActive(profile.proActive);
          }

          const cloudItems = await loadUserArchives(currentUser.uid);
          if (cloudItems.length > 0) {
            setItems((localItems) => {
              const byId = new Map<string, VideoArchiveItem>();
              for (const loc of localItems) byId.set(loc.id, loc);
              for (const cl of cloudItems) {
                const existing = byId.get(cl.id);
                byId.set(cl.id, {
                  ...cl,
                  hasLocalBlob: existing?.hasLocalBlob ?? cl.hasLocalBlob,
                  blobSizeBytes: existing?.blobSizeBytes ?? cl.blobSizeBytes,
                  thumbnailUrl: cl.thumbnailUrl || existing?.thumbnailUrl,
                });
              }
              return Array.from(byId.values()).sort((a, b) =>
                b.createdAt.localeCompare(a.createdAt)
              );
            });
          } else {
            // Seed initial local catalog into user's Firestore archive once
            const currentLocal = loadArchiveCatalog().slice(0, 10);
            for (const entry of currentLocal) {
              await syncArchiveEntryToFirestore(currentUser.uid, entry);
            }
          }
        } catch (err) {
          console.error('Error sincronizando bóveda:', err);
        }
      }
    });
    return () => unsub();
  }, []);

  const selectedItem = items.find((i) => i.id === selectedItemId) ?? items[0] ?? null;

  const showBanner = (msg: string) => {
    setBannerMessage(msg);
    setTimeout(() => {
      setBannerMessage((curr) => (curr === msg ? null : curr));
    }, 4500);
  };

  const handleToggleCanvaCoupled = () => {
    const next = !canvaCoupled;
    setCanvaCoupled(next);
    localStorage.setItem(CANVA_COUPLED_KEY, next ? 'true' : 'false');
    if (user?.emailVerified) {
      void updateUserPreferences(user.uid, { canvaCoupled: next });
    }
    showBanner(next ? 'Acople de Canva activado en tu estudio.' : 'Canva desacoplado opcionalmente.');
  };

  const handleActivatePro = (active: boolean) => {
    setProActive(active);
    saveProActive(active);
    if (user?.emailVerified) {
      void updateUserPreferences(user.uid, { proActive: active });
    }
  };

  const handleToggleGuideDismissed = (dismissed: boolean) => {
    setGuideDismissed(dismissed);
    localStorage.setItem(GUIDE_DISMISSED_KEY, dismissed ? 'true' : 'false');
    if (dismissed) {
      setFloatingGuideOpen(false);
    }
  };

  const handleLaunchGuideStep = (action: GuideTargetAction) => {
    setActiveGuideStepId(action.stepId);
    if (!guideDismissed) {
      setFloatingGuideOpen(true);
    }
    if (action.stepId === 'step-canva' && !canvaCoupled) {
      setCanvaCoupled(true);
      localStorage.setItem(CANVA_COUPLED_KEY, 'true');
      if (user?.emailVerified) {
        void updateUserPreferences(user.uid, { canvaCoupled: true });
      }
    }
    if (action.studioSubTab) {
      setStudioSubTab(action.studioSubTab);
    }
    setActiveTab(action.tab);
    if (action.focusIntake) {
      setTimeout(() => intakeInputRef.current?.focus(), 80);
    }
  };

  const handleArchiveNew = async (payload: {
    url?: string;
    note?: string;
    file?: File;
    localRef?: string;
  }) => {
    setIsClassifying(true);
    try {
      let measuredDuration = 0;
      let fileSizeBytes = 0;
      if (payload.file) {
        fileSizeBytes = payload.file.size;
        const meta = await measureVideoFileMetadata(payload.file);
        measuredDuration = meta.durationSec;
      }

      const resp = await fetch('/api/classify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url: payload.url,
          note: payload.note,
          fileName: payload.file?.name,
          localRef: payload.localRef,
          durationSec: measuredDuration,
          fileSizeBytes,
        }),
      });

      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'Error al clasificar el video con IA.');
      }

      const cls = data.classification as {
        title: string;
        topic: string;
        subtopic: string;
        summary: string;
        tags: string[];
        estimatedDurationSec: number;
        platformLabel: string;
      };

      const newId = `vid-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

      if (payload.file) {
        await saveVideoBlob(newId, payload.file);
      }

      const newItem: VideoArchiveItem = {
        id: newId,
        title: cls.title || payload.file?.name || payload.note || 'Video archivado',
        topic: cls.topic || 'General',
        subtopic: cls.subtopic || 'Video',
        summary: cls.summary || 'Contenido archivado automáticamente.',
        tags: Array.isArray(cls.tags) ? cls.tags.slice(0, 5) : [],
        sourceUrl: payload.url,
        localRef: payload.localRef,
        platformLabel: payload.file ? 'Archivo Local' : cls.platformLabel || 'Web',
        durationSec: measuredDuration > 0 ? measuredDuration : cls.estimatedDurationSec || 0,
        metadataSizeBytes: new Blob([JSON.stringify(cls)]).size + 640,
        blobSizeBytes: fileSizeBytes,
        hasLocalBlob: Boolean(payload.file),
        mimeType: payload.file?.type,
        createdAt: new Date().toISOString(),
        vtsStamped: false,
      };

      setItems((prev) => [newItem, ...prev]);
      setSelectedItemId(newItem.id);
      if (user?.emailVerified) {
        void syncArchiveEntryToFirestore(user.uid, newItem);
      }
      showBanner(`Archivado en "${newItem.topic}": ${newItem.title}`);
    } finally {
      setIsClassifying(false);
    }
  };

  const handleAttachLocalFile = async (itemId: string, file: File) => {
    const meta = await measureVideoFileMetadata(file);
    await saveVideoBlob(itemId, file);
    let updatedItem: VideoArchiveItem | undefined;
    setItems((prev) =>
      prev.map((item) => {
        if (item.id !== itemId) return item;
        updatedItem = {
          ...item,
          hasLocalBlob: true,
          blobSizeBytes: file.size,
          durationSec: meta.durationSec > 0 ? meta.durationSec : item.durationSec,
          mimeType: file.type || 'video/mp4',
          platformLabel: item.sourceUrl ? `${item.platformLabel} + Local` : 'Archivo Local',
        };
        return updatedItem;
      })
    );
    if (user?.emailVerified && updatedItem) {
      void syncArchiveEntryToFirestore(user.uid, updatedItem);
    }
    showBanner(`Archivo local vinculado (${file.name}). Listo para reproducir y editar.`);
  };

  const handleReclassify = async (item: VideoArchiveItem) => {
    const resp = await fetch('/api/classify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        url: item.sourceUrl,
        note: `${item.title}. ${item.summary}`,
        localRef: item.localRef,
        durationSec: item.durationSec,
        fileSizeBytes: item.blobSizeBytes,
      }),
    });
    const data = await resp.json();
    if (!resp.ok) {
      showBanner(data.error || 'No se pudo reclasificar.');
      return;
    }
    const cls = data.classification;
    let updatedItem: VideoArchiveItem | undefined;
    setItems((prev) =>
      prev.map((entry) => {
        if (entry.id !== item.id) return entry;
        updatedItem = {
          ...entry,
          title: cls.title || entry.title,
          topic: cls.topic || entry.topic,
          subtopic: cls.subtopic || entry.subtopic,
          summary: cls.summary || entry.summary,
          tags: Array.isArray(cls.tags) ? cls.tags : entry.tags,
        };
        return updatedItem;
      })
    );
    if (user?.emailVerified && updatedItem) {
      void syncArchiveEntryToFirestore(user.uid, updatedItem);
    }
    showBanner(`Reclasificado en "${cls.topic}".`);
  };

  const handleVoiceCommandPlay = async (query: string) => {
    setIsMatching(true);
    try {
      const resp = await fetch('/api/find-match', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query,
          items: items.map((i) => ({
            id: i.id,
            title: i.title,
            topic: i.topic,
            subtopic: i.subtopic,
            summary: i.summary,
            tags: i.tags,
          })),
        }),
      });

      if (resp.ok) {
        const data = await resp.json();
        const found = items.find((i) => i.id === data.matchedId);
        if (found) {
          setSelectedItemId(found.id);
          setActiveTab('player');
          showBanner(`Reproduciendo: ${found.title}`);
          return;
        }
      }

      const q = query.toLowerCase();
      const localMatch = items.find(
        (i) =>
          i.title.toLowerCase().includes(q) ||
          i.topic.toLowerCase().includes(q) ||
          i.summary.toLowerCase().includes(q) ||
          i.tags.some((t) => t.toLowerCase().includes(q))
      );

      if (localMatch) {
        setSelectedItemId(localMatch.id);
        setActiveTab('player');
        showBanner(`Reproduciendo: ${localMatch.title}`);
      } else {
        showBanner('No se encontró un video que coincida con esa petición.');
      }
    } finally {
      setIsMatching(false);
    }
  };

  const handleDeleteItems = async (ids: string[]) => {
    for (const id of ids) {
      await deleteVideoBlob(id);
      if (user?.emailVerified) {
        void deleteArchiveEntryFromFirestore(user.uid, id);
      }
    }
    const idSet = new Set(ids);
    setItems((prev) => prev.filter((item) => !idSet.has(item.id)));
    if (selectedItemId && idSet.has(selectedItemId)) {
      setSelectedItemId(null);
    }
    showBanner(
      ids.length === 1
        ? 'Elemento eliminado permanentemente del archivo.'
        : `${ids.length} elementos eliminados del archivo.`
    );
  };

  const handleStripLocalBlobsOnly = async (ids: string[]) => {
    for (const id of ids) {
      await deleteVideoBlob(id);
    }
    const idSet = new Set(ids);
    setItems((prev) =>
      prev.map((item) => {
        if (!idSet.has(item.id)) return item;
        const stripped = {
          ...item,
          hasLocalBlob: false,
          blobSizeBytes: 0,
        };
        if (user?.emailVerified) {
          void syncArchiveEntryToFirestore(user.uid, stripped);
        }
        return stripped;
      })
    );
    showBanner('Archivos pesados eliminados. Las fichas y enlaces se conservaron.');
  };

  const handleSaveExportedVideo = async (payload: {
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
  }) => {
    const newId = `vts-${Date.now().toString(36)}`;
    await saveVideoBlob(newId, payload.blob);

    const newItem: VideoArchiveItem = {
      id: newId,
      title: payload.title,
      topic: payload.topic,
      subtopic: 'Edición VTS',
      summary: payload.summary,
      tags: ['VTS', 'Editado', payload.obfuscationMode !== 'none' ? 'Protegido' : 'Estudio'],
      sourceUrl: payload.baseItem?.sourceUrl,
      platformLabel: 'Estudio VTS Local',
      durationSec: payload.durationSec,
      metadataSizeBytes: 1850 + (payload.obfuscatedPayload?.length ?? 0),
      blobSizeBytes: payload.blob.size,
      hasLocalBlob: true,
      mimeType: payload.blob.type,
      thumbnailUrl: payload.thumbnailDataUrl,
      createdAt: new Date().toISOString(),
      vtsStamped: true,
      vtsSignature: payload.vtsSignature,
      obfuscatedPayload: payload.obfuscatedPayload,
      obfuscationMode: payload.obfuscationMode,
      obfuscationKeyHint: payload.obfuscationKeyHint,
    };

    setItems((prev) => [newItem, ...prev]);
    setSelectedItemId(newItem.id);
    if (user?.emailVerified) {
      void syncArchiveEntryToFirestore(user.uid, newItem);
    }
  };

  const handleDownloadedProBlob = async (itemId: string, blob: Blob, durationSec: number) => {
    await saveVideoBlob(itemId, blob);
    let updatedItem: VideoArchiveItem | undefined;
    setItems((prev) =>
      prev.map((item) => {
        if (item.id !== itemId) return item;
        updatedItem = {
          ...item,
          hasLocalBlob: true,
          blobSizeBytes: blob.size,
          durationSec: durationSec > 0 ? durationSec : item.durationSec,
          mimeType: blob.type || 'video/mp4',
        };
        return updatedItem;
      })
    );
    if (user?.emailVerified && updatedItem) {
      void syncArchiveEntryToFirestore(user.uid, updatedItem);
    }
  };

  return (
    <div className="min-h-screen bg-[#0B0F17] text-slate-100 flex flex-col">
      {/* Strictly 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-40 bg-[#0B0F17]/95 backdrop-blur border-b border-[#232D3F]">
        <div className="max-w-[1440px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Brand Title Wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('home')}
            className="text-lg font-display font-bold tracking-tight text-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            VTS Bóveda
          </button>

          {/* Zone 2: 5 Single-Line Nav Links */}
          <nav className="flex items-center gap-6 overflow-x-auto">
            {(
              [
                { id: 'home', label: 'Inicio' },
                { id: 'archive', label: 'Archivo' },
                { id: 'player', label: 'Reproductor' },
                { id: 'studio', label: 'Estudio VTS' },
                { id: 'cleanup', label: 'Limpieza' },
              ] as const
            ).map((nav) => {
              const active = activeTab === nav.id;
              return (
                <button
                  key={nav.id}
                  type="button"
                  onClick={() => setActiveTab(nav.id)}
                  className={`text-sm font-medium transition-colors whitespace-nowrap shrink-0 py-1 border-b-2 cursor-pointer ${
                    active
                      ? 'text-amber-400 border-amber-400'
                      : 'text-slate-400 hover:text-slate-100 border-transparent'
                  }`}
                >
                  {nav.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 Primary Crystal LED CTA */}
          <div className="shrink-0">
            <CrystalButton
              type="button"
              ledState={isClassifying ? 'busy' : 'active'}
              ledColor="amber"
              activeHighlight
              onClick={() => {
                setActiveTab('archive');
                setTimeout(() => intakeInputRef.current?.focus(), 60);
              }}
            >
              <Plus className="w-3.5 h-3.5 text-amber-300" />
              <span>Archivar Video</span>
            </CrystalButton>
          </div>
        </div>
      </header>

      {/* Main Content Viewport */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-6 py-8">
        {bannerMessage && (
          <div className="mb-6 px-4 py-3 rounded-lg border border-amber-500/30 bg-[#131924] text-xs text-amber-200 flex items-center justify-between">
            <span>{bannerMessage}</span>
            <button
              type="button"
              onClick={() => setBannerMessage(null)}
              className="text-slate-400 hover:text-white ml-4 cursor-pointer"
            >
              Cerrar
            </button>
          </div>
        )}

        {activeTab === 'home' && (
          <HomeDashboardView
            items={items}
            user={user}
            authReady={authReady}
            canvaCoupled={canvaCoupled}
            proActive={proActive}
            guideDismissed={guideDismissed}
            onToggleCanvaCoupled={handleToggleCanvaCoupled}
            onToggleGuideDismissed={handleToggleGuideDismissed}
            onLaunchGuideStep={handleLaunchGuideStep}
            onNavigateDirect={(tab) => setActiveTab(tab)}
          />
        )}

        {activeTab === 'archive' && (
          <ArchiveView
            items={items}
            onPlayItem={(item) => {
              setSelectedItemId(item.id);
              setActiveTab('player');
            }}
            onEditItem={(item) => {
              setSelectedItemId(item.id);
              setActiveTab('studio');
            }}
            onDeleteRequest={(item) => {
              setSelectedItemId(item.id);
              setActiveTab('cleanup');
            }}
            onOpenProModal={(item) => {
              setProTargetItem(item ?? null);
              setProModalOpen(true);
            }}
            onArchiveNew={handleArchiveNew}
            onAttachLocalFile={handleAttachLocalFile}
            onReclassify={handleReclassify}
            onVoiceCommandPlay={handleVoiceCommandPlay}
            isClassifying={isClassifying}
            isMatching={isMatching}
            intakeRef={intakeInputRef}
          />
        )}

        {activeTab === 'player' && (
          <PlayerView
            item={selectedItem}
            allItems={items}
            onSelectItem={(item) => setSelectedItemId(item.id)}
            onEditItem={(item) => {
              setSelectedItemId(item.id);
              setActiveTab('studio');
            }}
            onAttachLocalFile={handleAttachLocalFile}
            onOpenProModal={(item) => {
              setProTargetItem(item);
              setProModalOpen(true);
            }}
            onVoiceCommandPlay={handleVoiceCommandPlay}
          />
        )}

        {activeTab === 'studio' && (
          <VtsStudioView
            selectedItem={selectedItem}
            allItems={items}
            proActive={proActive}
            canvaCoupled={canvaCoupled}
            initialSubTab={studioSubTab}
            onToggleCanvaCoupled={handleToggleCanvaCoupled}
            onSelectItem={(item) => setSelectedItemId(item.id)}
            onOpenProModal={(item) => {
              setProTargetItem(item ?? null);
              setProModalOpen(true);
            }}
            onSaveExportedVideo={handleSaveExportedVideo}
          />
        )}

        {activeTab === 'cleanup' && (
          <CleanupView
            items={items}
            onDeleteItems={handleDeleteItems}
            onStripLocalBlobsOnly={handleStripLocalBlobsOnly}
            onPlayItem={(item) => {
              setSelectedItemId(item.id);
              setActiveTab('player');
            }}
          />
        )}
      </main>

      {/* Floating Interactive Guide Assistant (stays on standby when navigated, dismissible anytime) */}
      <FloatingGuide
        visible={floatingGuideOpen && !guideDismissed && activeTab !== 'home'}
        activeStepId={activeGuideStepId}
        canvaCoupled={canvaCoupled}
        onSelectStep={handleLaunchGuideStep}
        onDismiss={() => handleToggleGuideDismissed(true)}
      />

      <ProModal
        isOpen={proModalOpen}
        targetItem={proTargetItem}
        proActive={proActive}
        onActivatePro={handleActivatePro}
        onClose={() => setProModalOpen(false)}
        onDownloadedBlob={handleDownloadedProBlob}
        onOpenInStudio={(item) => {
          setSelectedItemId(item.id);
          setActiveTab('studio');
        }}
      />
    </div>
  );
}

export default function App() {
  return (
    <AppErrorBoundary>
      <VtsBovedaShell />
    </AppErrorBoundary>
  );
}
