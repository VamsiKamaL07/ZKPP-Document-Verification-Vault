import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as snarkjs from 'snarkjs';

const require = createRequire(import.meta.url);
const { CircomRunner, bindings } = require('circom2');

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const circuitsRoot = path.resolve(__dirname, '..');
const repoRoot = path.resolve(circuitsRoot, '..');

const buildDir = path.join(circuitsRoot, 'build');
const frontendZkpDir = path.join(repoRoot, 'frontend', 'public', 'zkp');
const backendZkpDir = path.join(repoRoot, 'backend', 'zkp');

const CIRCUITS = ['age_eligibility', 'numeric_threshold'];

function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

async function runCircom(circuitName) {
  // Clean previous circuit outputs so circom2 WASI does not hang overwriting *_js on Windows
  fs.rmSync(path.join(buildDir, `${circuitName}_js`), { recursive: true, force: true });
  fs.rmSync(path.join(buildDir, `${circuitName}.r1cs`), { force: true });
  fs.rmSync(path.join(buildDir, `${circuitName}.sym`), { force: true });

  const prevCwd = process.cwd();
  process.chdir(circuitsRoot);
  try {
    console.log(`[circuits] Compiling ${circuitName}.circom ...`);
    const circom = new CircomRunner({
      args: [
        `src/${circuitName}.circom`,
        '-l',
        'node_modules',
        '--r1cs',
        '--wasm',
        '--sym',
        '-o',
        'build'
      ],
      env: process.env,
      preopens: { '.': '.' },
      bindings: {
        ...bindings,
        exit(code) {
          if (code !== 0) {
            throw new Error(`circom2 exited with code ${code}`);
          }
        },
        kill(signal) {
          throw new Error(`circom2 killed with signal ${signal}`);
        },
        fs
      }
    });
    const wasmBytes = fs.readFileSync(require.resolve('circom2/circom.wasm'));
    await circom.execute(wasmBytes);
  } finally {
    process.chdir(prevCwd);
  }
}

async function preparePowersOfTau() {
  const ptauInitial = path.join(buildDir, 'pot12_0000.ptau');
  const ptauContrib = path.join(buildDir, 'pot12_0001.ptau');
  const ptauFinal = path.join(buildDir, 'pot12_final.ptau');

  if (fs.existsSync(ptauFinal)) {
    console.log('[circuits] Reusing existing pot12_final.ptau');
    return ptauFinal;
  }

  console.log('[circuits] Generating BN128 Powers of Tau (2^12 constraints)...');
  const curve = await snarkjs.curves.getCurveFromName('bn128');
  await snarkjs.powersOfTau.newAccumulator(curve, 12, ptauInitial);
  await snarkjs.powersOfTau.contribute(
    ptauInitial,
    ptauContrib,
    'ZKPP Vault Phase 3 Setup',
    randomBytes(32).toString('hex')
  );
  await snarkjs.powersOfTau.preparePhase2(ptauContrib, ptauFinal);

  return ptauFinal;
}

async function setupGroth16ForCircuit(circuitName, ptauFinalPath) {
  const r1csPath = path.join(buildDir, `${circuitName}.r1cs`);
  const zkeyInitialPath = path.join(buildDir, `${circuitName}_0000.zkey`);
  const zkeyFinalPath = path.join(buildDir, `${circuitName}_final.zkey`);
  const vkeyPath = path.join(buildDir, `${circuitName}_verification_key.json`);

  console.log(`[circuits] Running Groth16 zKey setup for ${circuitName}...`);
  await snarkjs.zKey.newZKey(r1csPath, ptauFinalPath, zkeyInitialPath);
  await snarkjs.zKey.contribute(
    zkeyInitialPath,
    zkeyFinalPath,
    `${circuitName} Phase 3 Contribution`,
    randomBytes(32).toString('hex')
  );

  const vkey = await snarkjs.zKey.exportVerificationKey(zkeyFinalPath);
  fs.writeFileSync(vkeyPath, `${JSON.stringify(vkey, null, 2)}\n`, 'utf8');

  // Publish runtime artifacts to frontend/public/zkp and backend/zkp
  const wasmSource = path.join(buildDir, `${circuitName}_js`, `${circuitName}.wasm`);
  fs.copyFileSync(wasmSource, path.join(frontendZkpDir, `${circuitName}.wasm`));
  fs.copyFileSync(zkeyFinalPath, path.join(frontendZkpDir, `${circuitName}_final.zkey`));
  fs.copyFileSync(vkeyPath, path.join(backendZkpDir, `${circuitName}_verification_key.json`));

  const wasmSizeKb = (fs.statSync(wasmSource).size / 1024).toFixed(1);
  const zkeySizeKb = (fs.statSync(zkeyFinalPath).size / 1024).toFixed(1);
  console.log(
    `[circuits] Published ${circuitName}: wasm=${wasmSizeKb}KB, zkey=${zkeySizeKb}KB`
  );
}

async function main() {
  ensureDir(buildDir);
  ensureDir(frontendZkpDir);
  ensureDir(backendZkpDir);

  for (const circuitName of CIRCUITS) {
    await runCircom(circuitName);
  }

  const ptauFinalPath = await preparePowersOfTau();
  for (const circuitName of CIRCUITS) {
    await setupGroth16ForCircuit(circuitName, ptauFinalPath);
  }

  console.log('[circuits] All circuits compiled and artifacts published.');
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('[circuits] Build failed:', err);
    process.exit(1);
  });
