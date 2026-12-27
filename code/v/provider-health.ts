import type pg from 'pg';
import {validProviderId} from './provider-registry.js';

export interface ProviderHealthState {
  providerId: string;
  consecutiveFailures: number;
  cooldownUntil: Date | null;
  lastAttempt: Date | null;
  lastSuccess: Date | null;
}
interface HealthRow {
  provider_id: string;
  consecutive_failures: number;
  cooldown_until: Date | null;
  last_attempt: Date | null;
  last_success: Date | null;
}

/** How long a 429 keeps a provider out of use: short, then one probe. */
export const RATE_LIMIT_COOLDOWN_MS = 8_000, RATE_LIMIT_COOLDOWN_MIN_MS = 2_000, RATE_LIMIT_COOLDOWN_MAX_MS = 20_000;
/** While one request probes, the rest keep waiting this long before another may. */
export const PROBE_HOLD_SECONDS = 10;

/** The map mirrors successful database reads/writes; it never authorizes dispatch. */
export class ProviderHealthTracker {
  private readonly states = new Map<string, ProviderHealthState>();
  private readonly failureThreshold: number;
  private readonly clock: () => Date;

  constructor(private readonly pool: pg.Pool, options: {failureThreshold?: number; clock?: () => Date} = {}) {
    this.failureThreshold = options.failureThreshold ?? 3;
    this.clock = options.clock ?? (() => new Date());
    if (!Number.isInteger(this.failureThreshold) || this.failureThreshold < 1 || this.failureThreshold > 100)
      throw new Error('Invalid provider health configuration');
  }

  async get(id: string): Promise<ProviderHealthState> {
    this.validateId(id);
    const result = await this.pool.query<HealthRow>('SELECT * FROM control.read_provider_health($1::text[])', [[id]]);
    return this.remember(result.rows[0]);
  }

  async attempt(id: string): Promise<ProviderHealthState> {
    return this.record(id, 'attempt', null);
  }

  async success(id: string): Promise<ProviderHealthState> {
    return this.record(id, 'success', null);
  }

  async failure(id: string, retryAfter?: Date | null): Promise<ProviderHealthState> {
    // Null explicitly identifies a 429 whose Retry-After header was unavailable.
    if (retryAfter != null && (!(retryAfter instanceof Date) || !Number.isFinite(retryAfter.getTime())))
      throw new Error('Invalid provider retry time');
    // A 429 cools the provider briefly, whatever it asks for: after that one request at a time finds out whether it is back.
    const now = this.now().getTime(), wait = retryAfter === null ? RATE_LIMIT_COOLDOWN_MS : retryAfter === undefined ? null :
      Math.min(RATE_LIMIT_COOLDOWN_MAX_MS, Math.max(RATE_LIMIT_COOLDOWN_MIN_MS, retryAfter.getTime() - now));
    return this.record(id, 'failure', wait === null ? null : new Date(now + wait));
  }

  async available(id: string): Promise<boolean> {
    const state = await this.get(id);
    return state.cooldownUntil === null || state.cooldownUntil.getTime() <= this.now().getTime();
  }

  /** Why a provider is not to be asked now: it told us to wait (its quota), or it has been failing. */
  async waiting(id: string): Promise<'limit' | 'outage' | null> {
    const state = await this.get(id);
    if (state.cooldownUntil === null) return null;
    // The cooldown is over: the first to ask is the probe, and everyone else waits for what it finds.
    if (state.cooldownUntil.getTime() <= this.now().getTime() && (state.consecutiveFailures === 0 || await this.claimProbe(id))) return null;
    return state.consecutiveFailures < this.failureThreshold ? 'limit' : 'outage';
  }

  /** Healthy with nothing to prove: no failure since its last success. Optional work never probes a provider. */
  async steady(id: string): Promise<boolean> {
    const state = await this.get(id);
    return state.consecutiveFailures === 0 && (state.cooldownUntil === null || state.cooldownUntil.getTime() <= this.now().getTime());
  }

  private async claimProbe(id: string): Promise<boolean> {
    this.validateId(id);
    return (await this.pool.query<{claimed: boolean}>('SELECT control.claim_provider_probe($1,$2) AS claimed',
      [id, PROBE_HOLD_SECONDS])).rows[0]?.claimed === true;
  }

  private now(): Date {
    const value = this.clock();
    if (!(value instanceof Date) || !Number.isFinite(value.getTime())) throw new Error('Invalid provider health clock');
    return value;
  }

  private validateId(id: string): void {
    if (!validProviderId(id)) throw new Error('Invalid provider ID');
  }

  private async record(id: string, mode: 'attempt' | 'success' | 'failure', retryAfter: Date | null): Promise<ProviderHealthState> {
    this.validateId(id);
    const result = await this.pool.query<HealthRow>(
      'SELECT * FROM control.record_provider_health($1,$2,$3,$4)', [id, mode, this.failureThreshold, retryAfter]);
    return this.remember(result.rows[0]);
  }

  private remember(row: HealthRow | undefined): ProviderHealthState {
    if (!row) throw new Error('Provider health is unavailable');
    const state: ProviderHealthState = {providerId: row.provider_id, consecutiveFailures: row.consecutive_failures,
      cooldownUntil: row.cooldown_until, lastAttempt: row.last_attempt, lastSuccess: row.last_success};
    this.states.set(state.providerId, state);
    return state;
  }
}
