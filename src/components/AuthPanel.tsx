import React, { useState } from 'react';
import { Mail, LogOut, ShieldCheck, RefreshCw, AlertCircle, Check, KeyRound } from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  registerWithEmail,
  resendVerificationEmail,
  resetPasswordEmail,
  signInWithEmail,
  signInWithGoogle,
  signOutUser,
} from '../lib/firebaseClient';
import { CrystalButton } from './CrystalButton';

interface AuthPanelProps {
  user: User | null;
  authReady: boolean;
  compact?: boolean;
  onClose?: () => void;
}

export const AuthPanel: React.FC<AuthPanelProps> = ({ user, authReady, compact = false, onClose }) => {
  const [mode, setMode] = useState<'login' | 'register' | 'reset'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);

  const mapAuthError = (err: unknown): string => {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('auth/operation-not-allowed')) {
      return 'El acceso por correo aún debe activarse en Firebase Console > Authentication > Sign-in method > Correo electrónico/contraseña.';
    }
    if (msg.includes('auth/invalid-credential') || msg.includes('auth/wrong-password')) {
      return 'Correo o contraseña incorrectos.';
    }
    if (msg.includes('auth/user-not-found')) {
      return 'No existe una cuenta con ese correo. Puedes crearla en "Crear cuenta".';
    }
    if (msg.includes('auth/email-already-in-use')) {
      return 'Este correo ya está registrado. Inicia sesión con tu contraseña.';
    }
    if (msg.includes('auth/weak-password')) {
      return 'La contraseña debe tener al menos 6 caracteres.';
    }
    if (msg.includes('auth/popup-closed-by-user')) {
      return 'Ventana de Google cerrada antes de completar el acceso.';
    }
    return msg;
  };

  const handleGoogle = async () => {
    setLoading(true);
    setFeedback(null);
    try {
      await signInWithGoogle();
      setFeedback({ type: 'ok', msg: 'Sesión iniciada con Google y archivo sincronizado.' });
      onClose?.();
    } catch (err) {
      setFeedback({ type: 'err', msg: mapAuthError(err) });
    } finally {
      setLoading(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setFeedback(null);
    try {
      if (mode === 'reset') {
        await resetPasswordEmail(email);
        setFeedback({ type: 'ok', msg: 'Enlace de recuperación enviado a tu correo.' });
      } else if (mode === 'register') {
        await registerWithEmail(email, password, displayName);
        setFeedback({
          type: 'ok',
          msg: 'Cuenta creada. Revisa tu bandeja para verificar el correo antes de sincronizar en la nube.',
        });
      } else {
        await signInWithEmail(email, password);
        setFeedback({ type: 'ok', msg: 'Sesión iniciada correctamente.' });
        onClose?.();
      }
    } catch (err) {
      setFeedback({ type: 'err', msg: mapAuthError(err) });
    } finally {
      setLoading(false);
    }
  };

  const handleResendVerification = async () => {
    if (!user) return;
    setLoading(true);
    try {
      await resendVerificationEmail(user);
      setFeedback({ type: 'ok', msg: 'Correo de verificación reenviado.' });
    } catch (err) {
      setFeedback({ type: 'err', msg: mapAuthError(err) });
    } finally {
      setLoading(false);
    }
  };

  if (!authReady) {
    return (
      <div className="rounded-xl border border-white/10 bg-white/[0.03] backdrop-blur-md p-4 text-xs text-slate-400">
        Verificando sesión...
      </div>
    );
  }

  if (user) {
    return (
      <div className="rounded-xl border border-white/15 bg-white/[0.04] backdrop-blur-md p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-100">
              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
              <span className="truncate">{user.displayName || user.email || 'Usuario conectado'}</span>
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5 truncate">
              {user.email} · {user.emailVerified ? 'Correo verificado · Sincronización activa' : 'Pendiente verificación de correo'}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {!user.emailVerified && (
              <CrystalButton
                type="button"
                ledState="busy"
                ledColor="amber"
                onClick={handleResendVerification}
                disabled={loading}
              >
                <Mail className="w-3.5 h-3.5" />
                <span>Reenviar verificación</span>
              </CrystalButton>
            )}
            <CrystalButton
              type="button"
              ledState="active"
              ledColor="emerald"
              onClick={() => signOutUser()}
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Cerrar sesión</span>
            </CrystalButton>
          </div>
        </div>

        {feedback && (
          <div className={`text-xs ${feedback.type === 'ok' ? 'text-emerald-300' : 'text-rose-300'}`}>
            {feedback.msg}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className={`rounded-xl border border-white/15 bg-[#111723]/90 backdrop-blur-xl ${compact ? 'p-4' : 'p-6'} space-y-4`}>
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-slate-50">
            Acceso a tu Bóveda (Google o Correo)
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Sincroniza tu archivo, preferencias de acople Canva y estado Pro entre dispositivos.
          </p>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="text-xs text-slate-400 hover:text-white cursor-pointer"
          >
            Omitir
          </button>
        )}
      </div>

      {/* Google Button */}
      <CrystalButton
        type="button"
        ledState="active"
        ledColor="sky"
        onClick={handleGoogle}
        disabled={loading}
        className="w-full justify-center py-2.5"
      >
        <KeyRound className="w-4 h-4 text-sky-300" />
        <span>Continuar con Google</span>
      </CrystalButton>

      <div className="flex items-center gap-3 text-[11px] text-slate-500">
        <div className="h-px flex-1 bg-white/10" />
        <span>o con correo electrónico</span>
        <div className="h-px flex-1 bg-white/10" />
      </div>

      {/* Mode Tabs */}
      <div className="flex items-center gap-1.5">
        {(
          [
            { id: 'login', label: 'Iniciar sesión' },
            { id: 'register', label: 'Crear cuenta' },
            { id: 'reset', label: 'Recuperar clave' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => {
              setMode(tab.id);
              setFeedback(null);
            }}
            className={`px-3 py-1.5 rounded-lg text-xs transition-colors cursor-pointer ${
              mode === tab.id
                ? 'bg-white/[0.12] text-amber-300 border border-amber-400/40 font-medium'
                : 'text-slate-400 hover:text-slate-200 border border-transparent'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <form onSubmit={handleEmailSubmit} className="space-y-2.5">
        {mode === 'register' && (
          <input
            type="text"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            placeholder="Tu nombre"
            className="w-full h-9 px-3 rounded-lg bg-[#0B0F17] border border-[#232D3F] text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-500"
          />
        )}

        <input
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="correo@ejemplo.com"
          className="w-full h-9 px-3 rounded-lg bg-[#0B0F17] border border-[#232D3F] text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-500"
        />

        {mode !== 'reset' && (
          <input
            type="password"
            required
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Contraseña (mín. 6 caracteres)"
            className="w-full h-9 px-3 rounded-lg bg-[#0B0F17] border border-[#232D3F] text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-500"
          />
        )}

        <CrystalButton
          type="submit"
          ledState={loading ? 'busy' : 'standby'}
          ledColor="amber"
          disabled={loading}
          className="w-full justify-center py-2.5"
        >
          {loading ? (
            <>
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              <span>Procesando...</span>
            </>
          ) : (
            <>
              <Mail className="w-3.5 h-3.5 text-amber-300" />
              <span>
                {mode === 'login'
                  ? 'Entrar con correo'
                  : mode === 'register'
                    ? 'Registrar correo'
                    : 'Enviar enlace de recuperación'}
              </span>
            </>
          )}
        </CrystalButton>
      </form>

      {feedback && (
        <div
          className={`flex items-start gap-2 text-xs leading-relaxed ${
            feedback.type === 'ok' ? 'text-emerald-300' : 'text-rose-300'
          }`}
        >
          {feedback.type === 'ok' ? (
            <Check className="w-4 h-4 shrink-0 mt-0.5" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          )}
          <span>{feedback.msg}</span>
        </div>
      )}
    </div>
  );
};
