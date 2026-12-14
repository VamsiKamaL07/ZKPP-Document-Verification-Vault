import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  FileCheck2,
  FileImage,
  FileText,
  FileUp,
  Lock,
  RefreshCw,
  ShieldCheck,
  Trash2,
  UploadCloud
} from 'lucide-react';
import { AlertBanner } from '../components/AlertBanner';
import { StatusBadge } from '../components/StatusBadge';
import { useVault } from '../context/VaultContext';
import { fetchDocumentCsfleStatus } from '../services/apiClient';
import {
  CredentialCategory,
  CsflePreparationStatusData,
  DocumentSubmissionRecord,
  DocumentType
} from '../types/api';
import {
  CREDENTIAL_CATEGORY_OPTIONS,
  DOCUMENT_TYPE_OPTIONS,
  formatFileSize,
  generateDocumentReferenceId,
  getCredentialCategoryLabel,
  getDocumentTypeLabel,
  validateSelectedDocumentFile
} from '../utils/documentValidation';

interface SubmissionFormErrors {
  file?: string;
  issuerName?: string;
  description?: string;
  acknowledged?: string;
}

export const DocumentSubmissionPage: React.FC = () => {
  const { addSubmission } = useVault();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const [documentType, setDocumentType] = useState<DocumentType>('accreditation_certificate');
  const [credentialCategory, setCredentialCategory] =
    useState<CredentialCategory>('professional_accreditation');
  const [issuerName, setIssuerName] = useState('');
  const [description, setDescription] = useState('');
  const [privacyAcknowledged, setPrivacyAcknowledged] = useState(false);

  const [errors, setErrors] = useState<SubmissionFormErrors>({});
  const [submitting, setSubmitting] = useState(false);
  const [confirmedRecord, setConfirmedRecord] = useState<DocumentSubmissionRecord | null>(null);
  const [csfleStatus, setCsfleStatus] = useState<CsflePreparationStatusData | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetchDocumentCsfleStatus(controller.signal)
      .then((data) => setCsfleStatus(data))
      .catch(() => setCsfleStatus(null));

    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!selectedFile) {
      setPreviewUrl(null);
      return;
    }

    const isImage = selectedFile.type.startsWith('image/');
    const isPdf =
      selectedFile.type === 'application/pdf' ||
      selectedFile.name.toLowerCase().endsWith('.pdf');

    if (!isImage && !isPdf) {
      setPreviewUrl(null);
      return;
    }

    const objectUrl = URL.createObjectURL(selectedFile);
    setPreviewUrl(objectUrl);

    return () => {
      URL.revokeObjectURL(objectUrl);
    };
  }, [selectedFile]);

  const applySelectedFile = useCallback((file: File | null) => {
    if (!file) {
      return;
    }

    const validation = validateSelectedDocumentFile(file);
    if (!validation.valid) {
      setErrors((prev) => ({ ...prev, file: validation.error }));
      return;
    }

    setErrors((prev) => ({ ...prev, file: undefined }));
    setSelectedFile(file);
    setConfirmedRecord(null);
  }, []);

  const handleFileInputChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null;
    applySelectedFile(file);
    // Reset input value so re-selecting the same file triggers onChange
    event.target.value = '';
  };

  const handleRemoveFile = () => {
    setSelectedFile(null);
    setErrors((prev) => ({ ...prev, file: undefined }));
  };

  const handleOpenFilePicker = () => {
    fileInputRef.current?.click();
  };

  const handleDragEnter = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isDragging) {
      setIsDragging(true);
    }
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.currentTarget.contains(e.relatedTarget as Node | null)) {
      return;
    }
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const droppedFile = e.dataTransfer.files?.[0] ?? null;
    applySelectedFile(droppedFile);
  };

  const handleDropzoneKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      handleOpenFilePicker();
    }
  };

  const validateForm = (): boolean => {
    const nextErrors: SubmissionFormErrors = {};

    if (!selectedFile) {
      nextErrors.file = 'Please select or drop a document file (PDF, PNG, JPG, or WEBP).';
    } else {
      const fileCheck = validateSelectedDocumentFile(selectedFile);
      if (!fileCheck.valid) {
        nextErrors.file = fileCheck.error;
      }
    }

    const trimmedIssuer = issuerName.trim();
    if (trimmedIssuer.length < 2 || trimmedIssuer.length > 160) {
      nextErrors.issuerName = 'Issuing authority must be between 2 and 160 characters.';
    }

    const trimmedDescription = description.trim();
    if (trimmedDescription.length < 10) {
      nextErrors.description =
        'Please enter a brief non-PII description (at least 10 characters) explaining the credential context.';
    } else if (trimmedDescription.length > 500) {
      nextErrors.description = 'Description cannot exceed 500 characters.';
    }

    if (!privacyAcknowledged) {
      nextErrors.acknowledged =
        'Please acknowledge the local preprocessing boundary before confirming.';
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateForm() || !selectedFile) {
      return;
    }

    setSubmitting(true);

    // Raw document bytes remain strictly in browser memory and are NEVER uploaded
    // to an ordinary unencrypted endpoint. Only non-PII metadata is staged locally
    // for UI workflow confirmation until Phase 3/4 CSFLE & ZKP endpoints are implemented.
    const stagedRecord: DocumentSubmissionRecord = {
      referenceId: generateDocumentReferenceId(),
      documentType,
      credentialCategory,
      issuerName: issuerName.trim(),
      description: description.trim(),
      fileName: selectedFile.name,
      fileSizeBytes: selectedFile.size,
      fileMimeType: selectedFile.type || 'application/octet-stream',
      submittedAt: new Date().toISOString(),
      status: 'Pending',
      verificationResult: 'Metadata staged locally; awaiting Phase 3/4 CSFLE upload & ZKP proof',
      source: 'local_staged'
    };

    addSubmission(stagedRecord);
    setConfirmedRecord(stagedRecord);
    setSubmitting(false);
  };

  const handleStartAnother = () => {
    setSelectedFile(null);
    setIssuerName('');
    setDescription('');
    setPrivacyAcknowledged(false);
    setErrors({});
    setConfirmedRecord(null);
  };

  const isImageFile = Boolean(selectedFile && selectedFile.type.startsWith('image/'));
  const isPdfFile = Boolean(
    selectedFile &&
      (selectedFile.type === 'application/pdf' || selectedFile.name.toLowerCase().endsWith('.pdf'))
  );

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">Document Submission</h1>
          <p className="page-description">
            Validate and stage credential documents locally in preparation for CSFLE encryption and
            Zero-Knowledge Proof generation.
          </p>
        </div>
        <StatusBadge tone="prepared" label="Local Preprocessing Ready" />
      </div>

      <AlertBanner variant="info" title="Privacy &amp; Security Boundary (Honest Phase 2 Status)">
        Selected files are validated and previewed <strong>exclusively in your browser</strong>.
        Sensitive document contents are <strong>not</strong> uploaded to any unencrypted API
        endpoint, and client-side encryption (CSFLE) + Circom proof generation are reserved for
        Phases 3–4.
      </AlertBanner>

      {confirmedRecord ? (
        <div className="card confirmation-card">
          <div className="confirmation-header">
            <div className="confirmation-icon">
              <CheckCircle2 size={28} />
            </div>
            <div>
              <h2 className="confirmation-title">Document Staged for Verification Workflow</h2>
              <p className="confirmation-subtitle">
                Your non-PII credential metadata has been recorded in this workspace session. Raw
                file bytes remain in local browser memory only.
              </p>
            </div>
          </div>

          <div className="confirmation-grid">
            <div className="sub-metric-box">
              <div className="stat-label">Reference ID</div>
              <div className="sub-metric-value">
                <span className="code-chip">{confirmedRecord.referenceId}</span>
              </div>
            </div>
            <div className="sub-metric-box">
              <div className="stat-label">Credential Category</div>
              <div className="sub-metric-value">
                {getCredentialCategoryLabel(confirmedRecord.credentialCategory)}
              </div>
            </div>
            <div className="sub-metric-box">
              <div className="stat-label">Document Type</div>
              <div className="sub-metric-value">
                {getDocumentTypeLabel(confirmedRecord.documentType)}
              </div>
            </div>
            <div className="sub-metric-box">
              <div className="stat-label">Issuing Authority</div>
              <div className="sub-metric-value">{confirmedRecord.issuerName}</div>
            </div>
            <div className="sub-metric-box">
              <div className="stat-label">Selected File</div>
              <div className="sub-metric-value">
                {confirmedRecord.fileName} ({formatFileSize(confirmedRecord.fileSizeBytes)})
              </div>
            </div>
            <div className="sub-metric-box">
              <div className="stat-label">Current Status</div>
              <div className="sub-metric-value">
                <StatusBadge tone="warning" label={confirmedRecord.status} />
              </div>
            </div>
          </div>

          <div className="confirmation-actions">
            <Link to="/verification-status" className="btn btn-primary">
              <span>View Verification Status</span>
              <ArrowRight size={16} />
            </Link>
            <button type="button" className="btn btn-secondary" onClick={handleStartAnother}>
              <FileUp size={16} />
              <span>Prepare Another Document</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="submission-grid">
          <form onSubmit={handleSubmit} noValidate className="card form-stack">
            <div className="card-header" style={{ marginBottom: 4 }}>
              <h2 className="card-title">
                <UploadCloud size={18} color="#155eef" />
                <span>Credential File &amp; Metadata</span>
              </h2>
              <span style={{ fontSize: 12, color: '#64748b' }}>Max 10 MB • PDF, PNG, JPG, WEBP</span>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.png,.jpg,.jpeg,.webp,application/pdf,image/png,image/jpeg,image/webp"
              onChange={handleFileInputChange}
              className="sr-only-input"
              aria-label="Choose credential document file"
            />

            <div
              role="button"
              tabIndex={0}
              onClick={handleOpenFilePicker}
              onKeyDown={handleDropzoneKeyDown}
              onDragEnter={handleDragEnter}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              className={`dropzone ${isDragging ? 'dropzone-active' : ''} ${
                errors.file ? 'dropzone-error' : ''
              } ${selectedFile ? 'dropzone-selected' : ''}`}
              aria-label="Drag and drop document upload area"
            >
              <div className="dropzone-icon-wrap">
                <UploadCloud size={26} />
              </div>
              {selectedFile ? (
                <div className="dropzone-copy">
                  <div className="dropzone-title">File ready for local preprocessing</div>
                  <div className="dropzone-subtitle">
                    Drop a new file here or use the Replace button below.
                  </div>
                </div>
              ) : (
                <div className="dropzone-copy">
                  <div className="dropzone-title">
                    {isDragging ? 'Drop your document here' : 'Drag & drop your document here'}
                  </div>
                  <div className="dropzone-subtitle">
                    Supported formats: PDF, PNG, JPG, WEBP up to 10 MB
                  </div>
                </div>
              )}

              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={(e) => {
                  e.stopPropagation();
                  handleOpenFilePicker();
                }}
              >
                <FileUp size={15} />
                <span>{selectedFile ? 'Choose Different File' : 'Select File'}</span>
              </button>
            </div>

            {errors.file && (
              <AlertBanner variant="error" title="File Validation Failed">
                {errors.file}
              </AlertBanner>
            )}

            {selectedFile && (
              <div className="selected-file-bar">
                <div className="selected-file-info">
                  <div className="selected-file-icon">
                    {isImageFile ? <FileImage size={20} /> : <FileText size={20} />}
                  </div>
                  <div className="selected-file-meta">
                    <div className="selected-file-name">{selectedFile.name}</div>
                    <div className="selected-file-details">
                      {formatFileSize(selectedFile.size)} • {selectedFile.type || 'Document file'}
                    </div>
                  </div>
                </div>
                <div className="selected-file-actions">
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={handleOpenFilePicker}
                  >
                    <RefreshCw size={14} />
                    <span>Replace</span>
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger-outline btn-sm"
                    onClick={handleRemoveFile}
                  >
                    <Trash2 size={14} />
                    <span>Remove</span>
                  </button>
                </div>
              </div>
            )}

            <div className="grid-2">
              <div className="form-field">
                <label htmlFor="doc-category" className="form-label">
                  Document Category
                </label>
                <select
                  id="doc-category"
                  className="form-input"
                  value={credentialCategory}
                  onChange={(e) => setCredentialCategory(e.target.value as CredentialCategory)}
                >
                  {CREDENTIAL_CATEGORY_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <p className="form-helper-text">
                  {
                    CREDENTIAL_CATEGORY_OPTIONS.find((item) => item.value === credentialCategory)
                      ?.description
                  }
                </p>
              </div>

              <div className="form-field">
                <label htmlFor="doc-type" className="form-label">
                  Document Type
                </label>
                <select
                  id="doc-type"
                  className="form-input"
                  value={documentType}
                  onChange={(e) => setDocumentType(e.target.value as DocumentType)}
                >
                  {DOCUMENT_TYPE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <p className="form-helper-text">
                  {DOCUMENT_TYPE_OPTIONS.find((item) => item.value === documentType)?.hint}
                </p>
              </div>
            </div>

            <div className="form-field">
              <label htmlFor="doc-issuer" className="form-label">
                Issuing Authority / Organization
              </label>
              <input
                id="doc-issuer"
                type="text"
                maxLength={160}
                className={`form-input ${errors.issuerName ? 'form-input-error' : ''}`}
                placeholder="e.g., National Accreditation Board or University Registrar"
                value={issuerName}
                onChange={(e) => {
                  setIssuerName(e.target.value);
                  if (errors.issuerName) {
                    setErrors((prev) => ({ ...prev, issuerName: undefined }));
                  }
                }}
              />
              {errors.issuerName && <p className="form-error-text">{errors.issuerName}</p>}
            </div>

            <div className="form-field">
              <div className="form-label-row">
                <label htmlFor="doc-description" className="form-label">
                  Document Description (Non-PII Metadata)
                </label>
                <span className="char-counter">{description.length}/500</span>
              </div>
              <textarea
                id="doc-description"
                rows={3}
                maxLength={500}
                className={`form-input form-textarea ${
                  errors.description ? 'form-input-error' : ''
                }`}
                placeholder="Describe the verification purpose without entering sensitive ID numbers, birth dates, or personal addresses."
                value={description}
                onChange={(e) => {
                  setDescription(e.target.value);
                  if (errors.description) {
                    setErrors((prev) => ({ ...prev, description: undefined }));
                  }
                }}
              />
              {errors.description && <p className="form-error-text">{errors.description}</p>}
            </div>

            <div className="form-field">
              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={privacyAcknowledged}
                  onChange={(e) => {
                    setPrivacyAcknowledged(e.target.checked);
                    if (errors.acknowledged) {
                      setErrors((prev) => ({ ...prev, acknowledged: undefined }));
                    }
                  }}
                />
                <span>
                  I understand this file is staged locally for preview and validation only, and will
                  not be encrypted or submitted to <span className="code-chip">POST /api/v1/documents</span>{' '}
                  until CSFLE and ZKP workflows are active.
                </span>
              </label>
              {errors.acknowledged && <p className="form-error-text">{errors.acknowledged}</p>}
            </div>

            <div className="form-actions-end">
              <button type="submit" className="btn btn-primary btn-lg" disabled={submitting}>
                <FileCheck2 size={17} />
                <span>{submitting ? 'Staging Submission...' : 'Confirm & Stage Document'}</span>
              </button>
            </div>
          </form>

          <aside className="submission-aside">
            <div className="card">
              <div className="card-header">
                <h2 className="card-title">
                  <FileText size={18} color="#155eef" />
                  <span>Document Preview</span>
                </h2>
                {selectedFile && <StatusBadge tone="ok" label="Local Preview" />}
              </div>

              {!selectedFile && (
                <div className="preview-placeholder">
                  <FileImage size={32} color="#94a3b8" />
                  <p>
                    Select a PDF, PNG, JPG, or WEBP file to preview it locally before confirming
                    your submission metadata.
                  </p>
                </div>
              )}

              {selectedFile && isImageFile && previewUrl && (
                <div className="preview-frame">
                  <img
                    src={previewUrl}
                    alt={`Local preview of ${selectedFile.name}`}
                    className="preview-image"
                  />
                </div>
              )}

              {selectedFile && isPdfFile && previewUrl && (
                <div className="preview-frame">
                  <iframe
                    src={previewUrl}
                    title={`Local PDF preview of ${selectedFile.name}`}
                    className="preview-pdf"
                  />
                </div>
              )}

              {selectedFile && !isImageFile && !isPdfFile && (
                <div className="preview-placeholder">
                  <FileText size={28} color="#155eef" />
                  <p>
                    Inline preview is not supported for this file type, but file metadata has been
                    validated.
                  </p>
                </div>
              )}
            </div>

            <div className="card">
              <div className="card-header">
                <h2 className="card-title">
                  <ShieldCheck size={18} color="#155eef" />
                  <span>Preprocessing &amp; Backend Contract</span>
                </h2>
                <StatusBadge
                  tone={csfleStatus?.kms.csfleActive ? 'ok' : 'prepared'}
                  label={csfleStatus?.kms.csfleActive ? 'CSFLE Active' : 'CSFLE Prepared'}
                />
              </div>

              <ul className="readiness-checklist">
                <li>
                  <CheckCircle2 size={15} color={selectedFile ? '#059669' : '#94a3b8'} />
                  <span>Client-side type &amp; 10 MB size check</span>
                </li>
                <li>
                  <CheckCircle2
                    size={15}
                    color={issuerName.trim().length >= 2 ? '#059669' : '#94a3b8'}
                  />
                  <span>Non-PII metadata matches backend Zod schema</span>
                </li>
                <li>
                  <Lock size={15} color="#155eef" />
                  <span>
                    Target endpoint <span className="code-chip">POST /api/v1/documents</span>{' '}
                    currently returns <span className="code-chip">401/501</span> pending Phase 3–4
                    JWT + CSFLE.
                  </span>
                </li>
              </ul>

              {csfleStatus && (
                <div className="csfle-mini-note">
                  Live backend KMS mode: <span className="code-chip">{csfleStatus.kms.provider}</span>{' '}
                  ({csfleStatus.protectedFields.length} protected BSON binary fields configured in
                  schema).
                </div>
              )}
            </div>
          </aside>
        </div>
      )}
    </>
  );
};
