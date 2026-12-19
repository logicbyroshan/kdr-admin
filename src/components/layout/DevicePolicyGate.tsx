import React from 'react';
import { Monitor, Tablet, ShieldCheck, ExternalLink } from 'lucide-react';
import { PUBLIC_SITE_URL } from '../../api/client';

/**
 * Usability Policy Gate (Part 4, Section 9):
 * On phone viewports (< 768px), displays a clear restricted-access screen.
 * Backend APIs independently enforce full authentication and RBAC authorization.
 */
export const DevicePolicyGate: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Avoid starting hidden sessions on phones. Keep mounted forms intact on resize.
  const [opened, setOpened] = React.useState(() => window.matchMedia('(min-width: 768px)').matches);
  React.useEffect(() => {
    if (opened) return;
    const viewport = window.matchMedia('(min-width: 768px)');
    const openWhenReady = () => {
      if (viewport.matches) setOpened(true);
    };
    viewport.addEventListener('change', openWhenReady);
    openWhenReady();
    return () => viewport.removeEventListener('change', openWhenReady);
  }, [opened]);

  return (
    <>
      <div className="md:hidden min-h-[100dvh] bg-black flex items-center justify-center p-6">
        <div className="max-w-sm w-full bg-[#0A0A0A] border border-neutral-800 rounded-xl p-6 shadow-2xl space-y-5 text-center text-white">
          <div className="flex items-center justify-center gap-3 text-[#38BDF8]">
            <div className="w-10 h-10 rounded-lg bg-[#0062E3]/15 border border-[#0062E3]/40 flex items-center justify-center">
              <Monitor className="w-5 h-5" />
            </div>
            <div className="w-10 h-10 rounded-lg bg-[#0062E3]/15 border border-[#0062E3]/40 flex items-center justify-center">
              <Tablet className="w-5 h-5" />
            </div>
          </div>

          <div className="space-y-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider text-[#38BDF8]">
              <ShieldCheck className="w-3.5 h-3.5 text-[#38BDF8]" />
              KDR Base
            </span>
            <h1 className="text-lg font-semibold text-white">
              Use KDR Base on a desktop or tablet.
            </h1>
            <p className="text-xs text-slate-400 leading-relaxed">
              Publishing, SEO previews and lead management require a screen at least 768 pixels wide.
            </p>
          </div>

          <div className="pt-3 border-t border-neutral-800 flex flex-col gap-2.5">
            <p className="text-[11px] text-slate-400">
              Switch to a laptop, desktop, or tablet browser in landscape/portrait mode to sign in.
            </p>
            <a
              href={PUBLIC_SITE_URL}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-md text-xs font-medium bg-[#0062E3] text-white hover:bg-[#0050CA] transition-colors"
            >
              <span>Visit Public Website</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>
      </div>

      <div className="hidden md:flex md:flex-col min-h-screen lg:h-full lg:min-h-0 lg:overflow-hidden">
        {opened && children}
      </div>
    </>
  );
};

