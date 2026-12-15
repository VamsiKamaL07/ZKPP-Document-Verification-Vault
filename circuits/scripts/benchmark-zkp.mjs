import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';
import * as snarkjs from 'snarkjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const FRONTEND_ZKP_DIR = path.resolve(__dirname, '../../frontend/public/zkp');

async function measureProve(label, fn) {
  const start = performance.now();
  const result = await fn();
  const ms = Math.round(performance.now() - start);
  console.log(`${label}: ${ms} ms (signals=${result.publicSignals.length})`);
  return ms;
}

async function runBenchmark() {
  console.log(`=== ZKP Groth16 WASM Benchmark (CPU logical cores: ${os.cpus().length}) ===`);

  const ageWasmPath = path.join(FRONTEND_ZKP_DIR, 'age_eligibility.wasm');
  const ageZkeyPath = path.join(FRONTEND_ZKP_DIR, 'age_eligibility_final.zkey');
  const ageInput = {
    birthYear: 1998,
    birthMonth: 4,
    birthDay: 12,
    credentialSalt: '111222333444555666',
    currentYear: 2026,
    currentMonth: 12,
    currentDay: 15,
    minAge: 18
  };

  const numWasmPath = path.join(FRONTEND_ZKP_DIR, 'numeric_threshold.wasm');
  const numZkeyPath = path.join(FRONTEND_ZKP_DIR, 'numeric_threshold_final.zkey');
  const numInput = {
    credentialValue: 85,
    credentialSalt: '987654321012345678',
    requiredThreshold: 70,
    maxAllowedValue: 100
  };

  // Preload buffers as in persistent worker optimization
  const ageWasmBuf = new Uint8Array(fs.readFileSync(ageWasmPath));
  const ageZkeyBuf = new Uint8Array(fs.readFileSync(ageZkeyPath));
  const numWasmBuf = new Uint8Array(fs.readFileSync(numWasmPath));
  const numZkeyBuf = new Uint8Array(fs.readFileSync(numZkeyPath));

  // 1. Cold Single-Thread Baseline (file path + singleThread: true)
  const ageColdSingle = await measureProve('age_eligibility [cold file, singleThread=true]', () =>
    snarkjs.groth16.fullProve(ageInput, ageWasmPath, ageZkeyPath, undefined, undefined, {
      singleThread: true
    })
  );

  // 2. Warm Cached Buffer + Single-Thread
  const ageWarmSingle = await measureProve('age_eligibility [cached mem, singleThread=true]', () =>
    snarkjs.groth16.fullProve(
      ageInput,
      { type: 'mem', data: ageWasmBuf.slice() },
      { type: 'mem', data: ageZkeyBuf.slice() },
      undefined,
      undefined,
      { singleThread: true }
    )
  );

  // 3. Warm Cached Buffer + Multi-Worker Pool (singleThread: false)
  const ageWarmMulti = await measureProve('age_eligibility [cached mem, singleThread=false]', () =>
    snarkjs.groth16.fullProve(
      ageInput,
      { type: 'mem', data: ageWasmBuf.slice() },
      { type: 'mem', data: ageZkeyBuf.slice() },
      undefined,
      undefined,
      { singleThread: false }
    )
  );

  // Repeat for numeric_threshold
  const numColdSingle = await measureProve('numeric_threshold [cold file, singleThread=true]', () =>
    snarkjs.groth16.fullProve(numInput, numWasmPath, numZkeyPath, undefined, undefined, {
      singleThread: true
    })
  );

  const numWarmSingle = await measureProve('numeric_threshold [cached mem, singleThread=true]', () =>
    snarkjs.groth16.fullProve(
      numInput,
      { type: 'mem', data: numWasmBuf.slice() },
      { type: 'mem', data: numZkeyBuf.slice() },
      undefined,
      undefined,
      { singleThread: true }
    )
  );

  const numWarmMulti = await measureProve('numeric_threshold [cached mem, singleThread=false]', () =>
    snarkjs.groth16.fullProve(
      numInput,
      { type: 'mem', data: numWasmBuf.slice() },
      { type: 'mem', data: numZkeyBuf.slice() },
      undefined,
      undefined,
      { singleThread: false }
    )
  );

  console.log('Summary:', {
    age_eligibility: { ageColdSingle, ageWarmSingle, ageWarmMulti },
    numeric_threshold: { numColdSingle, numWarmSingle, numWarmMulti }
  });
}

runBenchmark()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
