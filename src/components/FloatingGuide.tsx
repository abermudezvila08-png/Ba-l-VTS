import React, { useState } from 'react';
import {
  Compass,
  X,
  ChevronUp,
  ChevronDown,
  FolderPlus,
  Play,
  ShieldCheck,
  Layers,
  Lock,
  Trash2,
} from 'lucide-react';
import { CrystalButton } from './CrystalButton';
import { GUIDE_OPPORTUNITIES, type GuideTargetAction } from './HomeDashboardView';

interface FloatingGuideProps {
  visible: boolean;
  activeStepId: string | null;
  canvaCoupled: boolean;
  onSelectStep: (action: GuideTargetAction) => void;
  onDismiss: () => void;
}

export const FloatingGuide: React.FC<FloatingGuideProps> = ({
  visible,
  activeStepId,
  canvaCoupled,
  onSelectStep,
  onDismiss,
}) => {
  const [expanded, setExpanded] = useState(false);

  if (!visible) return null;

  const currentStep =
    GUIDE_OPPORTUNITIES.find((s) => s.stepId === activeStepId) ?? GUIDE_OPPORTUNITIES[0];

  return (
    <div className="fixed bottom-5 right-5 z-40 w-[330px] max-w-[calc(100vw-2rem)] rounded-xl border border-white/15 bg-[#0F1522]/85 backdrop-blur-xl shadow-2xl overflow-hidden">
      <div className="px-4 py-3 flex items-center justify-between gap-2 border-b border-white/10">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="flex items-center gap-2 text-xs font-semibold text-slate-100 cursor-pointer min-w-0"
        >
          <span className="w-2 h-2 rounded-full bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.9)] shrink-0" />
          <Compass className="w-3.5 h-3.5 text-amber-400 shrink-0" />
          <span className="truncate">Guía Flotante · {currentStep.badgeText}</span>
        </button>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            title={expanded ? 'Minimizar guía' : 'Expandir opciones'}
            className="p-1 rounded text-slate-400 hover:text-white cursor-pointer"
          >
            {expanded ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={onDismiss}
            title="Prescindir de la guía"
            className="p-1 rounded text-slate-400 hover:text-rose-300 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {!expanded ? (
        <div className="p-3 flex items-center justify-between gap-2">
          <p className="text-[11px] text-slate-300 line-clamp-2">{currentStep.description}</p>
          <CrystalButton
            type="button"
            ledState="active"
            ledColor="amber"
            onClick={() => setExpanded(true)}
            className="px-2.5 py-1.5 text-[11px]"
          >
            <span>Pasos</span>
          </CrystalButton>
        </div>
      ) : (
        <div className="p-3 space-y-2 max-h-[340px] overflow-y-auto">
          <div className="text-[11px] text-slate-400 pb-1">
            Salta directo a cualquier herramienta o cierra la guía para trabajar sin ella:
          </div>
          <div className="grid grid-cols-1 gap-1.5">
            {GUIDE_OPPORTUNITIES.map((op) => {
              const isCurrent = op.stepId === activeStepId;
              return (
                <CrystalButton
                  key={op.stepId}
                  type="button"
                  ledState={
                    isCurrent
                      ? 'active'
                      : op.stepId === 'step-canva' && !canvaCoupled
                        ? 'standby'
                        : 'active'
                  }
                  ledColor={isCurrent ? 'amber' : 'emerald'}
                  activeHighlight={isCurrent}
                  onClick={() => onSelectStep(op)}
                  className="w-full justify-start py-2"
                >
                  {op.icon === 'archive' && <FolderPlus className="w-3.5 h-3.5 text-amber-300" />}
                  {op.icon === 'play' && <Play className="w-3.5 h-3.5 text-emerald-300" />}
                  {op.icon === 'vts' && <ShieldCheck className="w-3.5 h-3.5 text-amber-300" />}
                  {op.icon === 'canva' && <Layers className="w-3.5 h-3.5 text-sky-300" />}
                  {op.icon === 'obfuscate' && <Lock className="w-3.5 h-3.5 text-sky-300" />}
                  {op.icon === 'cleanup' && <Trash2 className="w-3.5 h-3.5 text-rose-300" />}
                  <span className="truncate">{op.title}</span>
                </CrystalButton>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
