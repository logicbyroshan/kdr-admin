import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider, useAuth } from './auth/AuthContext';
import { DevicePolicyGate } from './components/layout/DevicePolicyGate';
import { AdminShell } from './components/layout/AdminShell';
import { LoginPage } from './pages/LoginPage';
import { DashboardPage } from './pages/DashboardPage';

const AnalyticsPage = lazy(() => import('./pages/AnalyticsPage').then((m) => ({ default: m.AnalyticsPage })));
const HomepagePage = lazy(() => import('./pages/HomepagePage').then((m) => ({ default: m.HomepagePage })));
const PagesModulePage = lazy(() => import('./pages/PagesModulePage').then((m) => ({ default: m.PagesModulePage })));
const ProductsPage = lazy(() => import('./pages/ProductsServicesPage').then((m) => ({ default: m.ProductsPage })));
const ServicesPage = lazy(() => import('./pages/ProductsServicesPage').then((m) => ({ default: m.ServicesPage })));
const PricingCollectionsPage = lazy(() =>
  import('./pages/PricingCollectionsPage').then((m) => ({ default: m.PricingCollectionsPage }))
);
const NavigationPage = lazy(() => import('./pages/NavigationPage').then((m) => ({ default: m.NavigationPage })));
const BlogPage = lazy(() => import('./pages/BlogPage').then((m) => ({ default: m.BlogPage })));
const MediaLibraryPage = lazy(() => import('./pages/MediaLibraryPage').then((m) => ({ default: m.MediaLibraryPage })));
const SEOPage = lazy(() => import('./pages/SEOPage').then((m) => ({ default: m.SEOPage })));
const LeadsPage = lazy(() => import('./pages/LeadsPage').then((m) => ({ default: m.LeadsPage })));
const ConversionPage = lazy(() => import('./pages/ConversionPage').then((m) => ({ default: m.ConversionPage })));
const CampaignsPage = lazy(() => import('./pages/CampaignsPage').then((m) => ({ default: m.CampaignsPage })));
const MailModulePage = lazy(() => import('./pages/MailModulePage').then((m) => ({ default: m.MailModulePage })));
const KMModulePage = lazy(() => import('./pages/KMModulePage').then((m) => ({ default: m.KMModulePage })));
const SettingsSecurityPage = lazy(() =>
  import('./pages/SettingsUsersAuditPages').then((m) => ({ default: m.SettingsSecurityPage }))
);
const UsersPage = lazy(() => import('./pages/SettingsUsersAuditPages').then((m) => ({ default: m.UsersPage })));
const AuditLogsPage = lazy(() =>
  import('./pages/SettingsUsersAuditPages').then((m) => ({ default: m.AuditLogsPage }))
);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

const GuardedRoute: React.FC<{ cap: string; children: React.ReactNode }> = ({ cap, children }) => {
  const { can } = useAuth();
  if (!can(cap)) {
    return (
      <div className="p-8 bg-white border border-slate-200 rounded-lg text-center space-y-2">
        <h2 className="text-sm font-semibold text-slate-900">Access Restricted by RBAC Policy</h2>
        <p className="text-xs text-slate-500">Your assigned role does not include permission for this module.</p>
      </div>
    );
  }
  return <>{children}</>;
};

const PanelRouter: React.FC = () => {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center">
        <div className="text-xs font-mono text-slate-500">Verifying secure panel session...</div>
      </div>
    );
  }

  if (!user) {
    return <LoginPage />;
  }

  return (
    <Suspense
      fallback={
        <div className="p-8 text-xs font-mono text-slate-500 animate-pulse">
          Loading workspace module...
        </div>
      }
    >
      <Routes>
        <Route element={<AdminShell />}>
          <Route index element={<DashboardPage />} />
          <Route path="analytics" element={<AnalyticsPage />} />
          <Route path="homepage" element={<GuardedRoute cap="cms.view"><HomepagePage /></GuardedRoute>} />
          <Route path="pages" element={<GuardedRoute cap="cms.view"><PagesModulePage /></GuardedRoute>} />
          <Route path="products" element={<GuardedRoute cap="cms.view"><ProductsPage /></GuardedRoute>} />
          <Route path="services" element={<GuardedRoute cap="cms.view"><ServicesPage /></GuardedRoute>} />
          <Route path="pricing" element={<GuardedRoute cap="cms.view"><PricingCollectionsPage /></GuardedRoute>} />
          <Route path="navigation" element={<GuardedRoute cap="cms.view"><NavigationPage /></GuardedRoute>} />
          <Route path="blog" element={<GuardedRoute cap="cms.view"><BlogPage /></GuardedRoute>} />
          <Route path="media" element={<GuardedRoute cap="media.view"><MediaLibraryPage /></GuardedRoute>} />
          <Route path="seo" element={<GuardedRoute cap="seo.view"><SEOPage /></GuardedRoute>} />
          <Route path="leads" element={<GuardedRoute cap="leads.view"><LeadsPage /></GuardedRoute>} />
          <Route path="conversion" element={<GuardedRoute cap="marketing.view"><ConversionPage /></GuardedRoute>} />
          <Route path="campaigns" element={<GuardedRoute cap="mail.campaigns.view"><CampaignsPage /></GuardedRoute>} />
          <Route path="mail" element={<GuardedRoute cap="mail.view"><MailModulePage /></GuardedRoute>} />
          <Route path="km" element={<GuardedRoute cap="km.view"><KMModulePage /></GuardedRoute>} />
          <Route path="settings" element={<SettingsSecurityPage />} />
          <Route path="users" element={<GuardedRoute cap="users.manage"><UsersPage /></GuardedRoute>} />
          <Route path="audit-logs" element={<GuardedRoute cap="audit.view"><AuditLogsPage /></GuardedRoute>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </Suspense>
  );
};

export const App: React.FC = () => {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <DevicePolicyGate>
          <AuthProvider>
            <PanelRouter />
          </AuthProvider>
        </DevicePolicyGate>
      </BrowserRouter>
    </QueryClientProvider>
  );
};

export default App;

