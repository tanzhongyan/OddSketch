/** Secrets from `wrangler secret put` or `workers/.dev.vars`; `wrangler types` sees only vars. */
interface WorkerSecrets {
  WORKER_SECRET: string;
  POWERUP_PROOF_SECRET: string;
  /** Local Supabase only. Production verifies tokens through JWKS. */
  SUPABASE_JWT_SECRET?: string;
}

interface Env extends WorkerSecrets {}

declare namespace Cloudflare {
  interface Env extends WorkerSecrets {}
}
