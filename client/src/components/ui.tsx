import React, { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { useIsDesktop } from '../hooks/useMediaQuery';

/* --------------------------------------------------------------------------
   Sheet: bottom sheet on phones, centred modal on desktop (or a right panel)
   -------------------------------------------------------------------------- */

interface SheetProps {
  open: boolean;
  onClose: () => void;
  title?: React.ReactNode;
  /** Extra controls on the right of the title row (before the close button) */
  headerExtra?: React.ReactNode;
  /** Sticky footer for the main action */
  footer?: React.ReactNode;
  children: React.ReactNode;
  /** Desktop width */
  size?: 'sm' | 'md' | 'lg' | 'xl';
  /** Force a presentation regardless of screen size */
  variant?: 'auto' | 'sheet' | 'modal';
  /** Hide the default title row (the content renders its own) */
  bare?: boolean;
  /** Desktop modal anchored near the top instead of centred (command palette) */
  top?: boolean;
  bodyClassName?: string;
  ariaLabel?: string;
}

const SIZE: Record<NonNullable<SheetProps['size']>, string> = {
  sm: 'max-w-[440px]',
  md: 'max-w-[560px]',
  lg: 'max-w-[720px]',
  xl: 'max-w-[920px]',
};

let openSheets = 0;

export const Sheet: React.FC<SheetProps> = ({
  open, onClose, title, headerExtra, footer, children, size = 'md', variant = 'auto', bare, top, bodyClassName, ariaLabel
}) => {
  const isDesktop = useIsDesktop();
  const asModal = variant === 'modal' || (variant === 'auto' && isDesktop);
  const panelRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const [dragY, setDragY] = useState(0);
  const dragStart = useRef<number | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const prevFocus = document.activeElement as HTMLElement | null;
    openSheets++;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onCloseRef.current();
      }
    };
    window.addEventListener('keydown', onKey);
    // Focus the first field (desktop) or the panel itself
    requestAnimationFrame(() => {
      const panel = panelRef.current;
      if (!panel) return;
      const auto = panel.querySelector<HTMLElement>('[data-autofocus]');
      (auto || panel).focus({ preventScroll: true });
    });
    return () => {
      window.removeEventListener('keydown', onKey);
      openSheets = Math.max(0, openSheets - 1);
      if (openSheets === 0) document.body.style.overflow = '';
      prevFocus?.focus?.({ preventScroll: true });
    };
  }, [open]);

  useEffect(() => { if (!open) setDragY(0); }, [open]);

  if (!open) return null;

  const onPointerDown = (e: React.PointerEvent) => {
    if (asModal) return;
    dragStart.current = e.clientY;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (dragStart.current === null) return;
    setDragY(Math.max(0, e.clientY - dragStart.current));
  };
  const onPointerUp = () => {
    if (dragStart.current === null) return;
    dragStart.current = null;
    if (dragY > 90) onClose();
    else setDragY(0);
  };

  const header = !bare && (title || headerExtra) ? (
    <div className="flex items-center gap-2 px-5 pt-3 pb-3 lg:pt-5">
      <h2 id={titleId} className="dsp text-[20px] leading-[26px] font-bold flex-1 min-w-0 truncate">{title}</h2>
      {headerExtra}
      <button type="button" className="iconbtn -mr-2" onClick={onClose} aria-label="Close">
        <X className="w-5 h-5" />
      </button>
    </div>
  ) : null;

  const content = asModal ? (
    <div className={`fixed inset-0 z-50 flex justify-center px-4 ${top ? 'items-start pt-[10vh]' : 'items-center'}`}>
      <div className="scrim anim-fade" onClick={onClose} />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        aria-label={ariaLabel}
        tabIndex={-1}
        className={`modal anim-pop w-full ${SIZE[size]} outline-none`}
      >
        {header}
        <div className={`flex-1 overflow-y-auto overscroll-contain ${bodyClassName ?? 'px-5 pb-5'}`}>{children}</div>
        {footer && <div className="px-5 py-4 border-t border-line flex gap-2 justify-end">{footer}</div>}
      </div>
    </div>
  ) : (
    <div className="fixed inset-0 z-50">
      <div className="scrim anim-fade" onClick={onClose} />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        aria-label={ariaLabel}
        tabIndex={-1}
        className="sheet anim-sheet outline-none"
        style={dragY ? { transform: `translateY(${dragY}px)`, transition: 'none' } : undefined}
      >
        <div
          className="pt-0.5 touch-none cursor-grab"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        >
          <div className="grab" />
          {header}
        </div>
        <div className={`flex-1 overflow-y-auto overscroll-contain ${bodyClassName ?? 'px-5 pb-5'}`}>{children}</div>
        {footer && <div className="px-4 pt-3 pb-4 border-t border-line flex gap-2">{footer}</div>}
      </div>
    </div>
  );

  return createPortal(content, document.body);
};

/* --------------------------------------------------------------------------
   Small building blocks
   -------------------------------------------------------------------------- */

export const typeClass = (type: string) => `ty-${type.toLowerCase()}`;

/** Main colour of each type (same as --tc in index.css), for card and well tints */
export const TYPE_HEX: Record<string, string> = {
  normal: '#9C9B86', fire: '#F07A2E', water: '#3E8BEA', electric: '#F1C232', grass: '#4FAE52', ice: '#5AC6D4',
  fighting: '#C9433A', poison: '#A24FC1', ground: '#CB9A4B', flying: '#8D9EEA', psychic: '#EE5B88', bug: '#93B526',
  rock: '#B49F50', ghost: '#6B5BAA', dragon: '#5C54E0', dark: '#6B5B51', steel: '#7E97A9', fairy: '#E488D4',
};

/** CSS variables --t1 / --t2 (type colours) for a card, well or hero */
export function typeVars(type1?: string | null, type2?: string | null): React.CSSProperties {
  const a = TYPE_HEX[(type1 || '').toLowerCase()] || TYPE_HEX.normal;
  const b = type2 ? (TYPE_HEX[type2.toLowerCase()] || a) : a;
  return { '--t1': a, '--t2': b } as React.CSSProperties;
}

/** Small coloured icon tile for a dex view or list */
export const ViewBadge: React.FC<{ color: string; icon?: React.FC<{ className?: string }>; large?: boolean; className?: string }> = ({ color, icon: Icon, large, className }) => (
  <span className={`vi ${large ? 'lg' : ''} ${className || ''}`} style={{ '--vc': color } as React.CSSProperties} aria-hidden="true">
    {Icon ? <Icon /> : <i className="vi-dot" />}
  </span>
);

export const TypeBadge: React.FC<{ type: string; large?: boolean }> = ({ type, large }) => (
  <span className={`ty ${large ? 'lg' : ''} ${typeClass(type)}`}>{type}</span>
);

export const TypeBadges: React.FC<{ type1: string; type2?: string | null; large?: boolean; className?: string }> = ({ type1, type2, large, className }) => (
  <span className={`inline-flex flex-wrap gap-1 ${className || ''}`}>
    {type1 && <TypeBadge type={type1} large={large} />}
    {type2 && <TypeBadge type={type2} large={large} />}
  </span>
);

export const Progress: React.FC<{ value: number; color?: string; shiny?: boolean; thin?: boolean; className?: string; label?: string }> = ({ value, color, shiny, thin, className, label }) => (
  <div
    className={`prog ${shiny ? 'shiny' : ''} ${thin ? 'thin' : ''} ${className || ''}`}
    role="progressbar"
    aria-valuenow={Math.round(value)}
    aria-valuemin={0}
    aria-valuemax={100}
    aria-label={label}
  >
    <i style={{ width: `${Math.max(0, Math.min(100, value))}%`, ...(color ? { background: color } : {}) }} />
  </div>
);

export const Toggle: React.FC<{ checked: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }> = ({ checked, onChange, label, disabled }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    disabled={disabled}
    className="tog disabled:opacity-40"
    onClick={() => onChange(!checked)}
  />
);

export function Segmented<T extends string>({ options, value, onChange, small, className, ariaLabel }: {
  options: Array<{ value: T; label: React.ReactNode }>;
  value: T;
  onChange: (v: T) => void;
  small?: boolean;
  className?: string;
  ariaLabel?: string;
}) {
  return (
    <div className={`seg ${small ? 'sm' : ''} ${className || ''}`} role="group" aria-label={ariaLabel}>
      {options.map(o => (
        <button key={o.value} type="button" aria-pressed={o.value === value} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

const AVATAR_COLORS = ['#3B6FE0', '#B9479E', '#0B7A63', '#C2571A', '#6B4FD8', '#9A6A00', '#2C7FA3', '#B42318'];

export function avatarColor(name: string): string {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  return AVATAR_COLORS[h % AVATAR_COLORS.length];
}

export const Avatar: React.FC<{ name: string; size?: number; status?: 'online' | 'offline' | null; seed?: string }> = ({ name, size = 32, status, seed }) => (
  <span
    className="av"
    style={{ width: size, height: size, fontSize: Math.round(size * 0.42), background: avatarColor(seed || name) }}
    aria-hidden="true"
  >
    {(name.trim()[0] || '?').toUpperCase()}
    {status && <span className="st" style={{ background: status === 'online' ? 'var(--accent)' : 'var(--text-3)' }} />}
  </span>
);

export const EmptyState: React.FC<{ icon: React.ReactNode; title: React.ReactNode; body?: React.ReactNode; children?: React.ReactNode; className?: string }> = ({ icon, title, body, children, className }) => (
  <div className={`flex flex-col items-center text-center px-6 py-12 ${className || ''}`}>
    <div className="w-16 h-16 rounded-[18px] bg-surface-2 grid place-items-center text-ink-2 mb-4">{icon}</div>
    <h3 className="dsp text-[20px] font-bold mb-1.5">{title}</h3>
    {body && <p className="text-ink-2 text-[14px] max-w-[340px] mb-5">{body}</p>}
    {children}
  </div>
);

/* --------------------------------------------------------------------------
   Popover menu ("…" overflow menus)
   -------------------------------------------------------------------------- */

export interface MenuItem {
  label: string;
  icon?: React.ReactNode;
  onClick: () => void;
  danger?: boolean;
  hidden?: boolean;
}

export const MenuButton: React.FC<{ items: MenuItem[]; label: string; children: React.ReactNode; className?: string; align?: 'left' | 'right' }> = ({ items, label, children, className, align = 'right' }) => {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<React.CSSProperties>({});
  const ref = useRef<HTMLDivElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const visibleItems = items.filter(i => !i.hidden);

  // The menu is fixed to the viewport so containers with overflow: hidden (the view header) cannot clip it.
  // It opens upward when there is not enough room below the button.
  const place = () => {
    const r = btnRef.current?.getBoundingClientRect();
    if (!r) return;
    const height = visibleItems.length * 40 + 14;
    const below = window.innerHeight - r.bottom;
    const vertical: React.CSSProperties = below < height + 8 && r.top > below
      ? { bottom: window.innerHeight - r.top + 4 }
      : { top: r.bottom + 4 };
    const horizontal: React.CSSProperties = align === 'right'
      ? { right: Math.max(8, window.innerWidth - r.right) }
      : { left: Math.max(8, r.left) };
    setPos({ position: 'fixed', ...vertical, ...horizontal });
  };

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent | TouchEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    const close = () => setOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('touchstart', onDown);
    window.addEventListener('keydown', onKey);
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('touchstart', onDown);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('resize', close);
    };
  }, [open]);
  return (
    <div className="relative" ref={ref}>
      <button
        ref={btnRef}
        type="button"
        className={className || 'iconbtn'}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => { if (!open) place(); setOpen(o => !o); }}
      >
        {children}
      </button>
      {open && (
        <div className="menu anim-pop !z-[70]" style={pos} role="menu">
          {visibleItems.map(i => (
            <button
              key={i.label}
              type="button"
              role="menuitem"
              className={i.danger ? 'danger' : ''}
              onClick={() => { setOpen(false); i.onClick(); }}
            >
              {i.icon}
              {i.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

/* --------------------------------------------------------------------------
   Helpers
   -------------------------------------------------------------------------- */

export const fmt = (n: number) => n.toLocaleString('en-US');

export const dexNo = (n: number) => String(n).padStart(3, '0');

export function downloadJson(data: unknown, filename: string) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/gi, '_').replace(/^_|_$/g, '') || 'list';

export const today = () => new Date().toISOString().slice(0, 10);
