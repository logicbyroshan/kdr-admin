import React, { useState } from 'react';
import { useAuth } from '../auth/AuthContext';
import { KMAdminWorkspace } from './km/KMAdminWorkspace';
import { KMAssistantWorkspace } from './km/KMAssistantWorkspace';

export const KMModulePage: React.FC = () => {
  const { can } = useAuth();
  const canManageKM =
    can('km.edit') || can('km.manage') || can('km.approve') || can('km.publish');

  const [mode, setMode] = useState<'assistant' | 'admin'>('assistant');
  const [adminInitialSection, setAdminInitialSection] = useState<'overview' | 'ai-settings' | 'browse'>('overview');

  if (mode === 'admin' && canManageKM) {
    return (
      <KMAdminWorkspace
        initialSection={adminInitialSection}
        onReturnToAssistant={() => setMode('assistant')}
      />
    );
  }

  return (
    <KMAssistantWorkspace
      onOpenKnowledgeAdmin={(section = 'overview') => {
        if (!canManageKM) return;
        setAdminInitialSection(section);
        setMode('admin');
      }}
    />
  );
};
