# Zero-Knowledge Proof Circuits (Circom 2.2 + SnarkJS Groth16)

This directory contains the Circom circuits, Groth16 trusted-setup build scripts, and cryptographic verification tests for the **ZKPP Document Verification Vault**.

---

## Implemented Circuits

### 1. `src/age_eligibility.circom` (`AgeEligibility`)
Verifies that a holder's private date of birth satisfies a required minimum age (`minAge`) relative to a public reference date without exposing the birth date or salt.

- **Private Inputs** (never leave the client browser / Web Worker):
  - `birthYear` (bounded 12-bit integer, `>= 1900`)
  - `birthMonth` (bounded 4-bit integer, `1..12`)
  - `birthDay` (bounded 5-bit integer, `1..31`)
  - `credentialSalt` (client CSPRNG blinding factor)
- **Public Inputs**:
  - `currentYear`, `currentMonth`, `currentDay`, `minAge`
- **Public Outputs** (`publicSignals[0..1]`):
  - `isEligible`: `1` if `YYYYMMDD_current >= YYYYMMDD_birth + minAge * 10000`, else `0`
  - `credentialCommitment`: `Poseidon(4)([birthYear, birthMonth, birthDay, credentialSalt])`

> **Identity Assurance Note:** A zero-knowledge proof that an age threshold is satisfied proves knowledge of a `(birthDate, salt)` preimage matching `credentialCommitment` that satisfies the arithmetic predicate. It does **not** independently prove the authenticity of a self-supplied date of birth. Real-world identity assurance requires an issuer-signed or issuer-registered `credentialCommitment`.

### 2. `src/numeric_threshold.circom` (`NumericThreshold`)
Verifies that a private numeric credential value (e.g., accreditation score, tier, or credit metric) falls within `[requiredThreshold, maxAllowedValue]` without revealing the secret value.

- **Private Inputs**:
  - `credentialValue` (32-bit unsigned integer)
  - `credentialSalt`
- **Public Inputs**:
  - `requiredThreshold`, `maxAllowedValue`
- **Public Outputs** (`publicSignals[0..1]`):
  - `meetsThreshold`: `1` if `requiredThreshold <= credentialValue <= maxAllowedValue`, else `0`
  - `credentialCommitment`: `Poseidon(2)([credentialValue, credentialSalt])`

---

## Compilation & Verification Setup

```bash
# 1. Install circom2, circomlib, and snarkjs
npm --prefix circuits install

# 2. Compile Circom circuits, generate BN128 Powers of Tau (pot12),
#    run Groth16 zKey setup, and publish runtime artifacts:
#      - frontend/public/zkp/*.wasm & *_final.zkey
#      - backend/zkp/*_verification_key.json
npm --prefix circuits run compile

# 3. Run Groth16 proof generation + tampering rejection tests
npm --prefix circuits test
```
