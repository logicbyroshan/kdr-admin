import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ColumnDef } from '@tanstack/react-table';
import { KeyRound, Plus, Save, Shield, Unlock, UserPlus } from 'lucide-react';
import { panelApi } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { DataTable, PanelButton, PanelCard, StatusBadge } from '../components/ui/Primitives';

export const SettingsSecurityPage: React.FC = () => {
  const { user, can, policy, refreshSession } = useAuth();
  const qc = useQueryClient();
  const [pwForm, setPwForm] = useState({ current_password: '', new_password: '' });
  const [mfaPassword, setMfaPassword] = useState('');
  const [mfaOtp, setMfaOtp] = useState('');
  const [policyForm, setPolicyForm] = useState(policy);
  const [msg, setMsg] = useState<string | null>(null);

  const { data: siteSettings } = useQuery({
    queryKey: ['panel-site-settings'],
    enabled: can('cms.view'),
    queryFn: async () => (await panelApi.get<Record<string, string>>('/site-settings/')).data,
  });

  const { data: mfaInfo, refetch: refetchMfa } = useQuery({
    queryKey: ['panel-mfa-setup'],
    queryFn: async () =>
      (await panelApi.get<{ mfa_enabled: boolean; secret: string; provisioning_uri: string }>('/auth/mfa/')).data,
  });

  const [siteForm, setSiteForm] = useState<Record<string, string> | null>(null);
  const effectiveSite = siteForm || siteSettings || {};

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await panelApi.post('/auth/change-password/', pwForm);
      setPwForm({ current_password: '', new_password: '' });
      setMsg('Password changed cleanly.');
    } catch (err: unknown) {
      const e2 = err as { response?: { data?: unknown } };
      setMsg(`Password update error: ${JSON.stringify(e2.response?.data)}`);
    }
  };

  const handleToggleMfa = async (actionMode: 'enable' | 'disable') => {
    try {
      await panelApi.post('/auth/mfa/', {
        action: actionMode,
        password: mfaPassword,
        otp_code: mfaOtp,
      });
      setMfaPassword('');
      setMfaOtp('');
      await refetchMfa();
      await refreshSession();
      setMsg(actionMode === 'enable' ? 'TOTP MFA enabled on your account.' : 'TOTP MFA disabled.');
    } catch (err: unknown) {
      const e2 = err as { response?: { data?: { detail?: string } } };
      setMsg(e2.response?.data?.detail || 'MFA update failed.');
    }
  };

  return (
    <div className="space-y-6 text-xs">
      <div>
        <h2 className="text-lg font-semibold text-slate-900">Settings &amp; Security Configuration</h2>
        <p className="text-slate-500">Manage organization settings, personal credentials, TOTP 2FA authentication, and security policies.</p>
      </div>

      {msg && <div className="p-3 rounded-md bg-blue-50 border border-blue-200 text-slate-800">{msg}</div>}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Account Password & MFA */}
        <PanelCard className="p-5 space-y-4">
          <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-[#0062E3]" /> Account Security ({user?.username})
          </h3>
          <form onSubmit={handleChangePassword} className="space-y-2.5 pb-4 border-b border-slate-100">
            <input
              type="password"
              required
              placeholder="Current Password"
              value={pwForm.current_password}
              onChange={(e) => setPwForm((f) => ({ ...f, current_password: e.target.value }))}
              className="w-full px-3 py-1.5 rounded border border-slate-200"
            />
            <input
              type="password"
              required
              placeholder="New Strong Password"
              value={pwForm.new_password}
              onChange={(e) => setPwForm((f) => ({ ...f, new_password: e.target.value }))}
              className="w-full px-3 py-1.5 rounded border border-slate-200"
            />
            <PanelButton type="submit" size="sm">Update Password</PanelButton>
          </form>

          {mfaInfo && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-900">Two-Factor Authentication (TOTP MFA)</span>
                <StatusBadge status={mfaInfo.mfa_enabled ? 'active' : 'draft'} />
              </div>
              {!mfaInfo.mfa_enabled && mfaInfo.secret && (
                <div className="p-3 rounded bg-slate-50 border border-slate-200 space-y-1">
                  <p className="text-slate-600">Add this key in Google Authenticator / 1Password:</p>
                  <p className="font-mono font-semibold text-slate-900 select-all">{mfaInfo.secret}</p>
                </div>
              )}
              <input
                type="password"
                placeholder="Confirm Current Password"
                value={mfaPassword}
                onChange={(e) => setMfaPassword(e.target.value)}
                className="w-full px-3 py-1.5 rounded border border-slate-200"
              />
              {!mfaInfo.mfa_enabled && (
                <input
                  type="text"
                  placeholder="6-Digit Authenticator Code"
                  value={mfaOtp}
                  onChange={(e) => setMfaOtp(e.target.value)}
                  className="w-full px-3 py-1.5 rounded border border-slate-200 font-mono"
                />
              )}
              <PanelButton
                type="button"
                variant={mfaInfo.mfa_enabled ? 'secondary' : 'primary'}
                size="sm"
                onClick={() => handleToggleMfa(mfaInfo.mfa_enabled ? 'disable' : 'enable')}
              >
                {mfaInfo.mfa_enabled ? 'Disable MFA' : 'Verify & Enable MFA'}
              </PanelButton>
            </div>
          )}
        </PanelCard>

        {/* Global Security Policy (Super Admin) */}
        {can('security.manage') && policyForm && (
          <PanelCard className="p-5 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <Shield className="w-4 h-4 text-[#0062E3]" /> Global Security Policy
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-600 mb-1">Max Failed Logins</label>
                <input
                  type="number"
                  value={policyForm.max_failed_attempts}
                  onChange={(e) => setPolicyForm((p) => (p ? { ...p, max_failed_attempts: Number(e.target.value) } : p))}
                  className="w-full px-3 py-1.5 rounded border border-slate-200"
                />
              </div>
              <div>
                <label className="block text-slate-600 mb-1">Lockout Duration (min)</label>
                <input
                  type="number"
                  value={policyForm.lockout_minutes}
                  onChange={(e) => setPolicyForm((p) => (p ? { ...p, lockout_minutes: Number(e.target.value) } : p))}
                  className="w-full px-3 py-1.5 rounded border border-slate-200"
                />
              </div>
              <div>
                <label className="block text-slate-600 mb-1">Session Expiry (min)</label>
                <input
                  type="number"
                  value={policyForm.session_timeout_minutes}
                  onChange={(e) =>
                    setPolicyForm((p) => (p ? { ...p, session_timeout_minutes: Number(e.target.value) } : p))
                  }
                  className="w-full px-3 py-1.5 rounded border border-slate-200"
                />
              </div>
              <div className="flex items-end pb-1">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={policyForm.require_mfa_for_super_admin}
                    onChange={(e) =>
                      setPolicyForm((p) => (p ? { ...p, require_mfa_for_super_admin: e.target.checked } : p))
                    }
                  />
                  <span>Recommend Super Admin MFA</span>
                </label>
              </div>
            </div>
            <PanelButton
              type="button"
              size="sm"
              onClick={async () => {
                await panelApi.patch('/security/policy/', policyForm);
                await refreshSession();
                setMsg('Security policy updated and recorded in Audit Ledger.');
              }}
            >
              <Save className="w-3.5 h-3.5" /> Save Security Policy
            </PanelButton>
          </PanelCard>
        )}

        {/* Site Settings */}
        {can('cms.edit') && (
          <PanelCard className="lg:col-span-2 p-5 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900">Corporate Contact &amp; Social Configuration</h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {['company_name', 'general_email', 'support_email', 'location_text', 'social_linkedin', 'social_github'].map(
                (field) => (
                  <div key={field}>
                    <label className="block font-mono text-[11px] text-slate-500 mb-1">{field}</label>
                    <input
                      value={effectiveSite[field] || ''}
                      onChange={(e) =>
                        setSiteForm((prev) => ({ ...(prev || effectiveSite), [field]: e.target.value }))
                      }
                      className="w-full px-3 py-1.5 rounded border border-slate-200"
                    />
                  </div>
                )
              )}
            </div>
            <PanelButton
              type="button"
              size="sm"
              onClick={async () => {
                await panelApi.patch('/site-settings/', effectiveSite);
                qc.invalidateQueries({ queryKey: ['panel-site-settings'] });
                setMsg('Site settings updated.');
              }}
            >
              <Save className="w-3.5 h-3.5" /> Save Contact &amp; Social Settings
            </PanelButton>
          </PanelCard>
        )}
      </div>
    </div>
  );
};

interface AdminUserRow {
  id: number;
  username: string;
  email: string;
  first_name?: string;
  last_name?: string;
  role: string;
  role_label?: string;
  custom_role?: number | null;
  team_name?: string;
  extra_capabilities?: string[];
  revoked_capabilities?: string[];
  data_scope_override?: string;
  allowed_products_override?: string[];
  effective_data_scope?: string;
  capabilities?: string[];
  is_active: boolean;
  is_suspended?: boolean;
  mfa_enabled: boolean;
  failed_login_attempts: number;
  locked_until: string | null;
  last_login?: string | null;
}

interface PanelRoleRecord {
  id: number;
  slug: string;
  name: string;
  description: string;
  is_system: boolean;
  capabilities: string[];
  data_scope: string;
  allowed_km_products: string[];
  allowed_km_collections: string[];
  assigned_member_count: number;
}

interface CapabilityCatalogItem {
  key: string;
  module: string;
  section: string;
  action: string;
}

const PRODUCT_OPTIONS = [
  { slug: 'cardflow', label: 'CardFlow' },
  { slug: 'vidyaflow', label: 'VidyaFlow' },
  { slug: 'printflow', label: 'PrintFlow' },
  { slug: 'eazeflow', label: 'EazeFlow' },
  { slug: 'web_services', label: 'KDR Web Services' },
  { slug: 'corporate', label: 'Corporate & Brand' },
];

export const UsersPage: React.FC = () => {
  const { can } = useAuth();
  const qc = useQueryClient();
  const [subTab, setSubTab] = useState<'members' | 'roles'>('members');
  const [newUser, setNewUser] = useState({
    username: '',
    email: '',
    password: '',
    role: 'marketing_executive',
    team_name: '',
  });
  const [editingMember, setEditingMember] = useState<AdminUserRow | null>(null);
  const [resetPwUser, setResetPwUser] = useState<{ id: number; username: string; password: string } | null>(null);
  const [selectedRole, setSelectedRole] = useState<PanelRoleRecord | null>(null);
  const [newRoleForm, setNewRoleForm] = useState<{ name: string; slug: string; description: string } | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const { data: users = [] } = useQuery({
    queryKey: ['panel-users'],
    queryFn: async () => (await panelApi.get<AdminUserRow[]>('/users/')).data,
  });

  const { data: roles = [] } = useQuery({
    queryKey: ['panel-roles'],
    queryFn: async () => (await panelApi.get<PanelRoleRecord[]>('/roles/')).data,
  });

  const { data: catalogData } = useQuery({
    queryKey: ['panel-capabilities-catalog'],
    queryFn: async () =>
      (
        await panelApi.get<{
          capabilities: CapabilityCatalogItem[];
          data_scopes: Array<{ value: string; label: string }>;
        }>('/capabilities/')
      ).data,
  });

  const catalogByModule = useMemo(() => {
    const map: Record<string, CapabilityCatalogItem[]> = {};
    (catalogData?.capabilities || []).forEach((c) => {
      if (!map[c.module]) map[c.module] = [];
      map[c.module].push(c);
    });
    return map;
  }, [catalogData]);

  const createUser = useMutation({
    mutationFn: async () => panelApi.post('/users/', newUser),
    onSuccess: () => {
      setNewUser({ username: '', email: '', password: '', role: 'marketing_executive', team_name: '' });
      setFeedback('Team member provisioned and audited.');
      qc.invalidateQueries({ queryKey: ['panel-users'] });
    },
    onError: (err: unknown) => {
      const e = err as { response?: { data?: unknown } };
      setFeedback(`Error: ${JSON.stringify(e.response?.data)}`);
    },
  });

  const saveMemberOverrides = useMutation({
    mutationFn: async () => {
      if (!editingMember) return null;
      return (
        await panelApi.patch(`/users/${editingMember.id}/`, {
          role: editingMember.role,
          team_name: editingMember.team_name || '',
          data_scope_override: editingMember.data_scope_override || '',
          allowed_products_override: editingMember.allowed_products_override || [],
          extra_capabilities: editingMember.extra_capabilities || [],
          revoked_capabilities: editingMember.revoked_capabilities || [],
        })
      ).data;
    },
    onSuccess: () => {
      setEditingMember(null);
      setFeedback('Member permissions and data scope saved.');
      qc.invalidateQueries({ queryKey: ['panel-users'] });
    },
  });

  const saveRoleMatrix = useMutation({
    mutationFn: async () => {
      if (!selectedRole) return null;
      return (
        await panelApi.patch(`/roles/${selectedRole.id}/`, {
          name: selectedRole.name,
          description: selectedRole.description,
          capabilities: selectedRole.capabilities,
          data_scope: selectedRole.data_scope,
          allowed_km_products: selectedRole.allowed_km_products,
        })
      ).data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['panel-roles'] });
      qc.invalidateQueries({ queryKey: ['panel-users'] });
      setFeedback(`Updated permission matrix for role "${selectedRole?.name}".`);
    },
  });

  const createCustomRole = useMutation({
    mutationFn: async () => {
      if (!newRoleForm) return null;
      return (
        await panelApi.post('/roles/', {
          name: newRoleForm.name,
          slug: newRoleForm.slug,
          description: newRoleForm.description,
          capabilities: ['dashboard.view', 'km.view', 'mail.view'],
          data_scope: 'assigned',
        })
      ).data;
    },
    onSuccess: (created) => {
      setNewRoleForm(null);
      qc.invalidateQueries({ queryKey: ['panel-roles'] });
      if (created) setSelectedRole(created);
      setFeedback(`Custom role "${created?.name}" created.`);
    },
  });

  const cloneRole = useMutation({
    mutationFn: async (roleId: number) => (await panelApi.post(`/roles/${roleId}/clone/`, {})).data,
    onSuccess: (cloned) => {
      qc.invalidateQueries({ queryKey: ['panel-roles'] });
      setSelectedRole(cloned);
      setFeedback(`Cloned role into "${cloned.name}".`);
    },
  });

  const restoreRoleDefault = useMutation({
    mutationFn: async (roleId: number) => (await panelApi.post(`/roles/${roleId}/restore-default/`, {})).data,
    onSuccess: (restored) => {
      qc.invalidateQueries({ queryKey: ['panel-roles'] });
      setSelectedRole(restored);
      setFeedback(`Restored default permissions for "${restored.name}".`);
    },
  });

  return (
    <div className="space-y-5 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Team Members, Roles &amp; Granular Permissions</h2>
          <p className="text-slate-500">
            Configure custom roles, module/section/action permissions, KM product scopes, and account controls enforced by Django.
          </p>
        </div>
        <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
          <button
            type="button"
            onClick={() => setSubTab('members')}
            className={`px-3 py-1.5 rounded-md font-medium ${
              subTab === 'members' ? 'bg-[#0062E3] text-white' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Team Members ({users.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('roles')}
            className={`px-3 py-1.5 rounded-md font-medium ${
              subTab === 'roles' ? 'bg-[#0062E3] text-white' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Roles &amp; Permission Matrix ({roles.length})
          </button>
        </div>
      </div>

      {feedback && (
        <div className="p-3 rounded-lg bg-blue-50 border border-blue-200 text-slate-800 flex items-center justify-between">
          <span>{feedback}</span>
          <button type="button" onClick={() => setFeedback(null)} className="text-[#0062E3] font-semibold">
            Dismiss
          </button>
        </div>
      )}

      {subTab === 'members' && (
        <div className="space-y-4">
          <PanelCard className="p-4 space-y-3">
            <span className="font-semibold text-slate-800 flex items-center gap-1.5">
              <UserPlus className="w-4 h-4 text-[#0062E3]" /> Provision Team Member
            </span>
            <div className="grid grid-cols-1 md:grid-cols-6 gap-2.5">
              <input
                placeholder="Username"
                value={newUser.username}
                onChange={(e) => setNewUser((u) => ({ ...u, username: e.target.value }))}
                className="px-3 py-1.5 rounded border border-slate-200"
              />
              <input
                placeholder="Email"
                type="email"
                value={newUser.email}
                onChange={(e) => setNewUser((u) => ({ ...u, email: e.target.value }))}
                className="px-3 py-1.5 rounded border border-slate-200"
              />
              <input
                placeholder="Initial Password"
                type="password"
                value={newUser.password}
                onChange={(e) => setNewUser((u) => ({ ...u, password: e.target.value }))}
                className="px-3 py-1.5 rounded border border-slate-200"
              />
              <input
                placeholder="Team (e.g. Sales)"
                value={newUser.team_name}
                onChange={(e) => setNewUser((u) => ({ ...u, team_name: e.target.value }))}
                className="px-3 py-1.5 rounded border border-slate-200"
              />
              <select
                value={newUser.role}
                onChange={(e) => setNewUser((u) => ({ ...u, role: e.target.value }))}
                className="px-3 py-1.5 rounded border border-slate-200 bg-white"
              >
                {roles.map((r) => (
                  <option key={r.slug} value={r.slug}>{r.name}</option>
                ))}
              </select>
              <PanelButton type="button" size="sm" onClick={() => createUser.mutate()} disabled={!newUser.username || !newUser.password}>
                <Plus className="w-3.5 h-3.5" /> Create Member
              </PanelButton>
            </div>
          </PanelCard>

          <PanelCard className="divide-y divide-slate-100">
            {users.map((u) => (
              <div key={u.id} className="p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-slate-900">{u.username}</span>
                      <span className="text-slate-500">({u.email || 'no-email'})</span>
                      <StatusBadge status={u.is_suspended ? 'lost' : u.is_active ? 'active' : 'draft'} />
                      {u.team_name && (
                        <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px]">
                          Team: {u.team_name}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] font-mono text-slate-500 mt-0.5">
                      Role: {u.role_label || u.role} &bull; Scope: {u.effective_data_scope || 'assigned'} &bull; MFA:{' '}
                      {u.mfa_enabled ? 'On' : 'Off'} &bull; Capabilities: {u.capabilities?.length ?? 0}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={u.role}
                      onChange={async (e) => {
                        await panelApi.patch(`/users/${u.id}/`, { role: e.target.value });
                        qc.invalidateQueries({ queryKey: ['panel-users'] });
                        setFeedback(`Updated role for ${u.username}.`);
                      }}
                      className="px-2.5 py-1 rounded border border-slate-200 bg-white"
                    >
                      {roles.map((r) => (
                        <option key={r.slug} value={r.slug}>{r.name}</option>
                      ))}
                    </select>
                    <PanelButton
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => setEditingMember(editingMember?.id === u.id ? null : u)}
                    >
                      Configure Scopes &amp; Overrides
                    </PanelButton>
                    <PanelButton
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => setResetPwUser({ id: u.id, username: u.username, password: '' })}
                    >
                      Reset Password
                    </PanelButton>
                    <PanelButton
                      type="button"
                      variant={u.is_suspended ? 'secondary' : 'danger'}
                      size="sm"
                      onClick={async () => {
                        await panelApi.post(`/users/${u.id}/toggle-suspend/`);
                        qc.invalidateQueries({ queryKey: ['panel-users'] });
                      }}
                    >
                      {u.is_suspended ? 'Reactivate' : 'Suspend'}
                    </PanelButton>
                    {u.locked_until && (
                      <PanelButton
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={async () => {
                          await panelApi.post(`/users/${u.id}/unlock/`);
                          qc.invalidateQueries({ queryKey: ['panel-users'] });
                        }}
                      >
                        <Unlock className="w-3.5 h-3.5" /> Unlock
                      </PanelButton>
                    )}
                  </div>
                </div>

                {editingMember?.id === u.id && (
                  <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-3">
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">Team Name</label>
                        <input
                          type="text"
                          value={editingMember.team_name || ''}
                          onChange={(e) => setEditingMember({ ...editingMember, team_name: e.target.value })}
                          className="w-full px-2.5 py-1.5 rounded border border-slate-200 bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">Data Scope Override</label>
                        <select
                          value={editingMember.data_scope_override || ''}
                          onChange={(e) => setEditingMember({ ...editingMember, data_scope_override: e.target.value })}
                          className="w-full px-2.5 py-1.5 rounded border border-slate-200 bg-white"
                        >
                          <option value="">Use Role Default</option>
                          {(catalogData?.data_scopes || []).map((s) => (
                            <option key={s.value} value={s.value}>{s.label}</option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                          KM Product Scope (empty = all)
                        </label>
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {PRODUCT_OPTIONS.map((p) => {
                            const selected = (editingMember.allowed_products_override || []).includes(p.slug);
                            return (
                              <button
                                key={p.slug}
                                type="button"
                                onClick={() => {
                                  const curr = editingMember.allowed_products_override || [];
                                  const next = selected ? curr.filter((x) => x !== p.slug) : [...curr, p.slug];
                                  setEditingMember({ ...editingMember, allowed_products_override: next });
                                }}
                                className={`px-2 py-0.5 rounded border text-[10px] font-medium ${
                                  selected ? 'bg-[#0062E3] text-white border-[#0062E3]' : 'bg-white text-slate-600 border-slate-200'
                                }`}
                              >
                                {p.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-slate-200">
                      <div>
                        <span className="block text-[11px] font-semibold text-emerald-700 mb-1">
                          Explicit Extra Grants (Additions)
                        </span>
                        <div className="max-h-36 overflow-y-auto bg-white p-2 rounded border border-slate-200 space-y-1">
                          {(catalogData?.capabilities || []).map((c) => {
                            const checked = (editingMember.extra_capabilities || []).includes(c.key);
                            return (
                              <label key={c.key} className="flex items-center gap-2 text-[11px] cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => {
                                    const curr = editingMember.extra_capabilities || [];
                                    setEditingMember({
                                      ...editingMember,
                                      extra_capabilities: checked ? curr.filter((x) => x !== c.key) : [...curr, c.key],
                                    });
                                  }}
                                />
                                <span className="font-mono text-[10px] text-slate-500">{c.key}</span>
                                <span>{c.action}</span>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                      <div>
                        <span className="block text-[11px] font-semibold text-rose-700 mb-1">
                          Explicit Denies (Always Overrides Grants)
                        </span>
                        <div className="max-h-36 overflow-y-auto bg-white p-2 rounded border border-slate-200 space-y-1">
                          {(catalogData?.capabilities || []).map((c) => {
                            const checked = (editingMember.revoked_capabilities || []).includes(c.key);
                            return (
                              <label key={c.key} className="flex items-center gap-2 text-[11px] cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => {
                                    const curr = editingMember.revoked_capabilities || [];
                                    setEditingMember({
                                      ...editingMember,
                                      revoked_capabilities: checked ? curr.filter((x) => x !== c.key) : [...curr, c.key],
                                    });
                                  }}
                                />
                                <span className="font-mono text-[10px] text-rose-600">{c.key}</span>
                                <span>{c.action}</span>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    <div className="flex justify-end gap-2">
                      <PanelButton type="button" variant="secondary" size="sm" onClick={() => setEditingMember(null)}>
                        Cancel
                      </PanelButton>
                      <PanelButton type="button" size="sm" onClick={() => saveMemberOverrides.mutate()}>
                        <Save className="w-3.5 h-3.5" /> Save Member Overrides
                      </PanelButton>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </PanelCard>

          {resetPwUser && (
            <PanelCard className="p-4 border-amber-200 bg-amber-50/40 space-y-2">
              <div className="font-semibold text-slate-900">Set Temporary Password for {resetPwUser.username}</div>
              <div className="flex items-center gap-2">
                <input
                  type="password"
                  placeholder="New strong password (forced rotation on next login)"
                  value={resetPwUser.password}
                  onChange={(e) => setResetPwUser({ ...resetPwUser, password: e.target.value })}
                  className="flex-1 px-3 py-1.5 rounded border border-slate-200 bg-white"
                />
                <PanelButton
                  type="button"
                  size="sm"
                  disabled={!resetPwUser.password}
                  onClick={async () => {
                    await panelApi.post(`/users/${resetPwUser.id}/reset-password/`, {
                      new_password: resetPwUser.password,
                    });
                    setResetPwUser(null);
                    setFeedback(`Temporary password set for ${resetPwUser.username}.`);
                  }}
                >
                  Confirm Reset
                </PanelButton>
                <PanelButton type="button" variant="secondary" size="sm" onClick={() => setResetPwUser(null)}>
                  Cancel
                </PanelButton>
              </div>
            </PanelCard>
          )}
        </div>
      )}

      {/* SUBTAB 2: ROLES & PERMISSION MATRIX */}
      {subTab === 'roles' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          <PanelCard className="lg:col-span-4 overflow-hidden">
            <div className="p-3.5 border-b border-slate-100 flex items-center justify-between">
              <span className="font-semibold text-slate-900">Role Templates &amp; Custom Roles</span>
              {can('roles.manage') && (
                <PanelButton
                  type="button"
                  size="sm"
                  onClick={() => setNewRoleForm({ name: '', slug: '', description: '' })}
                >
                  <Plus className="w-3.5 h-3.5" /> Custom Role
                </PanelButton>
              )}
            </div>
            {newRoleForm && (
              <div className="p-3 bg-blue-50/60 border-b border-blue-200 space-y-2">
                <input
                  placeholder="Role Name (e.g. Regional Sales)"
                  value={newRoleForm.name}
                  onChange={(e) =>
                    setNewRoleForm({
                      ...newRoleForm,
                      name: e.target.value,
                      slug: e.target.value.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, ''),
                    })
                  }
                  className="w-full px-2.5 py-1.5 rounded border border-slate-200 bg-white"
                />
                <input
                  placeholder="slug_key"
                  value={newRoleForm.slug}
                  onChange={(e) => setNewRoleForm({ ...newRoleForm, slug: e.target.value })}
                  className="w-full px-2.5 py-1.5 rounded border border-slate-200 bg-white font-mono"
                />
                <div className="flex justify-end gap-2">
                  <PanelButton type="button" variant="secondary" size="sm" onClick={() => setNewRoleForm(null)}>
                    Cancel
                  </PanelButton>
                  <PanelButton type="button" size="sm" onClick={() => createCustomRole.mutate()} disabled={!newRoleForm.name || !newRoleForm.slug}>
                    Create
                  </PanelButton>
                </div>
              </div>
            )}
            <div className="divide-y divide-slate-100">
              {roles.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setSelectedRole(r)}
                  className={`w-full text-left p-3.5 hover:bg-slate-50 flex items-center justify-between gap-2 ${
                    selectedRole?.id === r.id ? 'bg-blue-50/75 border-l-2 border-l-[#0062E3]' : ''
                  }`}
                >
                  <div>
                    <div className="font-semibold text-slate-900">{r.name}</div>
                    <div className="text-[10px] font-mono text-slate-400">
                      {r.capabilities.length} perms &bull; scope: {r.data_scope} &bull; {r.assigned_member_count} members
                    </div>
                  </div>
                  <StatusBadge status={r.is_system ? 'published' : 'draft'} />
                </button>
              ))}
            </div>
          </PanelCard>

          <PanelCard className="lg:col-span-8 p-5 space-y-4">
            {!selectedRole ? (
              <div className="p-8 text-center text-slate-500">Select a role template on the left to inspect or customize its granular permissions matrix.</div>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">{selectedRole.name}</h3>
                    <p className="text-[11px] text-slate-500">{selectedRole.description}</p>
                  </div>
                  {can('roles.manage') && (
                    <div className="flex flex-wrap items-center gap-2">
                      <PanelButton type="button" variant="secondary" size="sm" onClick={() => cloneRole.mutate(selectedRole.id)}>
                        Clone Role
                      </PanelButton>
                      {selectedRole.is_system && selectedRole.slug !== 'super_admin' && (
                        <PanelButton type="button" variant="secondary" size="sm" onClick={() => restoreRoleDefault.mutate(selectedRole.id)}>
                          Restore Defaults
                        </PanelButton>
                      )}
                      <PanelButton
                        type="button"
                        size="sm"
                        onClick={() => {
                          if (
                            window.confirm(
                              `Apply ${selectedRole.capabilities.length} permission(s) with scope "${selectedRole.data_scope}" to role "${selectedRole.name}"?`
                            )
                          ) {
                            saveRoleMatrix.mutate();
                          }
                        }}
                      >
                        <Save className="w-3.5 h-3.5" /> Save Matrix
                      </PanelButton>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">Default Data Scope</label>
                    <select
                      value={selectedRole.data_scope}
                      onChange={(e) => setSelectedRole({ ...selectedRole, data_scope: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded border border-slate-200 bg-white"
                    >
                      {(catalogData?.data_scopes || []).map((s) => (
                        <option key={s.value} value={s.value}>{s.label}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">Restricted Product Scope</label>
                    <div className="flex flex-wrap gap-1 pt-1">
                      {PRODUCT_OPTIONS.map((p) => {
                        const checked = (selectedRole.allowed_km_products || []).includes(p.slug);
                        return (
                          <button
                            key={p.slug}
                            type="button"
                            onClick={() => {
                              const curr = selectedRole.allowed_km_products || [];
                              setSelectedRole({
                                ...selectedRole,
                                allowed_km_products: checked ? curr.filter((x) => x !== p.slug) : [...curr, p.slug],
                              });
                            }}
                            className={`px-2 py-0.5 rounded border text-[10px] ${
                              checked ? 'bg-[#0062E3] text-white border-[#0062E3]' : 'bg-white text-slate-600 border-slate-200'
                            }`}
                          >
                            {p.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Permission Matrix Grouped by Module */}
                <div className="space-y-3">
                  {Object.entries(catalogByModule).map(([modName, items]) => (
                    <div key={modName} className="border border-slate-200 rounded-lg overflow-hidden">
                      <div className="px-3 py-2 bg-slate-50 border-b border-slate-200 font-semibold text-slate-800">
                        {modName} Module
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:gap-px bg-slate-100">
                        {items.map((cap) => {
                          const enabled = selectedRole.capabilities.includes(cap.key);
                          return (
                            <label
                              key={cap.key}
                              className="bg-white px-3 py-2 flex items-center justify-between gap-2 cursor-pointer hover:bg-blue-50/40"
                            >
                              <div>
                                <div className="font-medium text-slate-800">{cap.section} &mdash; {cap.action}</div>
                                <div className="font-mono text-[10px] text-slate-400">{cap.key}</div>
                              </div>
                              <input
                                type="checkbox"
                                checked={enabled}
                                disabled={selectedRole.slug === 'super_admin'}
                                onChange={() => {
                                  const curr = selectedRole.capabilities || [];
                                  setSelectedRole({
                                    ...selectedRole,
                                    capabilities: enabled ? curr.filter((x) => x !== cap.key) : [...curr, cap.key],
                                  });
                                }}
                              />
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </PanelCard>
        </div>
      )}
    </div>
  );
};

interface AuditItem {
  id: number;
  actor_username: string;
  actor_role: string;
  action: string;
  action_label: string;
  resource_type: string;
  summary: string;
  ip_address: string | null;
  created_at: string;
}

export const AuditLogsPage: React.FC = () => {
  const [q, setQ] = useState('');
  const [action, setAction] = useState('');

  const { data: logs = [] } = useQuery({
    queryKey: ['panel-audit-logs', q, action],
    queryFn: async () => {
      const p = new URLSearchParams();
      if (q) p.set('q', q);
      if (action) p.set('action', action);
      return (await panelApi.get<AuditItem[]>(`/audit-logs/?${p.toString()}`)).data;
    },
  });

  const columns = useMemo<ColumnDef<AuditItem, unknown>[]>(
    () => [
      {
        accessorKey: 'created_at',
        header: 'Timestamp',
        cell: (info) => <span className="font-mono text-[11px]">{new Date(String(info.getValue())).toLocaleString()}</span>,
      },
      {
        accessorKey: 'actor_username',
        header: 'Actor',
        cell: ({ row }) => (
          <div>
            <span className="font-medium text-slate-900">{row.original.actor_username}</span>
            <span className="block font-mono text-[10px] text-slate-400">{row.original.actor_role}</span>
          </div>
        ),
      },
      {
        accessorKey: 'action_label',
        header: 'Action',
        cell: ({ row }) => <StatusBadge status={row.original.action} />,
      },
      {
        accessorKey: 'resource_type',
        header: 'Resource',
        cell: (info) => <span className="font-mono text-[11px]">{String(info.getValue())}</span>,
      },
      {
        accessorKey: 'summary',
        header: 'Summary',
      },
      {
        accessorKey: 'ip_address',
        header: 'IP',
        cell: (info) => <span className="font-mono text-[11px] text-slate-500">{String(info.getValue() || '—')}</span>,
      },
    ],
    []
  );

  return (
    <div className="space-y-5 text-xs">
      <div>
        <h2 className="text-lg font-semibold text-slate-900">Immutable Audit Logs</h2>
        <p className="text-slate-500">Tamper-resistant record of logins, failures, content publishing, role changes, and lead exports.</p>
      </div>

      <PanelCard className="p-3.5 flex flex-wrap gap-3">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search actor or summary..."
          className="px-3 py-1.5 rounded border border-slate-200 flex-1 min-w-[200px]"
        />
        <select value={action} onChange={(e) => setAction(e.target.value)} className="px-3 py-1.5 rounded border border-slate-200 bg-white">
          <option value="">All Events</option>
          <option value="login_success">Login Success</option>
          <option value="login_failed">Login Failed</option>
          <option value="publish">Published</option>
          <option value="role_change">Role Changed</option>
          <option value="lead_export">Lead Export</option>
          <option value="media_upload">Media Uploaded</option>
        </select>
      </PanelCard>

      <PanelCard className="overflow-hidden">
        <DataTable data={logs} columns={columns} />
      </PanelCard>
    </div>
  );
};

