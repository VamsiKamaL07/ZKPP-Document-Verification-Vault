import React from 'react';
import { FileKey2, Layers, Lock } from 'lucide-react';
import { StatusBadge } from '../components/StatusBadge';

export const DocumentSubmissionPage: React.FC = () => {
  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">Document Submission Workspace</h1>
          <p className="page-description">
            Structured handoff placeholder for Phase 2 encrypted credential ingestion.
          </p>
        </div>
        <StatusBadge tone="warning" label="Assigned to Next Development Phase" />
      </div>

      <div className="notice-banner">
        <Lock size={18} style={{ flexShrink: 0, marginTop: 2 }} />
        <div>
          <strong>Phase Boundary Notice:</strong> Full document submission and client-side
          encryption workflows are intentionally excluded from Phase 1 so the teammate can implement
          the complete CSFLE upload pipeline cleanly on top of{' '}
          <span className="code-chip">DocumentMetadata</span> and{' '}
          <span className="code-chip">POST /api/v1/documents</span>.
        </div>
      </div>

      <div className="grid-2">
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">
              <FileKey2 size={18} color="#155eef" />
              <span>CSFLE-Protected Fields Prepared</span>
            </h2>
          </div>
          <ul style={{ margin: 0, paddingLeft: 18, fontSize: 14, color: '#475569', lineHeight: 1.8 }}>
            <li>
              <span className="code-chip">csfleEncryptedFields.encryptedSubjectName</span> (BSON
              Binary, Random AEAD)
            </li>
            <li>
              <span className="code-chip">csfleEncryptedFields.encryptedDocumentNumber</span> (BSON
              Binary, Deterministic AEAD)
            </li>
            <li>
              <span className="code-chip">csfleEncryptedFields.encryptedDateOfBirth</span> (BSON
              Binary, Random AEAD)
            </li>
            <li>
              <span className="code-chip">csfleEncryptedFields.encryptedAttributes</span> (BSON
              Binary, Random AEAD)
            </li>
          </ul>
        </div>

        <div className="card">
          <div className="card-header">
            <h2 className="card-title">
              <Layers size={18} color="#155eef" />
              <span>Phase 2 Integration Checklist</span>
            </h2>
          </div>
          <ul style={{ margin: 0, paddingLeft: 18, fontSize: 14, color: '#475569', lineHeight: 1.8 }}>
            <li>Configure AWS KMS or HashiCorp Vault credentials in <span className="code-chip">.env</span></li>
            <li>Initialize <span className="code-chip">mongodb-client-encryption</span> &amp; DEK key vault</li>
            <li>Compute SHA-256 &amp; ZKP commitment on credential upload</li>
            <li>Wire holder JWT authentication to <span className="code-chip">POST /api/v1/documents</span></li>
          </ul>
        </div>
      </div>
    </>
  );
};
