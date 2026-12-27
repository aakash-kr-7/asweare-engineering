import type pg from 'pg';

export interface ProviderEntry {
  id: string; displayName: string; baseUrl: string; model: string; apiKeyEnvVar: string;
  format: 'openai_compatible' | 'workers_ai'; inputTokens: number; outputTokens: number;
  timeoutMs: number; priority: number; enabled: boolean;
  /** Micro-USD per million tokens; 0 is a stated free tier (or, in local development only, a price nobody stated). */
  inputPrice?: number; outputPrice?: number;
  /** How hard the model thinks when V works on a message; {@link DEFAULT_EFFORT} when nobody says. */
  effort?: Effort;
}
export const EFFORTS = ['minimal', 'low', 'medium', 'high'] as const;
export type Effort = typeof EFFORTS[number];
export const DEFAULT_EFFORT: Effort = 'medium';
/** Database sanity ceilings. Each provider configures its own bounds below them. */
export const MAX_INPUT_TOKENS = 131072, MAX_OUTPUT_TOKENS = 16384;
/** About 24k context in, and room out for the thinking of a whole turn as well as its words. */
export const DEFAULT_INPUT_TOKENS = 24000, DEFAULT_OUTPUT_TOKENS = 6000;
export function validProviderId(value: unknown): value is string {
  return typeof value === 'string' && /^[a-z][a-z0-9_-]{0,63}$/.test(value) &&
    value !== 'global' && value !== 'scripted_fallback';
}
function invalid(): never { throw new Error('Invalid provider configuration'); }
/** USD per million tokens as a plain decimal ("0.10"), stored as integer micro-USD per million. */
function price(value: string | undefined): number {
  if (value === undefined || value === '') return 0;
  if (!/^\d{1,4}(\.\d{1,6})?$/.test(value)) invalid();
  const [whole, fraction = ''] = value.split('.');
  return Number(whole) * 1_000_000 + Number(fraction.padEnd(6, '0'));
}

/** A provider whose price nobody stated would be invisible to the spend fuse, so it never runs: both prices must be given,
 * and 0 says it is free. OpenAI has no free tier. Local synthetic development may leave another provider unpriced. */
function priced(host: string, input: string | undefined, output: string | undefined): boolean {
  if (host === 'api.openai.com') return price(input) > 0 && price(output) > 0;
  return !!input && !!output || process.env.ASWEARE_LOCAL_SYNTHETIC === 'true' && process.env.NODE_ENV !== 'production';
}

/** Configuration only: return key variable names, never credential values or a transport. */
export function loadProviderRegistry(): ProviderEntry[] {
  const entries: ProviderEntry[] = [], ids = new Set<string>();
  for (let slot = 1; slot <= 10; slot++) {
    const prefix = `ASWEARE_PROVIDER_${slot}_`;
    const read = (field: string) => process.env[`${prefix}${field}`];
    const id = read('ID');
    if (!id) {
      if (['BASE_URL', 'MODEL', 'KEY_ENV', 'FORMAT', 'TIMEOUT', 'PRIORITY', 'ENABLED', 'INPUT_TOKENS', 'OUTPUT_TOKENS',
        'INPUT_PRICE', 'OUTPUT_PRICE', 'EFFORT'].some(field => read(field))) invalid();
      continue;
    }
    if (!validProviderId(id) || ids.has(id)) invalid();
    ids.add(id);
    const baseUrl = read('BASE_URL') ?? '', model = read('MODEL') ?? '';
    let address: URL;
    try { address = new URL(baseUrl); } catch { invalid(); }
    if (address.protocol !== 'https:' || address.username || address.password || address.search || address.hash ||
      !model.trim() || model.length > 256 || /[\u0000-\u001f]/.test(model)) invalid();
    const format = read('FORMAT');
    if (format !== 'openai_compatible' && format !== 'workers_ai') invalid();
    const apiKeyEnvVar = read('KEY_ENV') ?? '';
    if (apiKeyEnvVar && !/^[A-Z_][A-Z0-9_]{0,127}$/.test(apiKeyEnvVar)) invalid();
    const timeoutMs = Number(read('TIMEOUT') ?? '30000'), priority = Number(read('PRIORITY') ?? slot);
    if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 120000 || !Number.isSafeInteger(priority)) invalid();
    const enabled = read('ENABLED') ?? 'false';
    if (!['true', 'false'].includes(enabled)) invalid();
    const inputTokens = Number(read('INPUT_TOKENS') ?? DEFAULT_INPUT_TOKENS), outputTokens = Number(read('OUTPUT_TOKENS') ?? DEFAULT_OUTPUT_TOKENS);
    if (!Number.isSafeInteger(inputTokens) || inputTokens < 256 || inputTokens > MAX_INPUT_TOKENS ||
      !Number.isSafeInteger(outputTokens) || outputTokens < 64 || outputTokens > MAX_OUTPUT_TOKENS) invalid();
    const effort = (read('EFFORT') || undefined) as Effort | undefined;
    if (effort !== undefined && !EFFORTS.includes(effort)) invalid();
    const inputPrice = price(read('INPUT_PRICE')), outputPrice = price(read('OUTPUT_PRICE'));
    const usable = enabled === 'true' && !!apiKeyEnvVar && !!process.env[apiKeyEnvVar]?.trim();
    const allowed = priced(address.hostname, read('INPUT_PRICE'), read('OUTPUT_PRICE'));
    if (usable && !allowed) console.warn(JSON.stringify({ event: 'provider_not_priced', provider: id }));
    entries.push({ id, displayName: id, baseUrl, model, apiKeyEnvVar, format,
      inputTokens, outputTokens, timeoutMs, priority, inputPrice, outputPrice, ...(effort ? { effort } : {}),
      enabled: usable && allowed });
  }
  return entries.sort((a, b) => a.priority - b.priority);
}

export function resolveProviderModel(registry: readonly ProviderEntry[], tier: string): ProviderEntry {
  const entry = registry.find(provider => provider.id === tier);
  if (!validProviderId(tier) || !entry?.enabled) throw new Error('Provider is unavailable');
  return entry;
}

/** Restricted SQL creates only zero-cap rows; startup never sets or resets allowances. */
export async function registerProviderBudgets(pool: pg.Pool, registry: readonly ProviderEntry[]): Promise<void> {
  if (registry.length) await pool.query('SELECT control.register_assistant_providers($1::text[])', [registry.map(entry => entry.id)]);
}
