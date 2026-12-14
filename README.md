# ZKPP-Document-Verification-Vault

A privacy-focused platform that verifies user credentials, such as age and accreditation, without exposing sensitive personal information. It uses Zero-Knowledge Proofs, MongoDB encryption, and cryptographic audit logs to ensure secure verification, data protection, and document integrity.

---

## Phase 1 Foundation Status

This repository establishes the **Phase 1 full-stack architecture** for a two-person development team. It separates implemented infrastructure from modules that are intentionally prepared for subsequent phases.

### Implemented in Phase 1
- **Backend API (`backend/`)**: Node.js, Express.js, TypeScript, Zod request/environment validation, centralized error handling, `helmet` security headers, CORS policy, request ID correlation (`X-Request-Id`), and `/api/v1/health` + `/api/v1/health/ready` endpoints.
- **Database Schemas (`backend/src/models/`)**: Mongoose schemas for `User`, `DocumentMetadata` (CSFLE-prepared binary fields), `VerificationRequest`, and `AuditRecord`.
- **Integrity Primitives (`backend/src/services/auditService.ts`)**: Deterministic canonical SHA-256 entry hashing, hash-chain verification, and balanced SHA-256 Merkle root calculation (unit-tested).
- **Frontend Shell (`frontend/`)**: React + TypeScript (Vite) application with a responsive white-and-blue theme, navigation layout, live backend health dashboard, and dedicated pages/placeholders for User Verification, Document Submission, and Administration.

### Prepared (Not Yet Operational) — Requires Phase 2+ Implementation & Credentials
- **MongoDB Client-Side Field-Level Encryption (CSFLE)**: `DocumentMetadata` models restrict sensitive fields (`encryptedSubjectName`, `encryptedDocumentNumber`, `encryptedDateOfBirth`, `encryptedAttributes`) to BSON `Buffer` binary payloads, and [`config/csfle-schema.example.json`](config/csfle-schema.example.json) provides the schema map template. **Not yet active**: requires `mongodb-client-encryption`, MongoDB Enterprise/Atlas `crypt_shared` library, and an active KMS provider.
- **Key Management (AWS KMS / HashiCorp Vault)**: [`backend/src/config/kms.ts`](backend/src/config/kms.ts) validates required KMS environment variables and reports readiness without exposing secrets. **Credentials needed**: AWS IAM/KMS ARN or Vault Transit token/address.
- **Authentication & RBAC**: [`backend/src/middleware/auth.ts`](backend/src/middleware/auth.ts) provides fail-closed `authenticate` (`401` when missing Bearer header, `501` when token supplied) and `requireRole` middleware. **Not yet active**: JWT/OIDC signature verification and user login/registration flows.
- **Zero-Knowledge Proofs (Circom & SnarkJS)**: [`circuits/README.md`](circuits/README.md) and [`backend/src/models/VerificationRequest.ts`](backend/src/models/VerificationRequest.ts) define the claim types and proof payload structure. **Not yet active**: `.circom` circuits, trusted setup keys, and SnarkJS verification calls.
- **Document Submission Workflow**: Intentionally reserved as a clean boundary for the teammate's Phase 2 implementation.

---

## Project Structure

```text
ZKPP-Document-Verification-Vault/
├── .env.example                    # Root environment variable template
├── .gitignore                      # Excludes .env, keys, certs, ZKP ceremony files, build outputs
├── package.json                    # Root convenience scripts
├── README.md
├── circuits/                       # Reserved for Circom circuits & SnarkJS artifacts
│   └── README.md
├── config/
│   └── csfle-schema.example.json   # Reference MongoDB CSFLE JSON schema map
├── docs/
│   ├── architecture.md             # Security architecture & data flow design
│   └── teammate-handoff.md         # Integration guide for Phase 2+ development
├── backend/
│   ├── .env.example
│   ├── package.json
│   ├── tsconfig.json
│   ├── src/
│   │   ├── app.ts                  # Express app, Helmet, CORS, routes, error middleware
│   │   ├── index.ts                # Server startup & graceful shutdown
│   │   ├── config/                 # env.ts, database.ts, kms.ts
│   │   ├── controllers/            # health, auth, document, verification, audit
│   │   ├── middleware/             # auth, validateRequest, errorHandler, requestContext
│   │   ├── models/                 # User, DocumentMetadata, VerificationRequest, AuditRecord
│   │   ├── routes/                 # /api/v1/* route definitions
│   │   ├── services/               # health, csfle, audit, auth, verification services
│   │   └── types/                  # Express Request augmentation
│   └── tests/                      # Vitest + Supertest API and unit tests
└── frontend/
    ├── .env.example
    ├── index.html
    ├── package.json
    ├── tsconfig.json
    ├── vite.config.ts
    └── src/
        ├── App.tsx
        ├── index.css               # White-and-blue responsive theme
        ├── components/             # Layout, StatusBadge
        ├── pages/                  # Dashboard, Verification, DocumentSubmission, Administration
        ├── services/               # apiClient.ts
        └── types/                  # API response contracts
```

---

## Installation & Environment Setup

### Prerequisites
- **Node.js** >= 20 (tested with Node 22)
- **npm** >= 10
- **MongoDB** (optional for initial API/UI startup; required for database readiness `/api/v1/health/ready` and Phase 2 persistence)

### 1. Install Dependencies

```bash
npm --prefix backend install
npm --prefix frontend install
```

### 2. Configure Environment Variables

Copy the example environment files and customize them locally (never commit `.env` files):

```bash
# Backend
cp backend/.env.example backend/.env

# Frontend (optional if using default http://localhost:4000/api/v1)
cp frontend/.env.example frontend/.env
```

Key backend environment variables:
- `PORT`: Backend HTTP port (default `4000`)
- `CORS_ORIGIN`: Comma-separated allowed frontend origins (default `http://localhost:5173`)
- `MONGODB_URI`: MongoDB connection string (default `mongodb://localhost:27017/zkpp_vault`)
- `REQUIRE_DB_ON_STARTUP`: `false` allows API startup in degraded mode without MongoDB; set `true` in production
- `KMS_PROVIDER`: `unconfigured` (default), `aws`, or `hashicorp-vault`

---

## Running Locally

### Start Backend (Development)
```bash
npm run dev:backend
```
API listens on `http://localhost:4000`. Health endpoint: `GET http://localhost:4000/api/v1/health`.

### Start Frontend (Development)
```bash
npm run dev:frontend
```
Frontend runs on `http://localhost:5173`.

### Build, Typecheck & Test
```bash
# Run backend automated tests (Vitest + Supertest)
npm test

# Typecheck both backend and frontend
npm run typecheck

# Production build for backend and frontend
npm run build
```

---

## External KMS Setup Notes (Phase 2+)

When enabling MongoDB CSFLE in later phases, choose one KMS provider and supply credentials exclusively via `.env` or secret manager injection:
- **AWS KMS** (`KMS_PROVIDER=aws`): Requires `AWS_REGION`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_KMS_KEY_ARN`, and `MONGODB_CRYPT_SHARED_LIB_PATH`.
- **HashiCorp Vault** (`KMS_PROVIDER=hashicorp-vault`): Requires `VAULT_ADDR`, `VAULT_TOKEN`, `VAULT_TRANSIT_KEY_NAME`, optional `VAULT_NAMESPACE`, and `MONGODB_CRYPT_SHARED_LIB_PATH`.
