import React, { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  ClipboardCheck,
  FileKey2,
  Home,
  LayoutDashboard,
  LogIn,
  LogOut,
  Menu,
  ShieldCheck,
  SlidersHorizontal,
  UserCheck,
  UserCircle2,
  X
} from 'lucide-react';
import { StatusBadge } from './StatusBadge';
import { useVault } from '../context/VaultContext';

interface LayoutProps {
  apiOnline: boolean | null;
  children: React.ReactNode;
}

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/documents', label: 'Document Submission', icon: FileKey2 },
  { to: '/verification-status', label: 'Verification Status', icon: ClipboardCheck },
  { to: '/verification', label: 'Claim Contracts', icon: UserCheck },
  { to: '/admin', label: 'Administration', icon: SlidersHorizontal },
  { to: '/profile', label: 'Profile & Account', icon: UserCircle2 }
];

export const Layout: React.FC<LayoutProps> = ({ apiOnline, children }) => {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { user, logout } = useVault();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    setMobileOpen(false);
    navigate('/login');
  };

  return (
    <div className="app-shell">
      <div
        className={`mobile-overlay ${mobileOpen ? 'open' : ''}`}
        onClick={() => setMobileOpen(false)}
        aria-hidden="true"
      />

      <aside className={`sidebar ${mobileOpen ? 'open' : ''}`} aria-label="Primary Navigation">
        <div>
          <Link to="/" className="brand-block" onClick={() => setMobileOpen(false)}>
            <div className="brand-icon">
              <ShieldCheck size={20} />
            </div>
            <div>
              <div className="brand-title">ZKPP Vault</div>
              <div className="brand-subtitle">Privacy-Preserving Verification</div>
            </div>
          </Link>

          <nav className="nav-list">
            {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
              >
                <Icon size={18} />
                <span>{label}</span>
              </NavLink>
            ))}
          </nav>

          <div className="sidebar-home-link-wrap">
            <Link
              to="/"
              className="nav-link nav-link-subtle"
              onClick={() => setMobileOpen(false)}
            >
              <Home size={17} />
              <span>Platform Overview</span>
            </Link>
          </div>
        </div>

        <div className="sidebar-footer">
          {user ? (
            <div className="sidebar-user-box">
              <div className="sidebar-user-meta">
                <div className="sidebar-user-name">{user.displayName}</div>
                <div className="sidebar-user-email">{user.email}</div>
                <div className="sidebar-user-badges">
                  <StatusBadge
                    tone={user.authMode === 'demo_session' ? 'warning' : 'ok'}
                    label={user.authMode === 'demo_session' ? 'Demo Session' : 'Authenticated'}
                  />
                  <span className="code-chip">{user.role}</span>
                </div>
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm btn-full"
                onClick={handleLogout}
              >
                <LogOut size={14} />
                <span>Sign Out</span>
              </button>
            </div>
          ) : (
            <div className="sidebar-user-box">
              <div style={{ fontWeight: 600, color: '#0c2d57', marginBottom: 4 }}>
                Guest Preview Mode
              </div>
              <div style={{ marginBottom: 10 }}>
                Sign in or start a temporary demo session to personalize your profile.
              </div>
              <Link
                to="/login"
                className="btn btn-primary btn-sm btn-full"
                onClick={() => setMobileOpen(false)}
              >
                <LogIn size={14} />
                <span>Sign In</span>
              </Link>
            </div>
          )}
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
              aria-expanded={mobileOpen}
            >
              {mobileOpen ? <X size={18} /> : <Menu size={18} />}
            </button>
            <span className="topbar-title">Zero-Knowledge Document Verification Platform</span>
          </div>

          <div className="topbar-right">
            {apiOnline === null && <StatusBadge tone="prepared" label="Checking API..." />}
            {apiOnline === true && <StatusBadge tone="ok" label="Backend API Connected" />}
            {apiOnline === false && <StatusBadge tone="warning" label="Backend API Offline" />}

            <Link to="/profile" className="topbar-profile-pill" title="View Profile & Account">
              <UserCircle2 size={16} />
              <span>{user ? user.displayName : 'Guest'}</span>
            </Link>
          </div>
        </header>

        <main className="page-content">{children}</main>
      </div>
    </div>
  );
};
