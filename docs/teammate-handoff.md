# Phase 2+ Teammate Handoff Guide

Welcome to Phase 2 development! This guide outlines clean extension points so work can proceed in parallel with minimal merge conflicts.

## Recommended Integration Order

1. **Authentication (`backend/src/middleware/auth.ts` & `backend/src/routes/authRoutes.ts`)**
   - Implement password hashing (e.g., Argon2/bcrypt) and JWT/OIDC verification inside `authenticate`.
   - Populate `req.user` (`userId`, `email`, `role`, `organizationId`).
   - Add `/api/v1/auth/register` and `/api/v1/auth/login` routes using `validateRequest`.

2. **Document Submission & CSFLE (`backend/src/routes/documentRoutes.ts`, `backend/src/controllers/documentController.ts`)**
   - Install `mongodb-client-encryption` and configure `crypt_shared` + KMS credentials in `.env`.
   - Use `config/csfle-schema.example.json` to provision the Data Encryption Key (DEK) in `encryption.__keyVault`.
   - Replace `submitDocumentPlaceholder` with real encrypted document ingestion and update `frontend/src/pages/DocumentSubmissionPage.tsx`.

3. **Circom Circuits & SnarkJS Verification (`circuits/`, `backend/src/services/verificationService.ts`)**
   - Author `.circom` circuits in `circuits/src/`.
   - Compile `.wasm` / `.zkey` / `verification_key.json` into `circuits/build/` (gitignored).
   - Wire `snarkjs.groth16.verify` inside `verificationService` and connect `frontend/src/pages/VerificationPage.tsx`.

4. **Audit Persistence (`backend/src/services/auditService.ts`)**
   - Persist `AuditRecord` documents inside a MongoDB transaction or atomic sequence counter using `computeAuditEntryHash` and `computeMerkleRoot`.
