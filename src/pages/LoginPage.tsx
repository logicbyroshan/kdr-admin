import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { Eye, EyeOff, KeyRound, ShieldAlert } from 'lucide-react';
import { ensureCsrfToken, panelApi } from '../api/client';
import { useAuth } from '../auth/AuthContext';

const loginSchema = z.object({
  username: z.string().min(1, 'Username is required'),
  password: z.string().min(1, 'Password is required'),
  otp_code: z.string().optional(),
});

type LoginFormValues = z.infer<typeof loginSchema>;

const UNDERLINE_INPUT_CLASS =
  'w-full bg-transparent border-0 border-b border-slate-200 px-3 py-3 text-sm text-slate-900 placeholder:text-slate-400 focus:!border-b-2 focus:!border-slate-900 focus:bg-white focus:!shadow-[0_10px_25px_-6px_rgba(15,23,42,0.14)] focus:outline-none rounded-t-sm transition-all';

export const LoginPage: React.FC = () => {
  const { refreshSession } = useAuth();
  const initialParams = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
  const isResetConfirmPath =
    typeof window !== 'undefined' &&
    window.location.pathname.replace(/\/+$/, '') === '/reset-password' &&
    Boolean(initialParams?.get('uid') && initialParams?.get('token'));

  const [showPassword, setShowPassword] = useState(false);
  const [mfaRequired, setMfaRequired] = useState(false);
  const [resetMode, setResetMode] = useState(false);
  const [resetConfirmMode, setResetConfirmMode] = useState(isResetConfirmPath);
  const [resetUid] = useState(initialParams?.get('uid') || '');
  const [resetToken] = useState(initialParams?.get('token') || '');
  const [newResetPassword, setNewResetPassword] = useState('');
  const [confirmResetPassword, setConfirmResetPassword] = useState('');
  const [resetConfirmed, setResetConfirmed] = useState(false);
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

  const handlePasswordResetConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (newResetPassword !== confirmResetPassword) {
      setErrorMsg('Passwords do not match.');
      return;
    }
    try {
      await ensureCsrfToken();
      await panelApi.post('/auth/password-reset-confirm/', {
        uid: resetUid,
        token: resetToken,
        new_password: newResetPassword,
      });
      setResetConfirmed(true);
      setNewResetPassword('');
      setConfirmResetPassword('');
    } catch (err: unknown) {
      const e2 = err as { response?: { data?: { detail?: string; new_password?: string[] } } };
      setErrorMsg(
        e2.response?.data?.detail ||
          e2.response?.data?.new_password?.[0] ||
          'Invalid, expired, or weak password reset submission.'
      );
    }
  };

  return (
    <div className="min-h-[100dvh] bg-white flex flex-col lg:grid lg:grid-cols-12">
      {/* Left Deep Cobalt Hero Panel */}
      <div
        className="relative lg:col-span-7 px-8 py-10 sm:px-14 sm:py-12 lg:px-16 lg:py-16 flex flex-col text-white overflow-hidden lg:shadow-[24px_0_64px_-12px_rgba(36,50,216,0.28)] z-10"
        style={{
          background: 'linear-gradient(145deg, #2D3AE8 0%, #232CC2 55%, #1A229D 100%)',
        }}
      >
        {/* Subtle Layered Geometric Arc Pattern */}
        <svg
          className="absolute inset-0 w-full h-full pointer-events-none opacity-25"
          viewBox="0 0 800 800"
          fill="none"
          preserveAspectRatio="xMidYMid slice"
          aria-hidden="true"
        >
          <rect x="-120" y="90" width="520" height="520" rx="48" transform="rotate(-18 -120 90)" stroke="#0D126B" strokeWidth="2.2" />
          <rect x="-40" y="130" width="520" height="520" rx="48" transform="rotate(-14 -40 130)" stroke="#0D126B" strokeWidth="2.2" />
          <rect x="45" y="175" width="520" height="520" rx="48" transform="rotate(-10 45 175)" stroke="#0D126B" strokeWidth="2.2" />
          <rect x="130" y="220" width="520" height="520" rx="48" transform="rotate(-6 130 220)" stroke="#0D126B" strokeWidth="2.2" />
        </svg>

        {/* Centered Inner Column for Balanced Big-Screen Alignment */}
        <div className="relative z-10 w-full max-w-xl mx-auto flex-1 flex flex-col justify-between">
          {/* Top Crisp Emblem */}
          <div className="flex items-center">
            <div className="w-12 h-12 rounded-xl bg-white/95 p-2 shadow-sm flex items-center justify-center">
              <img src="/logo-sm.webp" alt="KDR Softwares" className="w-full h-full object-contain" />
            </div>
          </div>

          {/* Center Hero Greeting */}
          <div className="my-12 lg:my-0 space-y-6">
            <h1 className="text-4xl sm:text-5xl lg:text-[54px] xl:text-[62px] font-bold tracking-tight leading-[1.06] text-white">
              Hello
              <br />
              KDR Team!{' '}
              <span className="inline-block align-middle" aria-hidden="true">
                👋
              </span>
            </h1>
            <p className="text-sm sm:text-base xl:text-[17px] text-white/85 leading-[1.6] font-normal max-w-[440px]">
              Simplify operations across web publishing, product knowledge Q&amp;As, and enterprise business mail from one unified workspace.
            </p>
          </div>

          {/* Bottom Copyright */}
          <div className="text-xs sm:text-[13px] text-white/60">
            &copy; {new Date().getFullYear()} KDR Softwares. All rights reserved.
          </div>
        </div>
      </div>

      {/* Right Clean Minimalist White Auth Panel */}
      <div className="lg:col-span-5 bg-white flex items-center justify-center px-6 py-12 sm:px-12 lg:px-16">
        <div className="w-full max-w-[380px] space-y-9">
          {/* Clean Brand Title (No Domain Clutter) */}
          <div>
            <span className="text-xl font-bold tracking-tight text-slate-950">KDR Softwares</span>
          </div>

          {resetConfirmMode ? (
            <form onSubmit={handlePasswordResetConfirm} className="space-y-6">
              <div className="space-y-1.5">
                <h2 className="text-2xl font-bold tracking-tight text-slate-950">Set New Panel Password</h2>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Choose a strong new password for your KDR Softwares administrator account.
                </p>
              </div>

              {errorMsg && (
                <div role="alert" className="p-3 rounded-md bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-start gap-2">
                  <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {resetConfirmed ? (
                <div className="space-y-4">
                  <p className="p-3 rounded-md bg-emerald-50 border border-emerald-200 text-xs text-emerald-700">
                    Password updated successfully. You can now sign in with your new password.
                  </p>
                  <button
                    type="button"
                    className="w-full py-3 rounded-md bg-[#18181B] hover:bg-black text-white text-xs sm:text-sm font-semibold transition-colors"
                    onClick={() => {
                      window.history.replaceState({}, '', '/');
                      setResetConfirmMode(false);
                      setErrorMsg(null);
                    }}
                  >
                    Continue to Sign In
                  </button>
                </div>
              ) : (
                <>
                  <div className="space-y-4">
                    <div>
                      <label className="sr-only" htmlFor="reset-new-pw">
                        New Password
                      </label>
                      <input
                        id="reset-new-pw"
                        type="password"
                        required
                        autoComplete="new-password"
                        placeholder="New password"
                        value={newResetPassword}
                        onChange={(e) => setNewResetPassword(e.target.value)}
                        className={UNDERLINE_INPUT_CLASS}
                      />
                    </div>
                    <div>
                      <label className="sr-only" htmlFor="reset-confirm-pw">
                        Confirm Password
                      </label>
                      <input
                        id="reset-confirm-pw"
                        type="password"
                        required
                        autoComplete="new-password"
                        placeholder="Confirm new password"
                        value={confirmResetPassword}
                        onChange={(e) => setConfirmResetPassword(e.target.value)}
                        className={UNDERLINE_INPUT_CLASS}
                      />
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5 pt-1">
                    <button
                      type="submit"
                      className="flex-1 py-3 rounded-md bg-[#18181B] hover:bg-black text-white text-xs sm:text-sm font-semibold transition-colors"
                    >
                      Confirm New Password
                    </button>
                    <button
                      type="button"
                      className="px-4 py-3 rounded-md border border-slate-200 text-xs sm:text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors"
                      onClick={() => {
                        window.history.replaceState({}, '', '/');
                        setResetConfirmMode(false);
                        setErrorMsg(null);
                      }}
                    >
                      Cancel
                    </button>
                  </div>
                </>
              )}
            </form>
          ) : !resetMode ? (
            <div className="space-y-6">
              <div className="space-y-1.5">
                <h2 className="text-2xl sm:text-[28px] font-bold tracking-tight text-slate-950">Welcome Back!</h2>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Authorized team members only. All sessions and actions are audited.
                </p>
              </div>

              {errorMsg && (
                <div role="alert" className="p-3 rounded-md bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-start gap-2">
                  <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
                <div className="space-y-4">
                  <div>
                    <label className="sr-only" htmlFor="panel-username">
                      Username
                    </label>
                    <input
                      id="panel-username"
                      type="text"
                      autoComplete="off"
                      {...register('username')}
                      className={UNDERLINE_INPUT_CLASS}
                      placeholder="Username"
                    />
                    {errors.username && (
                      <p className="text-[11px] text-rose-600 mt-1">{errors.username.message}</p>
                    )}
                  </div>

                  <div>
                    <label className="sr-only" htmlFor="panel-password">
                      Password
                    </label>
                    <div className="relative">
                      <input
                        id="panel-password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="current-password"
                        {...register('password')}
                        className={`${UNDERLINE_INPUT_CLASS} pr-9`}
                        placeholder="Password"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-1 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                    {errors.password && (
                      <p className="text-[11px] text-rose-600 mt-1">{errors.password.message}</p>
                    )}
                  </div>

                  {mfaRequired && (
                    <div className="p-3 rounded-md bg-blue-50/70 border border-blue-200 space-y-2">
                      <label className="flex items-center gap-1.5 text-xs font-medium text-slate-800" htmlFor="panel-otp">
                        <KeyRound className="w-3.5 h-3.5 text-[#232CC2]" />
                        6-Digit Authenticator Code
                      </label>
                      <input
                        id="panel-otp"
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        {...register('otp_code')}
                        className="w-full px-3 py-2 text-sm font-mono tracking-widest rounded border border-slate-200 bg-white focus:border-slate-900 focus:outline-none"
                        placeholder="000000"
                      />
                    </div>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full py-3 rounded-md bg-[#18181B] hover:bg-black disabled:opacity-50 text-white text-xs sm:text-sm font-semibold tracking-tight transition-colors"
                >
                  {isSubmitting ? 'Verifying...' : mfaRequired ? 'Verify MFA & Sign In' : 'Sign In Securely'}
                </button>
              </form>

              <p className="text-xs text-slate-500 text-center">
                Forgot password{' '}
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg(null);
                    setResetMode(true);
                  }}
                  className="font-semibold text-slate-900 underline underline-offset-4 hover:text-[#232CC2]"
                >
                  Click here
                </button>
              </p>
            </div>
          ) : (
            <form onSubmit={handlePasswordReset} className="space-y-6">
              <div className="space-y-1.5">
                <h2 className="text-2xl font-bold tracking-tight text-slate-950">Reset Password</h2>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Enter your registered KDR panel email to receive password reset instructions.
                </p>
              </div>

              {errorMsg && (
                <div role="alert" className="p-3 rounded-md bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-start gap-2">
                  <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {resetSent && (
                <p className="p-3 rounded-md bg-emerald-50 border border-emerald-200 text-xs text-emerald-700">
                  If an authorized account matches that email, reset instructions have been queued.
                </p>
              )}

              <div>
                <label className="sr-only" htmlFor="reset-email">
                  Registered Email
                </label>
                <input
                  id="reset-email"
                  type="email"
                  required
                  value={resetEmail}
                  onChange={(e) => setResetEmail(e.target.value)}
                  placeholder="name@kdrsoftwares.in"
                  className={UNDERLINE_INPUT_CLASS}
                />
              </div>

              <div className="flex items-center gap-2.5">
                <button
                  type="submit"
                  className="flex-1 py-3 rounded-md bg-[#18181B] hover:bg-black text-white text-xs sm:text-sm font-semibold transition-colors"
                >
                  Send Reset Email
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg(null);
                    setResetMode(false);
                  }}
                  className="px-4 py-3 rounded-md border border-slate-200 text-xs sm:text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors"
                >
                  Back
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};

