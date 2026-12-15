# Zero-Knowledge Privacy-Preserving Document Verification Vault — Security & Cryptography Report

**Project:** Zero-Knowledge Privacy-Preserving Document Verification Vault (`ZKPP-Document-Verification-Vault`)  
**Authors:** Vamsi Kamal & Kavya  
**Branch:** `kavya/day2-admin-security`  
**Date:** December 15, 2026

---

## 1. Project Overview

The **Zero-Knowledge Privacy-Preserving Document Verification Vault** is a full-stack credential storage and verification platform designed to prove eligibility claims (such as age thresholds or numeric accreditation thresholds) without transmitting or exposing raw personal documents or plaintext personally identifiable information (PII) to verifiers or unencrypted database fields.

---

## 2. Problem Statement

Traditional document verification systems require holders to upload sensitive identity documents (passports, national IDs, transcripts) to third-party servers, creating large centralized PII honeypots and over-exposing personal attributes (such as exact dates of birth or document numbers) when a verifier only needs a boolean predicate (e.g., *age >= 18* or *score >= threshold*).

This platform addresses those risks through four complementary layers:
1. **Zero-Knowledge Proofs (Groth16)** so private inputs never leave the client browser.
2. **MongoDB Client-Side Field-Level Encryption (CSFLE)** backed by external KMS (`AWS KMS` or `HashiCorp Vault`) so sensitive metadata fields are encrypted into BSON Binary subtype 6 payloads before MongoDB storage.
3. **Cryptographic Integrity & Governance** via Merkle Tree document commitments, dynamic credential revocation/expiration checks, multi-party authorization quorums, and a SHA-256 hash-chain audit trail.
4. **Role-Based Access Control (RBAC)** enforcing `holder`, `verifier`, and `admin` boundaries on the backend API and administrative portal.

---

## 3. System Architecture

```text
+-------------------------------------------------------------------+
| React + TypeScript Frontend (Vite, Web Worker, Web Crypto SHA-256)|
| - Landing, Auth, User Dashboard, Document Submission & Preview    |
| - Persistent ZKP Prover Web Worker (SnarkJS Groth16 + WASM Cache) |
| - Verification Status & Admin RBAC Portal                         |
+----------------------------------+--------------------------------+
                                   | HTTPS / Bearer JWT / JSON (No Raw PII in ZKP Verify)
                                   v
+-------------------------------------------------------------------+
| Express + TypeScript Backend (/api/v1)                            |
| - Helmet, CORS, Zod Validation, Request ID, Central Error Handler |
| - Auth (scrypt + HS256 JWT) & RBAC Middleware (requireRole)       |
| - SnarkJS Groth16 Verifier + Private-Input Rejection Filter       |
| - MongoDB ClientEncryption (CSFLE) + KMS Config (AWS / Vault)     |
| - Merkle Ledger, Revocation Registry, Multi-Party Quorum, Audit   |
+----------------------------------+--------------------------------+
                                   | Mongoose + BSON Binary Subtype 6
                                   v
+-------------------------------------------------------------------+
| MongoDB + Key Vault (encryption.__keyVault)                       |
| - users, documentmetadatas, verificationrequests,                 |
|   credentialrevocations, merkleledgerentries, approvalrequests,   |
|   auditrecords                                                    |
+-------------------------------------------------------------------+
```

### Feature Implementation Status Matrix

| Capability | Status | Verification Scope |
| --- | --- | --- |
| JWT Auth (`scrypt` + HS256) & Role Middleware | **Implemented & Tested** | Unit + Supertest (`mongodb-memory-server`) |
| Circom Groth16 Circuits (`age_eligibility`, `numeric_threshold`) | **Implemented & Tested** | Circuit tests (6/6) + Backend integration |
| Browser Web Worker ZKP Proving + Artifact Caching | **Implemented & Built** | TypeScript + Vite production bundle + Node WASM benchmark |
| Merkle Tree Integrity Ledger & Tamper Detection | **Implemented & Tested** | Unit + Supertest (`mongodb-memory-server`) |
| Dynamic Credential Revocation & Expiration Registry | **Implemented & Tested** | Unit + Supertest (`mongodb-memory-server`) |
| Multi-Party Authorization Quorum (`>= 2` approvers) | **Implemented & Tested** | Supertest (`mongodb-memory-server`) |
| SHA-256 Hash-Chain Audit Logging & Tamper Verification | **Implemented & Tested** | Unit + Supertest (`mongodb-memory-server`) |
| Admin RBAC APIs (`/api/v1/admin/*`) & Admin Portal UI | **Implemented & Tested** | Supertest RBAC (401/403/200) + Frontend build |
| MongoDB Explicit CSFLE (`ClientEncryption` AEAD BSON Binary) | **Implemented & Tested (Local KMS Fixture)** | Tested end-to-end with `mongodb-client-encryption` & ephemeral test CMK |
| External KMS (`AWS KMS` / `HashiCorp Vault`) | **Implemented, Unverified Live** | Env validation & driver config implemented; requires live AWS/Vault credentials to test live |
| Automatic CSFLE (`crypt_shared` query auto-encryption) | **Prepared (Schema & Builder Ready)** | Requires MongoDB Enterprise/Atlas `crypt_shared` binary |

---

## 4. Technologies Used

- **Frontend:** React 19, TypeScript 5.7, Vite 6.2, React Router 7, Lucide Icons, SnarkJS 0.8.0, Web Workers, Web Crypto API (`crypto.subtle.digest`).
- **Backend:** Node.js 22, Express 4, TypeScript 5.7, Mongoose 8.10+, `mongodb-client-encryption` 6.5+, SnarkJS 0.8.0, Zod, Helmet, CORS.
- **Zero-Knowledge Circuits:** Circom 2 (`circomlib` Poseidon, `GreaterEqThan`, `LessEqThan`), Groth16 proving system over BN128.
- **Database & Testing:** MongoDB, `mongodb-memory-server`, Vitest, Supertest.

---

## 5. Zero-Knowledge Proof Workflow

1. **Client-Side Input Preparation:** The holder enters private inputs (e.g., birth date or numeric credential score) in `VerificationPage.tsx`. A fresh CSPRNG field salt is generated via `crypto.getRandomValues()`.
2. **Isolated Web Worker Proving:** Inputs are posted to `zkpProver.worker.ts` (off the main UI thread) where `snarkjs.groth16.fullProve` computes the witness and Groth16 proof.
3. **Minimal Public Disclosure:** Only the Groth16 proof (`pi_a`, `pi_b`, `pi_c`) and public signals (boolean outcome, Poseidon `credentialCommitment`, public date/threshold parameters) are sent to `POST /api/v1/verifications/verify`.
4. **Backend Enforcement:** `assertNoPrivateInputsExposed` rejects any payload containing private field names (`birthYear`, `birthMonth`, `birthDay`, `dateOfBirth`, `dob`, `credentialSalt`, `credentialValue`, `documentNumber`, `subjectName`, `ssn`) with `400 PRIVACY_VIOLATION_PRIVATE_INPUTS_FORBIDDEN`.
5. **Cryptographic & Policy Verification:** `zkpService.ts` runs `snarkjs.groth16.verify` against the circuit's verification key, validates expected public thresholds, checks credential revocation/expiration status, updates any linked `VerificationRequest`, and appends an audit record.

---

## 6. Circom and SnarkJS Implementation

- **Circuits (`circuits/src/`):**
  - `age_eligibility.circom`: Computes `Poseidon([birthYear, birthMonth, birthDay, credentialSalt])` commitment and proves age eligibility against `(currentYear, currentMonth, currentDay, minAge)` without leaking birth date. Outputs 6 public signals.
  - `numeric_threshold.circom`: Computes `Poseidon([credentialValue, credentialSalt])` commitment and proves `requiredThreshold <= credentialValue <= maxAllowedValue`. Outputs 4 public signals.
- **Artifacts:** Compiled `.wasm` and `.zkey` proving keys live in `frontend/public/zkp/` for browser proving; Groth16 verification keys live in `backend/zkp/`.

---

## 7. MongoDB CSFLE Architecture

Implemented in `backend/src/services/csfleService.ts`, `backend/src/models/DocumentMetadata.ts`, and `backend/src/controllers/documentController.ts` using MongoDB's official `ClientEncryption` (`mongodb-client-encryption@^6.5.0`):

- **Protected Subdocument (`DocumentMetadata.csfleEncryptedFields`):** Strictly accepts `Buffer` (BSON Binary subtype 6) ciphertexts—plaintext strings are disallowed in the Mongoose schema.
  - `encryptedSubjectName`: `AEAD_AES_256_CBC_HMAC_SHA_512-Random`
  - `encryptedDocumentNumber`: `AEAD_AES_256_CBC_HMAC_SHA_512-Deterministic`
  - `encryptedDateOfBirth`: `AEAD_AES_256_CBC_HMAC_SHA_512-Random`
  - `encryptedAttributes`: `AEAD_AES_256_CBC_HMAC_SHA_512-Random`
- **Fail-Closed Policy:** Submitting `sensitiveFields` to `POST /api/v1/documents` when `KMS_PROVIDER=unconfigured` (and outside test CSFLE sessions) fails closed with `503 KMS_NOT_CONFIGURED`. No Base64 or reversible string encoding fallback is ever used.
- **Authorized Decryption:** `GET /api/v1/documents/:documentId/decrypt` restricts decryption to the document owner (`holder`) or an `admin`, verifies ownership/role on the backend, decrypts via `ClientEncryption.decrypt()`, and logs `DOCUMENT_CSFLE_DECRYPTED` without logging plaintext values.

---

## 8. External Key Management Configuration

Configured in `backend/src/config/kms.ts`, `backend/src/config/env.ts`, and documented in `docs/kms-csfle-setup.md`:

- **AWS KMS (`KMS_PROVIDER=aws`):** Uses `AWS_REGION`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, and `AWS_KMS_KEY_ARN` to wrap Data Encryption Keys (DEKs) stored in `encryption.__keyVault`.
- **HashiCorp Vault (`KMS_PROVIDER=hashicorp-vault`):** Supports native MongoDB KMIP (`VAULT_KMIP_ENDPOINT`) or Vault Transit envelope key generation (`VAULT_ADDR`, `VAULT_TOKEN`, `VAULT_TRANSIT_KEY_NAME`, optional `VAULT_NAMESPACE`).
- **Secret Hygiene:** All credentials are injected exclusively via environment variables; `getKmsReadinessReport()` never exposes secret values, and `.gitignore` excludes `.env*` files (except `.env.example`).

---

## 9. Merkle Tree Integrity Mechanism

Implemented in `backend/src/services/merkleService.ts` and `backend/src/models/MerkleLedger.ts`:

- The browser computes a local SHA-256 digest of the selected file (`computeFileSha256Hex`) without uploading raw document bytes.
- `POST /api/v1/integrity/documents` (or `anchorInMerkleLedger: true` during `POST /api/v1/documents`) computes leaf hash `SHA-256("${documentId}:${documentHash}")`, rebuilds the balanced SHA-256 Merkle tree across all anchored documents, stores the inclusion proof and `MerkleSnapshot` root, and logs `MERKLE_DOCUMENT_REGISTERED`.
- `POST /api/v1/integrity/verify` compares a candidate SHA-256 hash against the stored hash and recomputes the Merkle inclusion proof to detect any single-byte document tampering.

---

## 10. Credential Revocation Mechanism

Implemented in `backend/src/services/revocationService.ts` and `backend/src/models/CredentialRevocation.ts`:

- Supports registering credentials (`POST /api/v1/credentials`, `admin`/`verifier`), listing registry credentials (`GET /api/v1/credentials`, `admin`/`verifier`), inspecting status by `credentialId` or `credentialCommitment` (`GET /api/v1/credentials/:identifier/status`), and revoking (`POST /api/v1/credentials/:identifier/revoke`, `admin`/`verifier`).
- Automatically transitions `active` credentials whose `expiresAt <= now` to `expired` upon check.
- `verifyZeroKnowledgeProof` checks revocation and expiration dynamically when `credentialId` or a registered commitment is verified, rejecting revoked or expired credentials even if the Groth16 proof math is valid.

---

## 11. Multi-Party Authorization Workflow

Implemented in `backend/src/services/approvalService.ts` and `backend/src/routes/approvalRoutes.ts` (restricted to `admin` and `verifier`):

- Requires `requiredApprovals >= 2` and a distinct list of `authorizedApprovers`.
- Enforces one decision per distinct participant and automatically transitions to `rejected` on any rejection, or executes the target action (`CREDENTIAL_REVOKE`, `DOCUMENT_UPDATE`, etc.) only once the full approval quorum is met.

---

## 12. SHA-256 Audit Logging

Implemented in `backend/src/services/auditService.ts` and `backend/src/models/AuditRecord.ts`:

- Every security-relevant event (`USER_REGISTERED`, `USER_LOGIN`, `USER_ROLE_UPDATED`, `DOCUMENT_CSFLE_ENCRYPTED`, `DOCUMENT_CSFLE_DECRYPTED`, `ZKP_PROOF_VERIFIED`, `CREDENTIAL_REVOKED`, `APPROVAL_ACTION_EXECUTED`, etc.) is appended with a monotonic `sequenceNumber`, `previousHash` (starting from 64-zero `GENESIS_HASH`), and deterministic canonical `SHA-256` `entryHash`.
- `GET /api/v1/audit/records` and `GET /api/v1/audit/verify-chain` (`admin` / `verifier`) recompute every link in the chain and return HTTP `409` if any record was modified or reordered in MongoDB.

---

## 13. Role-Based Access Control (RBAC)

Enforced on the backend via `authenticate` and `requireRole(...)` (`backend/src/middleware/auth.ts`):

| Role | Permitted Backend Capabilities | Blocked Endpoints (403 Forbidden) |
| --- | --- | --- |
| `holder` | Register/login, submit own documents, decrypt own CSFLE documents, generate/verify ZKP proofs, view own verification requests | `/api/v1/admin/*`, `/api/v1/audit/records`, `/api/v1/audit/verify-chain`, `/api/v1/credentials` (POST/list/revoke), `/api/v1/approvals/*`, decrypting other holders' documents |
| `verifier` | All holder-level verification actions + create verification requests, register/list/revoke credentials, view audit records, participate in multi-party approvals | `/api/v1/admin/*` (overview, admin logs, user role management), decrypting holder CSFLE fields |
| `admin` | Full governance access: `/api/v1/admin/overview`, `/api/v1/admin/verification-logs` (sanitized), `/api/v1/admin/users`, `PATCH /api/v1/admin/users/:userId`, audit verification, approvals, and authorized decryption | Self-demotion or self-suspension (`400 CANNOT_MODIFY_OWN_ADMIN_ROLE`) |

---

## 14. WebAssembly Optimization Results

### Engineering Findings (`snarkjs@0.8.0` + `ffjavascript@0.4.0`)

Inspection of `ffjavascript/build/browser.esm.js` (`buildThreadManager`) and `snarkjs/build/browser.esm.js` showed:
1. `ffjavascript` allocates standard `new WebAssembly.Memory({ initial: MEM_SIZE })` (not `SharedArrayBuffer` shared WASM memory) and achieves parallelism via message-passing Web Worker pools (`new Worker(workerSource)` using `navigator.hardwareConcurrency`) when `singleThread: false` and `globalThis.Worker` is available.
2. The prior implementation terminated the Web Worker after every single proof (`worker.terminate()`), discarding `globalThis.curve_bn128` tables and forcing repeated `.wasm`/`.zkey` network fetches.

### Optimizations Integrated

- **Persistent Worker Singleton (`frontend/src/services/zkpClient.ts`):** Reuses a single Web Worker across proving requests so `ffjavascript` curve tables remain warm.
- **In-Worker Buffer Caching (`frontend/src/workers/zkpProver.worker.ts`):** Fetches `.wasm` and `.zkey` files once into `Uint8Array` caches (`{ type: 'mem', data }`), eliminating repeated downloads (`artifactFetchMs = 0 ms` on cache hit).
- **Adaptive Threading + Automatic Fallback:** Detects `typeof globalThis.Worker === 'function'`, passes `{ singleThread: false }` when nested Workers are available, automatically retries with `{ singleThread: true }` if nested Worker instantiation fails, and reports live `threadingMode`, `hardwareConcurrency`, `crossOriginIsolated`, `artifactFetchMs`, and `provingMs` telemetry in the UI.

### Measured Proving Times (`circuits/scripts/benchmark-zkp.mjs`, 8 Logical CPU Cores, Node 22)

| Circuit | Cold File (`singleThread=true`) | Warm Cached Mem (`singleThread=true`) | Warm Cached Mem (`singleThread=false`) | Observation |
| --- | --- | --- | --- | --- |
| `age_eligibility` | **491 ms** | **378 ms** (-23.0%) | **590 ms** | Warm buffer caching cut proving time by 113 ms; first multi-worker pool spinup adds ~212 ms overhead on small circuits |
| `numeric_threshold` | **415 ms** | **343 ms** (-17.3%) | **299 ms** (-28.0%) | Once worker pool is warm, multi-worker execution reduced proving time to 299 ms |

*Honest limitation:* Because `ffjavascript` uses Web Worker message-passing rather than `SharedArrayBuffer` pthreads, `crossOriginIsolated` (`COOP`/`COEP`) is not required by `snarkjs`, and small circuits (<1,000 constraints) benefit most from persistent worker + buffer caching, with multi-worker gains appearing after pool warmup.

---

## 15. Security Testing Methodology

1. **Automated Unit & Integration Testing:** Executed Vitest + Supertest suites against `mongodb-memory-server` (real MongoDB engine) and `circuits/scripts/test-circuits.mjs`.
2. **Privacy & Payload Leakage Review:** Verified `assertNoPrivateInputsExposed` rejects private inputs (`400`), inspected raw MongoDB `documentmetadatas` records after CSFLE encryption to confirm zero plaintext PII, and checked `admin/verification-logs` and `admin/users` responses for absence of `proofPayload` and `passwordHash`.
3. **Authentication & RBAC Enforcement Testing:** Verified `401` on missing/forged JWTs, `403` for `holder` and `verifier` on `/api/v1/admin/*`, `403` for non-owner decryption, and `400` on admin self-demotion.
4. **Cryptographic Integrity Testing:** Tested valid Groth16 proofs, invalid/tampered proofs, threshold mismatches, revoked/expired credentials, Merkle document tampering, multi-party quorum bypass prevention, and SHA-256 audit-chain tampering detection (`409`).
5. **Dependency & Static Hygiene Audit:** Executed `npm audit` on `backend`, `frontend`, and `circuits`, and scanned source files for `console.log` leaks, hardcoded secrets, and tracked `.env` files.

---

## 16. Actual Test Results & Security Audit Checklist

| Security Check | Method / Test File | Result |
| --- | --- | --- |
| Circuit constraint correctness (`age_eligibility`, `numeric_threshold`) | `npm --prefix circuits test` (`scripts/test-circuits.mjs`) | **PASSED** (6/6 assertions: 3 per circuit) |
| Health & readiness endpoints (no secret leakage) | `backend/tests/health.test.ts` | **PASSED** (3/3 tests) |
| HS256 JWT auth, forged token rejection, Zod validation, CSFLE status | `backend/tests/authAndValidation.test.ts` | **PASSED** (5/5 tests) |
| Audit canonical SHA-256 hash chain & Merkle root primitives | `backend/tests/auditAndModels.test.ts` | **PASSED** (3/3 tests) |
| Groth16 valid/invalid/tampered proof + private-input rejection (`400`) | `backend/tests/securityWorkflows.test.ts` | **PASSED** |
| Dynamic credential revocation & expiration checks | `backend/tests/securityWorkflows.test.ts` | **PASSED** |
| Merkle Tree anchoring & 1-char tamper detection | `backend/tests/securityWorkflows.test.ts` | **PASSED** |
| Multi-party authorization quorum (`>= 2` distinct approvers) | `backend/tests/securityWorkflows.test.ts` | **PASSED** |
| SHA-256 audit log chain verification & DB tampering (`409`) | `backend/tests/securityWorkflows.test.ts` | **PASSED** (5/5 in `securityWorkflows.test.ts`) |
| Fail-closed `503 KMS_NOT_CONFIGURED` when CSFLE sensitive fields submitted without KMS | `backend/tests/csfleAndAdminRbac.test.ts` | **PASSED** |
| MongoDB `ClientEncryption` BSON Binary subtype 6 storage + zero plaintext DB inspection + owner/admin decrypt RBAC | `backend/tests/csfleAndAdminRbac.test.ts` | **PASSED** |
| Admin RBAC (`401`/`403` for unauth/`holder`/`verifier`), sanitized logs (no PII/`proofPayload`), user role update & self-demotion guard | `backend/tests/csfleAndAdminRbac.test.ts` | **PASSED** (3/3 in `csfleAndAdminRbac.test.ts`) |
| Backend & Frontend TypeScript check (`tsc --noEmit` / `tsc -b --noEmit`) | `npm run typecheck` | **PASSED** |
| Backend & Frontend production build (`tsc` + `vite build`) | `npm run build` | **PASSED** |
| Static scan for `console.log`, hardcoded keys, tracked `.env` | `Select-String` & `git ls-files` | **PASSED** (0 findings) |
| Dependency vulnerability scan (`npm audit`) | `npm --prefix frontend/circuits/backend audit` | **Frontend: 0 vulns; Circuits: 0 vulns; Backend: 6 vulns** (`@vitest/mocker` mod, `zod <4.6.6` high, `mongodb`/`tinypool` critical — major-version upgrades required) |
| Live Chrome DevTools DOM/E2E click-through | Chrome `browser` subagent | **NOT RUN** (Chrome remote debugging `DevToolsActivePort` unavailable in environment; local MongoDB `127.0.0.1:27017` also not running, so DB integration was tested via `mongodb-memory-server`) |

---

## 17. Known Limitations

1. **External KMS Live Verification:** AWS KMS and HashiCorp Vault integrations are implemented via `ClientEncryption` and environment validation, but live AWS/Vault endpoints were not executed because no cloud KMS credentials were provisioned in this environment. CSFLE encryption/decryption was verified using MongoDB's real `ClientEncryption` native module against `mongodb-memory-server` with an ephemeral test CMK (`NODE_ENV=test` only).
2. **Automatic Query CSFLE (`crypt_shared`):** Requires MongoDB Enterprise / Atlas `crypt_shared` binary (`MONGODB_CRYPT_SHARED_LIB_PATH`); explicit `ClientEncryption` works on community/memory MongoDB without `crypt_shared`.
3. **Ephemeral Dev JWT Secret:** When `JWT_SECRET` is omitted in `development`, `authService.ts` generates a per-process ephemeral key (tokens invalidate on restart). Production requires `JWT_SECRET` (>= 32 chars).
4. **Rate Limiting & Refresh Tokens:** Express rate-limiting middleware and short-lived refresh token rotation are not yet added.
5. **Backend Major Dependency Advisories:** `backend` reports 6 `npm audit` advisories tied to `mongoose@8.x` (`mongodb` driver), `zod@3.x`, and dev-only `vitest@3.x` (`@vitest/mocker`, `tinypool`), which require breaking major upgrades (`mongoose@9`, `zod@4`, `vitest@5`).
6. **Trust Model Boundary for Self-Asserted ZKP:** Proving `age_eligibility` proves knowledge of a date of birth matching the circuit commitment; real-world identity assurance requires an issuer-signed credential commitment registered in `CredentialRevocation`.

---

## 18. Deployment Instructions

1. **Prerequisites:** Node.js >= 20, npm >= 10, MongoDB 7+ (or MongoDB Atlas).
2. **Install Dependencies:**
   ```bash
   npm --prefix backend install
   npm --prefix frontend install
   npm --prefix circuits install
   ```
3. **Configure Environment:**
   - Copy `backend/.env.example` to `backend/.env` and set:
     - `NODE_ENV=production`
     - `REQUIRE_DB_ON_STARTUP=true`
     - `MONGODB_URI=<your-mongodb-connection-string>`
     - `JWT_SECRET=<cryptographically-random-secret-at-least-32-chars>`
     - `CORS_ORIGIN=<https://your-frontend-domain>`
     - Configure `KMS_PROVIDER=aws` (or `hashicorp-vault`) per [`docs/kms-csfle-setup.md`](docs/kms-csfle-setup.md).
   - Copy `frontend/.env.example` to `frontend/.env` and set `VITE_API_BASE_URL=https://<api-domain>/api/v1`.
4. **Build & Verify:**
   ```bash
   npm run typecheck
   npm run build
   npm test
   ```
5. **Start Production Server:**
   ```bash
   npm --prefix backend start
   ```
   Serve `frontend/dist` behind HTTPS (Nginx, Caddy, CloudFront, or Vercel).

---

## 19. Future Improvements

- Upgrade `mongoose`, `zod`, and `vitest` to patched major releases (`mongoose@9`, `zod@4`, `vitest@5`) and verify full regression suite.
- Add `express-rate-limit` on `/api/v1/auth/*` and `/api/v1/verifications/verify`, plus HTTP-only refresh token cookies.
- Add issuer EdDSA/BabyJubJub signature verification directly inside Circom circuits so commitments are cryptographically bound to a trusted issuer public key.
- Provision live AWS KMS / HashiCorp Vault staging credentials and MongoDB Enterprise `crypt_shared` in CI/CD for automated external-KMS smoke tests.
- Add Playwright headless browser E2E tests in CI covering UI flows across desktop and mobile viewports.
