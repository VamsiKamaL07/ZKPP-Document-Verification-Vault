import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  FileCheck2,
  KeyRound,
  Lock,
  Menu,
  ShieldCheck,
  Sparkles,
  UserCheck,
  X
} from 'lucide-react';
import { StatusBadge } from '../components/StatusBadge';
import { useVault } from '../context/VaultContext';

interface LandingPageProps {
  apiOnline: boolean | null;
}

const VERIFICATION_STEPS = [
  {
    step: '01',
    title: 'Select & Validate Locally',
    description:
      'Choose your credential document (PDF or image) in the browser. Format and size checks run locally before any metadata is prepared.'
  },
  {
    step: '02',
    title: 'Prepare Non-PII Metadata',
    description:
      'Categorize the credential (age eligibility, professional accreditation, or identity attribute) without exposing sensitive fields.'
  },
  {
    step: '03',
    title: 'Encrypted Vault & ZKP Boundary',
    description:
      'Designed to pair MongoDB Client-Side Field-Level Encryption (CSFLE) with Zero-Knowledge Proofs in upcoming phases.'
  },
  {
    step: '04',
    title: 'Track Verification Status',
    description:
      'Monitor Pending, Verified, Rejected, and Expired outcomes through a tamper-evident status workflow.'
  }
];

const SECURITY_FEATURES = [
  {
    icon: Lock,
    title: 'CSFLE-Ready Binary Boundaries',
    description:
      'Sensitive attributes (subject name, document number, birth date) are isolated in BSON Binary ciphertext schemas rather than plaintext database fields.'
  },
  {
    icon: Sparkles,
    title: 'Zero-Knowledge Claim Design',
    description:
      'Structured for Circom and SnarkJS predicates (age over 18/21, accreditation validity) so verifiers confirm claims without seeing raw files.'
  },
  {
    icon: KeyRound,
    title: 'External KMS Integration Model',
    description:
      'Prepared for AWS KMS and HashiCorp Vault envelope key management with strict environment separation and zero hardcoded secrets.'
  },
  {
    icon: FileCheck2,
    title: 'Cryptographic Audit Readiness',
    description:
      'Backed by SHA-256 hash-chain and Merkle root primitives to detect tampering across verification lifecycle events.'
  }
];

export const LandingPage: React.FC<LandingPageProps> = ({ apiOnline }) => {
  const { user } = useVault();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  return (
    <div className="landing-page">
      <header className="landing-header">
        <div className="landing-container landing-header-inner">
          <Link to="/" className="landing-brand">
            <div className="brand-icon">
              <ShieldCheck size={20} />
            </div>
            <div>
              <div className="brand-title">ZKPP Vault</div>
              <div className="brand-subtitle">Document Verification Vault</div>
            </div>
          </Link>

          <nav className="landing-nav-desktop" aria-label="Landing Navigation">
            <a href="#how-it-works" className="landing-nav-link">
              How It Works
            </a>
            <a href="#security" className="landing-nav-link">
              Security
            </a>
            <Link to="/dashboard" className="landing-nav-link">
              Dashboard
            </Link>
            <Link to="/login" className="btn btn-secondary btn-sm">
              Login
            </Link>
            <Link to={user ? '/documents' : '/register'} className="btn btn-primary btn-sm">
              <span>{user ? 'Submit Document' : 'Get Started'}</span>
              <ArrowRight size={15} />
            </Link>
          </nav>

          <button
            type="button"
            className="mobile-menu-btn"
            onClick={() => setMobileNavOpen((prev) => !prev)}
            aria-label="Toggle landing menu"
            aria-expanded={mobileNavOpen}
          >
            {mobileNavOpen ? <X size={18} /> : <Menu size={18} />}
          </button>
        </div>

        {mobileNavOpen && (
          <div className="landing-mobile-menu">
            <a
              href="#how-it-works"
              className="landing-mobile-link"
              onClick={() => setMobileNavOpen(false)}
            >
              How It Works
            </a>
            <a
              href="#security"
              className="landing-mobile-link"
              onClick={() => setMobileNavOpen(false)}
            >
              Security
            </a>
            <Link
              to="/dashboard"
              className="landing-mobile-link"
              onClick={() => setMobileNavOpen(false)}
            >
              Dashboard
            </Link>
            <div className="landing-mobile-actions">
              <Link
                to="/login"
                className="btn btn-secondary btn-full"
                onClick={() => setMobileNavOpen(false)}
              >
                Login
              </Link>
              <Link
                to="/register"
                className="btn btn-primary btn-full"
                onClick={() => setMobileNavOpen(false)}
              >
                Get Started
              </Link>
            </div>
          </div>
        )}
      </header>

      <main>
        <section className="landing-hero">
          <div className="landing-container landing-hero-grid">
            <div className="landing-hero-copy">
              <div className="landing-hero-badges">
                <StatusBadge tone="prepared" label="Privacy-Preserving Verification Platform" />
                {apiOnline === true && <StatusBadge tone="ok" label="Backend API Connected" />}
                {apiOnline === false && <StatusBadge tone="warning" label="Backend Offline (UI Ready)" />}
              </div>

              <h1 className="landing-hero-title">
                Zero-Knowledge Privacy-Preserving Document Verification Vault
              </h1>
              <p className="landing-hero-subtitle">
                Verify identity eligibility and professional accreditations without exposing raw
                personal documents. Built on a strict separation between non-PII workflow metadata,
                encrypted storage boundaries, and future Zero-Knowledge Proof verification.
              </p>

              <div className="landing-hero-actions">
                <Link to="/register" className="btn btn-primary btn-lg">
                  <span>Get Started</span>
                  <ArrowRight size={16} />
                </Link>
                <Link to="/login" className="btn btn-secondary btn-lg">
                  <span>Login to Vault</span>
                </Link>
                <Link to="/documents" className="btn btn-ghost btn-lg">
                  <span>Try Document Submission UI</span>
                </Link>
              </div>

              <div className="landing-trust-row">
                <span className="landing-trust-item">
                  <CheckCircle2 size={15} color="#155eef" />
                  <span>Zero-PII Metadata Contracts</span>
                </span>
                <span className="landing-trust-item">
                  <CheckCircle2 size={15} color="#155eef" />
                  <span>Client-Side File Validation</span>
                </span>
                <span className="landing-trust-item">
                  <CheckCircle2 size={15} color="#155eef" />
                  <span>CSFLE &amp; ZKP Ready Architecture</span>
                </span>
              </div>
            </div>

            <div className="card landing-hero-card">
              <div className="card-header">
                <h2 className="card-title">
                  <UserCheck size={18} color="#155eef" />
                  <span>Privacy-First Verification Flow</span>
                </h2>
                <StatusBadge tone="ok" label="No Raw PII Logged" />
              </div>

              <div className="landing-preview-list">
                <div className="landing-preview-row">
                  <div>
                    <div className="landing-preview-label">Credential Category</div>
                    <div className="landing-preview-val">Age Eligibility / Accreditation</div>
                  </div>
                  <StatusBadge tone="prepared" label="Metadata Only" />
                </div>
                <div className="landing-preview-row">
                  <div>
                    <div className="landing-preview-label">Document File Handling</div>
                    <div className="landing-preview-val">Validated &amp; Previewed Locally</div>
                  </div>
                  <StatusBadge tone="ok" label="In-Browser" />
                </div>
                <div className="landing-preview-row">
                  <div>
                    <div className="landing-preview-label">Encryption &amp; Proof Layer</div>
                    <div className="landing-preview-val">MongoDB CSFLE + Circom / SnarkJS</div>
                  </div>
                  <StatusBadge tone="prepared" label="Phase 3–4 Boundary" />
                </div>
                <div className="landing-preview-row">
                  <div>
                    <div className="landing-preview-label">Verification Outcomes</div>
                    <div className="landing-preview-val">Pending • Verified • Rejected • Expired</div>
                  </div>
                  <StatusBadge tone="ok" label="Tracked" />
                </div>
              </div>
            </div>
          </div>
        </section>

        <section id="how-it-works" className="landing-section">
          <div className="landing-container">
            <div className="landing-section-head">
              <span className="landing-eyebrow">Workflow</span>
              <h2 className="landing-section-title">How Document Verification Works</h2>
              <p className="landing-section-subtitle">
                Every stage is structured to minimize data exposure while keeping holder submissions
                and verifier outcomes transparent.
              </p>
            </div>

            <div className="grid-4">
              {VERIFICATION_STEPS.map((item) => (
                <div key={item.step} className="card landing-step-card">
                  <div className="landing-step-num">{item.step}</div>
                  <h3 className="landing-card-heading">{item.title}</h3>
                  <p className="landing-card-copy">{item.description}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section id="security" className="landing-section landing-section-alt">
          <div className="landing-container">
            <div className="landing-section-head">
              <span className="landing-eyebrow">Security Architecture</span>
              <h2 className="landing-section-title">Key Security Features</h2>
              <p className="landing-section-subtitle">
                Designed for high-assurance credential handling with clear cryptographic
                boundaries.
              </p>
            </div>

            <div className="grid-2">
              {SECURITY_FEATURES.map(({ icon: Icon, title, description }) => (
                <div key={title} className="card landing-feature-card">
                  <div className="landing-feature-icon">
                    <Icon size={20} />
                  </div>
                  <div>
                    <h3 className="landing-card-heading">{title}</h3>
                    <p className="landing-card-copy">{description}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      <footer className="landing-footer">
        <div className="landing-container landing-footer-inner">
          <div>
            <div className="landing-footer-brand">
              <ShieldCheck size={17} color="#155eef" />
              <span>Zero-Knowledge Privacy-Preserving Document Verification Vault</span>
            </div>
            <p className="landing-footer-note">
              Frontend UI &amp; Document Submission Module — prepared for CSFLE &amp; ZKP backend
              integration.
            </p>
          </div>

          <div className="landing-footer-links">
            <Link to="/dashboard">Dashboard</Link>
            <Link to="/documents">Submit Document</Link>
            <Link to="/verification-status">Verification Status</Link>
            <Link to="/login">Login</Link>
            <Link to="/register">Register</Link>
          </div>
        </div>
      </footer>
    </div>
  );
};
