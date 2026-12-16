import React from 'react';

export type LedState = 'active' | 'busy' | 'standby';

interface CrystalButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  ledState?: LedState;
  ledColor?: 'emerald' | 'amber' | 'sky';
  ledTitle?: string;
  activeHighlight?: boolean;
  children: React.ReactNode;
}

export const CrystalButton: React.FC<CrystalButtonProps> = ({
  ledState = 'standby',
  ledColor = 'emerald',
  ledTitle,
  activeHighlight = false,
  className = '',
  children,
  ...rest
}) => {
  const ledClass =
    ledState === 'busy'
      ? 'bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.9)] animate-pulse'
      : ledState === 'active'
        ? ledColor === 'amber'
          ? 'bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.85)]'
          : ledColor === 'sky'
            ? 'bg-sky-400 shadow-[0_0_8px_rgba(56,189,248,0.85)]'
            : 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.85)]'
        : 'bg-slate-600/70';

  return (
    <button
      {...rest}
      className={`relative backdrop-blur-md transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-medium border ${
        activeHighlight
          ? 'bg-white/[0.13] border-amber-400/50 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.22)]'
          : 'bg-white/[0.05] hover:bg-white/[0.11] border-white/15 hover:border-white/30 text-slate-100 shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]'
      } disabled:opacity-45 disabled:cursor-not-allowed ${className}`}
    >
      <span
        title={
          ledTitle ||
          (ledState === 'active'
            ? 'Indicador LED: En uso / Activo'
            : ledState === 'busy'
              ? 'Indicador LED: Procesando'
              : 'Indicador LED: Disponible en espera')
        }
        aria-hidden="true"
        className={`w-2 h-2 rounded-full shrink-0 transition-all ${ledClass}`}
      />
      {children}
    </button>
  );
};
