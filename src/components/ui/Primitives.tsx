import React, { useMemo, useState } from 'react';
import {
  flexRender,
  getCoreRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
  ColumnDef,
  SortingState,
} from '@tanstack/react-table';
import {
  AlertCircle,
  ArrowUpDown,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Info,
  Loader2,
  TriangleAlert,
  X,
} from 'lucide-react';

export const PanelCard: React.FC<{
  children: React.ReactNode;
  className?: string;
  onClick?: () => void;
}> = ({ children, className = '', onClick }) => (
  <div
    onClick={onClick}
    className={`bg-white border border-slate-300/90 rounded-lg shadow-[0_1px_3px_rgba(15,23,42,0.06)] ${className}`}
  >
    {children}
  </div>
);

export const PageHeader: React.FC<{
  title: string;
  subtitle?: string;
  badge?: React.ReactNode;
  actions?: React.ReactNode;
}> = ({ title, subtitle, badge, actions }) => (
  <div className="flex flex-wrap items-center justify-between gap-3 pb-1">
    <div className="min-w-0">
      <div className="flex items-center gap-2.5">
        <h2 className="text-lg font-semibold text-slate-900 tracking-tight truncate">{title}</h2>
        {badge}
      </div>
      {subtitle && <p className="text-sm text-slate-600 mt-0.5">{subtitle}</p>}
    </div>
    {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
  </div>
);

export const AlertBanner: React.FC<{
  message: string;
  variant?: 'info' | 'success' | 'warning' | 'error';
  onDismiss?: () => void;
}> = ({ message, variant, onDismiss }) => {
  const autoVariant = useMemo<'info' | 'success' | 'warning' | 'error'>(() => {
    if (variant) return variant;
    const low = message.toLowerCase();
    if (low.includes('error') || low.includes('failed') || low.includes('blocked') || low.includes('rejected')) {
      return 'error';
    }
    if (low.includes('warning') || low.includes('drift')) return 'warning';
    if (
      low.includes('saved') ||
      low.includes('published') ||
      low.includes('created') ||
      low.includes('updated') ||
      low.includes('deleted') ||
      low.includes('restored') ||
      low.includes('uploaded') ||
      low.includes('dispatched') ||
      low.includes('synced') ||
      low.includes('copied')
    ) {
      return 'success';
    }
    return 'info';
  }, [message, variant]);

  const palette = {
    info: 'bg-blue-50/90 border-blue-200 text-slate-800',
    success: 'bg-emerald-50/90 border-emerald-200 text-emerald-900',
    warning: 'bg-amber-50/90 border-amber-200 text-amber-900',
    error: 'bg-rose-50/90 border-rose-200 text-rose-900',
  }[autoVariant];

  const Icon = {
    info: Info,
    success: CheckCircle2,
    warning: TriangleAlert,
    error: AlertCircle,
  }[autoVariant];

  return (
    <div
      role="status"
      className={`kdr-fade-in px-3.5 py-2.5 rounded-lg border text-sm flex items-center justify-between gap-3 ${palette}`}
    >
      <div className="flex items-center gap-2 min-w-0">
        <Icon className="w-4 h-4 shrink-0" />
        <span className="break-words">{message}</span>
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss message"
          className="p-0.5 rounded hover:bg-black/5 text-current opacity-70 hover:opacity-100 shrink-0"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
};

export const EmptyState: React.FC<{
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}> = ({ icon, title, description, action }) => (
  <div className="py-10 px-6 text-center space-y-2">
    <div className="w-9 h-9 rounded-lg bg-slate-100 border border-slate-200/80 flex items-center justify-center mx-auto text-slate-500">
      {icon}
    </div>
    <h3 className="text-xs font-semibold text-slate-900">{title}</h3>
    <p className="text-xs text-slate-500 max-w-sm mx-auto leading-relaxed">{description}</p>
    {action && <div className="pt-1.5">{action}</div>}
  </div>
);

const STATUS_BADGE_MAP: Record<string, string> = {
  published: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  active: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  approved: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  converted: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  success: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  delivered: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  completed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  addressed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  opted_in: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  create: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  publish: 'bg-emerald-50 text-emerald-700 border-emerald-200',

  draft: 'bg-amber-50 text-amber-700 border-amber-200',
  pending: 'bg-amber-50 text-amber-700 border-amber-200',
  pending_review: 'bg-amber-50 text-amber-700 border-amber-200',
  deferred: 'bg-amber-50 text-amber-700 border-amber-200',
  paused: 'bg-amber-50 text-amber-700 border-amber-200',
  bounced: 'bg-amber-50 text-amber-800 border-amber-200',
  open: 'bg-amber-50 text-amber-800 border-amber-200',

  scheduled: 'bg-blue-50 text-[#0062E3] border-blue-200',
  running: 'bg-blue-50 text-[#0062E3] border-blue-200',
  new: 'bg-blue-50 text-[#0062E3] border-blue-200',
  mvp: 'bg-blue-50 text-[#0062E3] border-blue-200',
  accepted_by_smtp: 'bg-blue-50 text-[#0062E3] border-blue-200',
  received: 'bg-teal-50 text-teal-700 border-teal-200',
  update: 'bg-blue-50 text-[#0062E3] border-blue-200',
  restore: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  qualified: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  proposal_sent: 'bg-violet-50 text-violet-700 border-violet-200',

  contacted: 'bg-slate-100 text-slate-700 border-slate-200',
  inactive: 'bg-slate-100 text-slate-600 border-slate-200',
  in_development: 'bg-slate-100 text-slate-700 border-slate-200',
  not_set: 'bg-slate-100 text-slate-600 border-slate-200',
  queued: 'bg-slate-100 text-slate-700 border-slate-200',
  sending: 'bg-slate-100 text-slate-700 border-slate-200',
  cancelled: 'bg-slate-100 text-slate-600 border-slate-200',
  unpublish: 'bg-slate-100 text-slate-700 border-slate-200',
  login: 'bg-slate-100 text-slate-700 border-slate-200',
  logout: 'bg-slate-100 text-slate-600 border-slate-200',

  lost: 'bg-rose-50 text-rose-700 border-rose-200',
  rejected: 'bg-rose-50 text-rose-700 border-rose-200',
  failed: 'bg-rose-50 text-rose-700 border-rose-200',
  error: 'bg-rose-50 text-rose-700 border-rose-200',
  unsubscribed: 'bg-rose-50 text-rose-700 border-rose-200',
  delete: 'bg-rose-50 text-rose-700 border-rose-200',
  suspended: 'bg-rose-50 text-rose-700 border-rose-200',
  suppressed: 'bg-purple-50 text-purple-700 border-purple-200',
  in_review: 'bg-amber-50 text-amber-700 border-amber-200',
  retrying: 'bg-amber-50 text-amber-700 border-amber-200',
  warning: 'bg-amber-50 text-amber-700 border-amber-200',
  hidden: 'bg-slate-100 text-slate-600 border-slate-200',
  archived: 'bg-slate-100 text-slate-600 border-slate-200',
  disabled: 'bg-slate-100 text-slate-500 border-slate-200',
  enabled: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  live: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  ok: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  closed: 'bg-slate-100 text-slate-600 border-slate-200',
  system: 'bg-blue-50 text-[#0062E3] border-blue-200',
  custom: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  won: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  strong: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  trusted_advisor: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  active_relationship: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  positive: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  done: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  connected: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  replied: 'bg-teal-50 text-teal-700 border-teal-200',
  warm: 'bg-amber-50 text-amber-800 border-amber-200',
  warming: 'bg-amber-50 text-amber-800 border-amber-200',
  developing: 'bg-blue-50 text-[#0062E3] border-blue-200',
  identified: 'bg-slate-100 text-slate-700 border-slate-300',
  researching: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  ready_for_outreach: 'bg-blue-50 text-[#0062E3] border-blue-200',
  discovery: 'bg-blue-50 text-[#0062E3] border-blue-200',
  proposal: 'bg-violet-50 text-violet-700 border-violet-200',
  nurturing: 'bg-teal-50 text-teal-700 border-teal-200',
  reached: 'bg-blue-50 text-[#0062E3] border-blue-200',
  awaiting_reply: 'bg-amber-50 text-amber-800 border-amber-200',
  action_needed: 'bg-rose-50 text-rose-700 border-rose-200',
  at_risk: 'bg-rose-50 text-rose-700 border-rose-200',
  dormant: 'bg-amber-50 text-amber-800 border-amber-200',
  cold: 'bg-slate-100 text-slate-600 border-slate-300',
  blocked: 'bg-rose-50 text-rose-700 border-rose-200',
  negative: 'bg-rose-50 text-rose-700 border-rose-200',
  neutral: 'bg-slate-100 text-slate-700 border-slate-200',
  dismissed: 'bg-slate-100 text-slate-500 border-slate-200',
  executed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  todo: 'bg-slate-100 text-slate-700 border-slate-300',
  in_progress: 'bg-blue-50 text-[#0062E3] border-blue-200',
  negotiation: 'bg-violet-50 text-violet-700 border-violet-200',
  dnd: 'bg-rose-50 text-rose-700 border-rose-200',
  urgent: 'bg-rose-50 text-rose-700 border-rose-200',
  normal: 'bg-slate-100 text-slate-700 border-slate-200',
  high: 'bg-rose-50 text-rose-700 border-rose-200',
  medium: 'bg-amber-50 text-amber-700 border-amber-200',
  low: 'bg-slate-100 text-slate-600 border-slate-200',
  login_success: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  login_failed: 'bg-rose-50 text-rose-700 border-rose-200',
  role_change: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  lead_export: 'bg-blue-50 text-[#0062E3] border-blue-200',
  media_upload: 'bg-teal-50 text-teal-700 border-teal-200',
};

export const StatusBadge: React.FC<{
  status: string;
}> = ({ status }) => {
  const s = (status || '').toLowerCase();
  return (
    <span
      className={`inline-flex items-center h-6 px-2.5 rounded text-xs font-semibold border capitalize whitespace-nowrap leading-none ${
        STATUS_BADGE_MAP[s] || 'bg-slate-100 text-slate-800 border-slate-300'
      }`}
    >
      {(status || 'unknown').replace(/_/g, ' ')}
    </span>
  );
};

export const MetaBadge: React.FC<{
  children: React.ReactNode;
  tone?: 'blue' | 'slate' | 'emerald' | 'amber' | 'rose';
  className?: string;
}> = ({ children, tone = 'slate', className = '' }) => {
  const tones = {
    blue: 'bg-blue-50 text-[#0052CC] border-blue-200',
    slate: 'bg-slate-100 text-slate-700 border-slate-200',
    emerald: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    amber: 'bg-amber-50 text-amber-800 border-amber-200',
    rose: 'bg-rose-50 text-rose-700 border-rose-200',
  };
  return (
    <span
      className={`inline-flex items-center gap-1 h-6 px-2 rounded border text-xs font-semibold whitespace-nowrap leading-none ${tones[tone]} ${className}`}
    >
      {children}
    </span>
  );
};

export const FilterPillTab: React.FC<{
  active: boolean;
  label: string;
  count?: number;
  icon?: React.ReactNode;
  onClick: () => void;
}> = ({ active, label, count, icon, onClick }) => (
  <button
    type="button"
    onClick={onClick}
    className={`kdr-btn-press h-8 inline-flex items-center gap-1.5 px-3 rounded-md text-sm font-medium border whitespace-nowrap transition-colors ${
      active
        ? 'bg-[#0062E3] border-[#0062E3] text-white shadow-2xs'
        : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50 hover:text-slate-950'
    }`}
  >
    {icon}
    <span>{label}</span>
    {typeof count === 'number' && (
      <span
        className={`px-1.5 py-0.5 rounded text-xs font-semibold tabular-nums leading-none ${
          active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
        }`}
      >
        {count}
      </span>
    )}
  </button>
);

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
  size?: 'xs' | 'sm' | 'md';
  loading?: boolean;
}

export const PanelButton: React.FC<ButtonProps> = ({
  variant = 'primary',
  size = 'sm',
  loading = false,
  disabled,
  className = '',
  children,
  ...rest
}) => {
  const base =
    'inline-flex items-center justify-center gap-1.5 font-medium rounded-md transition-all duration-150 ease-out active:scale-[0.97] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0062E3] focus-visible:ring-offset-1 disabled:opacity-50 disabled:cursor-not-allowed disabled:active:scale-100 whitespace-nowrap cursor-pointer';
  const variants = {
    primary: 'bg-[#0062E3] hover:bg-[#0050BA] active:bg-[#00449E] text-white shadow-2xs border border-[#0052C2]',
    secondary: 'bg-white hover:bg-slate-100 active:bg-slate-200 text-slate-800 border border-slate-300',
    outline: 'bg-transparent hover:bg-slate-100 text-slate-800 border border-slate-300',
    ghost: 'bg-transparent hover:bg-slate-200/70 text-slate-700 hover:text-slate-950 border border-transparent',
    danger: 'bg-rose-600 hover:bg-rose-700 active:bg-rose-800 text-white shadow-2xs border border-rose-700',
  };
  const sizes = {
    xs: 'h-7 text-xs px-2.5',
    sm: 'h-8 text-sm px-3',
    md: 'h-9 text-sm px-4',
  };
  return (
    <button
      disabled={disabled || loading}
      className={`${base} ${variants[variant]} ${sizes[size]} ${className}`}
      {...rest}
    >
      {loading && <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />}
      {children}
    </button>
  );
};

interface DataTableProps<TData> {
  data: TData[];
  columns: ColumnDef<TData, unknown>[];
  emptyTitle?: string;
  emptyDescription?: string;
  onRowClick?: (row: TData) => void;
  isLoading?: boolean;
  pageSize?: number;
}

export function DataTable<TData>({
  data,
  columns,
  emptyTitle = 'No records found',
  emptyDescription = 'Try adjusting search filters or create a new item.',
  onRowClick,
  isLoading = false,
  pageSize = 20,
}: DataTableProps<TData>) {
  const [sorting, setSorting] = useState<SortingState>([]);
  const table = useReactTable({
    data,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    initialState: { pagination: { pageSize } },
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
  });

  if (isLoading) {
    return (
      <div className="p-4 space-y-2">
        {Array.from({ length: 5 }).map((_, idx) => (
          <div key={idx} className="h-9 rounded bg-slate-100 animate-pulse" />
        ))}
      </div>
    );
  }

  if (data.length === 0) {
    return (
      <div className="p-8 text-center text-xs text-slate-500">
        <p className="font-semibold text-slate-800 mb-1">{emptyTitle}</p>
        <p>{emptyDescription}</p>
      </div>
    );
  }

  const pageCount = table.getPageCount();
  const pageIndex = table.getState().pagination.pageIndex;

  return (
    <div>
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-sm">
          <thead>
            {table.getHeaderGroups().map((hg) => (
              <tr
                key={hg.id}
                className="border-b border-slate-300 bg-slate-100/90 text-slate-700 uppercase tracking-wider text-xs"
              >
                {hg.headers.map((header) => (
                  <th key={header.id} className="py-3 px-4 font-semibold whitespace-nowrap">
                    {header.isPlaceholder ? null : (
                      <button
                        type="button"
                        onClick={header.column.getToggleSortingHandler()}
                        className="inline-flex items-center gap-1 hover:text-slate-800"
                      >
                        {flexRender(header.column.columnDef.header, header.getContext())}
                        {header.column.getCanSort() && <ArrowUpDown className="w-3 h-3 opacity-45" />}
                      </button>
                    )}
                  </th>
                ))}
              </tr>
            ))}
          </thead>
          <tbody className="divide-y divide-slate-100">
            {table.getRowModel().rows.map((row) => (
              <tr
                key={row.id}
                onClick={onRowClick ? () => onRowClick(row.original) : undefined}
                className={`transition-colors ${
                  onRowClick ? 'cursor-pointer hover:bg-blue-50/40' : 'hover:bg-slate-50/60'
                }`}
              >
                {row.getVisibleCells().map((cell) => (
                  <td key={cell.id} className="py-2.5 px-3.5 text-slate-700 align-middle">
                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {pageCount > 1 && (
        <div className="px-4 py-2.5 border-t border-slate-200 bg-slate-50 flex items-center justify-between text-xs text-slate-700">
          <span>
            Showing page <strong>{pageIndex + 1}</strong> of <strong>{pageCount}</strong> ({data.length} records)
          </span>
          <div className="flex items-center gap-1.5">
            <PanelButton
              type="button"
              variant="secondary"
              size="xs"
              disabled={!table.getCanPreviousPage()}
              onClick={() => table.previousPage()}
              aria-label="Previous page"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </PanelButton>
            <PanelButton
              type="button"
              variant="secondary"
              size="xs"
              disabled={!table.getCanNextPage()}
              onClick={() => table.nextPage()}
              aria-label="Next page"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </PanelButton>
          </div>
        </div>
      )}
    </div>
  );
}
