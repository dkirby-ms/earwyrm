import { Decimal } from 'decimal.js';
import { CloudFailure } from './lyric_cloud.js';

const Money = Decimal.clone({ precision: 28 });
/** Score output has twice the standard token limit for informational estimation. */
export const SCORE_MODEL_RESERVATION_MULTIPLIER = 2;
const ceilings = {
  discuss: { model: 2, safety: 2 },
  write: { model: 9, safety: 2 },
  options: { model: 27, safety: 6 },
  compose: { model: 1, safety: 0 },
} as const;

/** Identifies one web action and its worst-case provider workload. */
export type PaidLyricAction = keyof typeof ceilings;
/** Paid lyric actions with a separate legacy reservation table. */
export type PaidLyricGenerationAction = Exclude<PaidLyricAction, 'compose'>;

function price(env: Record<string, string | undefined>, name: string): Decimal | null {
  const raw = env[name]?.trim();
  if (!raw || !/^\d{1,8}(?:\.\d{1,12})?$/.test(raw)) return null;
  const value = new Money(raw);
  if (value.lte(0)) return null;
  return value;
}

/** Reads optional per-call estimates; legacy spending caps are ignored. */
export function lyric_budget(env: Record<string, string | undefined>) {
  return {
    model: price(env, 'LYRIC_MODEL_CALL_MAX_USD'),
    safety: price(env, 'LYRIC_SAFETY_CALL_MAX_USD'),
  };
}

/** Returns an optional workload estimate and an independent per-action call guard. */
export function lyric_allowance(action: PaidLyricAction | 'jingle_write', budget: ReturnType<typeof lyric_budget>) {
  const remaining = action === 'jingle_write'
    ? { model: ceilings.write.model + 1, safety: ceilings.write.safety }
    : { ...ceilings[action] };
  return {
    cost: budget.model !== null && (remaining.safety === 0 || budget.safety !== null)
      ? budget.model.times(remaining.model).times(action === 'compose' ? SCORE_MODEL_RESERVATION_MULTIPLIER : 1)
        .plus(remaining.safety === 0 ? 0 : budget.safety!.times(remaining.safety))
      : null,
    consume(kind: keyof typeof remaining): void {
      if (remaining[kind] <= 0) throw new CloudFailure('lyric_call_limit');
      remaining[kind]--;
    },
  };
}
