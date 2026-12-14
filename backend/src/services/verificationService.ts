import { env } from '../config/env';

export function getZkpReadinessStatus() {
  return {
    status: 'prepared_not_active' as const,
    plannedStack: {
      circuits: 'Circom',
      proverVerifier: 'SnarkJS (Groth16 / PLONK)'
    },
    artifactsDirectory: env.ZKP_ARTIFACTS_DIR,
    supportedClaimTypes: [
      'age_over_18',
      'age_over_21',
      'accreditation_valid',
      'custom_zkp_claim'
    ] as const,
    notes:
      'VerificationRequest schemas and API contracts are prepared. Circuit compilation and SnarkJS proof verification will be implemented in subsequent phases.'
  };
}
