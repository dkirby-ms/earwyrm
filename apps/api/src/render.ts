import { createHash, randomUUID } from 'node:crypto';
import { basename, dirname, join, resolve } from 'node:path';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { Decimal } from 'decimal.js';
import { z } from 'zod';
import {
  SAMPLE_RATE, compose, instrument_palette, jingle_duration, mix, musical_form, musical_plan, normalize, pitch_vocal, valid_render_duration, write_midi, write_wav,
  type Note,
} from './dsp.js';
import { MelodyService } from './melody_service.js';
import { render_backing } from './backing.js';
import { select_screened, screen } from './similarity.js';
import { VOICE, align, decode_pcm, hook_word_index, place_spoken, type SpeechProvider } from './speech.js';
import { AdvertiserBrief } from './lyrics.js';
import type { CompositionRequest } from './melody.js';
import { REPOSITORY_ROOT } from './paths.js';
import type { CommittedComposition } from './jingle_tools.js';

export { REPOSITORY_ROOT };
export const FIXTURES = join(REPOSITORY_ROOT, 'docs', 'audio-poc');
const TERMS = 'https://www.microsoft.com/licensing/terms/productoffering/MicrosoftAzure/MCA';
const DISCLOSURE = 'https://learn.microsoft.com/azure/ai-services/speech-service/faq-tts';
const Evidence = z.object({
  tier: z.literal('S0'),
  region: z.string().trim().min(1),
  resource_reference: z.string().trim().min(1),
  rate_source: z.unknown().optional(),
  rate_checked_on: z.unknown().optional(),
  usd_per_million_characters: z.unknown().optional(),
  commercial_use_basis: z.string().trim().min(1).nullable().optional(),
}).passthrough();
/** Validated resource/rights evidence with optional normalized informational pricing. */
export type SpeechEvidence = z.infer<typeof Evidence> & {
  usd_per_million_characters: string | null;
  rate_source: string | null;
  rate_checked_on: string | null;
};

/** Writes strict JSON, refusing NaN and Infinity instead of silently turning them into null. */
export function save_json(path: string, value: unknown): void {
  const json = JSON.stringify(value, (_key, item: unknown) => {
    if (typeof item === 'number' && !Number.isFinite(item)) throw new Error('Non-finite JSON measurement');
    return item;
  }, 2);
  if (json === undefined) throw new Error('JSON evidence must contain a value');
  writeFileSync(path, `${json}\n`, 'utf8');
}

/** Loads generation fixtures only, never the evaluator's expected answers. */
export function load_inputs(): Array<[AdvertiserBrief, string]> {
  const briefs = z.array(AdvertiserBrief).length(3).parse(
    JSON.parse(readFileSync(join(FIXTURES, 'advertiser-briefs.json'), 'utf8')) as unknown);
  const scripts = z.record(z.string(), z.string().min(1).max(400).regex(/^[\x00-\x7f]+$/))
    .parse(JSON.parse(readFileSync(join(FIXTURES, 'generation-scripts.json'), 'utf8')) as unknown);
  const ids = briefs.map((brief) => brief.brief_id);
  if (new Set(ids).size !== 3 || Object.keys(scripts).length !== 3 ||
    Object.keys(scripts).some((id) => !ids.includes(id))) {
    throw new Error('Brief and script IDs must match uniquely');
  }
  return briefs.map((brief) => {
    const text = scripts[brief.brief_id];
    if (!text || !text.includes(brief.name)) throw new Error("Script must include its brief's brand");
    return [brief, text];
  });
}

/** Reads S0 resource evidence; missing pricing does not imply free usage. */
export function load_evidence(path: string): SpeechEvidence {
  return parse_speech_evidence(readFileSync(path, 'utf8'));
}

/** Validates resource evidence and makes missing or invalid informational pricing unavailable. */
export function parse_speech_evidence(json: string): SpeechEvidence {
  const evidence = Evidence.parse(JSON.parse(json) as unknown);
  const checked = z.iso.date().safeParse(evidence.rate_checked_on);
  const source = typeof evidence.rate_source === 'string' ? evidence.rate_source.trim() : '';
  const raw = evidence.usd_per_million_characters;
  const valid_rate = (typeof raw === 'string' && /^\d+(?:\.\d+)?$/.test(raw.trim())) ||
    (typeof raw === 'number' && Number.isFinite(raw));
  const rate = valid_rate ? new Decimal(raw as string | number) : null;
  const priced = checked.success && checked.data <= new Date().toISOString().slice(0, 10) && source &&
    rate?.isFinite() && rate.gt(0);
  return { ...evidence, rate_source: source || null, rate_checked_on: checked.success ? checked.data : null,
    usd_per_million_characters: priced ? rate!.toString() : null };
}

/** Estimates plain-ASCII character usage without a free-tier assumption. */
export function cost_for(text: string, evidence: { usd_per_million_characters: string }): Decimal;
export function cost_for(text: string, evidence: Pick<SpeechEvidence, 'usd_per_million_characters'>): Decimal | null;
export function cost_for(text: string, evidence: Pick<SpeechEvidence, 'usd_per_million_characters'>): Decimal | null {
  return evidence.usd_per_million_characters === null ? null
    : new Decimal(text.length).mul(evidence.usd_per_million_characters).div(1_000_000);
}

/** Numeric proof gates do not establish listening quality, rights or broadcast approval. */
export function gate(duration: number, elapsed: number, cost: number | null, expected_duration = 30, tempo_bpm?: number): 'Pass' | 'Pending' | 'Fail' {
  const expected_audio_duration = Math.round(expected_duration * SAMPLE_RATE) / SAMPLE_RATE;
  if (!valid_render_duration(expected_duration, tempo_bpm) || !(duration >= expected_audio_duration - 0.5 && duration <= expected_audio_duration) || !Number.isFinite(elapsed) || elapsed < 0 || elapsed >= 300 ||
    (cost !== null && (!Number.isFinite(cost) || cost < 0))) return 'Fail';
  return cost === null ? 'Pending' : 'Pass';
}

/** Retains source provenance and unresolved rights evidence for every audible component. */
export function component_ledger(evidence: SpeechEvidence | null, soundfont: string | null = null): Array<Record<string, unknown>> {
  const components: Array<Record<string, unknown>> = [
    { component: 'melody_and_chords', origin: 'Seeded TypeScript phrase composition in apps/api/src/dsp.ts',
      evidence: 'composition.json, score.json and score.mid', commercial_use_basis: null, status: 'Pending' },
    { component: 'instruments_and_carrier',
      origin: soundfont ? `FluidSynth backing with ${soundfont}; oscillator vocal carrier when used` : 'Harmonic oscillators, synthesized kick and seeded noise in apps/api/src/dsp.ts',
      evidence: 'composition.json and score.mid', commercial_use_basis: null, status: 'Pending' },
    { component: 'script', origin: 'Repository-authored synthetic brief script',
      evidence: 'brief.json and script.txt', commercial_use_basis: null, status: 'Pending' },
  ];
  if (evidence) {
    components.push({ component: 'stock_synthetic_voice', origin: `Azure Speech ${VOICE}, S0, ${evidence.region}`,
      evidence: [TERMS, DISCLOSURE, evidence.resource_reference], commercial_use_basis: null, status: 'Pending' });
    for (const component of components) {
      component.commercial_use_basis = evidence.commercial_use_basis ?? null;
      component.status = evidence.commercial_use_basis ? 'Recorded basis; human review required' : 'Pending';
    }
  }
  return components;
}

/** Completed output evidence; provider failures never return a completed manifest. */
export interface RenderOutput extends Record<string, unknown> {
  output_id: string;
  brief_id: string;
  variant: string;
  file: string;
  sha256: string;
  duration_seconds: number;
  render_seconds: number;
  status: string;
  numeric_gates: string;
  azure_usage: {
    attempt_id: string | null;
    submitted_characters: number;
    request_cost_usd: string | null;
    allocated_cost_usd: string | null;
    [key: string]: unknown;
  };
}

/** Persists one fresh brief render. Progress reports the start of synthesis and mixing, not their completion. */
export async function render_brief(
  directory: string, brief: AdvertiserBrief, text: string, _index: number,
  provider: SpeechProvider | null, evidence: SpeechEvidence | null,
  options: { composition_seed?: CompositionRequest['seed']; history_dir?: string | null; database_url?: string | null; composition?: CommittedComposition; on_stage?: (stage: 'voice' | 'mix') => void | Promise<void> } = {},
): Promise<RenderOutput[]> {
  const started = performance.now();
  mkdirSync(directory);
  const attempt_id = randomUUID();
  save_json(join(directory, 'brief.json'), brief);
  writeFileSync(join(directory, 'script.txt'), `${text}\n`, 'utf8');
  const committed = options.composition;
  const tempo_bpm = committed?.result.tempo_bpm;
  const archive = options.history_dir && !committed
    ? new MelodyService(resolve(options.history_dir), { database_url: options.database_url ?? undefined }) : null;
  const minimum_duration = 10 + (text.match(/[A-Za-z]+/g)?.length ?? 0) * 0.25;
  const candidate = (seed: NonNullable<CompositionRequest['seed']>): [{ notes: Note[]; duration_seconds: number }, Record<string, number[]>] => {
    const duration_seconds = jingle_duration(seed, minimum_duration), notes = compose(seed, duration_seconds);
    return [{ notes, duration_seconds }, { lead: notes.filter((note) => note.instrument === 'lead').map((note) => note.pitch) }];
  };
  const [seed, selected, melodies]: [
    NonNullable<CompositionRequest['seed']>, { notes: Note[]; duration_seconds: number }, Record<string, number[]>, ...unknown[],
  ] = committed
    ? [committed.result.seed, { notes: [...committed.score], duration_seconds: committed.result.duration_seconds }, {}]
    : select_screened(candidate, {
    seed: options.composition_seed ?? null,
    history: archive ? await archive.history_snapshot() : undefined,
  });
  let { notes, duration_seconds } = selected;
  let form = musical_form(duration_seconds, tempo_bpm);
  let { audio: bed, ...instrumentation } = committed
    ? { audio: decode_pcm(committed.backing), palette: instrument_palette(seed), renderer: 'mcp-committed', soundfont: null }
    : await render_backing(notes, seed, duration_seconds);
  if (bed.length !== Math.round(duration_seconds * SAMPLE_RATE)) throw new RangeError('Committed backing duration does not match the arrangement');
  let outputs: Record<string, Float64Array> = { instrumental: normalize(bed, tempo_bpm) };
  let attempt: Record<string, unknown> | null = null;
  let alignment: unknown[] = [];
  let request_cost: Decimal | null = null;
  if (provider) {
    if (!evidence) throw new Error('Azure rendering requires resource evidence');
    request_cost = cost_for(text, evidence);
    attempt = {
      attempt_id, status: 'submitted', submitted_at: new Date().toISOString(),
      provider: 'Azure Speech', voice: VOICE, submitted_characters: text.length, unit: 'character',
      calculated_request_cost_usd: null, cost_status: 'Unknown until request completes', evidence,
    };
    save_json(join(directory, 'attempt.json'), attempt);
    await options.on_stage?.('voice');
    const utterance = await provider.synthesize(text).catch((error: unknown) => {
      attempt!.status = 'failed_or_unknown';
      save_json(join(directory, 'attempt.json'), attempt);
      throw error;
    });
    Object.assign(attempt, {
      status: 'synthesis_completed', result_id: utterance.result_id,
      calculated_request_cost_usd: request_cost?.toString() ?? null,
      cost_status: request_cost ? 'Calculated estimate; reconcile with Azure billing' : 'Estimate unavailable; provider charges apply',
    });
    save_json(join(directory, 'attempt.json'), attempt);
    await options.on_stage?.('mix');
    const fitted_duration = committed ? duration_seconds : jingle_duration(seed, Math.max(minimum_duration,
      utterance.audio.length / SAMPLE_RATE + 2, hook_word_index(utterance, text) * 0.25 + 10.75));
    if (!committed && fitted_duration !== duration_seconds) {
      duration_seconds = fitted_duration;
      form = musical_form(duration_seconds);
      notes = compose(seed, duration_seconds);
      melodies.lead = notes.filter(note => note.instrument === 'lead').map(note => note.pitch);
      ({ audio: bed, ...instrumentation } = await render_backing(notes, seed, duration_seconds));
    }
    const [modulator, , melody, map] = align(utterance, text, musical_plan(seed).root, {
      melody_seed: seed, form, tempo_bpm, ...(committed ? { timing: committed.result.syllable_timing } : {}),
    });
    if (!committed) notes.push(...melody);
    melodies.vocal = melody.map((note) => note.pitch);
    alignment = map;
    outputs = {
      vocoded: mix(bed, pitch_vocal(modulator, melody), tempo_bpm),
      spoken: mix(bed, committed ? modulator : place_spoken(utterance, duration_seconds), tempo_bpm),
    };
    write_wav(join(directory, 'source-speech.wav'), utterance.audio);
    write_wav(join(directory, 'aligned-speech.wav'), modulator);
  }
  const report = committed?.result.similarity ?? (archive ? await archive.record_local_output(attempt_id, melodies) : screen(melodies));
  save_json(join(directory, 'composition.json'), {
    seed, generator_version: tempo_bpm === undefined ? 'earwyrm-phrase-v2' : `earwyrm-score-v${committed?.result.score_schema_version ?? 1}`,
    ...(committed?.result.score_schema_version === undefined ? {} : { score_schema_version: committed.result.score_schema_version }),
    ...(tempo_bpm === undefined ? {} : { tempo_bpm }), form, similarity: report, instrumentation,
    timing_granularity: provider ? (committed ? 'committed-syllable' : 'word') : null,
  });
  save_json(join(directory, 'score.json'), notes);
  if (committed) writeFileSync(join(directory, 'score.mid'), committed.midi);
  else write_midi(join(directory, 'score.mid'), notes, duration_seconds, instrumentation.palette);
  save_json(join(directory, 'alignment.json'), alignment);
  const rows: RenderOutput[] = [];
  for (const [variant, audio] of Object.entries(outputs)) {
    const path = join(directory, `${variant}.wav`);
    write_wav(path, audio);
    let peak = 0;
    let square = 0;
    for (const sample of audio) {
      peak = Math.max(peak, Math.abs(sample));
      square += sample * sample;
    }
    rows.push({
      output_id: `${basename(dirname(directory))}-${brief.brief_id}-${variant}`,
      brief_id: brief.brief_id, variant, file: basename(path),
      sha256: createHash('sha256').update(readFileSync(path)).digest('hex'),
      duration_seconds: audio.length / SAMPLE_RATE,
      peak_dbfs: 20 * Math.log10(peak), rms_dbfs: 20 * Math.log10(Math.sqrt(square / audio.length)),
      azure_usage: {
        attempt_id: attempt ? attempt_id : null, submitted_characters: attempt ? text.length : 0,
        allocation_fraction: attempt ? '0.5' : null,
        allocated_characters: attempt ? new Decimal(text.length).div(2).toString() : '0',
        request_cost_usd: attempt ? request_cost?.toString() ?? null : '0',
        allocated_cost_usd: attempt ? request_cost?.div(2).toString() ?? null : '0',
        basis: attempt ? 'One shared request, 50/50 pair allocation' : 'No Azure request; instrumental-only',
        rate_evidence: evidence, billing_reconciled: false,
      },
      components: committed ? [...committed.result.components, ...component_ledger(evidence).filter(value => value.component === 'stock_synthetic_voice')] : component_ledger(evidence, instrumentation.soundfont),
      composition_seed: seed, melody_similarity: report,
      ...(committed ? { composition_source: {
        job_id: committed.result.job_id, backing_sha256: committed.result.artifacts['backing.wav']!.sha256,
        timing: committed.result.syllable_timing, renderer: 'mcp-committed',
      } } : {}),
      ai_generated: true,
      disclosure: 'Code-generated music and, in live mode, a stock synthetic Azure voice; review demo, not broadcast master.',
      evaluation: { brand_transcription: null, cta_transcription: null, self_rating: null,
        status: 'Pending', type: 'unblinded self-evaluation' },
      status: 'Pending', render_seconds: 0, numeric_gates: 'Pending',
    });
  }
  const elapsed = (performance.now() - started) / 1000;
  for (const row of rows) {
    row.render_seconds = elapsed;
    row.render_time_basis = 'Shared brief render, including synthesis and both mixes';
    row.numeric_gates = gate(row.duration_seconds, elapsed, attempt ? request_cost?.toNumber() ?? null : 0, duration_seconds, tempo_bpm);
    if (row.numeric_gates === 'Fail') row.status = 'Fail';
  }
  save_json(join(directory, 'manifest.json'), {
    schema_version: 1, attempt_id, outputs: rows, fixed_gateway_hosting_cost_usd: '0',
    fixed_cost_basis: 'Local run; no gateway or hosting provisioned',
    excluded_costs: ['Local electricity/hardware', 'Developer and human-review time'],
    loudness: 'Peak-only demo normalization, not LUFS or broadcast compliance',
  });
  return rows;
}
