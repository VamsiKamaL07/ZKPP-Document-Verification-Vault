import React, { useState } from 'react';
import { NavLink } from 'react-router-dom';
import {
  FileKey2,
  LayoutDashboard,
  Menu,
  ShieldCheck,
  SlidersHorizontal,
  UserCheck,
  X
} from 'lucide-react';
import { StatusBadge } from './StatusBadge';

interface LayoutProps {
  apiOnline: boolean | null;
  children: React.ReactNode;
}

const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/verification', label: 'User Verification', icon: UserCheck },
  { to: '/documents', label: 'Document Submission', icon: FileKey2 },
  { to: '/admin', label: 'Administration', icon: SlidersHorizontal }
];

export const Layout: React.FC<LayoutProps> = ({ apiOnline, children }) => {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="app-shell">
      <div
        className={`mobile-overlay ${mobileOpen ? 'open' : ''}`}
        onClick={() => setMobileOpen(false)}
        aria-hidden="true"
      />

      <aside className={`sidebar ${mobileOpen ? 'open' : ''}`} aria-label="Primary Navigation">
        <div>
          <div className="brand-block">
            <div className="brand-icon">
              <ShieldCheck size={20} />
            </div>
            <div>
              <div className="brand-title">ZKPP Vault</div>
              <div className="brand-subtitle">Privacy-Preserving Verification</div>
            </div>
          </div>

          <nav className="nav-list">
            {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                end={to === '/'}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
              >
                <Icon size={18} />
                <span>{label}</span>
              </NavLink>
            ))}
          </nav>
        </div>

        <div className="sidebar-footer">
          <div style={{ fontWeight: 600, color: '#0c2d57', marginBottom: 4 }}>
            Phase 1 Foundation
          </div>
          <div>
            Core architecture &amp; CSFLE/ZKP integration boundaries ready for Phase 2+.
          </div>
        </div>
      </aside>

      <div className="main-column">
        <header className="topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="mobile-menu-btn"
              onClick={() => setMobileOpen((prev) => !prev)}
              aria-label="Toggle navigation menu"
            >
              {mobileOpen ? <X size={18} /> : <Menu size={18} />}
            </button>
            <span style={{ fontSize: 14, fontWeight: 600, color: '#0c2d57' }}>
              Zero-Knowledge Document Verification Platform
            </span>
          </div>

          <div>
            {apiOnline === null && <StatusBadge tone="prepared" label="Checking API..." />}
            {apiOnline === true && <StatusBadge tone="ok" label="Backend API Connected" />}
            {apiOnline === false && <StatusBadge tone="warning" label="Backend API Offline" />}
          </div>
        </header>

        <main className="page-content">{children}</main>
      </div>
    </div>
  );
};
