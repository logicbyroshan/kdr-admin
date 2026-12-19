import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Minus, Search, X } from 'lucide-react';
import { PanelButton } from './Primitives';

interface BaseFieldProps {
  label?: string;
  description?: string;
  error?: string;
  required?: boolean;
}

export interface KDRSelectOption {
  value: string;
  label: string;
  disabled?: boolean;
  group?: string;
}

export const KDRInput: React.FC<
  React.InputHTMLAttributes<HTMLInputElement> &
    BaseFieldProps & {
      uiSize?: 'xs' | 'sm' | 'md';
    }
> = ({ label, description, error, required, uiSize = 'md', className = '', id, ...props }) => {
  const generatedId = useId();
  const fieldId = id || generatedId;
  const heightCls = uiSize === 'xs' ? 'h-7 px-2.5 text-xs' : uiSize === 'sm' ? 'h-8 px-3 text-sm' : 'h-9 px-3 text-sm';
  return (
    <div className="space-y-1.5">
      {label && (
        <label htmlFor={fieldId} className="block text-xs font-semibold text-slate-700">
          {label} {required && <span className="text-rose-600">*</span>}
        </label>
      )}
      <input
        id={fieldId}
        required={required}
        aria-invalid={error ? true : undefined}
        aria-describedby={error || description ? fieldId + '-hint' : undefined}
        aria-label={label ? undefined : props.placeholder}
        {...props}
        className={`w-full ${heightCls} rounded-md border bg-white text-slate-900 placeholder:text-slate-500 focus:outline-none focus:ring-2 transition-colors ${
          error
            ? 'border-rose-400 focus:ring-rose-100'
            : 'border-slate-300 hover:border-slate-400 focus:border-[#0062E3] focus:ring-blue-100'
        } disabled:bg-slate-100 disabled:text-slate-500 ${className}`}
      />
      {description && !error && <p id={fieldId + '-hint'} className="text-xs text-slate-500">{description}</p>}
      {error && <p role="alert" id={fieldId + '-hint'} className="text-xs text-rose-600">{error}</p>}
    </div>
  );
};

export const KDRTextarea: React.FC<
  React.TextareaHTMLAttributes<HTMLTextAreaElement> & BaseFieldProps
> = ({ label, description, error, required, className = '', id, ...props }) => {
  const generatedId = useId();
  const fieldId = id || generatedId;
  return (
    <div className="space-y-1.5">
      {label && (
        <label htmlFor={fieldId} className="block text-xs font-semibold text-slate-700">
          {label} {required && <span className="text-rose-600">*</span>}
        </label>
      )}
      <textarea
        id={fieldId}
        required={required}
        aria-invalid={error ? true : undefined}
        aria-describedby={error || description ? fieldId + '-hint' : undefined}
        aria-label={label ? undefined : props.placeholder}
        {...props}
        className={`w-full px-3 py-2 rounded-md border bg-white text-sm text-slate-900 placeholder:text-slate-500 focus:outline-none focus:ring-2 transition-colors ${
          error
            ? 'border-rose-400 focus:ring-rose-100'
            : 'border-slate-300 hover:border-slate-400 focus:border-[#0062E3] focus:ring-blue-100'
        } disabled:bg-slate-100 disabled:text-slate-500 ${className}`}
      />
      {description && !error && <p id={fieldId + '-hint'} className="text-xs text-slate-500">{description}</p>}
      {error && <p role="alert" id={fieldId + '-hint'} className="text-xs text-rose-600">{error}</p>}
    </div>
  );
};

function flattenNodeText(node: React.ReactNode): string {
  if (node == null || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(flattenNodeText).join('');
  if (React.isValidElement<{ children?: React.ReactNode }>(node)) {
    return flattenNodeText(node.props.children);
  }
  return '';
}

function extractSelectOptions(children: React.ReactNode, currentGroup?: string): KDRSelectOption[] {
  const result: KDRSelectOption[] = [];
  React.Children.forEach(children, (child) => {
    if (!React.isValidElement(child)) return;
    if (child.type === React.Fragment) {
      const fragProps = child.props as { children?: React.ReactNode };
      result.push(...extractSelectOptions(fragProps.children, currentGroup));
      return;
    }
    if (typeof child.type === 'string' && child.type === 'optgroup') {
      const grpProps = child.props as { label?: string; children?: React.ReactNode };
      result.push(...extractSelectOptions(grpProps.children, grpProps.label || currentGroup));
      return;
    }
    if (typeof child.type === 'string' && child.type === 'option') {
      const optProps = child.props as React.OptionHTMLAttributes<HTMLOptionElement>;
      const textLabel = flattenNodeText(optProps.children);
      const val = optProps.value !== undefined ? String(optProps.value) : textLabel;
      result.push({
        value: val,
        label: textLabel || val,
        disabled: Boolean(optProps.disabled),
        group: currentGroup,
      });
    }
  });
  return result;
}

export interface KDRSelectProps
  extends Omit<React.SelectHTMLAttributes<HTMLSelectElement>, 'size'> {
  label?: string;
  description?: string;
  error?: string;
  required?: boolean;
  options?: KDRSelectOption[];
  placeholder?: string;
  searchable?: boolean;
  uiSize?: 'xs' | 'sm' | 'md';
  variant?: 'default' | 'pill';
  dotClassName?: string;
  menuWidth?: 'trigger' | 'auto';
  containerClassName?: string;
  onValueChange?: (value: string) => void;
}

export const KDRSelect: React.FC<KDRSelectProps> = ({
  label,
  description,
  error,
  required,
  options: propOptions,
  placeholder = 'Select an option...',
  searchable,
  uiSize = 'md',
  variant = 'default',
  dotClassName = '',
  menuWidth = 'auto',
  containerClassName = '',
  className = '',
  children,
  id,
  name,
  value,
  defaultValue,
  disabled = false,
  onChange,
  onValueChange,
  'aria-label': ariaLabel,
  title,
}) => {
  const autoId = useId();
  const fieldId = id || `kdr-select-${autoId}`;
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const parsedOptions = useMemo<KDRSelectOption[]>(() => {
    if (propOptions && propOptions.length > 0) return propOptions;
    return extractSelectOptions(children);
  }, [propOptions, children]);

  const [internalVal, setInternalVal] = useState<string>(() =>
    defaultValue !== undefined ? String(defaultValue) : parsedOptions[0]?.value ?? ''
  );

  const isControlled = value !== undefined;
  const currentValue = isControlled ? String(value) : internalVal;

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [highlightIdx, setHighlightIdx] = useState<number>(-1);
  const [coords, setCoords] = useState<{
    top: number;
    left: number;
    width: number;
    maxHeight: number;
    openUpward: boolean;
  }>({ top: 0, left: 0, width: 180, maxHeight: 260, openUpward: false });

  const enableSearch = searchable ?? parsedOptions.length >= 10;

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return parsedOptions;
    return parsedOptions.filter(
      (o) => o.label.toLowerCase().includes(q) || (o.group && o.group.toLowerCase().includes(q))
    );
  }, [parsedOptions, query]);

  const selectedOption = useMemo(
    () => parsedOptions.find((o) => o.value === currentValue) || null,
    [parsedOptions, currentValue]
  );

  const updateMenuPosition = () => {
    const btn = triggerRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom - 12;
    const spaceAbove = rect.top - 12;
    const openUpward = spaceBelow < 210 && spaceAbove > spaceBelow;
    const maxHeight = Math.min(280, Math.max(140, openUpward ? spaceAbove : spaceBelow));
    const width = menuWidth === 'trigger' ? rect.width : Math.max(rect.width, 180);
    const left = Math.min(Math.max(8, rect.left), window.innerWidth - width - 8);
    const top = openUpward ? Math.max(8, rect.top - 6) : rect.bottom + 6;
    setCoords({ top, left, width, maxHeight, openUpward });
  };

  useEffect(() => {
    if (!open) return;
    updateMenuPosition();
    setQuery('');
    const selectedIdx = parsedOptions.findIndex((o) => o.value === currentValue && !o.disabled);
    setHighlightIdx(selectedIdx >= 0 ? selectedIdx : parsedOptions.findIndex((o) => !o.disabled));

    const handleScrollOrResize = () => updateMenuPosition();
    const handleOutsideClick = (e: MouseEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) {
        return;
      }
      setOpen(false);
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    window.addEventListener('resize', handleScrollOrResize);
    window.addEventListener('scroll', handleScrollOrResize, true);
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKey);

    if (enableSearch) {
      requestAnimationFrame(() => searchInputRef.current?.focus());
    }

    return () => {
      window.removeEventListener('resize', handleScrollOrResize);
      window.removeEventListener('scroll', handleScrollOrResize, true);
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open, enableSearch]);

  const commitValue = (nextVal: string) => {
    if (!isControlled) setInternalVal(nextVal);
    onValueChange?.(nextVal);
    if (onChange) {
      const synthetic = {
        target: { value: nextVal, name: name || '' },
        currentTarget: { value: nextVal, name: name || '' },
      } as unknown as React.ChangeEvent<HTMLSelectElement>;
      onChange(synthetic);
    }
    setOpen(false);
    triggerRef.current?.focus();
  };

  const handleTriggerKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (!open) {
        setOpen(true);
        return;
      }
    }
    if (!open) return;

    const enabledIndices = filteredOptions
      .map((o, idx) => (!o.disabled ? idx : -1))
      .filter((idx) => idx >= 0);

    if (enabledIndices.length === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      const pos = enabledIndices.indexOf(highlightIdx);
      setHighlightIdx(enabledIndices[(pos + 1) % enabledIndices.length]);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      const pos = enabledIndices.indexOf(highlightIdx);
      setHighlightIdx(enabledIndices[(pos - 1 + enabledIndices.length) % enabledIndices.length]);
    } else if (e.key === 'Home') {
      e.preventDefault();
      setHighlightIdx(enabledIndices[0]);
    } else if (e.key === 'End') {
      e.preventDefault();
      setHighlightIdx(enabledIndices[enabledIndices.length - 1]);
    } else if (e.key === 'Enter' && highlightIdx >= 0 && filteredOptions[highlightIdx]) {
      e.preventDefault();
      const opt = filteredOptions[highlightIdx];
      if (!opt.disabled) commitValue(opt.value);
    }
  };

  const heightCls =
    variant === 'pill'
      ? uiSize === 'xs'
        ? 'h-7 px-2.5 text-xs rounded-md'
        : uiSize === 'sm'
        ? 'h-8 px-3 text-sm rounded-md'
        : 'h-9 px-3 text-sm rounded-md'
      : uiSize === 'xs'
      ? 'h-7 px-2.5 text-xs rounded-md'
      : uiSize === 'sm'
      ? 'h-8 px-3 text-sm rounded-md'
      : 'h-9 px-3 text-sm rounded-md';

  const hasGroups = useMemo(() => filteredOptions.some((o) => Boolean(o.group)), [filteredOptions]);

  return (
    <div className={`space-y-1.5 ${containerClassName}`}>
      {label && (
        <label htmlFor={fieldId} className="block text-xs font-semibold text-slate-700">
          {label} {required && <span className="text-rose-600">*</span>}
        </label>
      )}

      <button
        ref={triggerRef}
        id={fieldId}
        type="button"
        disabled={disabled}
        title={title}
        aria-label={ariaLabel || label}
        aria-invalid={error ? true : undefined}
        aria-describedby={error || description ? fieldId + '-hint' : undefined}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={(e) => {
          if (variant === 'pill') e.stopPropagation();
          if (!disabled) setOpen((v) => !v);
        }}
        onKeyDown={handleTriggerKeyDown}
        className={`${variant === 'pill' ? 'inline-flex w-auto' : 'flex w-full'} ${heightCls} border text-left items-center justify-between gap-2 transition-all cursor-pointer focus:outline-none ${
          variant === 'pill'
            ? className || 'bg-slate-100 border-slate-300 text-slate-800 hover:bg-slate-200/70'
            : `bg-white ${
                error
                  ? 'border-rose-400 focus:ring-2 focus:ring-rose-100'
                  : open
                  ? 'border-[#0062E3] ring-2 ring-blue-100'
                  : 'border-slate-300 hover:border-slate-400 focus-visible:border-[#0062E3] focus-visible:ring-2 focus-visible:ring-blue-100'
              } ${className}`
        } disabled:opacity-55 disabled:cursor-not-allowed`}
      >
        <span className="inline-flex items-center gap-1.5 min-w-0">
          {dotClassName && <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotClassName}`} />}
          <span
            className={`truncate ${
              variant === 'pill'
                ? 'font-medium'
                : selectedOption
                ? 'text-slate-900 font-medium'
                : 'text-slate-400'
            }`}
          >
            {selectedOption ? selectedOption.label : placeholder}
          </span>
        </span>
        <ChevronDown
          className={`w-3 h-3 shrink-0 transition-transform duration-150 ${
            variant === 'pill' ? 'opacity-70' : 'text-slate-400'
          } ${open ? 'rotate-180 text-[#0062E3]' : ''}`}
        />
      </button>

      {description && !error && <p id={fieldId + '-hint'} className="text-xs text-slate-500">{description}</p>}
      {error && <p role="alert" id={fieldId + '-hint'} className="text-xs text-rose-600">{error}</p>}

      {open &&
        !disabled &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={menuRef}
            data-kdr-portal="select"
            role="listbox"
            onClick={(e) => e.stopPropagation()}
            aria-labelledby={fieldId}
            style={{
              position: 'fixed',
              top: coords.top,
              left: coords.left,
              minWidth: coords.width,
              maxWidth: 'min(380px, calc(100vw - 16px))',
              transform: coords.openUpward ? 'translateY(-100%)' : undefined,
            }}
            className={`z-[120] rounded-lg border border-slate-300 bg-white shadow-xl shadow-slate-900/12 overflow-hidden flex flex-col ${
              coords.openUpward ? 'kdr-pop-up' : 'kdr-pop-in'
            }`}
          >
            {enableSearch && (
              <div className="p-1.5 border-b border-slate-100 bg-slate-50/70">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    ref={searchInputRef}
                    type="text"
                    value={query}
                    onChange={(e) => {
                      setQuery(e.target.value);
                      setHighlightIdx(0);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'ArrowDown') {
                        e.preventDefault();
                        setHighlightIdx((i) => Math.min(filteredOptions.length - 1, i + 1));
                      } else if (e.key === 'ArrowUp') {
                        e.preventDefault();
                        setHighlightIdx((i) => Math.max(0, i - 1));
                      } else if (e.key === 'Enter' && filteredOptions[highlightIdx] && !filteredOptions[highlightIdx].disabled) {
                        e.preventDefault();
                        commitValue(filteredOptions[highlightIdx].value);
                      }
                    }}
                    aria-label="Filter options" placeholder="Filter options..."
                    className="w-full h-8 pl-7 pr-2 rounded-md border border-slate-200 bg-white text-xs text-slate-800 placeholder:text-slate-500 focus:outline-none focus:border-[#0062E3]"
                  />
                </div>
              </div>
            )}

            <div
              className="overflow-y-auto py-1 px-1 space-y-0.5"
              style={{ maxHeight: coords.maxHeight }}
            >
              {filteredOptions.length === 0 ? (
                <div className="px-3 py-4 text-center text-xs text-slate-400">
                  No matching options
                </div>
              ) : (
                filteredOptions.map((opt, idx) => {
                  const isSelected = opt.value === currentValue;
                  const isHighlighted = idx === highlightIdx;
                  const showGroupHeader =
                    hasGroups &&
                    opt.group &&
                    (idx === 0 || filteredOptions[idx - 1]?.group !== opt.group);

                  return (
                    <React.Fragment key={`${opt.value}-${idx}`}>
                      {showGroupHeader && (
                        <div className="px-2.5 pt-2 pb-1 text-xs font-mono uppercase tracking-wider text-slate-400">
                          {opt.group}
                        </div>
                      )}
                      <button
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        disabled={opt.disabled}
                        onMouseEnter={() => !opt.disabled && setHighlightIdx(idx)}
                        onClick={() => !opt.disabled && commitValue(opt.value)}
                        className={`w-full px-3 py-2 rounded-md text-left text-sm flex items-center justify-between gap-2 transition-colors ${
                          opt.disabled
                            ? 'opacity-45 cursor-not-allowed text-slate-400'
                            : isSelected
                            ? 'bg-blue-50 text-[#0062E3] font-semibold'
                            : isHighlighted
                            ? 'bg-slate-100 text-slate-900'
                            : 'text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <span className="truncate">{opt.label}</span>
                        {isSelected && <Check className="w-3.5 h-3.5 text-[#0062E3] shrink-0" />}
                      </button>
                    </React.Fragment>
                  );
                })
              )}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};

export const KDRCheckbox: React.FC<{
  checked: boolean;
  onChange: (val: boolean) => void;
  indeterminate?: boolean;
  label?: React.ReactNode;
  description?: string;
  disabled?: boolean;
  size?: 'sm' | 'md';
  className?: string;
  'aria-label'?: string;
  onClick?: (e: React.MouseEvent) => void;
}> = ({
  checked,
  onChange,
  indeterminate = false,
  label,
  description,
  disabled = false,
  size = 'md',
  className = '',
  'aria-label': ariaLabel,
  onClick,
}) => {
  const boxDim = size === 'sm' ? 'w-3.5 h-3.5' : 'w-4 h-4';
  const iconDim = size === 'sm' ? 'w-2.5 h-2.5' : 'w-3 h-3';
  const active = checked || indeterminate;

  const boxButton = (
    <button
      type="button"
      role="checkbox"
      aria-checked={indeterminate ? 'mixed' : checked}
      aria-label={ariaLabel || (typeof label === 'string' ? label : 'Toggle selection')}
      disabled={disabled}
      onClick={(e) => {
        onClick?.(e);
        if (!disabled) onChange(!checked);
      }}
      className={`${boxDim} shrink-0 rounded-[4px] border inline-flex items-center justify-center transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0062E3] focus-visible:ring-offset-1 ${
        active
          ? 'bg-[#0062E3] border-[#0062E3] text-white shadow-2xs'
          : 'bg-white border-slate-300 hover:border-[#0062E3]'
      } ${disabled ? 'opacity-45 cursor-not-allowed' : 'cursor-pointer'} ${!label ? className : ''}`}
    >
      {indeterminate ? (
        <Minus className={iconDim} strokeWidth={3} />
      ) : checked ? (
        <Check className={iconDim} strokeWidth={3} />
      ) : null}
    </button>
  );

  if (!label && !description) {
    return boxButton;
  }

  return (
    <label
      onClick={(e) => {
        if ((e.target as HTMLElement).tagName.toLowerCase() === 'button') return;
        e.preventDefault();
        onClick?.(e);
        if (!disabled) onChange(!checked);
      }}
      className={`inline-flex items-start gap-2 select-none ${
        disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
      } ${className}`}
    >
      <span className="pt-0.5 flex items-center">{boxButton}</span>
      <span className="text-xs leading-snug">
        {label && <span className="font-medium text-slate-700 block">{label}</span>}
        {description && <span className="text-xs text-slate-500 block">{description}</span>}
      </span>
    </label>
  );
};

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
      className={`relative inline-flex h-5 w-9 shrink-0 rounded border-2 border-transparent transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-200 ${
        checked ? 'bg-[#0062E3]' : 'bg-slate-200'
      }`}
    >
      <span
        className={`pointer-events-none inline-block h-4 w-4 transform rounded-sm bg-white shadow transition ${
          checked ? 'translate-x-4' : 'translate-x-0'
        }`}
      />
    </button>
    <div className="text-xs">
      <div className="font-medium text-slate-800">{label}</div>
      {description && <div className="text-xs text-slate-500">{description}</div>}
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
  const dialogRef = useRef<HTMLDivElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!isOpen || !dialog) return;
    const previous = document.activeElement;
    dialog.focus();
    return () => {
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus();
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      const dialog = dialogRef.current;
      if (!dialog || e.defaultPrevented || !dialog.contains(document.activeElement)) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key !== 'Tab') return;
      const controls = Array.from(dialog.querySelectorAll<HTMLElement>(
        'a[href], button, input, select, textarea, [tabindex]',
      )).filter((el) => el.tabIndex >= 0 && !el.matches(':disabled') && el.getClientRects().length);
      const first = controls[0];
      const last = controls[controls.length - 1];
      if (!first || document.activeElement === dialog ||
          document.activeElement === (e.shiftKey ? first : last)) {
        e.preventDefault();
        ((e.shiftKey ? last : first) || dialog).focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-[1px] p-4"
      onClick={onClose}
      ref={dialogRef}
      tabIndex={-1}
      aria-labelledby={titleId}
      role="dialog"
      aria-modal="true"
    >
      <div
        className={`w-full ${maxWidth} bg-white rounded-lg shadow-2xl border border-slate-300 flex flex-col max-h-[90vh] overflow-hidden kdr-modal-in`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h3 id={titleId} className="text-sm font-semibold text-slate-900 truncate">{title}</h3>
            {subtitle && <p className="text-xs text-slate-500 truncate">{subtitle}</p>}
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
