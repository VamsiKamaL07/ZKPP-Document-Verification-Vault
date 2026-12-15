import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as snarkjs from 'snarkjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const circuitsRoot = path.resolve(__dirname, '..');
const repoRoot = path.resolve(circuitsRoot, '..');
const frontendZkpDir = path.join(repoRoot, 'frontend', 'public', 'zkp');
const backendZkpDir = path.join(repoRoot, 'backend', 'zkp');

async function testAgeEligibilityCircuit() {
  const wasmPath = path.join(frontendZkpDir, 'age_eligibility.wasm');
  const zkeyPath = path.join(frontendZkpDir, 'age_eligibility_final.zkey');
  const vkey = JSON.parse(
    fs.readFileSync(path.join(backendZkpDir, 'age_eligibility_verification_key.json'), 'utf8')
  );

  // Case 1: Eligible (born 2000-05-10, current 2026-12-15, minAge 18)
  const eligibleResult = await snarkjs.groth16.fullProve(
    {
      birthYear: 2000,
      birthMonth: 5,
      birthDay: 10,
      credentialSalt: '12345678901234567890',
      currentYear: 2026,
      currentMonth: 12,
      currentDay: 15,
      minAge: 18
    },
    wasmPath,
    zkeyPath
  );

  assert.equal(eligibleResult.publicSignals[0], '1', 'Expected isEligible == 1');
  assert.equal(
    await snarkjs.groth16.verify(vkey, eligibleResult.publicSignals, eligibleResult.proof),
    true,
    'Valid Groth16 proof must verify'
  );

  // Case 2: Underage (born 2012-01-15, current 2026-12-15, minAge 18) -> isEligible == 0
  const underageResult = await snarkjs.groth16.fullProve(
    {
      birthYear: 2012,
      birthMonth: 1,
      birthDay: 15,
      credentialSalt: '9876543210987654321',
      currentYear: 2026,
      currentMonth: 12,
      currentDay: 15,
      minAge: 18
    },
    wasmPath,
    zkeyPath
  );

  assert.equal(underageResult.publicSignals[0], '0', 'Expected isEligible == 0 for underage');
  assert.equal(
    await snarkjs.groth16.verify(vkey, underageResult.publicSignals, underageResult.proof),
    true,
    'Proof of ineligibility is cryptographically valid with output 0'
  );

  // Case 3: Tampered public signal (forging isEligible from 0 -> 1) MUST fail verify
  const forgedSignals = [...underageResult.publicSignals];
  forgedSignals[0] = '1';
  assert.equal(
    await snarkjs.groth16.verify(vkey, forgedSignals, underageResult.proof),
    false,
    'Tampered publicSignals must fail Groth16 verification'
  );

  console.log('[circuits:test] age_eligibility circuit passed (3/3 assertions)');
}

async function testNumericThresholdCircuit() {
  const wasmPath = path.join(frontendZkpDir, 'numeric_threshold.wasm');
  const zkeyPath = path.join(frontendZkpDir, 'numeric_threshold_final.zkey');
  const vkey = JSON.parse(
    fs.readFileSync(path.join(backendZkpDir, 'numeric_threshold_verification_key.json'), 'utf8')
  );

  // Case 1: Meets threshold (value=85 >= 70, <= 100)
  const validResult = await snarkjs.groth16.fullProve(
    {
      credentialValue: 85,
      credentialSalt: '555666777888999',
      requiredThreshold: 70,
      maxAllowedValue: 100
    },
    wasmPath,
    zkeyPath
  );

  assert.equal(validResult.publicSignals[0], '1', 'Expected meetsThreshold == 1');
  assert.equal(
    await snarkjs.groth16.verify(vkey, validResult.publicSignals, validResult.proof),
    true,
    'Valid numeric threshold proof must verify'
  );

  // Case 2: Below threshold (value=55 < 70)
  const belowResult = await snarkjs.groth16.fullProve(
    {
      credentialValue: 55,
      credentialSalt: '555666777888999',
      requiredThreshold: 70,
      maxAllowedValue: 100
    },
    wasmPath,
    zkeyPath
  );
  assert.equal(belowResult.publicSignals[0], '0', 'Expected meetsThreshold == 0');

  // Case 3: Tampered public signal must fail
  const tampered = [...belowResult.publicSignals];
  tampered[0] = '1';
  assert.equal(
    await snarkjs.groth16.verify(vkey, tampered, belowResult.proof),
    false,
    'Tampered numeric threshold signals must fail verification'
  );

  console.log('[circuits:test] numeric_threshold circuit passed (3/3 assertions)');
}

async function main() {
  await testAgeEligibilityCircuit();
  await testNumericThresholdCircuit();
  console.log('[circuits:test] All circuit tests passed.');
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('[circuits:test] Failed:', err);
    process.exit(1);
  });
