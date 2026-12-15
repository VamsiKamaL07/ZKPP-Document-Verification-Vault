import path from 'node:path';
import fs from 'node:fs';
import dotenv from 'dotenv';
import { z } from 'zod';

const backendEnvPath = path.resolve(process.cwd(), '.env');
const rootEnvPath = path.resolve(process.cwd(), '../.env');

if (fs.existsSync(backendEnvPath)) {
  dotenv.config({ path: backendEnvPath });
} else if (fs.existsSync(rootEnvPath)) {
  dotenv.config({ path: rootEnvPath });
}

const booleanFromEnv = z
  .enum(['true', 'false'])
  .optional()
  .transform((val) => val === 'true');

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  CORS_ORIGIN: z.string().default('http://localhost:5173'),
  MONGODB_URI: z.string().min(1).default('mongodb://localhost:27017/zkpp_vault'),
  REQUIRE_DB_ON_STARTUP: booleanFromEnv,

  // Auth config
  JWT_ISSUER: z.string().default('zkpp-document-verification-vault'),
  JWT_AUDIENCE: z.string().default('zkpp-vault-clients'),
  JWT_SECRET: z.string().optional(),
  JWT_EXPIRES_IN_SECONDS: z.coerce.number().int().min(60).max(86400).default(3600),

  // CSFLE & KMS config
  KMS_PROVIDER: z.enum(['unconfigured', 'aws', 'hashicorp-vault']).default('unconfigured'),
  CSFLE_KEY_VAULT_NAMESPACE: z.string().default('encryption.__keyVault'),
  CSFLE_KEY_ALT_NAME: z.string().default('zkpp-vault-doc-dek'),
  MONGODB_CRYPT_SHARED_LIB_PATH: z.string().optional(),

  // AWS KMS configuration
  AWS_REGION: z.string().optional(),
  AWS_ACCESS_KEY_ID: z.string().optional(),
  AWS_SECRET_ACCESS_KEY: z.string().optional(),
  AWS_KMS_KEY_ARN: z.string().optional(),

  // HashiCorp Vault configuration (Transit & optional KMIP endpoint)
  VAULT_ADDR: z.string().optional(),
  VAULT_TOKEN: z.string().optional(),
  VAULT_TRANSIT_KEY_NAME: z.string().optional(),
  VAULT_NAMESPACE: z.string().optional(),
  VAULT_KMIP_ENDPOINT: z.string().optional(),

  // ZKP circuits & verification keys path
  ZKP_ARTIFACTS_DIR: z.string().default('../circuits/build'),
  ZKP_VERIFICATION_KEYS_DIR: z
    .string()
    .default(path.resolve(__dirname, '../../zkp'))
});

export type EnvConfig = z.infer<typeof envSchema> & {
  CORS_ORIGINS: string[];
};

export function loadEnvConfig(rawEnv: NodeJS.ProcessEnv = process.env): EnvConfig {
  const parsed = envSchema.safeParse(rawEnv);

  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${details}`);
  }

  const corsOrigins = parsed.data.CORS_ORIGIN.split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  return {
    ...parsed.data,
    CORS_ORIGINS: corsOrigins
  };
}

export const env = loadEnvConfig();
