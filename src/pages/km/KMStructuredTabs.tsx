import React, { useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Cpu,
  ExternalLink,
  HardDrive,
  Package,
  Plus,
  Server,
  ShieldAlert,
  Sparkles,
  Upload,
} from 'lucide-react';
import { KMArticle, KMDocument } from './types';
import { PanelButton, PanelCard, StatusBadge } from '../../components/ui/Primitives';

interface StructuredTabProps {
  articles: KMArticle[];
  documents: KMDocument[];
  onOpenArticle: (slug: string) => void;
  onUploadDocument: (file: File, title: string) => Promise<void>;
  onNewArticleWithType: (recordType: string, productSlug?: string) => void;
}

/* =========================================================================
   1. PRODUCTS KNOWLEDGE TAB
========================================================================= */
export const KMProductsTab: React.FC<StructuredTabProps> = ({
  articles,
  onOpenArticle,
  onNewArticleWithType,
}) => {
  const products = [
    {
      slug: 'cardflow',
      name: 'CardFlow',
      badge: '100,000+ Production Cards',
      tagline: 'Commercial ID Card Data Management & Pre-Press Packaging',
      description: 'Multi-tenant organization schemas, Word/Excel data intake, embedded photo extraction, biometric face detection, duplicate checks, and CorelDRAW print merge packages.',
      implementedFeatures: [
        'Multi-tenant Organization & Tenant isolation',
        'Owner, Admin (max 10), and Assistant (max 100) roles',
        'Dynamic custom data tables and validation rules',
        'Docx/Xlsx embedded photo extraction',
        'Biometric QA Studio & face aspect ratio check',
        'CorelDRAW Print Merge CSV/Excel export bundles',
      ],
      roadmapFeatures: [
        'Direct PrintFlow 10-up layout generation',
        'Automated barcode/QR code serial injector',
        'Multi-campus student card synchronization',
      ],
      specSlug: 'cardflow-system-specification',
    },
    {
      slug: 'vidyaflow',
      name: 'VidyaFlow',
      badge: 'CBSE Compliant',
      tagline: 'AI-First School & Campus Management ERP',
      description: 'Comprehensive educational platform for schools across Madhya Pradesh: student lifecycle, mobile attendance with instant SMS absence alerts, fee counter POS receipts, and CBSE marks.',
      implementedFeatures: [
        'Student Information System (SIS) & profile vault',
        'Mobile attendance marking with parent SMS triggers',
        'Multi-head fee scheduler & POS receipts with QR',
        'CBSE examination grading tables & report cards',
      ],
      roadmapFeatures: [
        'RFID automated gate attendance integration',
        'AI teacher lesson plan assistant',
        'School bus GPS tracking parent notification portal',
      ],
      specSlug: 'vidyaflow-system-specification',
    },
    {
      slug: 'printflow',
      name: 'PrintFlow',
      badge: 'Roadmap Product',
      tagline: 'Automated 10-Up Sheet Imposition & PDF Generation Engine',
      description: 'Pre-press vector layout automation designed to take CardFlow approved datasets and generate print-ready imposition sheets directly without manual CorelDRAW manipulation.',
      implementedFeatures: [
        '10-up sheet imposition coordinate mapping prototype',
        'Vector PDF text box replacement experiments',
      ],
      roadmapFeatures: [
        'Full automated raster-to-vector print pipeline',
        'Bleed margin and crop mark generator',
        'Direct thermal card printer spooler driver',
      ],
      specSlug: '',
    },
    {
      slug: 'eazeflow',
      name: 'EazeFlow',
      badge: 'Utility Suite',
      tagline: 'Zero-Dependency Data Sanitization & Formatting Tools',
      description: 'Local and offline utilities for spreadsheet normalization, extra-space removal, capitalization cleaning, photo quantization, and batch image compression.',
      implementedFeatures: [
        'Spreadsheet whitespace and newline cleaner',
        'Passport photo 35x45mm studio generator',
        'Batch PNG/JPEG quantization compression engine',
      ],
      roadmapFeatures: [
        'Offline desktop Electron/Tauri package',
        'Batch CSV encoding converter (UTF-8 / ANSI)',
      ],
      specSlug: '',
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-bold text-slate-900">Product Knowledge Spaces</h2>
          <p className="text-xs text-slate-500">
            Authoritative specifications, data schemas, and architecture blueprints for all 4 core platforms.
          </p>
        </div>
        <PanelButton
          variant="primary"
          size="sm"
          onClick={() => onNewArticleWithType('tech_doc')}
        >
          <Plus className="w-3.5 h-3.5" />
          <span>New Product Spec</span>
        </PanelButton>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {products.map((prod) => (
          <PanelCard key={prod.slug} className="p-6 space-y-4 flex flex-col justify-between">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="p-2 rounded bg-blue-50 text-[#0062E3]">
                    <Package className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-slate-900">{prod.name}</h3>
                    <div className="text-[11px] font-mono text-[#0062E3]">{prod.tagline}</div>
                  </div>
                </div>
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                  {prod.badge}
                </span>
              </div>

              <p className="text-xs text-slate-600 leading-relaxed">{prod.description}</p>

              {/* Implemented vs Planned Split */}
              <div className="space-y-2 pt-2 border-t border-slate-100">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700 flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Implemented &amp; Production Verified
                </div>
                <ul className="space-y-1">
                  {prod.implementedFeatures.map((feat, i) => (
                    <li key={i} className="text-xs text-slate-700 flex items-start gap-1.5 ml-1">
                      <span className="text-emerald-500 font-bold">•</span>
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="space-y-2 pt-2 border-t border-slate-100">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-amber-700 flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5" /> Active Roadmap (Planned)
                </div>
                <ul className="space-y-1">
                  {prod.roadmapFeatures.map((feat, i) => (
                    <li key={i} className="text-xs text-slate-500 flex items-start gap-1.5 ml-1">
                      <span className="text-amber-500 font-bold">•</span>
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
              <span className="text-[11px] text-slate-400 font-mono">
                {articles.filter((a) => a.product_slug === prod.slug).length} Technical Documents
              </span>
              {prod.specSlug ? (
                <PanelButton
                  variant="primary"
                  size="sm"
                  onClick={() => onOpenArticle(prod.specSlug)}
                >
                  <span>Open Full Specification</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </PanelButton>
              ) : (
                <PanelButton
                  variant="secondary"
                  size="sm"
                  onClick={() => onNewArticleWithType('tech_doc', prod.slug)}
                >
                  <span>Create Spec Document</span>
                </PanelButton>
              )}
            </div>
          </PanelCard>
        ))}
      </div>
    </div>
  );
};

/* =========================================================================
   2. TECHNICAL ARCHITECTURE & MERMAID DIAGRAMS TAB
========================================================================= */
export const KMArchitectureTab: React.FC<StructuredTabProps> = ({
  articles,
  onOpenArticle,
  onNewArticleWithType,
}) => {
  const [diagramDraft] = useState(
    `graph TD
    Client[Browser / Client] -->|HTTPS| Cloudflare[Cloudflare CDN & Edge]
    Cloudflare -->|Strict SSL| Nginx[Nginx Reverse Proxy :443]
    Nginx -->|/api/v1/*| Gunicorn[Gunicorn WSGI :8000]
    Gunicorn --> Django[Django 5.2 Backend]
    Django --> PostgreSQL[(PostgreSQL 15)]
    Django --> Redis[(Redis 7 Cache)]`
  );

  const archArticles = articles.filter(
    (a) => a.record_type === 'architecture' || a.tags.includes('architecture')
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-bold text-slate-900">Technical Architecture &amp; Diagrams</h2>
          <p className="text-xs text-slate-500">
            Interactive system topologies, data flows, and versioned Mermaid architecture diagrams.
          </p>
        </div>
        <PanelButton
          variant="primary"
          size="sm"
          onClick={() => onNewArticleWithType('architecture')}
        >
          <Plus className="w-3.5 h-3.5" />
          <span>New Architecture Record</span>
        </PanelButton>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <PanelCard className="p-5 lg:col-span-2 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-[#0062E3]" />
              Active System Topology Diagram
            </h3>
            <span className="text-[11px] font-mono text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded">
              Verified Production Topology
            </span>
          </div>

          <div className="p-5 bg-white border border-slate-200 rounded-lg shadow-2xs overflow-x-auto text-center">
            <div className="text-xs font-mono text-slate-400 mb-2">Monorepo Edge &amp; Service Pipeline</div>
            <div className="inline-block p-4 bg-slate-50/50 rounded border border-slate-100 font-mono text-xs text-slate-700 whitespace-pre text-left">
              {diagramDraft}
            </div>
          </div>

          <div className="flex items-center justify-between pt-2">
            <span className="text-xs text-slate-500">
              Supports sequence diagrams, flowcharts, entity-relationship models, and network maps.
            </span>
            <PanelButton
              variant="secondary"
              size="sm"
              onClick={() => onOpenArticle('system-architecture-overview')}
            >
              <span>View System Architecture Spec</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </PanelButton>
          </div>
        </PanelCard>

        {/* Architecture Records List */}
        <PanelCard className="p-5 space-y-4">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Architecture Records ({archArticles.length})
          </h3>
          <div className="divide-y divide-slate-100">
            {archArticles.map((art) => (
              <div
                key={art.id}
                onClick={() => onOpenArticle(art.slug)}
                className="py-3 px-2 -mx-2 hover:bg-slate-50 rounded cursor-pointer transition-colors space-y-1"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-900 hover:text-[#0062E3] transition-colors truncate max-w-xs">
                    {art.title}
                  </span>
                  <StatusBadge status={art.status} />
                </div>
                <p className="text-[11px] text-slate-500 line-clamp-2">{art.summary}</p>
                <div className="text-[10px] text-slate-400 font-mono">v{art.version} • {art.word_count} words</div>
              </div>
            ))}
          </div>
        </PanelCard>
      </div>
    </div>
  );
};

/* =========================================================================
   3. APIS & INTEGRATIONS TAB
========================================================================= */
export const KMAPIsTab: React.FC<StructuredTabProps> = ({
  onNewArticleWithType,
}) => {
  const apiEndpoints = [
    {
      method: 'GET',
      path: '/api/v1/products/',
      auth: 'Public',
      rateLimit: 'None',
      description: 'Returns published product suites with pricing plans and verified features.',
    },
    {
      method: 'POST',
      path: '/api/v1/enquiries/',
      auth: 'Public',
      rateLimit: '10/hour',
      description: 'Lead generation endpoint with honeypot bot trap, attribution capture, and duplicate suppression.',
    },
    {
      method: 'GET',
      path: '/sitemap.xml',
      auth: 'Public',
      rateLimit: 'None',
      description: 'Dynamically generated XML sitemap streaming published routes, products, and blog posts.',
    },
    {
      method: 'GET',
      path: '/api/v1/cms/bootstrap/',
      auth: 'Public',
      rateLimit: 'None',
      description: 'Public CMS bootstrap payload delivering homepage sections, navigation menus, and site branding.',
    },
    {
      method: 'GET',
      path: '/api/v1/panel/leads/',
      auth: 'Session / RBAC (leads.view)',
      rateLimit: 'Session Throttled',
      description: 'Central leads inbox with stage filtering, internal follow-up notes, and CSV export.',
    },
    {
      method: 'POST',
      path: '/api/v1/panel/km/articles/',
      auth: 'Session / RBAC (km.edit)',
      rateLimit: 'Session Throttled',
      description: 'Creates knowledge articles with draft isolation and immutable revision snapshots.',
    },
    {
      method: 'POST',
      path: '/api/v1/panel/km/articles/{id}/publish/',
      auth: 'Session / RBAC (km.publish)',
      rateLimit: 'Session Throttled',
      description: 'Promotes draft content to published version and records audit log.',
    },
    {
      method: 'GET',
      path: '/api/v1/panel/km/search/',
      auth: 'Session / RBAC (km.view)',
      rateLimit: 'Session Throttled',
      description: 'Global knowledge search with strict RBAC visibility filtering.',
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-bold text-slate-900">REST API &amp; Integrations Catalog</h2>
          <p className="text-xs text-slate-500">
            Authoritative reference of public endpoints, panel APIs, authentication mechanisms, and request limits.
          </p>
        </div>
        <PanelButton
          variant="primary"
          size="sm"
          onClick={() => onNewArticleWithType('api_ref')}
        >
          <Plus className="w-3.5 h-3.5" />
          <span>New API Reference</span>
        </PanelButton>
      </div>

      <PanelCard className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-700 font-semibold">
                <th className="py-3 px-4">Method</th>
                <th className="py-3 px-4">URL Route</th>
                <th className="py-3 px-4">Authentication</th>
                <th className="py-3 px-4">Throttle / Rate Limit</th>
                <th className="py-3 px-4">Description</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {apiEndpoints.map((ep, i) => (
                <tr key={i} className="hover:bg-slate-50/60 transition-colors">
                  <td className="py-3 px-4">
                    <span
                      className={`font-mono font-bold text-[11px] px-2 py-0.5 rounded ${
                        ep.method === 'GET'
                          ? 'bg-blue-50 text-[#0062E3]'
                          : ep.method === 'POST'
                          ? 'bg-emerald-50 text-emerald-700'
                          : ep.method === 'PATCH'
                          ? 'bg-amber-50 text-amber-700'
                          : 'bg-rose-50 text-rose-700'
                      }`}
                    >
                      {ep.method}
                    </span>
                  </td>
                  <td className="py-3 px-4 font-mono text-slate-900 font-medium">{ep.path}</td>
                  <td className="py-3 px-4 text-slate-600">{ep.auth}</td>
                  <td className="py-3 px-4 font-mono text-[11px] text-slate-500">{ep.rateLimit}</td>
                  <td className="py-3 px-4 text-slate-700">{ep.description}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </PanelCard>
    </div>
  );
};

/* =========================================================================
   4. INFRASTRUCTURE & SERVERS TAB
========================================================================= */
export const KMInfrastructureTab: React.FC<StructuredTabProps> = ({
  onOpenArticle,
}) => {
  const services = [
    {
      name: 'Nginx Web Server',
      service: 'nginx.service',
      port: '80 / 443',
      role: 'Reverse proxy, TLS termination, static asset delivery',
      status: 'Active (Running)',
      restartCmd: 'sudo systemctl reload nginx',
    },
    {
      name: 'Gunicorn WSGI Application Server',
      service: 'gunicorn.service',
      port: '127.0.0.1:8000',
      role: 'Django application worker execution (5 sync workers)',
      status: 'Active (Running)',
      restartCmd: 'sudo systemctl reload gunicorn',
    },
    {
      name: 'PostgreSQL Relational Database',
      service: 'postgresql.service',
      port: '127.0.0.1:5432',
      role: 'Production transactional datastore & relational integrity',
      status: 'Active (Running)',
      restartCmd: 'sudo systemctl restart postgresql',
    },
    {
      name: 'Redis In-Memory Cache',
      service: 'redis-server.service',
      port: '127.0.0.1:6379',
      role: 'Rate limiting throttles & cache backend',
      status: 'Active (Running)',
      restartCmd: 'sudo systemctl restart redis-server',
    },
    {
      name: 'Cloudflare Edge CDN & WAF',
      service: 'Cloudflare Managed',
      port: 'Anycast Edge',
      role: 'DDoS mitigation, SSL Strict termination, Edge asset caching',
      status: 'Protected',
      restartCmd: 'Purge via Cloudflare API / Console',
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-bold text-slate-900">Infrastructure &amp; Server Topology</h2>
          <p className="text-xs text-slate-500">
            Hardware specifications, systemd services, operational runbooks, and reload commands.
          </p>
        </div>
        <PanelButton
          variant="secondary"
          size="sm"
          onClick={() => onOpenArticle('infrastructure-vps-topology')}
        >
          <span>View VPS Topology Runbook</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </PanelButton>
      </div>

      {/* Hardware Specifications */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <PanelCard className="p-4 space-y-1">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-[11px] font-medium uppercase tracking-wider">Operating System</span>
            <Server className="w-4 h-4 text-slate-400" />
          </div>
          <div className="text-sm font-bold text-slate-900">Ubuntu 22.04 LTS</div>
          <div className="text-[10px] text-slate-400">Jammy Jellyfish x86_64</div>
        </PanelCard>

        <PanelCard className="p-4 space-y-1">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-[11px] font-medium uppercase tracking-wider">Compute Cores</span>
            <Cpu className="w-4 h-4 text-[#0062E3]" />
          </div>
          <div className="text-sm font-bold text-slate-900">4 vCPU Dedicated</div>
          <div className="text-[10px] text-slate-400">KVM Compute Slice</div>
        </PanelCard>

        <PanelCard className="p-4 space-y-1">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-[11px] font-medium uppercase tracking-wider">System Memory</span>
            <HardDrive className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-sm font-bold text-slate-900">8 GB ECC RAM</div>
          <div className="text-[10px] text-slate-400">Low Memory Footprint</div>
        </PanelCard>

        <PanelCard className="p-4 space-y-1">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-[11px] font-medium uppercase tracking-wider">Storage Pool</span>
            <HardDrive className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="text-sm font-bold text-slate-900">160 GB NVMe SSD</div>
          <div className="text-[10px] text-slate-400">High IOPS Persistent</div>
        </PanelCard>
      </div>

      {/* Systemd Services Matrix */}
      <PanelCard className="p-5 space-y-4">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
          Core System Services &amp; Runbooks
        </h3>
        <div className="divide-y divide-slate-100">
          {services.map((srv, i) => (
            <div key={i} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <h4 className="text-xs font-bold text-slate-900">{srv.name}</h4>
                  <span className="font-mono text-[10px] bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded">
                    {srv.service}
                  </span>
                  <span className="font-mono text-[10px] bg-blue-50 text-[#0062E3] px-1.5 py-0.5 rounded">
                    {srv.port}
                  </span>
                </div>
                <p className="text-xs text-slate-500">{srv.role}</p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <span className="text-[11px] font-mono text-slate-600 bg-slate-50 border border-slate-200 px-2.5 py-1 rounded">
                  {srv.restartCmd}
                </span>
                <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
                  {srv.status}
                </span>
              </div>
            </div>
          ))}
        </div>
      </PanelCard>
    </div>
  );
};

/* =========================================================================
   5. CONFIGURATION REGISTRY TAB (ZERO SECRETS)
========================================================================= */
export const KMConfigRegistryTab: React.FC<StructuredTabProps> = ({
  onOpenArticle,
}) => {
  const configs = [
    {
      name: 'DJANGO_SECRET_KEY',
      app: 'Backend',
      required: true,
      example: 'django-insecure-example-key-64-characters-random',
      description: 'Used for cryptographic session signing, CSRF protection, and password reset tokens.',
    },
    {
      name: 'DATABASE_URL',
      app: 'Backend',
      required: true,
      example: 'postgresql://kdr_user:PASSWORD@127.0.0.1:5432/kdr_db',
      description: 'PostgreSQL database connection URI including credentials, port, and database name.',
    },
    {
      name: 'REDIS_URL',
      app: 'Backend',
      required: false,
      example: 'redis://127.0.0.1:6379/1',
      description: 'In-memory Redis connection URI used for throttling and cache invalidation.',
    },
    {
      name: 'CORS_ALLOWED_ORIGINS',
      app: 'Backend',
      required: true,
      example: 'https://kdrsoftwares.in,https://panel.kdrsoftwares.in',
      description: 'Comma-separated list of whitelisted cross-origin request headers allowed in production.',
    },
    {
      name: 'VITE_BACKEND_URL',
      app: 'Frontend / Admin',
      required: true,
      example: 'https://kdrsoftwares.in',
      description: 'Base API endpoint used by client HTTP clients in Vite development and production builds.',
    },
    {
      name: 'EMAIL_HOST',
      app: 'Backend Mail',
      required: false,
      example: 'smtp.resend.com',
      description: 'Outbound SMTP mail gateway host for transactional emails.',
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-bold text-slate-900">Configuration Registry</h2>
          <p className="text-xs text-slate-500">
            Authoritative registry of configuration variables, expected formats, and safe examples (Zero secrets stored).
          </p>
        </div>
        <PanelButton
          variant="secondary"
          size="sm"
          onClick={() => onOpenArticle('configuration-registry-blueprint')}
        >
          <span>Open Full Registry Blueprint</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </PanelButton>
      </div>

      <div className="p-4 rounded-lg bg-amber-50/80 border border-amber-200 text-amber-900 text-xs flex items-start gap-3">
        <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
        <div>
          <strong>Security Principle:</strong> Production passwords, private encryption keys, and live API tokens must never be stored in Knowledge Management. Always use sanitized placeholder examples.
        </div>
      </div>

      <PanelCard className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-700 font-semibold">
                <th className="py-3 px-4">Variable Name</th>
                <th className="py-3 px-4">Component</th>
                <th className="py-3 px-4">Required</th>
                <th className="py-3 px-4">Safe Example Placeholder</th>
                <th className="py-3 px-4">Purpose &amp; Dependencies</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {configs.map((cfg, i) => (
                <tr key={i} className="hover:bg-slate-50/60 transition-colors">
                  <td className="py-3 px-4 font-mono font-bold text-slate-900">{cfg.name}</td>
                  <td className="py-3 px-4 text-slate-600">{cfg.app}</td>
                  <td className="py-3 px-4">
                    {cfg.required ? (
                      <span className="text-[10px] font-semibold text-rose-700 bg-rose-50 px-2 py-0.5 rounded">
                        Required
                      </span>
                    ) : (
                      <span className="text-[10px] font-semibold text-slate-500 bg-slate-100 px-2 py-0.5 rounded">
                        Optional
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-4 font-mono text-[11px] text-[#0062E3]">{cfg.example}</td>
                  <td className="py-3 px-4 text-slate-600">{cfg.description}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </PanelCard>
    </div>
  );
};

/* =========================================================================
   6. TROUBLESHOOTING & INCIDENTS TAB
========================================================================= */
export const KMTroubleshootingTab: React.FC<StructuredTabProps> = ({
  articles,
  onOpenArticle,
  onNewArticleWithType,
}) => {
  const records = articles.filter(
    (a) => a.record_type === 'troubleshooting' || a.record_type === 'incident'
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-bold text-slate-900">Troubleshooting Runbooks &amp; Incident Postmortems</h2>
          <p className="text-xs text-slate-500">
            Verified issue diagnoses, root causes, permanent resolutions, and lessons learned.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <PanelButton
            variant="secondary"
            size="sm"
            onClick={() => onNewArticleWithType('troubleshooting')}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Runbook</span>
          </PanelButton>
          <PanelButton
            variant="primary"
            size="sm"
            onClick={() => onNewArticleWithType('incident')}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Incident Postmortem</span>
          </PanelButton>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {records.map((art) => (
          <PanelCard
            key={art.id}
            onClick={() => onOpenArticle(art.slug)}
            className="p-5 hover:border-blue-300 hover:shadow-xs transition-all cursor-pointer space-y-3"
          >
            <div className="flex items-center justify-between">
              <span
                className={`font-mono text-[10px] uppercase font-semibold px-2 py-0.5 rounded ${
                  art.record_type === 'incident'
                    ? 'bg-rose-50 text-rose-700 border border-rose-200'
                    : 'bg-amber-50 text-amber-700 border border-amber-200'
                }`}
              >
                {art.record_type === 'incident' ? 'Incident Postmortem' : 'Troubleshooting Runbook'}
              </span>
              <span className="text-[11px] font-mono text-slate-400">
                {art.updated_at ? art.updated_at.slice(0, 10) : 'Recent'}
              </span>
            </div>

            <h3 className="text-sm font-bold text-slate-900 hover:text-[#0062E3] transition-colors leading-snug">
              {art.title}
            </h3>

            <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
              {art.summary || 'Technical diagnosis, error log symptoms, root cause, and verified resolution steps.'}
            </p>

            <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100">
              {art.tags.map((t, i) => (
                <span key={i} className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                  #{t}
                </span>
              ))}
            </div>
          </PanelCard>
        ))}
      </div>
    </div>
  );
};

/* =========================================================================
   7. SOPS & DECISION RECORDS (ADRS) TAB
========================================================================= */
export const KMSOPsAndDecisionsTab: React.FC<StructuredTabProps> = ({
  articles,
  onOpenArticle,
  onNewArticleWithType,
}) => {
  const records = articles.filter(
    (a) => a.record_type === 'sop' || a.record_type === 'decision'
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-bold text-slate-900">SOPs &amp; Architecture Decision Records (ADRs)</h2>
          <p className="text-xs text-slate-500">
            Standard operating procedures, repeatable runbooks, and historical architectural decisions.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <PanelButton
            variant="secondary"
            size="sm"
            onClick={() => onNewArticleWithType('sop')}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New SOP</span>
          </PanelButton>
          <PanelButton
            variant="primary"
            size="sm"
            onClick={() => onNewArticleWithType('decision')}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Decision (ADR)</span>
          </PanelButton>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {records.map((art) => (
          <PanelCard
            key={art.id}
            onClick={() => onOpenArticle(art.slug)}
            className="p-5 hover:border-blue-300 hover:shadow-xs transition-all cursor-pointer space-y-3"
          >
            <div className="flex items-center justify-between">
              <span
                className={`font-mono text-[10px] uppercase font-semibold px-2 py-0.5 rounded ${
                  art.record_type === 'decision'
                    ? 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                    : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                }`}
              >
                {art.record_type === 'decision' ? 'Decision Record (ADR)' : 'Standard Operating Procedure'}
              </span>
              <StatusBadge status={art.status} />
            </div>

            <h3 className="text-sm font-bold text-slate-900 hover:text-[#0062E3] transition-colors leading-snug">
              {art.title}
            </h3>

            <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">{art.summary}</p>

            <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-[11px] text-slate-400">
              <span>Author: {art.author_username || 'Admin'}</span>
              <span>{art.word_count || 0} words</span>
            </div>
          </PanelCard>
        ))}
      </div>
    </div>
  );
};

/* =========================================================================
   8. DOCUMENTS & FILE MANAGEMENT TAB
========================================================================= */
export const KMDocumentsTab: React.FC<StructuredTabProps> = ({
  documents,
  onUploadDocument,
}) => {
  const [fileToUpload, setFileToUpload] = useState<File | null>(null);
  const [docTitle, setDocTitle] = useState('');
  const [isUploading, setIsUploading] = useState(false);

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fileToUpload || !docTitle.trim()) {
      alert('Please select a file and provide a title.');
      return;
    }
    setIsUploading(true);
    try {
      await onUploadDocument(fileToUpload, docTitle);
      setFileToUpload(null);
      setDocTitle('');
      alert('File uploaded successfully!');
    } catch {
      alert('Upload failed.');
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-bold text-slate-900">Documents &amp; File Repository</h2>
          <p className="text-xs text-slate-500">
            Private internal document storage with MIME validation, safe search extraction, and access control.
          </p>
        </div>
      </div>

      {/* Upload Box */}
      <PanelCard className="p-5">
        <form onSubmit={handleUpload} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-700">Document Title *</label>
              <input
                type="text"
                value={docTitle}
                onChange={(e) => setDocTitle(e.target.value)}
                placeholder="e.g. Nginx Production Proxy Topology Spec"
                className="w-full text-xs rounded border border-slate-200 px-3 py-2 text-slate-900"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-700">Select File (PDF, TXT, MD, CSV, DOCX) *</label>
              <input
                type="file"
                onChange={(e) => setFileToUpload(e.target.files?.[0] || null)}
                className="w-full text-xs text-slate-600 file:mr-3 file:py-1.5 file:px-3 file:rounded file:border-0 file:text-xs file:font-medium file:bg-blue-50 file:text-[#0062E3]"
              />
            </div>
          </div>
          <div className="flex justify-end">
            <PanelButton type="submit" variant="primary" size="sm" disabled={isUploading || !fileToUpload}>
              <Upload className="w-3.5 h-3.5" />
              <span>{isUploading ? 'Uploading...' : 'Upload Document'}</span>
            </PanelButton>
          </div>
        </form>
      </PanelCard>

      {/* Documents Table */}
      <PanelCard className="overflow-hidden">
        {documents.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-400 italic">
            No documents uploaded yet. Upload architecture manuals, Nginx configs, or technical specs above.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-700 font-semibold">
                  <th className="py-3 px-4">Title</th>
                  <th className="py-3 px-3">Type</th>
                  <th className="py-3 px-3">Size</th>
                  <th className="py-3 px-3">Uploaded By</th>
                  <th className="py-3 px-3">Date</th>
                  <th className="py-3 px-4 text-right">Download</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {documents.map((doc) => (
                  <tr key={doc.id} className="hover:bg-slate-50/60 transition-colors">
                    <td className="py-3 px-4 font-semibold text-slate-900">{doc.title}</td>
                    <td className="py-3 px-3 font-mono text-[11px] uppercase text-[#0062E3]">{doc.file_type}</td>
                    <td className="py-3 px-3 font-mono text-slate-500">{(doc.file_size / 1024).toFixed(1)} KB</td>
                    <td className="py-3 px-3 text-slate-600">{doc.uploaded_by_username || 'Admin'}</td>
                    <td className="py-3 px-3 text-slate-400">{doc.created_at ? doc.created_at.slice(0, 10) : 'Recent'}</td>
                    <td className="py-3 px-4 text-right">
                      <a
                        href={doc.file}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-medium text-[#0062E3] hover:underline"
                      >
                        <span>Download</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </PanelCard>
    </div>
  );
};
