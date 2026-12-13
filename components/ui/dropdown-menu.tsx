'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import styles from './dropdown-menu.module.css';

export interface DropdownMenuItem {
  label: ReactNode;
  icon?: ReactNode;
  trailing?: ReactNode;
  onSelect?: () => void;
  dividerBefore?: boolean;
  danger?: boolean;
  submenu?: DropdownMenuItem[];
}

interface DropdownMenuProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  trigger: ReactNode;
  items: DropdownMenuItem[];
  ariaLabel: string;
  align?: 'left' | 'right';
  className?: string;
}

export function DropdownMenu({
  open,
  onOpenChange,
  trigger,
  items,
  ariaLabel,
  align = 'left',
  className,
}: DropdownMenuProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [portalReady, setPortalReady] = useState(false);
  const [activeSubmenu, setActiveSubmenu] = useState<number | null>(null);

  useEffect(() => setPortalReady(true), []);

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!rootRef.current?.contains(target) && !menuRef.current?.contains(target)) onOpenChange(false);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onOpenChange(false);
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, onOpenChange]);

  const menu = open && portalReady ? createPortal(
    <div
      ref={menuRef}
      className={`${styles.menu} ${align === 'right' ? styles.alignRight : ''}`}
      role="menu"
      aria-label={ariaLabel}
    >
      {items.map((item, index) => (
        <div key={index} className={item.submenu ? styles.submenuRoot : undefined}>
          {item.dividerBefore && <div className={styles.divider} />}
          <button
            type="button"
            role="menuitem"
            className={`${styles.item}${item.danger ? ` ${styles.danger}` : ''}`}
            onClick={() => {
              if (item.submenu) { setActiveSubmenu(activeSubmenu === index ? null : index); return; }
              onOpenChange(false);
              setActiveSubmenu(null);
              item.onSelect?.();
            }}
          >
            {item.icon && <span className={styles.icon} aria-hidden="true">{item.icon}</span>}
            <span className={styles.label}>{item.label}</span>
            {item.trailing && <span className={styles.trailing}>{item.trailing}</span>}
          </button>
          {item.submenu && activeSubmenu === index && (
            <div className={styles.submenu} role="menu" aria-label={String(item.label)}>
              {item.submenu.map((sub, subIndex) => (
                <button key={subIndex} type="button" role="menuitem" className={styles.item} onClick={() => { onOpenChange(false); setActiveSubmenu(null); sub.onSelect?.(); }}>
                  <span className={styles.label}>{sub.label}</span>{sub.trailing && <span className={styles.trailing}>{sub.trailing}</span>}
                </button>
              ))}
            </div>
          )}
        </div>
      ))}
    </div>,
    document.body,
  ) : null;

  return (
    <div ref={rootRef} className={`${styles.root}${className ? ` ${className}` : ''}`}>
      <button
        type="button"
        className={styles.trigger}
        aria-label={ariaLabel}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => onOpenChange(!open)}
      >
        {trigger}
      </button>
      {menu}
    </div>
  );
}
