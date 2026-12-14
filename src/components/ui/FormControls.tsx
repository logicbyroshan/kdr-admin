import React, { useEffect } from 'react';
import { X } from 'lucide-react';
import { PanelButton } from './Primitives';

interface BaseFieldProps {
  label?: string;
  description?: string;
  error?: string;
  required?: boolean;
}

export const KDRInput: React.FC<
  React.InputHTMLAttributes<HTMLInputElement> & BaseFieldProps
> = ({ label, description, error, required, className = '', id, ...props }) => (
  <div className="space-y-1">
    {label && (
      <label htmlFor={id} className="block text-[11px] font-medium text-slate-700">
        {label} {required && <span className="text-rose-600">*</span>}
      </label>
    )}
    <input
      id={id}
      {...props}
      className={`w-full h-9 px-3 rounded-md border bg-white text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 transition-colors ${
        error
          ? 'border-rose-300 focus:ring-rose-100'
          : 'border-slate-200 focus:border-[#0062E3] focus:ring-blue-100'
      } disabled:bg-slate-50 disabled:text-slate-400 ${className}`}
    />
    {description && !error && <p className="text-[11px] text-slate-500">{description}</p>}
    {error && <p className="text-[11px] text-rose-600">{error}</p>}
  </div>
);

export const KDRTextarea: React.FC<
  React.TextareaHTMLAttributes<HTMLTextAreaElement> & BaseFieldProps
> = ({ label, description, error, required, className = '', id, ...props }) => (
  <div className="space-y-1">
    {label && (
      <label htmlFor={id} className="block text-[11px] font-medium text-slate-700">
        {label} {required && <span className="text-rose-600">*</span>}
      </label>
    )}
    <textarea
      id={id}
      {...props}
      className={`w-full px-3 py-2 rounded-md border bg-white text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 transition-colors ${
        error
          ? 'border-rose-300 focus:ring-rose-100'
          : 'border-slate-200 focus:border-[#0062E3] focus:ring-blue-100'
      } ${className}`}
    />
    {description && !error && <p className="text-[11px] text-slate-500">{description}</p>}
    {error && <p className="text-[11px] text-rose-600">{error}</p>}
  </div>
);

export const KDRSelect: React.FC<
  React.SelectHTMLAttributes<HTMLSelectElement> & BaseFieldProps
> = ({ label, description, error, required, className = '', children, id, ...props }) => (
  <div className="space-y-1">
    {label && (
      <label htmlFor={id} className="block text-[11px] font-medium text-slate-700">
        {label} {required && <span className="text-rose-600">*</span>}
      </label>
    )}
    <select
      id={id}
      {...props}
      className={`w-full h-9 px-2.5 rounded-md border bg-white text-xs text-slate-900 focus:outline-none focus:ring-2 transition-colors ${
        error
          ? 'border-rose-300 focus:ring-rose-100'
          : 'border-slate-200 focus:border-[#0062E3] focus:ring-blue-100'
      } disabled:bg-slate-50 disabled:text-slate-400 ${className}`}
    >
      {children}
    </select>
    {description && !error && <p className="text-[11px] text-slate-500">{description}</p>}
    {error && <p className="text-[11px] text-rose-600">{error}</p>}
  </div>
);

export const KDRSwitch: React.FC<{
  checked: boolean;
  onChange: (val: boolean) => void;
  label: string;
  description?: string;
  disabled?: boolean;
}> = ({ checked, onChange, label, description, disabled }) => (
  <label className={`flex items-start gap-2.5 ${disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}>
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => !disabled && onChange(!checked)}
      className={`relative inline-flex h-5 w-9 shrink-0 rounded-full border-2 border-transparent transition-colors focus:outline-none focus:ring-2 focus:ring-blue-200 ${
        checked ? 'bg-[#0062E3]' : 'bg-slate-200'
      }`}
    >
      <span
        className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow transition ${
          checked ? 'translate-x-4' : 'translate-x-0'
        }`}
      />
    </button>
    <div className="text-xs">
      <div className="font-medium text-slate-800">{label}</div>
      {description && <div className="text-[11px] text-slate-500">{description}</div>}
    </div>
  </label>
);

export const KDRModal: React.FC<{
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  maxWidth?: string;
  footer?: React.ReactNode;
  children: React.ReactNode;
}> = ({ isOpen, onClose, title, subtitle, maxWidth = 'max-w-2xl', footer, children }) => {
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-[1px] p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        className={`w-full ${maxWidth} bg-white rounded-xl shadow-2xl border border-slate-200 flex flex-col max-h-[90vh] overflow-hidden`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-slate-900 truncate">{title}</h3>
            {subtitle && <p className="text-[11px] text-slate-500 truncate">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-md text-slate-400 hover:text-slate-800 hover:bg-slate-100 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-4">{children}</div>
        {footer && (
          <div className="px-4 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-2">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
};

export const KDRConfirmDialog: React.FC<{
  isOpen: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  loading?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}> = ({
  isOpen,
  title,
  message,
  confirmLabel = 'Confirm',
  danger = false,
  loading = false,
  onCancel,
  onConfirm,
}) => (
  <KDRModal
    isOpen={isOpen}
    onClose={onCancel}
    title={title}
    maxWidth="max-w-md"
    footer={
      <>
        <PanelButton type="button" variant="secondary" size="sm" disabled={loading} onClick={onCancel}>
          Cancel
        </PanelButton>
        <PanelButton
          type="button"
          variant={danger ? 'danger' : 'primary'}
          size="sm"
          loading={loading}
          onClick={onConfirm}
        >
          {confirmLabel}
        </PanelButton>
      </>
    }
  >
    <p className="text-xs text-slate-600 leading-relaxed">{message}</p>
  </KDRModal>
);
