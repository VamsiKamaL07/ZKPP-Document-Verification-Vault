import fs from 'node:fs';
import path from 'node:path';
import { env } from '../config/env';

export function getZkpReadinessStatus() {
  const ageVkeyExists = fs.existsSync(
    path.join(env.ZKP_VERIFICATION_KEYS_DIR, 'age_eligibility_verification_key.json')
  );
  const numericVkeyExists = fs.existsSync(
    path.join(env.ZKP_VERIFICATION_KEYS_DIR, 'numeric_threshold_verification_key.json')
  );
  const ready = ageVkeyExists && numericVkeyExists;

  return {
    status: ready ? ('active_groth16' as const) : ('keys_missing' as const),
    protocol: 'Groth16 (BN128)',
    stack: ['Circom 2.2', 'SnarkJS 0.8'],
    plannedStack: {
      circuits: 'Circom 2.2',
      proverVerifier: 'SnarkJS (Groth16)'
    },
    artifactsDirectory: env.ZKP_VERIFICATION_KEYS_DIR,
    circuits: [
      {
        circuitId: 'age_eligibility',
        verificationKeyLoaded: ageVkeyExists,
        description: 'Proves calendar age >= minAge using Poseidon DOB commitment'
      },
      {
        circuitId: 'numeric_threshold',
        verificationKeyLoaded: numericVkeyExists,
        description: 'Proves private numeric credential satisfies [requiredThreshold, maxAllowedValue]'
      }
    ],
    supportedClaimTypes: [
      'age_over_18',
      'age_over_21',
      'age_eligibility',
      'numeric_threshold',
      'accreditation_valid',
      'custom_zkp_claim'
    ] as const,
    notes:
      'Groth16 proof verification is active for age_eligibility and numeric_threshold circuits. Note: proof of age threshold requires an issuer-attested credential commitment for real-world identity assurance.'
  };
}
