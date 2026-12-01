import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { Lock, ShieldAlert, ArrowRight, KeyRound } from 'lucide-react';
import { ensureCsrfToken, panelApi } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { PanelButton } from '../components/ui/Primitives';

const loginSchema = z.object({
  username: z.string().min(1, 'Username is required'),
  password: z.string().min(1, 'Password is required'),
  otp_code: z.string().optional(),
});

type LoginFormValues = z.infer<typeof loginSchema>;

export const LoginPage: React.FC = () => {
  const { refreshSession } = useAuth();
  const [mfaRequired, setMfaRequired] = useState(false);
  const [resetMode, setResetMode] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetSent, setResetSent] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
  });

  const onSubmit = async (values: LoginFormValues) => {
    setErrorMsg(null);
    try {
      await ensureCsrfToken();
      const res = await panelApi.post('/auth/login/', values);
      if (res.status === 202 || res.data?.mfa_required) {
        setMfaRequired(true);
        return;
      }
      await refreshSession();
    } catch (err: unknown) {
      const e = err as { response?: { data?: { detail?: string } } };
      setErrorMsg(e.response?.data?.detail || 'Authentication failed. Verify credentials and try again.');
    }
  };

  const handlePasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    try {
      await ensureCsrfToken();
      await panelApi.post('/auth/password-reset-request/', { email: resetEmail });
      setResetSent(true);
    } catch {
      setErrorMsg('Unable to send reset request right now.');
    }
  };

  return (
    <div className="min-h-[100dvh] bg-black flex flex-col lg:grid lg:grid-cols-12 relative overflow-hidden">
      {/* Subtle static ambient KDR brand-blue light */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(ellipse 65% 55% at 22% 40%, rgba(0, 98, 227, 0.16), transparent 72%)',
        }}
        aria-hidden="true"
      />

      {/* Left Executive Obsidian Brand Column */}
      <div className="relative z-10 lg:col-span-6 p-8 sm:p-12 lg:p-16 flex flex-col justify-between text-white border-b lg:border-b-0 lg:border-r border-neutral-800">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-white p-1 flex items-center justify-center shrink-0">
            <img src="/logo-sm.webp" alt="KDR Softwares" className="w-full h-full object-contain" />
          </div>
          <div>
            <span className="text-base font-semibold tracking-tight text-white block">KDR Softwares</span>
            <span className="text-[11px] font-mono text-[#38BDF8]">
              {import.meta.env.VITE_ADMIN_DOMAIN || 'admin.kdrsoftwares.in'}
            </span>
          </div>
        </div>

        <div className="my-8 lg:my-0 space-y-4 max-w-md">
          <span className="inline-flex items-center gap-2 text-[11px] font-mono uppercase tracking-wider px-2.5 py-1 rounded bg-[#0062E3]/20 border border-[#0062E3]/40 text-[#38BDF8]">
            Control Plane • Secure Access
          </span>
          <h1 className="text-2xl sm:text-3xl lg:text-4xl font-semibold tracking-tight leading-[1.12] text-white">
            Manage content, products, leads, and business mail.
          </h1>
          <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
            Centralized operations workspace for publishing updates to kdrsoftwares.in, reviewing customer enquiries, and managing enterprise mail.
          </p>
          <p className="font-brand-script text-[17px] text-[#38BDF8]">
            Engineered with clarity in Indore
          </p>
        </div>

        <div className="grid grid-cols-3 gap-3 pt-6 border-t border-neutral-800 text-[11px]">
          <div>
            <span className="font-mono font-semibold text-white block">TOTP MFA</span>
            <span className="text-slate-500">2FA Enforced</span>
          </div>
          <div>
            <span className="font-mono font-semibold text-[#38BDF8] block">RBAC</span>
            <span className="text-slate-500">Scoped Permissions</span>
          </div>
          <div>
            <span className="font-mono font-semibold text-white block">Audited</span>
            <span className="text-slate-500">Immutable Logs</span>
          </div>
        </div>
      </div>

      {/* Right Crisp White Form Panel */}
      <div className="relative z-10 lg:col-span-6 bg-[#F8FAFC] flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-[420px] space-y-5">
          <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-7 shadow-sm space-y-5">
            {!resetMode ? (
              <>
                <div className="space-y-1">
                  <h2 className="text-base font-semibold text-slate-900">Sign in to administration</h2>
                  <p className="text-xs text-slate-500">
                    Authorized personnel only. All sessions and actions are audited.
                  </p>
                </div>

                {errorMsg && (
                  <div role="alert" className="p-3 rounded-md bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-start gap-2">
                    <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{errorMsg}</span>
                  </div>
                )}

                <form onSubmit={handleSubmit(onSubmit)} className="space-y-3.5" noValidate>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1" htmlFor="panel-username">
                      Username
                    </label>
                    <input
                      id="panel-username"
                      type="text"
                      autoComplete="username"
                      {...register('username')}
                      className="w-full px-3 py-2 text-sm rounded-md border border-slate-200 focus:border-[#0062E3] focus:outline-none"
                      placeholder="kdr_admin"
                    />
                    {errors.username && (
                      <p className="text-[11px] text-rose-600 mt-1">{errors.username.message}</p>
                    )}
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-xs font-medium text-slate-700" htmlFor="panel-password">
                        Password
                      </label>
                      <button
                        type="button"
                        onClick={() => setResetMode(true)}
                        className="text-[11px] text-[#0062E3] hover:underline"
                      >
                        Forgot password?
                      </button>
                    </div>
                    <input
                      id="panel-password"
                      type="password"
                      autoComplete="current-password"
                      {...register('password')}
                      className="w-full px-3 py-2 text-sm rounded-md border border-slate-200 focus:border-[#0062E3] focus:outline-none"
                      placeholder="••••••••••••"
                    />
                    {errors.password && (
                      <p className="text-[11px] text-rose-600 mt-1">{errors.password.message}</p>
                    )}
                  </div>

                  {mfaRequired && (
                    <div className="p-3 rounded-md bg-blue-50/70 border border-blue-200 space-y-2">
                      <label className="flex items-center gap-1.5 text-xs font-medium text-slate-800" htmlFor="panel-otp">
                        <KeyRound className="w-3.5 h-3.5 text-[#0062E3]" />
                        6-Digit Authenticator Code
                      </label>
                      <input
                        id="panel-otp"
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        {...register('otp_code')}
                        className="w-full px-3 py-2 text-sm font-mono tracking-widest rounded-md border border-slate-200 bg-white focus:border-[#0062E3] focus:outline-none"
                        placeholder="000000"
                      />
                    </div>
                  )}

                  <PanelButton type="submit" disabled={isSubmitting} className="w-full py-2.5">
                    <Lock className="w-3.5 h-3.5" />
                    <span>{isSubmitting ? 'Verifying...' : mfaRequired ? 'Verify MFA & Sign In' : 'Sign In Securely'}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </PanelButton>
                </form>
              </>
            ) : (
              <form onSubmit={handlePasswordReset} className="space-y-3.5">
                <h2 className="text-base font-semibold text-slate-900">Request Password Reset</h2>
                <p className="text-xs text-slate-500">
                  Enter your registered KDR panel email to receive a reset token.
                </p>
                {resetSent && (
                  <p className="p-2.5 rounded bg-emerald-50 border border-emerald-200 text-xs text-emerald-700">
                    If an authorized account matches that email, reset instructions have been queued.
                  </p>
                )}
                <input
                  type="email"
                  required
                  value={resetEmail}
                  onChange={(e) => setResetEmail(e.target.value)}
                  placeholder="name@kdrsoftwares.in"
                  className="w-full px-3 py-2 text-sm rounded-md border border-slate-200 focus:border-[#0062E3] focus:outline-none"
                />
                <div className="flex items-center gap-2">
                  <PanelButton type="submit" className="flex-1">
                    Send Reset Email
                  </PanelButton>
                  <PanelButton type="button" variant="secondary" onClick={() => setResetMode(false)}>
                    Back
                  </PanelButton>
                </div>
              </form>
            )}
          </div>

          <p className="text-[11px] text-slate-500 text-center font-mono">
            HttpOnly Session Auth • CSRF Protection • Server-Side RBAC
          </p>
        </div>
      </div>
    </div>
  );
};

