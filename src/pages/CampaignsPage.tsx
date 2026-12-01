import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Megaphone } from 'lucide-react';
import { panelApi } from '../api/client';
import { CampaignsTab } from './mail/CampaignsTab';
import type { MailboxAccount } from './mail/types';

export const CampaignsPage: React.FC = () => {
  const [bannerMsg, setBannerMsg] = useState<string | null>(null);

  const { data: mailboxes = [] } = useQuery({
    queryKey: ['panel-mail-mailboxes'],
    queryFn: async () => (await panelApi.get<MailboxAccount[]>('/mail/mailboxes/')).data,
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-xs font-semibold mb-1 border border-indigo-200">
            <Megaphone className="w-3.5 h-3.5" />
            <span>Marketing &amp; Compliance Campaigns</span>
          </div>
          <h2 className="text-lg font-semibold text-slate-900 tracking-tight">
            Email Campaigns &amp; Opt-In Audience Broadcasts
          </h2>
          <p className="text-xs text-slate-500">
            Permission-based marketing campaigns, audience segmentation, KM pricing drift checks, and one-click unsubscribe compliance — separated from the KDR Mail business inbox.
          </p>
        </div>
      </div>

      {bannerMsg && (
        <div className="px-3.5 py-2 rounded-lg bg-blue-50 border border-blue-200 text-xs text-slate-800 flex items-center justify-between">
          <span>{bannerMsg}</span>
          <button type="button" onClick={() => setBannerMsg(null)} className="text-[#0062E3] font-semibold">
            Dismiss
          </button>
        </div>
      )}

      <CampaignsTab mailboxes={mailboxes} onNotify={setBannerMsg} />
    </div>
  );
};
