import React from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Database,
  FileKey2,
  KeyRound,
  Lock,
  RefreshCw,
  ShieldCheck,
  UserCheck
} from 'lucide-react';
import { HealthResponseData } from '../types/api';
import { StatusBadge } from '../components/StatusBadge';
import { getConfiguredApiBaseUrl } from '../services/apiClient';

interface DashboardPageProps {
  health: HealthResponseData | null;
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
}

export const DashboardPage: React.FC<DashboardPageProps> = ({
  health,
  loading,
  error,
  onRefresh
}) => {
  const dbStatus = health?.database.status ?? 'disconnected';
  const kmsProvider = health?.securityReadiness.csfle.kms.provider ?? 'unconfigured';

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">Security &amp; Architecture Dashboard</h1>
          <p className="page-description">
            Phase 1 foundation overview for Zero-Knowledge Privacy-Preserving Document Verification
            Vault.
          </p>
        </div>

        <button type="button" className="btn btn-secondary" onClick={onRefresh} disabled={loading}>
          <RefreshCw size={15} />
          <span>{loading ? 'Refreshing...' : 'Refresh Health'}</span>
        </button>
      </div>

      {error && (
        <div className="notice-banner" role="status">
          <Database size={18} style={{ flexShrink: 0, marginTop: 2 }} />
          <div>
            <strong>Backend API unreachable</strong> at{' '}
            <span className="code-chip">{getConfiguredApiBaseUrl()}</span> ({error}). Start the
            backend server with <span className="code-chip">npm run dev:backend</span> to inspect
            live readiness telemetry.
          </div>
        </div>
      )}

      <div className="grid-4">
        <div className="card">
          <div className="stat-label">API Server</div>
          <div className="stat-value">{health ? 'Online' : 'Offline'}</div>
          <StatusBadge
            tone={health ? 'ok' : 'warning'}
            label={health ? `v${health.version} (${health.environment})` : 'Not connected'}
          />
        </div>

        <div className="card">
          <div className="stat-label">MongoDB</div>
          <div className="stat-value" style={{ textTransform: 'capitalize' }}>
            {dbStatus}
          </div>
          <StatusBadge
            tone={dbStatus === 'connected' ? 'ok' : 'warning'}
            label={dbStatus === 'connected' ? 'Database Connected' : 'Awaiting MongoDB URI'}
          />
        </div>

        <div className="card">
          <div className="stat-label">CSFLE &amp; KMS</div>
          <div className="stat-value" style={{ textTransform: 'uppercase', fontSize: 18 }}>
            {kmsProvider}
          </div>
          <StatusBadge tone="prepared" label="Schema Prepared (Phase 2+)" />
        </div>

        <div className="card">
          <div className="stat-label">ZKP Engine</div>
          <div className="stat-value" style={{ fontSize: 18 }}>
            Circom / SnarkJS
          </div>
          <StatusBadge tone="prepared" label="Contract Prepared (Phase 2+)" />
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <h2 className="card-title">
            <ShieldCheck size={18} color="#155eef" />
            <span>Phase 1 Implementation Status Matrix</span>
          </h2>
          <StatusBadge tone="prepared" label="Honest Readiness Boundary" />
        </div>

        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Capability</th>
                <th>Technology</th>
                <th>Phase 1 State</th>
                <th>Details</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>API &amp; Request Validation</td>
                <td>Express, TypeScript, Zod, Helmet</td>
                <td>
                  <StatusBadge tone="ok" label="Implemented" />
                </td>
                <td>Health endpoints, CORS, security headers, centralized error handling</td>
              </tr>
              <tr>
                <td>Audit Hash Chain &amp; Merkle Utils</td>
                <td>Node Crypto (SHA-256)</td>
                <td>
                  <StatusBadge tone="ok" label="Utilities Tested" />
                </td>
                <td>Deterministic SHA-256 chaining &amp; Merkle root computation unit-tested</td>
              </tr>
              <tr>
                <td>Authentication &amp; RBAC</td>
                <td>Bearer JWT / OIDC Middleware</td>
                <td>
                  <StatusBadge tone="prepared" label="Scaffolded" />
                </td>
                <td>Fail-closed 401/501 guards &amp; role checks; token verification pending</td>
              </tr>
              <tr>
                <td>Client-Side Field-Level Encryption</td>
                <td>MongoDB CSFLE + AWS KMS / Vault</td>
                <td>
                  <StatusBadge tone="prepared" label="Prepared Only" />
                </td>
                <td>BSON Binary schema fields &amp; KMS config contract ready; no live keys</td>
              </tr>
              <tr>
                <td>Zero-Knowledge Credential Proofs</td>
                <td>Circom &amp; SnarkJS</td>
                <td>
                  <StatusBadge tone="prepared" label="Prepared Only" />
                </td>
                <td>Claim schemas &amp; circuit directory reserved; circuits not yet compiled</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <div className="grid-3">
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">
              <UserCheck size={17} color="#155eef" />
              <span>User Verification</span>
            </h3>
          </div>
          <p style={{ fontSize: 14, color: '#475569', marginTop: 0 }}>
            Inspect planned ZKP verification workflows for age eligibility and accreditation
            claims without exposing PII.
          </p>
          <Link to="/verification" className="btn btn-secondary">
            <span>Open Verification Workspace</span>
            <ArrowRight size={15} />
          </Link>
        </div>

        <div className="card">
          <div className="card-header">
            <h3 className="card-title">
              <FileKey2 size={17} color="#155eef" />
              <span>Document Submission</span>
            </h3>
          </div>
          <p style={{ fontSize: 14, color: '#475569', marginTop: 0 }}>
            Reserved integration boundary for teammate Phase 2 CSFLE-protected document upload
            workflow.
          </p>
          <Link to="/documents" className="btn btn-secondary">
            <span>View Submission Boundary</span>
            <ArrowRight size={15} />
          </Link>
        </div>

        <div className="card">
          <div className="card-header">
            <h3 className="card-title">
              <KeyRound size={17} color="#155eef" />
              <span>Administration &amp; KMS</span>
            </h3>
          </div>
          <p style={{ fontSize: 14, color: '#475569', marginTop: 0 }}>
            Review KMS credential prerequisites, RBAC roles, and SHA-256 / Merkle audit readiness.
          </p>
          <Link to="/admin" className="btn btn-secondary">
            <span>Open Admin Console</span>
            <ArrowRight size={15} />
          </Link>
        </div>
      </div>

      <div className="notice-banner">
        <Lock size={18} style={{ flexShrink: 0, marginTop: 2 }} />
        <div>
          <strong>Privacy Guarantee Boundary:</strong> Sensitive personal attributes are never
          accepted as plaintext database strings in the <span className="code-chip">DocumentMetadata</span>{' '}
          model. Live encryption, KMS key wrapping, and Circom proof generation will be activated in
          subsequent development phases.
        </div>
      </div>
    </>
  );
};
