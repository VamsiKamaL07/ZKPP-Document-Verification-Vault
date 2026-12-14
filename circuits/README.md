# Zero-Knowledge Proof Circuits (Prepared for Phase 2+)

This directory is reserved for **Circom** circuit definitions and **SnarkJS** verification/proving workflows.

## Planned Structure

```text
circuits/
├── src/
│   ├── age_eligibility.circom          # Prove (currentDate - birthDate) >= minAge without revealing DOB
│   └── accreditation_membership.circom # Prove Merkle inclusion of credential commitment without revealing ID
├── build/                              # Ignored by git (.wasm, .r1cs, .zkey, verification_key.json)
└── README.md
```

## Current Status (Phase 1 Foundation)

- **Not yet implemented**: No `.circom` circuits are compiled and no `.zkey` / `verification_key.json` ceremony artifacts exist yet.
- Backend `VerificationRequest` schema and `verificationService` interfaces are prepared to receive and validate SnarkJS Groth16/PLONK proofs and `publicSignals` once circuits are built.
