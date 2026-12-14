import React from 'react';
import { Info, ShieldAlert, UserCheck } from 'lucide-react';
import { StatusBadge } from '../components/StatusBadge';

const PLANNED_CLAIM_TYPES = [
  {
    claimType: 'age_over_18',
    predicate: 'currentYear - birthYear >= 18',
    exposedData: 'Boolean validity + public epoch only (birth date stays private)',
    circuitStatus: 'Planned (Phase 2+)'
  },
  {
    claimType: 'age_over_21',
    predicate: 'currentYear - birthYear >= 21',
    exposedData: 'Boolean validity + public epoch only (birth date stays private)',
    circuitStatus: 'Planned (Phase 2+)'
  },
  {
    claimType: 'accreditation_valid',
    predicate: 'MerkleInclusion(credentialCommitment, issuerRoot)',
    exposedData: 'Issuer root membership proof only (license ID stays private)',
    circuitStatus: 'Planned (Phase 2+)'
  }
];

export const VerificationPage: React.FC = () => {
  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">User Credential Verification</h1>
          <p className="page-description">
            Organization verification workspace for zero-knowledge age and accreditation checks.
          </p>
        </div>
        <StatusBadge tone="prepared" label="ZKP Circuits Pending Phase 2+" />
      </div>

      <div className="notice-banner">
        <Info size={18} style={{ flexShrink: 0, marginTop: 2 }} />
        <div>
          <strong>Phase 1 Scaffold:</strong> API route{' '}
          <span className="code-chip">POST /api/v1/verifications/requests</span> enforces Zod
          request validation and returns <span className="code-chip">501 Not Implemented</span>{' '}
          until Circom circuits and SnarkJS proof verification are wired.
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <h2 className="card-title">
            <UserCheck size={18} color="#155eef" />
            <span>Supported Claim Contracts</span>
          </h2>
        </div>

        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Claim Identifier</th>
                <th>Zero-Knowledge Predicate</th>
                <th>Publicly Disclosed Output</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {PLANNED_CLAIM_TYPES.map((item) => (
                <tr key={item.claimType}>
                  <td>
                    <span className="code-chip">{item.claimType}</span>
                  </td>
                  <td>{item.predicate}</td>
                  <td>{item.exposedData}</td>
                  <td>
                    <StatusBadge tone="prepared" label={item.circuitStatus} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <h2 className="card-title">
            <ShieldAlert size={18} color="#155eef" />
            <span>Verification Queue Placeholder</span>
          </h2>
        </div>
        <p style={{ margin: 0, fontSize: 14, color: '#475569' }}>
          No verification requests are displayed yet. Once authentication and ZKP proof submission
          are implemented, verifier organizations will create and verify Groth16/PLONK proofs here.
        </p>
      </div>
    </>
  );
};
