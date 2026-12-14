import React from 'react';
import { KeyRound, Shield, SlidersHorizontal } from 'lucide-react';
import { HealthResponseData } from '../types/api';
import { StatusBadge } from '../components/StatusBadge';

interface AdministrationPageProps {
  health: HealthResponseData | null;
}

export const AdministrationPage: React.FC<AdministrationPageProps> = ({ health }) => {
  const kms = health?.securityReadiness.csfle.kms;

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">Vault Administration</h1>
          <p className="page-description">
            Role governance, external KMS readiness, and tamper-evident audit configuration.
          </p>
        </div>
        <StatusBadge tone="prepared" label="Admin Controls Scaffolded" />
      </div>

      <div className="grid-2">
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">
              <KeyRound size={18} color="#155eef" />
              <span>External KMS Readiness</span>
            </h2>
            <StatusBadge
              tone={kms?.configured ? 'ok' : 'warning'}
              label={kms ? kms.provider.toUpperCase() : 'UNKNOWN'}
            />
          </div>
          <p style={{ fontSize: 14, color: '#475569', marginTop: 0 }}>
            {kms?.notes ??
              'Connect to the backend API to inspect current KMS and CSFLE readiness flags.'}
          </p>
          {kms && kms.missingRequirements.length > 0 && (
            <>
              <div style={{ fontSize: 13, fontWeight: 600, color: '#0c2d57', marginBottom: 6 }}>
                Missing Configuration Items:
              </div>
              <ul
                style={{
                  margin: 0,
                  paddingLeft: 18,
                  fontSize: 13,
                  color: '#475569',
                  lineHeight: 1.7
                }}
              >
                {kms.missingRequirements.map((reqItem) => (
                  <li key={reqItem}>{reqItem}</li>
                ))}
              </ul>
            </>
          )}
        </div>

        <div className="card">
          <div className="card-header">
            <h2 className="card-title">
              <Shield size={18} color="#155eef" />
              <span>Prepared RBAC Roles</span>
            </h2>
          </div>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Role</th>
                  <th>Intended Scope</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>
                    <span className="code-chip">holder</span>
                  </td>
                  <td>Owns encrypted credentials &amp; generates zero-knowledge proofs</td>
                </tr>
                <tr>
                  <td>
                    <span className="code-chip">verifier</span>
                  </td>
                  <td>Creates claim requests &amp; verifies SnarkJS proofs</td>
                </tr>
                <tr>
                  <td>
                    <span className="code-chip">admin</span>
                  </td>
                  <td>Manages KMS key rotation metadata &amp; audit integrity checks</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <h2 className="card-title">
            <SlidersHorizontal size={18} color="#155eef" />
            <span>Audit Hash Chain &amp; Merkle Tree Status</span>
          </h2>
          <StatusBadge tone="ok" label="SHA-256 Primitives Ready" />
        </div>
        <p style={{ margin: 0, fontSize: 14, color: '#475569' }}>
          The <span className="code-chip">AuditRecord</span> MongoDB schema and backend{' '}
          <span className="code-chip">auditService</span> provide deterministic SHA-256 entry
          hashing, hash-chain verification, and balanced Merkle root calculation. Automated audit
          trail browsing will be enabled once Phase 2 endpoints persist events.
        </p>
      </div>
    </>
  );
};
