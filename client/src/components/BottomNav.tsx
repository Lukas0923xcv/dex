import React from 'react';
import { LayoutGrid, List, SquarePlus, Settings } from 'lucide-react';
import { Page, useApp } from '../context/AppContext';

const TABS: Array<{ page: Page; label: string; icon: React.FC<{ className?: string }> }> = [
  { page: 'dex', label: 'Dex', icon: LayoutGrid },
  { page: 'lists', label: 'Lists', icon: List },
  { page: 'studio', label: 'Studio', icon: SquarePlus },
  { page: 'settings', label: 'Settings', icon: Settings },
];

export const BottomNav: React.FC = () => {
  const { page, setPage } = useApp();
  return (
    <nav className="bnav" aria-label="Main">
      {TABS.map(({ page: p, label, icon: Icon }) => (
        <button key={p} type="button" aria-current={page === p ? 'page' : undefined} onClick={() => setPage(p)}>
          <span className="pill"><Icon className="w-5 h-5" /></span>
          {label}
        </button>
      ))}
    </nav>
  );
};
