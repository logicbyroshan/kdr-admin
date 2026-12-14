import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { panelApi } from '../api/client';
import { AlertBanner, PageHeader } from '../components/ui/Primitives';
import { CampaignsTab } from './mail/CampaignsTab';
import type { MailboxAccount } from './mail/types';

export const CampaignsPage: React.FC = () => {
  const [bannerMsg, setBannerMsg] = useState<string | null>(null);

  const { data: mailboxes = [] } = useQuery({
    queryKey: ['panel-mail-mailboxes'],
    queryFn: async () => (await panelApi.get<MailboxAccount[]>('/mail/mailboxes/')).data,
  });

  return (
    <div className="space-y-5">
      <PageHeader
        title="Email Campaigns"
        subtitle="Permission-based outreach broadcasts synced with opted-in contacts and verified templates."
      />

      {bannerMsg && <AlertBanner message={bannerMsg} onDismiss={() => setBannerMsg(null)} />}

      <CampaignsTab mailboxes={mailboxes} onNotify={setBannerMsg} />
    </div>
  );
};
