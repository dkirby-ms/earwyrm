import express, { type ErrorRequestHandler, type Express, type RequestHandler, type Response } from 'express';
import { createHash, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { mkdtemp, readFile, realpath, rm, stat } from 'node:fs/promises';
import { homedir } from 'node:os';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { Decimal } from 'decimal.js';
import { z } from 'zod';
import { DefaultAzureCredential, ManagedIdentityCredential } from '@azure/identity';
import { lyric_allowance, lyric_budget, type PaidLyricGenerationAction } from './lyric_budget.js';
import { AzureLyricBackend, CloudFailure, LyricCloudSettings, type LyricBackend } from './lyric_cloud.js';
import { IMITATION, LyricWriter } from './lyric_service.js';
import { JINGLE_VOICE_MAX_CHARACTERS, JingleDescription, JingleDirection, type JingleEstimate } from './jingle_prompt.js';
import { DiagnosticPersistenceFailure, jingle_diagnostic, safe_jingle_reason, set_jingle_diagnostic_stage, set_jingle_provider_recorder, trace_jingle, type JingleStage } from './jingle_diagnostics.js';
import { current_jingle_stage_elapsed_ms, finish_jingle_stage, transition_jingle_stage, type JingleProgressTiming } from './jingle_progress_timing.js';
import { AzureScoreComposer, score_prompt, ScoreProviderProvenance, type ScoreComposer } from './score_cloud.js';
import { ArrangementScore, fit_score_to_lyrics, score_lyric_timing, type ArrangementScore as Arrangement } from './score_dsl.js';
import { brand_pronunciations, has_cta_rhyme, LyricRequest, LyricResult, LyricRuleError, normalize_spoken_text, validate_draft } from './lyrics.js';
import { bind_timing, digest, GuidedPreview, guided_pronunciations, known_meter, phrase_counts } from './guided_arrangement.js';
import { PreviewCompositionRequest, preview_duration } from './melody.js';
import { MelodyService, CompositionUnavailable, JobConflict, type CompositionResult } from './melody_service.js';
import { PreviewQuotaExceeded } from './preview_quota.js';
import { SimilarityError } from './similarity.js';
import { ChatMessage, ChatSelection, composition_request, type JingleAdvisor } from './jingle_chat.js';
import { JingleToolError, JingleTools } from './jingle_tools.js';
import { BriefDetails, CustomBrief, create_custom_brief, custom_script, input_fingerprint, validate_custom_brief } from './workspace_briefs.js';
import {
  FIXTURES, REPOSITORY_ROOT, cost_for, load_evidence, load_inputs, parse_speech_evidence, render_brief,
  type SpeechEvidence,
} from './render.js';
import { database_url_from_environment, is_storage_error, StoreNotInitialized, validate_postgres_store } from './persistence.js';
import { AzureSpeech, speech_settings, type SpeechProvider } from './speech.js';
import {
  AuthConfigurationError, AuthSettings, TokenValidator, require_scope,
  type AccessTokenValidator, type Claims, type Environment, type JsonFetcher,
} from './web_auth.js';
import {
  STATIC_ROOT, StorageAccessDenied, StorageConflict, StorageNotFound, WebStorage, canonical_json,
  type AccessRequestRecord, type AccessRequestSubmission, type LyricReservationRecord, type OutputRecord, type RunRecord,
} from './web_storage.js';

export { REPOSITORY_ROOT };
export const EXPECTED_ANSWERS = join(FIXTURES, 'expected-brand-cta.json');
export const ACCEPTED_RATING = 'usable with minor edits';
export const ALLOWED_RATINGS = new Set([ACCEPTED_RATING, 'usable with major edits', 'not usable']);
export const EVIDENCE_FIELDS = [
  'tier', 'region', 'resource_reference', 'usd_per_million_characters',
  'rate_source', 'rate_checked_on', 'commercial_use_basis',
] as const;

/** Bounded distinct fixture/custom IDs; custom contents are validated before dispatch. */
export const BriefSelection = z.object({
  brief_ids: z.array(z.string()).min(1).max(3),
  custom_briefs: z.array(CustomBrief).max(3).optional(),
  lyric_selections: z.array(z.strictObject({ brief_id: z.string(), option_id: z.uuid() })).max(3).optional(),
  composition_selections: z.array(z.strictObject({ brief_id: z.string(), job_id: z.uuid() })).max(3).optional(),
});
export type BriefSelection = z.infer<typeof BriefSelection>;
/** Must match canonical server ordering and the exact decimal estimate, not browser arithmetic. */
export const RenderConfirmation = BriefSelection.extend({
  estimated_cost_usd: z.string().min(1).max(64),
  input_fingerprint: z.string().regex(/^[a-f0-9]{64}$/).optional(),
});
export type RenderConfirmation = z.infer<typeof RenderConfirmation>;
/** Offline renders reject paid confirmations; Azure remains disabled unless all server gates pass. */
export const RenderRequest = BriefSelection.extend({
  mode: z.enum(['instrumental', 'azure']), confirmation: RenderConfirmation.nullable().optional(),
});
export type RenderRequest = z.infer<typeof RenderRequest>;
/** First-submission-only participant evidence; expected answers are never returned. */
export const EvaluationSubmission = z.object({
  brand_transcription: z.string().max(1000), cta_transcription: z.string().max(2000),
  self_rating: z.string().min(1).max(64),
});
export type EvaluationSubmission = z.infer<typeof EvaluationSubmission>;
/** Operator billing evidence, never inferred from estimated characters. */
export const ReconciliationSubmission = z.object({
  actual_cost_usd: z.string().min(1).max(64), evidence_reference: z.string().min(1).max(500),
  ai_actual_cost_usd: z.string().min(1).max(64).optional(),
});
export type ReconciliationSubmission = z.infer<typeof ReconciliationSubmission>;
/** Exact issuer/subject identities and strict booleans; provider roles are not application entitlements. */
export const UserAccessSubmission = z.object({
  issuer: z.string().min(1).max(1024), subject: z.string().min(1).max(1024),
  enabled: z.boolean(), admin: z.boolean(), paid_speech: z.boolean(),
});
export type UserAccessSubmission = z.infer<typeof UserAccessSubmission>;
const AccessRequestBody = z.strictObject({});
const BudgetLimit = z.string().regex(/^\d{1,8}(?:\.\d{1,12})?$/, 'Use a nonnegative USD decimal with up to 12 decimal places');
const BudgetSubmission = z.discriminatedUnion('scope', [
  z.strictObject({ scope: z.literal('text'), limit_usd: BudgetLimit }),
  z.strictObject({ scope: z.literal('speech'), limit_usd: BudgetLimit }),
  z.strictObject({ scope: z.literal('user'), owner: z.string().min(1).max(1024).refine(value => value === value.trim()), limit_usd: BudgetLimit }),
]);
const AccessRequestDecisionBody = z.strictObject({ decision: z.enum(['approved', 'denied']) });
const ScoreReconciliationSubmission = z.strictObject({
  owner: z.string().trim().min(1).max(200),
  logical_job_id: z.string().regex(/^score-[a-f0-9]{64}$/),
  confirmed_not_accepted: z.literal(true),
  confirmed_submission_stopped: z.literal(true).optional(),
  evidence_reference: z.string().trim().min(1).max(500),
});
const LyricSettlementSubmission = z.strictObject({
  actual_cost_usd: z.string().trim().min(1).max(64),
  evidence_reference: z.string().trim().min(1).max(500),
  reason: z.string().trim().min(1).max(1000),
});
const LyricReopenSubmission = z.strictObject({ reason: z.string().trim().min(1).max(1000) });

/** Paid calls have not been explicitly enabled. */
export class PaidRenderingDisabled extends Error {}
/** Non-secret resource, budget or credential prerequisites are unusable. */
export class PaidConfigurationError extends Error {}
/** The current application identity lacks paid-speech entitlement. */
export class PaidSubjectDenied extends Error {}

class HttpError extends Error {
  constructor(readonly status: number, readonly detail: unknown) { super(typeof detail === 'string' ? detail : 'Request failed'); }
}

const lyric_failure_explanations: Record<string, string> = {
  artist_imitation: 'the description asks to imitate a named artist or song',
  unsupported_language: 'the description is not in a supported language',
  unsupported_output_language: 'the generated lyrics are not in English',
  unsupported_claims: 'the draft includes claims not supported by the description',
  moderation_rejected: 'content screening did not approve the lyrics',
  protected_material: 'the lyrics were flagged as matching protected material',
  risky_claims_require_human_review: 'the description or lyrics include claims that need human review',
  model_refusal: 'the AI service declined the request',
  malformed_lyric_output: 'the AI service returned a response in an unusable format',
  line_format: 'the draft does not fit the required two-line format',
  cta_placement: 'the call to action must stay on the closing line',
  hook_placement: 'the opening line does not fit the required format',
  use_pronounceable_words: 'the draft contains words the pronunciation checker cannot validate',
  unknown_pronunciation: 'the draft contains a word missing from the pronunciation dictionary',
  syllable_labels: 'the checker could not map syllables to words',
  unstressed_rhyme: 'the required rhyme does not fall on stressed syllables',
  arrangement_meter: 'the draft does not match the required musical meter',
  meter: 'the draft does not fit the required syllable count',
  syllable_metadata: 'the draft contains inconsistent syllable information',
  rhyme_metadata: 'the draft contains inconsistent rhyme information',
  rhyme: 'the draft does not match the required rhyme pattern',
  brand_count: 'the business name does not appear the required number of times',
  cloud_authentication_failed: 'the AI service could not be authenticated; an administrator must check its configuration',
  cloud_transport_failed: 'the connection to the AI service failed',
  cloud_temporarily_unavailable: 'the AI service is temporarily unavailable',
  cloud_request_failed: 'the AI service could not complete the request',
  malformed_cloud_response: 'the AI service returned an unusable response',
  malformed_model_envelope: 'the AI service returned an unusable response',
  incomplete_model_output: 'the AI service returned an incomplete response',
  missing_model_output: 'the AI service returned no lyric draft',
  malformed_assessment: 'the lyric assessment service returned an unusable response',
  malformed_safety_response: 'the safety service returned an unusable response',
  incomplete_safety_response: 'the safety service returned an incomplete response',
  invalid_cloud_endpoint: 'the AI service endpoint is not configured correctly',
  invalid_model_deployment: 'the AI model is not configured correctly',
  missing_lyric_cloud_configuration: 'the AI service is not configured',
  fixed_pronunciation_required: 'a word in the exact business name or closing line is missing from the pronunciation dictionary',
  fixed_lyric_format: 'the business name or closing line cannot fit the required format',
  cta_meter: 'the closing line does not fit the permitted syllable count',
  cta_brand_count: 'the closing line repeats the business name too many times',
  invalid_pronunciation_hint: 'the pronunciation hint has an invalid format',
  invalid_lyric_budget: 'the AI spending limit is not configured correctly',
  lyric_call_limit: 'the request exceeded its configured AI call limit',
  lyric_request_too_large: 'the request is too large for the lyric service',
  missing_jingle_direction_adapter: 'the jingle description service is not configured',
  provider_outcome_unknown: 'the score provider may have accepted the request; verify it before retrying',
  score_render_unavailable: 'the score was saved but the backing track could not be rendered',
  unknown_reason: 'the service could not provide a more specific reason',
};

function explain_lyric_failure(reasons: readonly string[]): string {
  const explanations = [...new Set(reasons.map(reason =>
    lyric_failure_explanations[safe_jingle_reason(reason)] ?? lyric_failure_explanations.unknown_reason))];
  return explanations.length ? explanations.join('; ') : lyric_failure_explanations.unknown_reason;
}

const stage_labels: Record<JingleStage, string> = {
  brief: 'reading the description',
  lyrics: 'writing and checking the lyrics',
  safety: 'screening the lyrics',
  score: 'composing the music score',
  backing: 'rendering the backing track',
  voice: 'generating the voice',
  mix: 'mixing and saving the audio',
};

function expand_path(value: string): string {
  return resolve(REPOSITORY_ROOT, value === '~' ? homedir() : value.startsWith('~/') ? join(homedir(), value.slice(2)) : value);
}

function decimal(value: string, detail = 'Invalid metered cost'): Decimal {
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(value.trim())) throw new HttpError(422, detail);
  const parsed = new Decimal(value.trim());
  if (!parsed.isFinite() || parsed.lt(0)) throw new HttpError(422, detail);
  return parsed;
}

function positive_decimal(source: Environment, name: string): Decimal {
  try {
    const value = decimal(source[name] ?? '');
    if (value.lte(0)) throw new PaidConfigurationError('Speech budget settings are invalid');
    return value;
  } catch (error) {
    if (error instanceof HttpError) throw new PaidConfigurationError('Speech budget settings are invalid');
    throw error;
  }
}

function paid_settings(source: Environment, entitled: boolean): [SpeechEvidence, Decimal, Decimal] {
  const enabled = (source.SPEECH_ENABLED ?? 'false').trim().toLowerCase();
  if (enabled === '' || enabled === 'false') throw new PaidRenderingDisabled('Paid Speech rendering is disabled');
  if (enabled !== 'true') throw new PaidConfigurationError('Speech enablement setting is invalid');
  if (!entitled) throw new PaidSubjectDenied('Paid Speech access is not enabled');
  let settings;
  try { settings = speech_settings(source); }
  catch (error) {
    if (!(error instanceof TypeError)) throw error;
    throw new PaidConfigurationError('Speech credentials are missing or invalid');
  }
  let evidence: SpeechEvidence;
  try {
    evidence = 'resourceId' in settings && source.SPEECH_RATE_EVIDENCE !== undefined
      ? parse_speech_evidence(source.SPEECH_RATE_EVIDENCE)
      : load_evidence(expand_path(source.SPEECH_EVIDENCE_PATH ?? 'renders/speech-evidence.json'));
  } catch (error) {
    if (error instanceof Error && (error instanceof SyntaxError || error instanceof z.ZodError ||
        error.message.startsWith('[DecimalError]') || /Rate evidence|Supply a finite/.test(error.message) ||
        is_storage_error(error))) {
      throw new PaidConfigurationError('Speech rate and resource evidence is invalid');
    }
    throw error;
  }
  const resource = evidence.resource_reference.trim().toLowerCase();
  if (/^(your |replace |<)/.test(resource) || resource.includes('placeholder') || evidence.region !== settings.region ||
      ('resourceId' in settings && resource !== settings.resourceId.toLowerCase())) {
    throw new PaidConfigurationError('Speech resource evidence is not usable');
  }
  const sanitized = Object.fromEntries(EVIDENCE_FIELDS.map(field => [field, evidence[field] ?? null])) as SpeechEvidence;
  return [sanitized, positive_decimal(source, 'SPEECH_PER_RUN_CAP_USD'), positive_decimal(source, 'SPEECH_TOTAL_BUDGET_USD')];
}

function selected_inputs(requested_ids: string[], custom_briefs: CustomBrief[] = []) {
  if (new Set(requested_ids).size !== requested_ids.length) throw new HttpError(422, 'Brief IDs must be unique');
  const custom = custom_briefs.map(value => {
    try { return validate_custom_brief(value); }
    catch (error) { if (error instanceof TypeError) throw new HttpError(422, error.message); throw error; }
  });
  if (new Set(custom.map(value => value.brief.brief_id)).size !== custom.length ||
      custom.some(value => !requested_ids.includes(value.brief.brief_id))) {
    throw new HttpError(422, 'Custom briefs must be unique and selected');
  }
  const fixtures = requested_ids.some(id => !custom.some(value => value.brief.brief_id === id)) ? load_inputs() : [];
  const selected = [
    ...fixtures.map(([brief, text], index) => ({ index, brief, text, custom: null as CustomBrief | null })),
    ...custom.map((value, index) => ({ index: index + 3, brief: value.brief, text: custom_script(value), custom: value })),
  ]
    .filter(({ brief }) => requested_ids.includes(brief.brief_id));
  if (selected.length !== requested_ids.length) throw new HttpError(422, 'Unknown brief ID');
  return selected;
}

function brief_cta(selected: ReturnType<typeof selected_inputs>[number]): string {
  return selected.custom?.cta ?? selected.text.split(/(?<=[.!?])\s+/).at(-1)!;
}

function brief_digest(selected: ReturnType<typeof selected_inputs>[number]): string {
  return digest({ brief: selected.brief, cta: brief_cta(selected) });
}

function public_lyric_option(value: Awaited<ReturnType<WebStorage['save_lyric_option']>>) {
  return {
    option_id: value.option_id, brief_id: value.brief_id, ...value.result,
    ...(value.request.arrangement ? { arrangement_job_id: value.request.arrangement.job_id } : {}),
  };
}

function identity(response: Response): { issuer: string; subject: string } {
  const claims: Claims = response.locals.claims;
  if (typeof claims?.iss !== 'string' || !claims.iss.trim() || typeof claims.sub !== 'string' || !claims.sub.trim()) {
    throw new HttpError(401, 'Invalid access token');
  }

  return { issuer: claims.iss, subject: claims.sub };
}


function actual_request_cost(output: OutputRecord): Decimal | null {
  const attempt = output.attempt;
  if (!attempt) return output.manifest.azure_usage?.submitted_characters === 0 ? new Decimal(0) : null;
  if (attempt.status !== 'reconciled' || attempt.actual_cost_usd === null) return null;
  const total = new Decimal(attempt.estimated_cost_usd);
  if (total.lte(0)) return null;
  return new Decimal(attempt.actual_cost_usd).mul(attempt.per_brief_estimates[output.brief_id]!).div(total);
}

function output_status(output: OutputRecord): 'Pass' | 'Pending' | 'Fail' {
  const { manifest, evaluation } = output;
  if (manifest.status === 'Fail' || manifest.numeric_gates === 'Fail') return 'Fail';
  const cost = actual_request_cost(output);
  if (cost?.gte('0.50')) return 'Fail';
  if (!evaluation) return 'Pending';
  if (!evaluation.brand_match || !evaluation.cta_match || evaluation.self_rating !== ACCEPTED_RATING) return 'Fail';
  if (manifest.numeric_gates !== 'Pass') return 'Pending';
  const components = manifest.components;
  if (!Array.isArray(components) || !components.length || components.some((item: unknown) =>
    typeof item !== 'object' || item === null || !('status' in item) || item.status !== 'Pass')) return 'Pending';
  if (!cost) return 'Pending';
  return cost.div(2).gte('0.50') ? 'Fail' : 'Pass';
}

function public_output(output: OutputRecord) {
  const manifest = output.manifest;
  return {
    output_id: output.output_id, run_id: output.run_id, brief_id: output.brief_id, variant: output.variant,
    duration_seconds: manifest.duration_seconds, render_seconds: manifest.render_seconds,
    numeric_gates: manifest.numeric_gates, components: manifest.components, azure_usage: manifest.azure_usage,
    evaluation: output.evaluation, status: output_status(output),
    lyric_source: manifest.lyric_source ?? null,
    composition_source: manifest.composition_source ?? null,
    audio_url: `/api/outputs/${output.output_id}/audio`, evidence_url: `/api/outputs/${output.output_id}/evidence`,
  };
}

function public_run(run: RunRecord) { return { ...run, outputs: run.outputs.map(public_output) }; }
function aggregate_status(statuses: string[]): 'Pass' | 'Fail' | 'Pending' {
  return statuses.includes('Fail') ? 'Fail' : !statuses.length || statuses.some(status => status !== 'Pass') ? 'Pending' : 'Pass';
}

const ExpectedAnswer = z.object({
  brief_id: z.string(), expected_brand: z.string(), expected_cta: z.string(), accepted_cta_variants: z.array(z.string()),
});
function expected_answers() {
  try { return z.array(ExpectedAnswer).parse(JSON.parse(readFileSync(EXPECTED_ANSWERS, 'utf8')) as unknown); }
  catch (error) {
    if (is_storage_error(error) || error instanceof SyntaxError || error instanceof z.ZodError) throw new HttpError(503, 'Evaluation data is unavailable');
    throw error;
  }
}
function normalize_answer(value: string): string { return value.trim().toLowerCase().replaceAll('ß', 'ss').replaceAll('ς', 'σ'); }

/** Async storage surface accepted by the HTTP layer; injected stores retain the same owner checks. */
export type WebAppStorage = Pick<WebStorage,
  'root' | 'work_dir' | 'database_url' | 'get_user' | 'list_users_as_admin' | 'set_user_as_admin' |
  'budgets_as_admin' | 'set_budget_as_admin' | 'get_user_budget' | 'check_user_jingle_budget' |
  'get_access_request' | 'request_access' | 'list_access_requests_as_admin' | 'decide_access_request_as_admin' |
  'has_unreconciled_paid_attempt' | 'create_run' | 'reserve_paid_run' | 'mark_attempt_submitted' |
  'save_output' | 'set_run_status' | 'finish_attempt' | 'get_run' | 'list_runs' | 'list_outputs' |
  'get_output' | 'audio_path' | 'save_evaluation' | 'reconcile_attempt' |
  'save_lyric_option' | 'list_lyric_options' | 'get_lyric_option' | 'has_lyric_budget' | 'reserve_lyric_action' |
  'settle_lyric_reservation_as_admin' | 'correct_lyric_reservation_as_admin' | 'reopen_lyric_reservation_as_admin' |
  'claim_score_compose' | 'commit_score_compose' | 'finish_score_compose' | 'get_score_compose' | 'reconcile_score_compose' |
  'reserve_previews' | 'complete_previews' | 'pin_preview' | 'check_jingle_text_budget' | 'check_jingle_speech_budget' |
  'create_jingle_diagnostic' | 'update_jingle_diagnostic' | 'append_jingle_provider_event' | 'get_jingle_diagnostic_as_admin'>;
/** All providers, persistence and identity fetchers remain lazy until a route needs them. */
export interface CreateAppOptions {
  environ?: Environment;
  data_dir?: string;
  settings?: AuthSettings | null;
  validator?: AccessTokenValidator | null;
  storage?: WebAppStorage;
  metadata_fetcher?: JsonFetcher;
  jwks_fetcher?: JsonFetcher;
  speech_factory?: () => SpeechProvider | Promise<SpeechProvider>;
  speech_provider_factory?: () => SpeechProvider | Promise<SpeechProvider>;
  render?: typeof render_brief;
  /** Test adapters retain the same writer gates; production configuration stays server-side. */
  lyric_backend?: LyricBackend;
  /** Test-only extraction adapter; its result is subject to the same literal sourcing rules. */
  jingle_direction?: (description: string) => Promise<JingleDirection>;
  chat_advisor?: JingleAdvisor;
  /** Injected provider for tests; production uses the shared Foundry settings and credentials. */
  score_composer?: ScoreComposer;
}

/** Creates the same-origin API without listening, initializing databases, constructing Speech or making paid calls. */
export function create_app(options: CreateAppOptions = {}): Express {
  const source = options.environ ?? process.env;
  let settings: AuthSettings | null = null;
  let setup_status = 'setup-needed';
  try {
    settings = options.settings === undefined ? AuthSettings.from_environment(source) : options.settings;
    setup_status = settings ? 'configured' : 'setup-needed';
  } catch (error) {
    if (!(error instanceof AuthConfigurationError)) throw error;
    setup_status = 'unavailable';
  }
  const app = express();
  app.disable('x-powered-by');
  app.disable('etag');
  app.enable('strict routing');
  app.enable('case sensitive routing');
  app.locals.token_validator = options.validator === undefined
    ? settings ? new TokenValidator(settings, options) : null : options.validator;
  app.locals.setup_status = setup_status;
  app.locals.data_dir = expand_path(options.data_dir ?? source.EARWYRM_DATA_DIR ?? '.earwyrm-data');
  app.locals.database_url = database_url_from_environment(source);
  app.locals.storage = options.storage ?? null;
  let storage_pending: Promise<WebAppStorage> | undefined;
  let render_active = false;
  let jingle_active = false;
  const active_jingle_diagnostics = new Set<string>();
  type JingleProgress = JingleProgressTiming & {
    id: string;
    issuer: string;
    subject: string;
    stage_diagnostics: Partial<Record<JingleStage, {
      summary?: string;
      provider_calls?: number;
      last_operation?: string;
      last_http_status?: number | null;
      error_code?: string | null;
    }>>;
  };
  type TerminalJingleProgress = Omit<JingleProgress, 'stage_started_at'> & { expires_at: number };
  let jingle_progress: JingleProgress | null = null;
  let terminal_jingle_progress: TerminalJingleProgress | null = null;
  const render = options.render ?? render_brief;
  const speech_factory = options.speech_factory ?? options.speech_provider_factory ?? (() => new AzureSpeech(speech_settings(source)));
  let lyrics_active = false;

  async function jingle_tools(backend?: LyricBackend): Promise<JingleTools> {
    const store = await storage();
    return new JingleTools(join(store.root, 'melody'), {
      database_url: store.database_url ?? undefined,
      backend,
      advisor: options.chat_advisor,
      environ: source,
    });
  }

  function lyric_settings(): LyricCloudSettings | null {
    if ((source.LYRIC_ENABLED ?? 'false').trim().toLowerCase() !== 'true') return null;
    if (options.lyric_backend) return null;
    return LyricCloudSettings.from_env(source);
  }

  async function lyric_available(response: Response): Promise<boolean> {
    const store = await storage();
    const user = await store.get_user(identity(response).issuer, identity(response).subject);
    if (!user?.paid_speech || (source.LYRIC_ENABLED ?? 'false').trim().toLowerCase() !== 'true') return false;
    try { lyric_settings(); lyric_budget(source); }
    catch (error) { if (error instanceof CloudFailure) return false; throw error; }
    return store.has_lyric_budget();
  }

  async function paid_lyric_backend(action: PaidLyricGenerationAction | 'jingle_write', owner: string) {
    const settings = lyric_settings();
    const budget = lyric_budget(source);
    const allowance = lyric_allowance(action, budget);
    await (await storage()).reserve_lyric_action(action === 'jingle_write' ? 'write' : action, allowance.cost, budget.per_action, budget.total, owner);
    if (options.lyric_backend) return options.lyric_backend;
    const clientId = source.LYRIC_MANAGED_IDENTITY_CLIENT_ID;
    const authOptions = { retryOptions: { maxRetries: 0 } };
    const credential = clientId
      ? new ManagedIdentityCredential({ ...authOptions, clientId })
      : new DefaultAzureCredential(authOptions);
    return new AzureLyricBackend(settings!, credential, undefined, allowance.consume);
  }

  async function score_provider(): Promise<ScoreComposer> {
    if (options.score_composer) return options.score_composer;
    const settings = lyric_settings();
    if (!settings) throw new HttpError(503, 'Paid score composition is unavailable');
    const clientId = source.LYRIC_MANAGED_IDENTITY_CLIENT_ID;
    const authOptions = { retryOptions: { maxRetries: 0 } };
    const credential = clientId
      ? new ManagedIdentityCredential({ ...authOptions, clientId })
      : new DefaultAzureCredential(authOptions);
    return new AzureScoreComposer(settings, credential);
  }

  async function storage(): Promise<WebAppStorage> {
    if (app.locals.storage) return app.locals.storage as WebAppStorage;
    storage_pending ??= (async () => {
      if (app.locals.database_url !== null) await validate_postgres_store(app.locals.database_url as string);
      const store = new WebStorage(app.locals.data_dir as string, { database_url: app.locals.database_url as string | null });
      await store.init();
      app.locals.storage = store;
      return store;
    })();
    try { return await storage_pending; }
    finally { storage_pending = undefined; }
  }
  async function admin_lyric_operation(
    response: Response,
    operation: (store: WebAppStorage, actor: { issuer: string; subject: string }) => Promise<LyricReservationRecord>,
  ): Promise<LyricReservationRecord> {
    const actor = identity(response), store = await storage();
    const operator = await store.get_user(actor.issuer, actor.subject);
    if (!operator?.admin) throw new HttpError(403, 'Application administrator access is required');
    try { return await operation(store, actor); }
    catch (error) {
      if (error instanceof StorageNotFound) throw new HttpError(404, 'Lyric reservation was not found');
      if (error instanceof StorageConflict) throw new HttpError(409, error.message);
      if (error instanceof TypeError) throw new HttpError(422, error.message);
      throw error;
    }
  }
  async function publish_composition(
    store: WebAppStorage,
    owner: string,
    selected: ReturnType<typeof selected_inputs>[number],
    option_id: string,
    draft: ReturnType<typeof validate_draft>,
    committed: CompositionResult,
    started: number,
  ) {
    let preview = await store.get_run(committed.job_id, owner);
    if (!preview) await store.create_run(committed.job_id, owner, 'instrumental', [selected.brief.brief_id]);
    if (!preview?.outputs.length) {
      const artifacts = await (await jingle_tools()).artifacts(committed);
      await store.save_output({
        run_id: committed.job_id, owner, audio: artifacts.backing,
        manifest: {
          brief_id: selected.brief.brief_id, variant: 'instrumental',
          duration_seconds: committed.duration_seconds, render_seconds: (performance.now() - started) / 1000,
          numeric_gates: 'Pending', status: 'Pending', components: committed.components,
          ai_generated: true, azure_usage: { submitted_characters: 0, request_cost_usd: '0' },
          lyric_source: { option_id, ...draft, status: 'accepted', broadcast_approval_required: true },
          composition_source: {
            job_id: committed.job_id, option_id, backing_sha256: committed.artifacts['backing.wav']!.sha256,
          },
          ...(selected.custom ? { workspace_brief: selected.custom } : {}),
        },
      });
    }
    await store.set_run_status(committed.job_id, 'completed');
    preview = await store.get_run(committed.job_id, owner);
    if (!preview) throw new HttpError(500, 'Composition preview is unavailable');
    return public_run(preview);
  }
  async function guided_preview(job_id: string, owner: string, selected: ReturnType<typeof selected_inputs>[number]) {
    const preview = await (await storage()).get_run(job_id, owner);
    const output = preview?.outputs.find(row => row.brief_id === selected.brief.brief_id && row.variant === 'instrumental');
    const metadata = GuidedPreview.safeParse(output?.manifest.composition_source);
    if (preview?.status !== 'completed' || !metadata.success || metadata.data.job_id !== job_id) {
      throw new HttpError(404, 'Arrangement preview was not found for this brief');
    }
    const source = metadata.data;
    if (source.brief_sha256 !== brief_digest(selected)) throw new HttpError(409, 'Arrangement does not match the current brief');
    const store = await storage();
    const melody = new MelodyService(join(store.root, 'melody'), { database_url: store.database_url ?? undefined });
    if (!await store.pin_preview(melody, job_id, owner)) throw new HttpError(404, 'Arrangement preview was not found for this brief');
    const tools = await jingle_tools();
    const committed = await tools.get(job_id);
    if (committed.artifacts['backing.wav']?.sha256 !== source.backing_sha256 ||
        committed.artifacts['score.json']?.sha256 !== source.score_sha256 ||
        committed.artifacts['score.mid']?.sha256 !== source.midi_sha256 ||
        committed.artifacts['timing.json']?.sha256 !== source.timing_sha256 ||
        digest(committed.syllable_timing) !== source.timing_sha256 ||
        committed.syllable_timing.some(event => event.syllable !== '')) {
      throw new HttpError(409, 'Arrangement preview integrity does not match');
    }
    return { committed, source, tools };
  }

  async function render_inputs(payload: BriefSelection, owner: string) {
    const selections = payload.lyric_selections ?? [];
    const compositions = payload.composition_selections ?? [];
    if (new Set(compositions.map(value => value.brief_id)).size !== compositions.length ||
        compositions.some(value => !selections.some(lyric => lyric.brief_id === value.brief_id))) {
      throw new HttpError(422, 'Composition selections must be unique and have selected lyrics');
    }
    if (new Set(selections.map(value => value.brief_id)).size !== selections.length ||
        selections.some(value => !payload.brief_ids.includes(value.brief_id))) {
      throw new HttpError(422, 'Lyric selections must be unique and belong to selected briefs');
    }
    return Promise.all(selected_inputs(payload.brief_ids, payload.custom_briefs).map(async selected => {
      const selection = selections.find(value => value.brief_id === selected.brief.brief_id);
      if (!selection) return { ...selected, lyric_source: null, composition: null };
      const stored = await (await storage()).get_lyric_option(selection.option_id, owner);
      if (!stored || stored.brief_id !== selected.brief.brief_id) throw new HttpError(404, 'Lyric option was not found for this brief');
      const request = LyricRequest.parse(stored.request), result = LyricResult.parse(stored.result);
      if (result.status !== 'accepted' || !result.output) throw new HttpError(409, 'Only accepted lyric options can be rendered; held drafts require human review');
      if (canonical_json(request.brief) !== canonical_json(selected.brief) || request.cta !== brief_cta(selected)) {
        throw new HttpError(409, 'Lyric option does not match the current brief');
      }
      const draft = validate_draft(request, result.output);
      let composition = null;
      const chosen = compositions.find(value => value.brief_id === selected.brief.brief_id);
      if (request.arrangement) {
        if (chosen?.job_id !== request.arrangement.job_id) throw new HttpError(409, 'Select the arrangement used to write these lyrics');
        const { tools, committed, source } = await guided_preview(chosen.job_id, owner, selected);
        if (request.arrangement.timing_sha256 !== source.timing_sha256 ||
            canonical_json(request.arrangement.syllables_per_line) !== canonical_json(phrase_counts(committed.syllable_timing))) {
          throw new HttpError(409, 'Lyrics do not match arrangement timing');
        }
        composition = await tools.artifacts(committed);
        composition.result = { ...committed, syllable_timing: bind_timing(request, draft, committed.syllable_timing) };
      } else if (chosen) {
        const preview = await (await storage()).get_run(chosen.job_id, owner);
        const metadata = preview?.outputs.find(output => output.brief_id === selected.brief.brief_id)?.manifest.composition_source;
        const source = z.object({ job_id: z.literal(chosen.job_id), option_id: z.literal(stored.option_id), backing_sha256: z.string() }).safeParse(metadata);
        if (!source.success) throw new HttpError(404, 'Composition preview was not found for these lyrics');
        const tools = await jingle_tools();
        const committed = await tools.get(chosen.job_id);
        if (committed.artifacts['backing.wav']?.sha256 !== source.data.backing_sha256) {
          throw new HttpError(409, 'Composition preview integrity does not match');
        }
        composition = await tools.artifacts(committed);
      }
      return {
        ...selected, text: normalize_spoken_text(draft.lyrics), composition,
        lyric_source: {
          option_id: stored.option_id, ...draft, status: 'accepted' as const, ai_generated: true, broadcast_approval_required: true,
          ...(request.arrangement ? { arrangement_job_id: request.arrangement.job_id } : {}),
        },
      };
    }));
  }
  function render_fingerprint(selected: Awaited<ReturnType<typeof render_inputs>>): string | undefined {
    const custom = selected.flatMap(value => value.custom ? [value.custom] : []);
    const lyrics = selected.flatMap(value => value.lyric_source
      ? [{ brief_id: value.brief.brief_id, option_id: value.lyric_source.option_id, lyrics: value.text }] : []);
    const compositions = selected.flatMap(value => value.composition ? [{
      brief_id: value.brief.brief_id, job_id: value.composition.result.job_id,
      backing_sha256: value.composition.result.artifacts['backing.wav']!.sha256,
      ...(value.lyric_source?.arrangement_job_id ? {
        timing_sha256: digest(value.composition.result.syllable_timing),
        score_sha256: value.composition.result.artifacts['score.json']!.sha256,
        midi_sha256: value.composition.result.artifacts['score.mid']!.sha256,
      } : {}),
    }] : []);
    const fingerprint = custom.length || lyrics.length ? input_fingerprint(custom, lyrics) : undefined;
    return compositions.length ? createHash('sha256').update(canonical_json({ fingerprint, compositions })).digest('hex') : fingerprint;
  }
  const authorized = (scope: string): RequestHandler[] => [require_scope(scope), async (_request, response, next) => {
    const { issuer, subject } = identity(response);
    const user = await (await storage()).get_user(issuer, subject);
    if (!user?.enabled) throw new HttpError(403, 'Application access denied');
    next();
  }];
  async function paid_configuration(response: Response, jingle = false): Promise<[SpeechEvidence, Decimal, Decimal]> {
    const { issuer, subject } = identity(response);
    const user = await (await storage()).get_user(issuer, subject);
    try { return paid_settings(source, Boolean(user?.enabled && (jingle || user.paid_speech))); }
    catch (error) {
      if (error instanceof PaidRenderingDisabled) throw new HttpError(409, error.message);
      if (error instanceof PaidSubjectDenied) throw new HttpError(403, error.message);
      if (error instanceof PaidConfigurationError) throw new HttpError(503, 'Paid Speech rendering is unavailable');
      throw error;
    }
  }
  const parse = <T>(schema: z.ZodType<T>, value: unknown): T => {
    const result = schema.safeParse(value);
    if (!result.success) throw new HttpError(422, result.error.issues.map(issue => ({
      type: issue.code, loc: ['body', ...issue.path], msg: issue.message,
    })));
    return result.data;
  };

  app.use(async (request, response, next) => {
    const callback = request.path === '/auth-callback.html';
    if (request.path.startsWith('/api/') || callback) response.set('Cache-Control', 'private, no-store');
    const validator: AccessTokenValidator | null = app.locals.token_validator;
    let origins = new Set<string>();
    if (validator) {
      try { origins = await validator.allowed_identity_origins(); }
      catch (error) { if (!(error instanceof AuthConfigurationError)) throw error; }
    }
    const trusted = ["'self'", ...[...origins].sort()].join(' ');
    response.set('Content-Security-Policy', [
      "default-src 'self'", "script-src 'self'", "style-src 'self'", "img-src 'self' data:",
      "media-src 'self' blob:", `connect-src ${trusted}`, `frame-src ${trusted}`, "object-src 'none'",
      "base-uri 'self'", `frame-ancestors ${callback ? "'self'" : "'none'"}`, "form-action 'self'",
    ].join('; '));
    next();
  });
  app.use(express.json({ limit: '32kb' }));
  const methods: Array<[RegExp, string[]]> = [
    [/^\/(?:healthz|api\/(?:config|identity|access|briefs|render-options|outputs|poc\/status))$/, ['GET']],
    [/^\/api\/access-requests$/, ['GET', 'POST']],
    [/^\/api\/briefs\/validate$/, ['POST']],
    [/^\/api\/jingles$/, ['GET', 'POST']],
    [/^\/api\/jingles\/[^/]+\/progress$/, ['GET']],
    [/^\/api\/arrangements$/, ['POST']],
    [/^\/api\/lyrics\/options$/, ['GET', 'POST']],
    [/^\/api\/chat$/, ['GET', 'POST']],
    [/^\/api\/admin\/users$/, ['GET', 'PUT']],
    [/^\/api\/admin\/budgets$/, ['GET', 'PUT']],
    [/^\/api\/admin\/lyric-reservations\/[^/]+\/(?:settle|correct|reopen)$/, ['POST']],
    [/^\/api\/budget$/, ['GET']],
    [/^\/api\/admin\/access-requests$/, ['GET']],
    [/^\/api\/admin\/access-requests\/[^/]+\/decision$/, ['POST']],
    [/^\/api\/admin\/score-reservations\/reconcile$/, ['POST']],
    [/^\/api\/renders$/, ['GET', 'POST']],
    [/^\/api\/renders\/estimate$/, ['POST']],
    [/^\/api\/renders\/[^/]+$/, ['GET']],
    [/^\/api\/outputs\/[^/]+\/(?:audio|evidence)$/, ['GET']],
    [/^\/api\/outputs\/[^/]+\/evaluation$/, ['POST']],
    [/^\/api\/attempts\/[^/]+\/reconcile$/, ['POST']],
  ];
  app.use((request, response, next) => {
    const canonical = request.path.endsWith('/') ? request.path.slice(0, -1) : request.path;
    const matching = methods.filter(([pattern]) => pattern.test(canonical));
    const allowed = matching[0]?.[1];
    if (!allowed) { next(); return; }
    if (canonical !== request.path) {
      response.redirect(307, canonical + request.url.slice(request.path.length)); return;
    }
    if (!matching.some(([, verbs]) => verbs.includes(request.method))) {
      response.set('Allow', allowed.join(', ')).status(405).json({ detail: 'Method Not Allowed' }); return;
    }
    next();
  });

  app.get('/healthz', (_request, response) => { response.json({ status: 'ok' }); });
  app.get('/api/config', async (_request, response) => {
    const validator: AccessTokenValidator | null = app.locals.token_validator;
    let status: string = app.locals.setup_status;
    if (validator) {
      try { await validator.preflight(); status = 'ready'; }
      catch (error) { if (!(error instanceof AuthConfigurationError)) throw error; status = 'unavailable'; }
    }
    response.json({
      client_id: source.ENTRA_CLIENT_ID || settings?.client_id || null,
      authority: source.ENTRA_AUTHORITY || settings?.authority || null,
      scope_prefix: source.ENTRA_API_SCOPE_PREFIX || settings?.scope_prefix || null, setup_status: status,
    });
  });
  app.get('/api/identity', require_scope('briefs.read'), (_request, response) => { response.json(identity(response)); });
  app.get('/api/access', ...authorized('briefs.read'), async (_request, response) => {
    const { issuer, subject } = identity(response);
    const user = await (await storage()).get_user(issuer, subject);
    if (!user?.enabled) throw new HttpError(403, 'Application access denied');
    response.json({ issuer: user.issuer, subject: user.subject, admin: Boolean(user.admin), paid_speech: Boolean(user.paid_speech) });
  });
  app.get('/api/access-requests', require_scope('briefs.read'), async (_request, response) => {
    const { issuer, subject } = identity(response);
    const access_request = await (await storage()).get_access_request(issuer, subject);
    response.json({ status: access_request?.status ?? 'none' });
  });
  app.post('/api/access-requests', require_scope('briefs.read'), async (request, response) => {
    parse(AccessRequestBody, request.body ?? {});
    const { issuer, subject } = identity(response);
    const claims: Claims = response.locals.claims;
    const candidates: unknown[] = [claims.email, ...(Array.isArray(claims.emails) ? claims.emails : [])];
    const email = candidates.find((value): value is string =>
      typeof value === 'string' && z.email().safeParse(value.trim()).success,
    )?.trim() ?? null;
    let result: AccessRequestSubmission;
    try { result = await (await storage()).request_access(issuer, subject, email); }
    catch (error) { if (error instanceof TypeError || error instanceof RangeError) throw new HttpError(422, error.message); throw error; }
    response.json({ status: result.status });
  });
  app.get('/api/admin/access-requests', ...authorized('renders.read'), async (_request, response) => {
    const { issuer, subject } = identity(response);
    const requests = await (await storage()).list_access_requests_as_admin(issuer, subject);
    response.json({ requests: requests.map(({ request_id, subject: requester, created_at, email }) => ({
      request_id, subject: requester, created_at, email,
    })) });
  });
  app.post('/api/admin/access-requests/:request_id/decision', ...authorized('renders.write'), async (request, response) => {
    const { decision } = parse(AccessRequestDecisionBody, request.body);
    const { issuer, subject } = identity(response);
    const request_id = request.params.request_id;
    if (typeof request_id !== 'string' || !request_id) throw new HttpError(404, 'Access request was not found');
    try {
      const result = await (await storage()).decide_access_request_as_admin(
        issuer, subject, request_id, decision,
      );
      response.json({ status: result.status });
    } catch (error) {
      if (error instanceof StorageNotFound) throw new HttpError(404, 'Access request was not found');
      throw error;
    }
  });
  function budget_defaults() {
    const configured = (name: string): string | null => {
      const value = source[name]?.trim();
      if (value === undefined) return null;
      if (name === 'LYRIC_TOTAL_BUDGET_USD' && !/^\d{1,8}(?:\.\d{1,12})?$/.test(value)) {
        throw new HttpError(503, 'Budget configuration is invalid');
      }
      try { return decimal(value).toFixed(); }
      catch (error) {
        if (error instanceof HttpError) throw new HttpError(503, 'Budget configuration is invalid');
        throw error;
      }
    };
    return { text: configured('LYRIC_TOTAL_BUDGET_USD'), speech: configured('SPEECH_TOTAL_BUDGET_USD') };
  }
  app.get('/api/budget', ...authorized('renders.read'), async (_request, response) => {
    response.json(await (await storage()).get_user_budget(identity(response).subject));
  });
  app.get('/api/admin/budgets', ...authorized('renders.read'), async (_request, response) => {
    const { issuer, subject } = identity(response);
    response.json(await (await storage()).budgets_as_admin(issuer, subject, budget_defaults()));
  });
  app.get('/api/admin/jingle-diagnostics/:id', ...authorized('renders.read'), async (request, response) => {
    const id = parse(z.uuid(), request.params.id);
    const { issuer, subject } = identity(response);
    const record = await (await storage()).get_jingle_diagnostic_as_admin(issuer, subject, id);
    if (!record) throw new HttpError(404, 'Jingle diagnostic was not found');
    response.json({ ...record, failure_reasons: record.failure_reasons?.map(code => ({
      code, explanation: lyric_failure_explanations[code] ?? lyric_failure_explanations.unknown_reason,
    })) ?? null, status: record.status === 'running' && !active_jingle_diagnostics.has(id)
      ? 'outcome_unknown' : record.status });
  });
  app.post('/api/admin/lyric-reservations/:reservation_id/settle', ...authorized('renders.write'), async (request, response) => {
    const payload = parse(LyricSettlementSubmission, request.body);
    const reservation_id = String(request.params.reservation_id);
    const actual_cost_usd = decimal(payload.actual_cost_usd);
    const reservation = await admin_lyric_operation(response, (store, actor) =>
      store.settle_lyric_reservation_as_admin(
        actor.issuer, actor.subject, reservation_id, actual_cost_usd, payload.evidence_reference, payload.reason,
      ));
    response.json({ reservation });
  });
  app.post('/api/admin/lyric-reservations/:reservation_id/correct', ...authorized('renders.write'), async (request, response) => {
    const payload = parse(LyricSettlementSubmission, request.body);
    const reservation_id = String(request.params.reservation_id);
    const actual_cost_usd = decimal(payload.actual_cost_usd);
    const reservation = await admin_lyric_operation(response, (store, actor) =>
      store.correct_lyric_reservation_as_admin(
        actor.issuer, actor.subject, reservation_id, actual_cost_usd, payload.evidence_reference, payload.reason,
      ));
    response.json({ reservation });
  });
  app.post('/api/admin/lyric-reservations/:reservation_id/reopen', ...authorized('renders.write'), async (request, response) => {
    const payload = parse(LyricReopenSubmission, request.body);
    const reservation_id = String(request.params.reservation_id);
    const reservation = await admin_lyric_operation(response, (store, actor) =>
      store.reopen_lyric_reservation_as_admin(actor.issuer, actor.subject, reservation_id, payload.reason));
    response.json({ reservation });
  });
  app.put('/api/admin/budgets', ...authorized('renders.write'), async (request, response) => {
    const payload = parse(BudgetSubmission, request.body);
    const { issuer, subject } = identity(response);
    try {
      await (await storage()).set_budget_as_admin(issuer, subject, payload.scope,
        payload.scope === 'user' ? payload.owner : '', payload.limit_usd);
    } catch (error) {
      if (error instanceof StorageNotFound) throw new HttpError(404, 'Budget user was not found');
      throw error;
    }
    response.json({ status: 'updated' });
  });
  app.get('/api/admin/users', ...authorized('renders.read'), async (_request, response) => {
    const { issuer, subject } = identity(response);
    const users = await (await storage()).list_users_as_admin(issuer, subject);
    response.json({ users: users.map(user => ({
      issuer: user.issuer, subject: user.subject, enabled: Boolean(user.enabled), admin: Boolean(user.admin), paid_speech: Boolean(user.paid_speech),
    })) });
  });
  app.put('/api/admin/users', ...authorized('renders.write'), async (request, response) => {
    const payload = parse(UserAccessSubmission, request.body);
    const { issuer, subject } = identity(response);
    try { await (await storage()).set_user_as_admin(issuer, subject, payload.issuer, payload.subject, payload); }
    catch (error) { if (error instanceof TypeError || error instanceof RangeError) throw new HttpError(422, error.message); throw error; }
    response.json({ status: 'updated' });
  });
  app.get('/api/briefs', ...authorized('briefs.read'), async (_request, response) => {
    const custom = new Map<string, CustomBrief>();
    for (const option of await (await storage()).list_lyric_options(identity(response).subject)) {
      if (!option.brief_id.startsWith('custom-')) continue;
      const value = validate_custom_brief({ brief: option.request.brief, cta: option.request.cta });
      custom.set(value.brief.brief_id, value);
    }
    for (const output of await (await storage()).list_outputs(identity(response).subject)) {
      if (output.manifest.workspace_brief === undefined) continue;
      const value = validate_custom_brief(output.manifest.workspace_brief);
      custom.set(value.brief.brief_id, value);
    }
    response.json([
      ...load_inputs().map(([brief]) => brief),
      ...[...custom.values()].map(value => ({ ...value.brief, cta: value.cta, source: 'custom' })),
    ]);
  });
  app.post('/api/briefs/validate', ...authorized('renders.write'), (request, response) => {
    const value = create_custom_brief(parse(BriefDetails, request.body));
    response.json({ ...value.brief, cta: value.cta, source: 'custom' });
  });
  app.post('/api/arrangements', ...authorized('renders.write'), async (request, response) => {
    const selection = parse(ChatSelection, request.body);
    const [selected] = selected_inputs(selection.brief_ids, selection.custom_briefs);
    const cta = brief_cta(selected!), overrides = guided_pronunciations(selected!.brief);
    const cta_count = Math.min(44, known_meter(cta, overrides) ?? 12);
    const verse_count = Math.min(44, Math.max(10, (known_meter(selected!.brief.name, overrides) ?? 9) + 3));
    if (render_active) throw new HttpError(409, 'A render or composition is already active');
    render_active = true;
    try {
      const store = await storage();
      const { issuer, subject: owner } = identity(response);
      const brief_sha256 = brief_digest(selected!);
      const melody = new MelodyService(join(store.root, 'melody'), { database_url: store.database_url ?? undefined });
      const request_key = digest([issuer, owner, brief_sha256, 'guided-v3']);
      const logical_ids = [0, 1, 2].map(index => `guided-v3-${digest([issuer, owner, brief_sha256, index])}`);
      await store.reserve_previews(melody, owner, request_key, logical_ids);
      const arrangements = [];
      for (let index = 0; index < 3; index++) {
        const started = performance.now();
        const syllables_per_line = [verse_count, Math.min(44, verse_count + index), verse_count, cta_count];
        const key = digest([issuer, owner, brief_sha256, index]);
        const duration_seed = Number.parseInt(key.slice(0, 12), 16);
        const committed = await melody.submit(PreviewCompositionRequest.parse({
          logical_job_id: `guided-v3-${key}`, product_path: 'vocoded',
          duration_seconds: preview_duration(duration_seed, syllables_per_line),
          syllables_per_line,
        }));
        const { job_id, artifacts } = committed;
        const label = `Arrangement ${index + 1}`;
        const composition_source = GuidedPreview.parse({
          kind: 'guided-preview', job_id, label, brief_sha256,
          backing_sha256: artifacts['backing.wav']!.sha256, timing_sha256: artifacts['timing.json']!.sha256,
          score_sha256: artifacts['score.json']!.sha256, midi_sha256: artifacts['score.mid']!.sha256,
        });
        const run = await store.get_run(job_id, owner);
        if (!run) await store.create_run(job_id, owner, 'instrumental', [selected!.brief.brief_id]);
        let output = run?.outputs.at(0);
        if (!output) {
          const audio = await melody.read_artifact(job_id, 'backing.wav');
          const saved = await store.save_output({
            run_id: job_id, owner, audio,
            manifest: {
              brief_id: selected!.brief.brief_id, variant: 'instrumental',
              duration_seconds: committed.duration_seconds, render_seconds: (performance.now() - started) / 1000,
              numeric_gates: 'Pending', status: 'Pending', components: committed.components,
              ai_generated: true, azure_usage: { submitted_characters: 0, request_cost_usd: '0' },
              composition_source, ...(selected!.custom ? { workspace_brief: selected!.custom } : {}),
            },
          });
          output = await store.get_output(saved.output_id, owner) ?? undefined;
        }
        if (!output) throw new HttpError(503, 'Arrangement preview is unavailable');
        if (run?.status !== 'completed') await store.set_run_status(job_id, 'completed');
        arrangements.push({ job_id, label, output: public_output(output) });
      }
      await store.complete_previews(melody, request_key);
      response.json({ arrangements });
    } catch (error) {
      if (!(error instanceof SimilarityError || error instanceof CompositionUnavailable)) throw error;
      throw new HttpError(503, 'Arrangement previews are unavailable; retry the request');
    } finally { render_active = false; }
  });
  app.get('/api/lyrics/options', ...authorized('renders.read'), async (_request, response) => {
    const stored = await (await storage()).list_lyric_options(identity(response).subject);
    const available = await lyric_available(response);
    response.json({
      available,
      score_compose_max_usd: available ? lyric_allowance('compose', lyric_budget(source)).cost.toFixed() : null,
      option_count: 3,
      options: stored.map(public_lyric_option),
    });
  });
  app.get('/api/chat', ...authorized('renders.read'), async (_request, response) => {
    response.json({ available: await lyric_available(response), transport: 'mcp-in-process', history_limit: 12 });
  });
  app.post('/api/chat', ...authorized('renders.write'), async (request, response) => {
    const action = parse(z.discriminatedUnion('action', [
      ChatSelection.extend({
        action: z.literal('discuss'), messages: z.array(ChatMessage).min(1).max(12),
        confirm_paid_generation: z.literal(true),
      }),
      ChatSelection.extend({
        action: z.literal('write'), creative_direction: z.string().trim().min(1).max(400),
        product_path: z.enum(['spoken', 'vocoded']), confirm_paid_generation: z.literal(true),
      }),
      ChatSelection.extend({ action: z.literal('compose'), option_id: z.uuid() }),
    ]), request.body);
    const [selected] = selected_inputs(action.brief_ids, action.custom_briefs);
    if (!selected) throw new HttpError(422, 'Select one active brief');
    const owner = identity(response).subject;
    const store = await storage();
    if (action.action !== 'compose') {
      if (!await lyric_available(response)) throw new HttpError(409, 'Paid chat and lyric generation are disabled or unavailable for this account');
      if (lyrics_active) throw new HttpError(409, 'Chat or lyric generation is already active');
      lyrics_active = true;
      try {
        const lyric_request = parse(LyricRequest, {
          brief: selected.brief, cta: brief_cta(selected),
          product_path: action.action === 'write' ? action.product_path : 'spoken',
          ...(action.action === 'write' ? { creative_direction: action.creative_direction } : {}),
        });
        if (action.action === 'discuss' && action.messages.at(-1)?.role !== 'user') throw new HttpError(422, 'The last chat message must be from the user');
        const tools = await jingle_tools(await paid_lyric_backend(action.action, owner));
        if (action.action === 'discuss') {
          response.json({ tool: 'suggest_jingle', ...await tools.discuss({ request: lyric_request, messages: action.messages }) });
        } else {
          const result = await tools.write(lyric_request);
          const saved = await store.save_lyric_option(owner, lyric_request, result);
          response.json({ tool: 'write_lyrics', option: { option_id: saved.option_id, brief_id: saved.brief_id, ...result } });
        }
      } catch (error) {
        if (!(error instanceof JingleToolError || error instanceof CloudFailure)) throw error;
        console.error('ERROR: Chat MCP operation failed');
        throw new HttpError(503, 'The chat MCP tool is unavailable or refused this request. No successful result was accepted.');
      } finally { lyrics_active = false; }
      return;
    }
    const saved = await store.get_lyric_option(action.option_id, owner);
    if (!saved || saved.brief_id !== selected.brief.brief_id) throw new HttpError(404, 'Lyric option was not found for this brief');
    const lyric_request = LyricRequest.parse(saved.request), result = LyricResult.parse(saved.result);
    if (lyric_request.arrangement) throw new HttpError(409, 'Guided lyrics already belong to a selected arrangement');
    if (result.status !== 'accepted' || !result.output) throw new HttpError(409, 'Only accepted lyric options can be composed');
    if (canonical_json(lyric_request.brief) !== canonical_json(selected.brief) || lyric_request.cta !== brief_cta(selected)) {
      throw new HttpError(409, 'Lyric option does not match the current brief');
    }
    if (render_active) throw new HttpError(409, 'A render or composition is already active');
    render_active = true;
    try {
      const started = performance.now();
      const logical_id = `chat-${createHash('sha256').update(canonical_json([identity(response).issuer, owner, saved.option_id])).digest('hex')}`;
      const tools = await jingle_tools();
      const committed = await tools.compose(composition_request(lyric_request, result.output, logical_id));
      const run = await publish_composition(store, owner, selected, saved.option_id, result.output, committed, started);
      response.json({ tool: 'compose_arrangement', job_id: committed.job_id, run });
    } catch (error) {
      if (!(error instanceof JingleToolError)) throw error;
      console.error('ERROR: Chat composition MCP failed');
      throw new HttpError(503, 'Composition could not complete. Retry this same lyric option to recover the existing job.');
    } finally { render_active = false; }
  });
  const score_selection = BriefSelection.extend({
    option_id: z.uuid(), confirm_paid_generation: z.literal(true),
  });
  async function compose_score(payload: z.infer<typeof score_selection>, response: Response, jingle = false, on_backing?: () => void | Promise<void>) {
    const started = performance.now();
    if (payload.brief_ids.length !== 1) throw new HttpError(422, 'Compose a score for one active brief at a time');
    if (payload.lyric_selections?.length || payload.composition_selections?.length) {
      throw new HttpError(422, 'Score composition accepts one saved lyric option and no browser-selected content');
    }
    const [selected] = selected_inputs(payload.brief_ids, payload.custom_briefs);
    if (!selected) throw new HttpError(422, 'Select one active brief');
    if (!jingle && !await lyric_available(response)) throw new HttpError(409, 'Paid score composition is disabled or unavailable for this account');
    const owner = identity(response).subject;
    const store = await storage();
    const saved = await store.get_lyric_option(payload.option_id, owner);
    if (!saved || saved.brief_id !== selected.brief.brief_id) throw new HttpError(404, 'Lyric option was not found for this brief');
    const lyric_request = LyricRequest.parse(saved.request);
    const result = LyricResult.parse(saved.result);
    if (lyric_request.arrangement) throw new HttpError(409, 'Guided lyrics already belong to a selected arrangement');
    if (result.status !== 'accepted' || !result.output) throw new HttpError(409, 'Only accepted lyric options can be composed');
    if (canonical_json(lyric_request.brief) !== canonical_json(selected.brief) || lyric_request.cta !== brief_cta(selected)) {
      throw new HttpError(409, 'Lyric option does not match the current brief');
    }

    let score_input: ReturnType<typeof score_prompt>;
    try { score_input = score_prompt(lyric_request, result); }
    catch (error) {
      if (error instanceof CloudFailure || error instanceof LyricRuleError || error instanceof z.ZodError) {
        throw new HttpError(409, 'The saved lyric option is no longer valid for score composition');
      }
      throw error;
    }
    const provider = await score_provider();
    const budget = lyric_budget(source);
    const allowance = lyric_allowance('compose', budget);
    const logical_job_id = `score-${createHash('sha256')
      .update(canonical_json([identity(response).issuer, owner, payload.option_id, 'compose']))
      .digest('hex')}`;
    const request_sha256 = createHash('sha256').update(canonical_json(score_input)).digest('hex');
    const claim = await store.claim_score_compose({
      owner, logical_job_id, request_sha256, cost: allowance.cost,
      cap: budget.per_action, total: budget.total,
    });
    if (!claim.claimed) {
      if (claim.status === 'outcome_unknown') {
        return { status: 503, body: {
          code: 'provider_outcome_unknown', logical_job_id, retryable: false,
          detail: `The music-score service may have accepted this request, but Earwyrm could not confirm the result. Do not generate again yet. Ask an application administrator to verify score job ${logical_job_id} with the provider before retrying.`,
        } } as const;
      }
      if (claim.status !== 'committed' || claim.score_json === null) {
        throw new HttpError(409, claim.status === 'failed'
          ? 'The score submission requires confirmed provider reconciliation before it can be retried.'
          : 'This score job is already being submitted.');
      }
    }

    let score: Arrangement;
    let provider_provenance: ReturnType<typeof ScoreProviderProvenance.parse>;
    if (claim.claimed) {
      allowance.consume('model');
      try {
        score = ArrangementScore.parse(await provider.compose(score_input));
        provider_provenance = ScoreProviderProvenance.parse(
          provider.provenance ?? { provider: 'injected', deployment: null },
        );
        await store.commit_score_compose(owner, logical_job_id, request_sha256, score, provider_provenance, claim.attempt_count);
      } catch (error) {
        if (jingle) jingle_diagnostic({
          event: 'score_failed', logical_job_id, reason: error instanceof CloudFailure ? error.code : 'unexpected_error',
        });
        try { await store.finish_score_compose(owner, logical_job_id, request_sha256, 'outcome_unknown', claim.attempt_count); }
        catch { console.error('ERROR: Paid score outcome could not be persisted'); }
        if (error instanceof DiagnosticPersistenceFailure) throw error;
        console.error('ERROR: Paid score composition failed');
        return { status: 503, body: {
          code: 'provider_outcome_unknown', logical_job_id, retryable: false,
          detail: `The music-score service may have accepted this request, but Earwyrm could not confirm the result. Do not generate again yet. Ask an application administrator to verify score job ${logical_job_id} with the provider before retrying.`,
        } } as const;
      }
    } else {
      score = ArrangementScore.parse(JSON.parse(claim.score_json!));
      provider_provenance = claim.provider_json === null
        ? ScoreProviderProvenance.parse({ provider: 'legacy-unrecorded', deployment: null })
        : ScoreProviderProvenance.parse(JSON.parse(claim.provider_json));
    }

    let composition;
    try {
      await on_backing?.();
      const lines = result.output.lyrics.split('\n');
      score = fit_score_to_lyrics(score, lines, lyric_request.pronunciations);
      const timing = score_lyric_timing(score, lines, lyric_request.pronunciations);
      const melody = new MelodyService(join(store.root, 'melody'), { database_url: store.database_url ?? undefined });
      composition = await melody.submit_score({
        schema_version: 1, logical_job_id, request_sha256, product_path: lyric_request.product_path,
        score, timing, provider: provider_provenance,
      });
    } catch (error) {
      if (error instanceof JobConflict) throw new HttpError(409, error.message);
      if (error instanceof SimilarityError) throw new HttpError(409, 'The generated score did not pass melody similarity screening.');
      if (error instanceof RangeError) throw new HttpError(409, 'The generated score cannot fit the accepted lyrics or short-jingle musical constraints.');
      if (error instanceof CompositionUnavailable) {
        console.error('ERROR: Paid score artifacts could not be committed');
        return { status: 503, body: {
          code: 'score_render_unavailable', logical_job_id, retryable: true,
          detail: `The score was saved, but Earwyrm could not finish rendering the backing track. Ask an application administrator to recover score job ${logical_job_id}; generating a new jingle would submit a new score request.`,
        } } as const;
      }
      throw error;
    }
    const run = await publish_composition(store, owner, selected, saved.option_id, result.output, composition, started);
    return { status: 200, body: {
      tool: 'compose_score', job_id: composition.job_id, logical_job_id,
      status: 'committed', score, composition, run,
    } } as const;
  }
  app.post('/api/score/compose', ...authorized('renders.write'), async (request, response) => {
    const result = await compose_score(parse(score_selection, request.body), response);
    response.status(result.status).json(result.body);
  });
  app.post('/api/lyrics/options', ...authorized('renders.write'), async (request, response) => {
    const payload = parse(BriefSelection.extend({ confirm_paid_generation: z.literal(true), arrangement_job_id: z.uuid().optional() }), request.body);
    if (payload.brief_ids.length !== 1) throw new HttpError(422, 'Generate lyrics for one active brief at a time');
    if (payload.lyric_selections?.length) throw new HttpError(422, 'Lyric generation does not accept existing selections');
    if (payload.composition_selections?.length) throw new HttpError(422, 'Lyric generation does not accept composition selections');
    const [selected] = selected_inputs(payload.brief_ids, payload.custom_briefs);
    if (!await lyric_available(response)) throw new HttpError(409, 'Paid lyric generation is disabled or unavailable for this account');
    if (lyrics_active) throw new HttpError(409, 'Lyric generation is already active');
    lyrics_active = true;
    try {
      const cta = brief_cta(selected!);
      const owner = identity(response).subject;
      const preview = payload.arrangement_job_id ? await guided_preview(payload.arrangement_job_id, owner, selected!) : null;
      const pronunciations = preview ? guided_pronunciations(selected!.brief) : {};
      const counts = preview ? phrase_counts(preview.committed.syllable_timing) : null;
      if (counts) {
        const brand_count = known_meter(selected!.brief.name, pronunciations);
        const cta_count = known_meter(cta, pronunciations);
        if (!brand_count || !cta_count) {
          throw new HttpError(422, 'Cannot verify the brand or CTA pronunciation for fitted lyrics. Use a pronounceable spelling or use the instrumental preview.');
        }
        if (cta_count !== counts[3] || brand_count > counts[0]) {
          throw new HttpError(422, 'The brand or CTA does not fit the arrangement. Use a shorter phrase or use the instrumental preview.');
        }
        let rhymable = false;
        try { rhymable = has_cta_rhyme(cta, pronunciations, counts[2]); }
        catch (error) { if (!(error instanceof LyricRuleError)) throw error; }
        if (!rhymable) {
          throw new HttpError(422, 'No distinct English rhyme fits the CTA ending. End the CTA with a word that rhymes, or use the instrumental preview.');
        }
      }
      const lyric_request = parse(LyricRequest, {
        brief: selected!.brief, cta, product_path: preview ? 'vocoded' : 'spoken',
        ...(preview && counts ? {
          pronunciations,
          arrangement: {
            job_id: preview.source.job_id, timing_sha256: preview.source.timing_sha256,
            syllables_per_line: counts,
          },
        } : {}),
      });
      const writer = new LyricWriter(await paid_lyric_backend('options', identity(response).subject), undefined, source);
      const alternatives = [];
      const seen = new Set<string>();
      for (let index = 0; index < 3; index++) {
        let result = await writer.write(lyric_request);
        if (result.output && seen.has(result.output.lyrics)) {
          result = LyricResult.parse({ status: 'unavailable', attempts: result.attempts, reasons: ['duplicate_option'] });
        }
        if (result.output) seen.add(result.output.lyrics);
        const stored = await (await storage()).save_lyric_option(owner, lyric_request, result);
        alternatives.push(public_lyric_option(stored));
      }
      response.json({ brief_id: selected!.brief.brief_id, options: alternatives });
    } finally { lyrics_active = false; }
  });
  app.get('/api/render-options', ...authorized('renders.read'), async (_request, response) => {
    const enabled = (source.SPEECH_ENABLED ?? 'false').trim().toLowerCase();
    let speech_status = 'unavailable';
    if (!enabled || enabled === 'false') speech_status = 'disabled';
    else if (enabled === 'true') {
      try { await paid_configuration(response); speech_status = await (await storage()).has_unreconciled_paid_attempt() ? 'busy' : 'available'; }
      catch (error) { if (!(error instanceof HttpError && [403, 503].includes(error.status))) throw error; }
    }
    response.json({ instrumental_available: true, speech_status });
  });
  app.post('/api/renders/estimate', ...authorized('renders.write'), async (request, response) => {
    const payload = parse(BriefSelection, request.body);
    const selected = await render_inputs(payload, identity(response).subject);
    const [evidence, cap] = await paid_configuration(response);
    const estimate = selected.reduce((total, { text }) => total.add(cost_for(text, evidence)), new Decimal(0));
    if (estimate.gt(cap)) throw new HttpError(409, 'Per-run Speech cap exceeded');
    const fingerprint = render_fingerprint(selected);
    response.json({
      brief_ids: selected.map(({ brief }) => brief.brief_id), estimated_cost_usd: estimate.toString(),
      ...(fingerprint ? { input_fingerprint: fingerprint } : {}),
      ...(payload.lyric_selections?.length ? { lyric_selections: selected.flatMap(value => value.lyric_source
        ? [{ brief_id: value.brief.brief_id, option_id: value.lyric_source.option_id }] : []) } : {}),
      ...(payload.composition_selections?.length ? { composition_selections: payload.composition_selections } : {}),
    });
  });
  async function render_selection(payload: RenderRequest, response: Response, jingle_estimate?: JingleEstimate, on_stage?: (stage: 'voice' | 'mix') => void | Promise<void>) {
    if (payload.mode === 'instrumental' && payload.lyric_selections?.length) {
      throw new HttpError(422, 'Instrumental previews do not render selected lyrics');
    }
    const selected = await render_inputs(payload, identity(response).subject);
    if (jingle_estimate && (payload.mode !== 'azure' || selected.length !== 1 ||
        !selected[0]?.composition?.result.tempo_bpm || !selected[0].lyric_source)) {
      throw new HttpError(409, 'An AI score and screened lyrics are required. No fallback audio was generated.');
    }
    const brief_ids = selected.map(({ brief }) => brief.brief_id);
    const { issuer, subject: owner } = identity(response);
    const store = await storage();
    const run_id = randomUUID();
    let attempt_id: string | null = null;
    let evidence: SpeechEvidence | null = null;
    let temporary: string | undefined;
    // The in-process guard also prevents concurrent offline composition/history mutation.
    if (render_active) throw new HttpError(409, payload.mode === 'azure' ? 'A paid render is already active' : 'A render is already active');
    if (payload.mode === 'instrumental' && payload.confirmation != null) {
      throw new HttpError(422, 'Offline rendering does not accept a paid confirmation');
    }
    let reservation: Parameters<WebStorage['reserve_paid_run']>[0] | undefined;
    if (payload.mode === 'azure') {
      const [paid_evidence, cap, budget] = await paid_configuration(response, Boolean(jingle_estimate));
      evidence = paid_evidence;
      const per_brief = Object.fromEntries(selected.map(({ brief, text }) => [brief.brief_id, cost_for(text, paid_evidence).toString()]));
      const estimate = Object.values(per_brief).reduce((total, value) => total.add(value), new Decimal(0));
      if (estimate.gt(cap)) throw new HttpError(409, 'Per-run Speech cap exceeded');
      if (jingle_estimate) {
        if (estimate.gt(jingle_estimate.speech_max_usd)) throw new HttpError(409, 'Speech cost exceeds the generation estimate');
      } else {
        if (!payload.confirmation) throw new HttpError(409, 'Explicit Speech confirmation is required');
        const fingerprint = render_fingerprint(selected);
        if (payload.confirmation.input_fingerprint !== fingerprint) {
          throw new HttpError(409, 'Speech confirmation does not match brief and lyric contents');
        }
        if (JSON.stringify(payload.confirmation.brief_ids) !== JSON.stringify(brief_ids)) throw new HttpError(409, 'Speech confirmation does not match briefs');
        if (!decimal(payload.confirmation.estimated_cost_usd).eq(estimate)) throw new HttpError(409, 'Speech confirmation does not match the server estimate');
      }
      reservation = {
        run_id, attempt_id: randomUUID(), owner, brief_ids, per_brief_estimates: per_brief,
        estimated_cost_usd: estimate, submitted_characters: selected.reduce((sum, { text }) => sum + text.length, 0),
        total_budget_usd: budget, evidence, issuer, jingle_estimate,
      };
    }
    // Recheck after asynchronous entitlement validation, then set before the next await.
    if (render_active) throw new HttpError(409, 'A paid render is already active');
    render_active = true;
    try {
      if (reservation) { await store.reserve_paid_run(reservation); attempt_id = reservation.attempt_id; }
      else await store.create_run(run_id, owner, 'instrumental', brief_ids);
      try {
        temporary = await mkdtemp(join(store.work_dir, 'render-'));
        let provider: SpeechProvider | null = null;
        if (attempt_id) { await store.mark_attempt_submitted(attempt_id); provider = await speech_factory(); }
        for (const { index, brief, text, custom, lyric_source, composition } of selected) {
          const directory = join(temporary, brief.brief_id);
          const rows = await render(directory, brief, text, index, provider, evidence, {
            history_dir: join(store.root, 'melody'), database_url: store.database_url,
            ...(composition ? { composition } : {}),
            ...(on_stage ? { on_stage } : {}),
          });
          for (const row of rows) {
            if (custom) {
              row.workspace_brief = custom;
              row.script_source = 'User-supplied advertiser facts and CTA; independent lyric options are not substituted';
              if (Array.isArray(row.components)) {
                for (const component of row.components) {
                  if (typeof component === 'object' && component !== null && component.component === 'script') {
                    component.origin = 'User-supplied advertiser facts and CTA';
                  }
                }
              }
            }
            if (lyric_source) {
              row.lyric_source = lyric_source;
              row.script_source = 'Selected server-screened lyric draft';
              if (Array.isArray(row.components)) {
                for (const component of row.components) {
                  if (typeof component === 'object' && component !== null && component.component === 'script') {
                    component.origin = `Selected screened lyric option ${lyric_source.option_id}`;
                  }
                  if (jingle_estimate) {
                    row.disclosure = 'AI-composed music with screened AI lyrics and a synthetic Azure voice; review demo, not a broadcast master.';
                  }
                }
              }
            }
            if (typeof row.file !== 'string' || isAbsolute(row.file) || row.file.includes('/') || row.file.includes('\\')) {
              throw new TypeError('Render audio filename is invalid');
            }
            await store.save_output({ run_id, owner, manifest: row, audio: await readFile(join(directory, row.file)), attempt_id });
          }
        }
        await store.set_run_status(run_id, 'completed');
        if (attempt_id) await store.finish_attempt(attempt_id, 'awaiting_reconciliation');
      } catch (error) {
        if (!(error instanceof Error)) throw error;
        // Provider diagnostics may contain credentials; only stable API errors leave this boundary.
        await store.set_run_status(run_id, 'failed_or_unknown');
        if (attempt_id) {
          await store.finish_attempt(attempt_id, 'failed_or_unknown');
          if (error instanceof DiagnosticPersistenceFailure) throw error;
          throw new HttpError(502, { message: 'Speech render failed or has unknown usage', attempt_id, status: 'failed_or_unknown' });
        }
        if (error instanceof DiagnosticPersistenceFailure) throw error;
        throw new HttpError(500, 'Offline render failed');
      }
    } finally {
      try { if (temporary) await rm(temporary, { recursive: true, force: true }); }
      finally { render_active = false; }
    }
    const result = await store.get_run(run_id, owner);
    if (!result) throw new HttpError(500, 'Render record is unavailable');
    return public_run(result);
  }
  app.post('/api/renders', ...authorized('renders.write'), async (request, response) => {
    response.json(await render_selection(parse(RenderRequest, request.body), response));
  });

  async function jingle_quote(response: Response): Promise<JingleEstimate> {
    if ((source.LYRIC_ENABLED ?? 'false').trim().toLowerCase() !== 'true') {
      throw new HttpError(409, 'AI lyrics and music are disabled.');
    }
    if (!lyric_settings() && (!options.jingle_direction || !options.score_composer)) {
      throw new HttpError(503, 'AI lyrics and music are not configured.');
    }
    const [evidence, speech_cap, speech_budget] = await paid_configuration(response, true);
    const speech = cost_for(' '.repeat(JINGLE_VOICE_MAX_CHARACTERS), evidence);
    if (speech.gt(speech_cap)) throw new HttpError(409, 'The voice estimate exceeds the server spending limit.');
    const budget = lyric_budget(source);
    const writing = lyric_allowance('jingle_write', budget).cost;
    const composing = lyric_allowance('compose', budget).cost;
    if (writing.gt(budget.per_action) || composing.gt(budget.per_action)) {
      throw new HttpError(409, 'The AI estimate exceeds the server spending limit.');
    }
    const ai = writing.plus(composing);
    const store = await storage();
    await store.check_jingle_text_budget(ai, budget.total);
    await store.check_jingle_speech_budget(speech, speech_budget);
    await store.check_user_jingle_budget(identity(response).subject, ai.plus(speech));
    return {
      model_and_safety_max_usd: ai.toFixed(), speech_max_usd: speech.toFixed(), total_max_usd: ai.plus(speech).toFixed(),
    };
  }

  app.get('/api/jingles', ...authorized('renders.read'), async (_request, response) => {
    let estimate = null;
    let unavailable_reason = null;
    try { estimate = await jingle_quote(response); }
    catch (error) {
      if (error instanceof CloudFailure) unavailable_reason = 'AI generation or its spending limits are not configured.';
      else if (error instanceof HttpError || error instanceof StorageConflict) unavailable_reason = error.message;
      else throw error;
    }
    const runs = (await (await storage()).list_runs(identity(response).subject)).flatMap(run => {
      if (run.attempt?.jingle_estimate) return [public_run(run)];
      if (run.attempt && run.attempt.status !== 'reconciled') return [public_run({ ...run, outputs: [] })];
      return [];
    });
    response.json({ estimate, unavailable_reason, runs });
  });

  app.get('/api/jingles/:id/progress', ...authorized('renders.read'), (request, response) => {
    const id = parse(z.uuid(), request.params.id);
    const actor = identity(response);
    const now = performance.now();
    const active = jingle_progress;
    if (terminal_jingle_progress && terminal_jingle_progress.expires_at <= now) terminal_jingle_progress = null;
    const matches_owner = (progress: JingleProgress | TerminalJingleProgress) =>
      progress.id === id && progress.issuer === actor.issuer && progress.subject === actor.subject;
    if (active && matches_owner(active)) {
      response.json({
        stage: active.stage,
        stage_durations_ms: active.stage_durations_ms,
        current_stage_elapsed_ms: current_jingle_stage_elapsed_ms(active, now),
        stage_diagnostics: active.stage_diagnostics,
      });
    } else if (terminal_jingle_progress && matches_owner(terminal_jingle_progress)) {
      response.json({
        stage: terminal_jingle_progress.stage,
        stage_durations_ms: terminal_jingle_progress.stage_durations_ms,
        current_stage_elapsed_ms: null,
        stage_diagnostics: terminal_jingle_progress.stage_diagnostics,
      });
    } else {
      response.json({ stage: null, stage_durations_ms: {}, current_stage_elapsed_ms: null, stage_diagnostics: {} });
    }
  });

  app.post('/api/jingles', ...authorized('renders.write'), (request, response) => trace_jingle(response, async diagnostic_id => {
    const store = await storage();
    try { await store.create_jingle_diagnostic(diagnostic_id); }
    catch {
      console.error(JSON.stringify({ scope: 'earwyrm.jingle', diagnostic_id, event: 'diagnostic_create_failed' }));
      throw new HttpError(503, 'Job diagnostics are unavailable. No generation was started.');
    }
    active_jingle_diagnostics.add(diagnostic_id);
    let current_stage: JingleStage = 'brief';
    let failure_reasons: string[] | null = null;
    let progress: JingleProgress | null = null;
    const record_step = (stage: JingleStage, summary: string) => {
      if (progress) progress.stage_diagnostics[stage] = { ...progress.stage_diagnostics[stage], summary };
    };
    const persist = async (stage: JingleStage, status: 'running' | 'completed' | 'failed') => {
      try { await store.update_jingle_diagnostic(diagnostic_id, stage, status, status === 'failed' ? failure_reasons : null); }
      catch {
        console.error(JSON.stringify({ scope: 'earwyrm.jingle', diagnostic_id, event: 'diagnostic_update_failed' }));
        throw new DiagnosticPersistenceFailure();
      }
    };
    set_jingle_provider_recorder(async entry => {
      try { await store.append_jingle_provider_event(diagnostic_id, entry); }
      catch {
        console.error(JSON.stringify({ scope: 'earwyrm.jingle', diagnostic_id, event: 'diagnostic_update_failed' }));
        throw new DiagnosticPersistenceFailure();
      }
      if (progress) {
        const previous = progress.stage_diagnostics[entry.stage];
        progress.stage_diagnostics[entry.stage] = {
          ...previous,
          provider_calls: (previous?.provider_calls ?? 0) + 1,
          last_operation: entry.operation,
          last_http_status: entry.http_status,
          error_code: entry.error_code,
        };
      }
    });
    try {
    const { description, progress_id, pronunciation_hints } = parse(z.strictObject({
      description: JingleDescription, progress_id: z.uuid().optional(),
      pronunciation_hints: z.string().max(2000).optional(),
    }), request.body);
    if (IMITATION.test(description)) throw new HttpError(422, 'Describe an original mood or genre without asking to imitate an artist or song.');
    if (jingle_active || render_active || lyrics_active) throw new HttpError(409, 'Another generation is in progress. Try again when it finishes.');
    jingle_active = true;
    terminal_jingle_progress = null;
    const started_at = performance.now();
    progress = progress_id === undefined ? null : {
      id: progress_id, ...identity(response), stage: 'brief', stage_started_at: started_at, stage_durations_ms: {}, stage_diagnostics: {},
    };
    jingle_progress = progress;
    const set_stage = async (stage: JingleStage) => {
      current_stage = stage;
      set_jingle_diagnostic_stage(stage);
      if (progress) transition_jingle_stage(progress, stage, performance.now());
      await persist(stage, 'running');
    };
    try {
      const estimate = await jingle_quote(response);
      const backend = await paid_lyric_backend('jingle_write', identity(response).subject);
      record_step('brief', 'AI, Speech and user budget checks passed.');
      await set_stage('lyrics');
      const direction = parse(JingleDirection, await (options.jingle_direction
        ? options.jingle_direction(description)
        : backend instanceof AzureLyricBackend
          ? backend.extract_direction(description)
          : Promise.reject(new CloudFailure('missing_jingle_direction_adapter'))));
      const { name, offer, cta, suggested_cta, tone } = direction;
      if (!name || ![name, offer, cta].every(value => value === null || description.includes(value))) {
        throw new HttpError(422, 'Include the business or product name and any exact words you want to hear.');
      }
      const closing_line = cta ?? suggested_cta;
      if (!closing_line) throw new HttpError(422, 'The AI could not suggest a closing line. Include an exact call to action in your description.');
      const normalized = BriefDetails.safeParse({
        name, tone, offer: offer ?? 'Not specified', location: 'Not specified',
        contact_details: { email: 'Not specified', phone: 'Not specified' },
        approved_claims: [offer ?? name],
        cta: closing_line,
      });
      if (!normalized.success) throw new HttpError(422, 'Use a shorter business name or call to action.');
      let custom: CustomBrief;
      try { custom = create_custom_brief(normalized.data); }
      catch (error) {
        if (error instanceof z.ZodError) throw new HttpError(422, 'Use a shorter description and spell out numbers or symbols in the name and call to action.');
        throw error;
      }
      let pronunciations: LyricRequest['pronunciations'];
      try { pronunciations = brand_pronunciations(name, pronunciation_hints ?? ''); }
      catch (error) {
        if (!(error instanceof LyricRuleError)) throw error;
        failure_reasons = ['invalid_pronunciation_hint'];
        jingle_diagnostic({ event: 'request_failed', reason: 'invalid_pronunciation_hint' });
        throw new HttpError(422, 'Use pronunciation hints like brandword = spoken words, one per line, with familiar English words and only words from the business name.');
      }
      const lyric_request = LyricRequest.parse({ ...custom, product_path: 'spoken', pronunciations, creative_direction: description });
      await set_stage('lyrics');
      const lyrics = await new LyricWriter(backend, 'browser_jingle', source).write(lyric_request, () => set_stage('safety'));
      record_step('lyrics', `${lyrics.attempts} writing attempts; outcome: ${lyrics.status}.`);
      const owner = identity(response).subject;
      if (lyrics.status !== 'accepted') {
        failure_reasons = [...new Set(lyrics.reasons.map(safe_jingle_reason))].slice(0, 8);
        if (lyrics.reasons.includes('fixed_lyric_format')) throw new HttpError(422, 'The business name and closing line must be single lines without leading or trailing spaces and fit within 400 characters after punctuation normalization. Your exact wording was not changed.');
        if (lyrics.reasons.includes('fixed_pronunciation_required')) throw new HttpError(422, 'The dictionary does not contain a word in the business name or closing line. Add a pronunciation hint for a brand word, or explicitly supply a spoken spelling in your description. Your exact wording was not changed.');
        if (lyrics.reasons.includes('cta_meter')) throw new HttpError(422, 'The exact closing line cannot fit: spoken closing lines must contain one to twenty syllables. Shorten it explicitly or leave the call to action open. Your wording was not changed.');
        if (lyrics.reasons.includes('cta_brand_count')) throw new HttpError(422, 'The closing line repeats the business name more than twice. Supply different exact wording or leave the call to action open.');
        if (lyrics.status === 'retry_exhausted') {
          throw new HttpError(503, "We couldn't finish writing your lyrics this time. Please try again. You don't need to change your description.");
        }
        if (lyrics.status === 'unavailable') {
          throw new HttpError(503, `The lyric service could not complete generation: ${explain_lyric_failure(lyrics.reasons)}. No jingle was generated.`);
        }
        if (lyrics.status === 'human_review_required') {
          throw new HttpError(422, `The lyrics need human review before a jingle can be made: ${explain_lyric_failure(lyrics.reasons)}.`);
        }
        throw new HttpError(422, `The lyrics were stopped by a generation check: ${explain_lyric_failure(lyrics.reasons)}. No jingle was generated. Revise the description or wording and try again.`);
      }
      const saved = await store.save_lyric_option(owner, lyric_request, lyrics);
      const speech_characters = normalize_spoken_text(lyrics.output!.lyrics).length;
      record_step('safety', 'Moderation and protected-material checks passed.');
      const brief_id = custom.brief.brief_id;
      const selection = { brief_ids: [brief_id], custom_briefs: [custom] };
      await set_stage('score');
      const score = await compose_score({ ...selection, option_id: saved.option_id, confirm_paid_generation: true }, response, true, async () => {
        record_step('score', 'Score received and committed; fitting notes to accepted lyrics.');
        await set_stage('backing');
      });
      if (score.status !== 200) {
        failure_reasons = [safe_jingle_reason(score.body.code)];
        await set_stage(score.body.code === 'provider_outcome_unknown' ? 'score' : 'backing');
        throw new HttpError(score.status, score.body.detail);
      }
      record_step('backing', `Instrumental track ready; composition ${score.body.job_id}.`);
      const result = await render_selection({
        ...selection, mode: 'azure',
        lyric_selections: [{ brief_id, option_id: saved.option_id }],
        composition_selections: [{ brief_id, job_id: score.body.job_id }],
      }, response, estimate, async stage => {
        if (stage === 'voice') record_step('voice', `Speech input: ${speech_characters} characters.`);
        else record_step('voice', `Speech synthesis completed; ${speech_characters} input characters.`);
        await set_stage(stage);
      });
      record_step('mix', `${result.outputs.length} audio versions saved.`);
      await persist(current_stage, 'completed');
      response.json(result);
    } catch (error) {
      const reasons = error instanceof CloudFailure ? [safe_jingle_reason(error.code)] : failure_reasons;
      const previous_summary = progress?.stage_diagnostics[current_stage]?.summary;
      const failure_summary = reasons?.length
        ? `Generation stopped: ${reasons.join(', ')}.`
        : 'Generation stopped at this step; see the request error and diagnostic ID.';
      record_step(current_stage, previous_summary ? `${previous_summary} ${failure_summary}` : failure_summary);
      if (error instanceof CloudFailure) {
        failure_reasons = [safe_jingle_reason(error.code)];
        jingle_diagnostic({ event: 'request_failed', reason: error.code });
        throw new HttpError(503, `AI generation could not complete while ${stage_labels[current_stage]}: ${explain_lyric_failure([error.code])}. No fallback audio was generated.`);
      }
      if (!(error instanceof HttpError) && !(error instanceof z.ZodError) &&
          !(error instanceof StorageConflict) && !(error instanceof StorageAccessDenied)) {
        jingle_diagnostic({ event: 'request_failed', reason: 'unexpected_error' });
      }
      throw error;
    } finally {
      if (progress) {
        const now = performance.now();
        finish_jingle_stage(progress, now);
        terminal_jingle_progress = {
          id: progress.id,
          issuer: progress.issuer,
          subject: progress.subject,
          stage: progress.stage,
          stage_durations_ms: { ...progress.stage_durations_ms },
          stage_diagnostics: { ...progress.stage_diagnostics },
          expires_at: now + 60_000,
        };
      }
      jingle_progress = null;
      jingle_active = false;
    }
    } catch (error) {
      let persistence_failed = error instanceof DiagnosticPersistenceFailure;
      if (!persistence_failed) {
        try { await persist(current_stage, 'failed'); }
        catch (failure) {
          if (!(failure instanceof DiagnosticPersistenceFailure)) throw failure;
          persistence_failed = true;
        }
      }
      if (persistence_failed) throw new HttpError(503, 'Job diagnostics could not be saved. Generation may have incurred costs or produced results; do not retry before checking with an administrator.');
      throw error;
    } finally {
      active_jingle_diagnostics.delete(diagnostic_id);
    }
  }));
  app.get('/api/renders/:run_id', ...authorized('renders.read'), async (request, response) => {
    const run = await (await storage()).get_run(String(request.params.run_id), identity(response).subject);
    if (!run) throw new HttpError(404, 'Render run was not found');
    response.json(public_run(run));
  });
  app.get('/api/renders', ...authorized('renders.read'), async (_request, response) => {
    response.json({ runs: (await (await storage()).list_runs(identity(response).subject)).map(public_run) });
  });
  app.get('/api/outputs', ...authorized('renders.read'), async (_request, response) => {
    response.json({ outputs: (await (await storage()).list_outputs(identity(response).subject)).map(public_output) });
  });
  app.get('/api/poc/status', ...authorized('renders.read'), async (_request, response) => {
    const outputs = await (await storage()).list_outputs(identity(response).subject);
    const brief_ids = new Set([...load_inputs().map(([brief]) => brief.brief_id), ...outputs.map(output => output.brief_id)]);
    const briefs = [...brief_ids].map(brief_id => {
      const rows = outputs.filter(row => row.brief_id === brief_id);
      return { brief_id, status: aggregate_status(rows.map(output_status)), outputs: rows.map(public_output) };
    });
    response.json({ status: aggregate_status(briefs.map(brief => brief.status)), briefs });
  });
  app.get('/api/outputs/:output_id/audio', ...authorized('outputs.read'), async (request, response, next) => {
    const store = await storage();
    const output = await store.get_output(String(request.params.output_id), identity(response).subject);
    if (!output) throw new HttpError(404, 'Output was not found');
    const path = await store.audio_path(output);
    try { if (!(await stat(path)).isFile()) throw new HttpError(404, 'Output audio was not found'); }
    catch (error) {
      if (error instanceof Error && 'code' in error && error.code === 'ENOENT') throw new HttpError(404, 'Output audio was not found');
      throw error;
    }
    response.type('audio/wav').set('Content-Disposition', `attachment; filename="${output.output_id}.wav"`);
    response.sendFile(path, { cacheControl: false, dotfiles: 'allow' }, error => {
      if (!error) return;
      if ('statusCode' in error && error.statusCode === 404) next(new HttpError(404, 'Output audio was not found'));
      else next(error);
    });
  });
  app.get('/api/outputs/:output_id/evidence', ...authorized('outputs.read'), async (request, response) => {
    const output = await (await storage()).get_output(String(request.params.output_id), identity(response).subject);
    if (!output) throw new HttpError(404, 'Output was not found');
    const attempt = output.attempt;
    response.json({
      output_id: output.output_id, status: output_status(output), manifest: output.manifest, evaluation: output.evaluation,
      attempt: attempt ? {
        attempt_id: attempt.attempt_id, status: attempt.status, estimated_cost_usd: attempt.estimated_cost_usd,
        actual_cost_usd: attempt.actual_cost_usd, reconciliation_reference: attempt.reconciliation_reference, evidence: attempt.evidence,
      } : null,
    });
  });
  app.post('/api/outputs/:output_id/evaluation', ...authorized('evaluations.write'), async (request, response) => {
    const submission = parse(EvaluationSubmission, request.body);
    if (!ALLOWED_RATINGS.has(submission.self_rating)) throw new HttpError(422, 'Invalid usability rating');
    const store = await storage();
    const owner = identity(response).subject;
    const output_id = String(request.params.output_id);
    const output = await store.get_output(output_id, owner);
    if (!output) throw new HttpError(404, 'Output was not found');
    const custom = output.manifest.workspace_brief === undefined ? null : validate_custom_brief(output.manifest.workspace_brief);
    const answer = custom
      ? { expected_brand: custom.brief.name, expected_cta: custom.cta, accepted_cta_variants: [] }
      : expected_answers().find(answer => answer.brief_id === output.brief_id);
    if (!answer) throw new HttpError(503, 'Evaluation data is unavailable');
    const brand_match = normalize_answer(submission.brand_transcription) === normalize_answer(answer.expected_brand);
    const cta_match = [answer.expected_cta, ...answer.accepted_cta_variants].some(value => normalize_answer(value) === normalize_answer(submission.cta_transcription));
    let saved: boolean;
    try { saved = await store.save_evaluation({ output_id, owner, ...submission, brand_match, cta_match }); }
    catch (error) { if (error instanceof StorageNotFound) throw new HttpError(404, 'Output was not found'); throw error; }
    if (!saved) throw new HttpError(409, 'Evaluation is immutable after submission');
    const evaluated = await store.get_output(output_id, owner);
    if (!evaluated) throw new HttpError(404, 'Output was not found');
    response.json({ output_id, brand_match, cta_match, self_rating: submission.self_rating, status: output_status(evaluated) });
  });
  app.post('/api/attempts/:attempt_id/reconcile', ...authorized('renders.write'), async (request, response) => {
    const submission = parse(ReconciliationSubmission, request.body);
    const actual_cost_usd = decimal(submission.actual_cost_usd);
    const ai_actual_cost_usd = submission.ai_actual_cost_usd === undefined ? undefined : decimal(submission.ai_actual_cost_usd);
    const evidence_reference = submission.evidence_reference.trim();
    if (!evidence_reference) throw new HttpError(422, 'Evidence reference is required');
    if (render_active) throw new HttpError(409, 'A paid render is active');
    render_active = true;
    try {
      const attempt = await (await storage()).reconcile_attempt({
        attempt_id: String(request.params.attempt_id), owner: identity(response).subject, actual_cost_usd, evidence_reference, ai_actual_cost_usd,
      });
      response.json({ attempt_id: attempt.attempt_id, status: attempt.status, actual_cost_usd: attempt.actual_cost_usd, reconciliation_reference: attempt.reconciliation_reference });
    } catch (error) {
      if (error instanceof StorageNotFound) throw new HttpError(404, 'Paid attempt was not found');
      throw error;
    } finally { render_active = false; }
  });
  app.post('/api/admin/score-reservations/reconcile', ...authorized('renders.write'), async (request, response) => {
    const submission = parse(ScoreReconciliationSubmission, request.body);
    const { issuer, subject } = identity(response);
    const store = await storage();
    const operator = await store.get_user(issuer, subject);
    if (!operator?.admin) throw new HttpError(403, 'Application administrator access is required');
    try {
      await store.reconcile_score_compose(
        submission.owner, submission.logical_job_id, submission.evidence_reference, submission.confirmed_submission_stopped,
      );
    } catch (error) {
      if (error instanceof StorageNotFound) throw new HttpError(404, 'Score reservation was not found');
      if (error instanceof StorageConflict) throw new HttpError(409, error.message);
      if (error instanceof TypeError) throw new HttpError(422, error.message);
      throw error;
    }
    response.json({ logical_job_id: submission.logical_job_id, status: 'confirmed_not_accepted', retryable: true });
  });

  // Resolve real paths before serving to match StaticFiles' symlink containment policy.
  app.use(async (request, response, next) => {
    if (!['GET', 'HEAD'].includes(request.method)) {
      response.set('Allow', 'GET, HEAD').status(405).json({ detail: 'Method Not Allowed' }); return;
    }
    try {
      const root = await realpath(STATIC_ROOT);
      const candidate = await realpath(resolve(root, `.${decodeURIComponent(request.path)}`));
      const child = relative(root, candidate);
      if (child === '..' || child.startsWith(`..${sep}`) || isAbsolute(child)) throw new HttpError(404, 'Not Found');
      if ((await stat(candidate)).isDirectory()) {
        const index = await realpath(join(candidate, 'index.html'));
        const index_child = relative(root, index);
        if (index_child === '..' || index_child.startsWith(`..${sep}`) || isAbsolute(index_child)) throw new HttpError(404, 'Not Found');
        if (!request.path.endsWith('/')) {
          response.redirect(307, `${request.path}/${request.url.slice(request.path.length)}`); return;
        }
      }
      next();
    } catch (error) {
      if (error instanceof URIError || error instanceof Error && 'code' in error && ['ENOENT', 'ENOTDIR'].includes(String(error.code))) {
        next(new HttpError(404, 'Not Found')); return;
      }
      next(error);
    }
  });
  app.use(express.static(STATIC_ROOT, { dotfiles: 'allow', fallthrough: true, redirect: false, cacheControl: false }));
  app.use((_request, response) => { response.status(404).json({ detail: 'Not Found' }); });
  const errors: ErrorRequestHandler = (error: unknown, _request, response, next) => {
    if (response.headersSent) { next(error); return; }
    if (error instanceof HttpError) { response.status(error.status).json({ detail: error.detail }); return; }
    if (error instanceof z.ZodError) {
      response.status(422).json({ detail: error.issues.map(issue => issue.message).join('; ') }); return;
    }
    if (error instanceof StorageAccessDenied) { response.status(403).json({ detail: error.message }); return; }
    if (error instanceof PreviewQuotaExceeded) { response.status(429).json({ detail: error.message }); return; }
    if (error instanceof StorageConflict) { response.status(409).json({ detail: error.message }); return; }
    if (error instanceof JingleToolError) { response.status(503).json({ detail: 'Composition artifacts are unavailable' }); return; }
    if (error instanceof StoreNotInitialized || is_storage_error(error)) {
      response.status(503).json({ detail: 'Persistent storage is unavailable' }); return;
    }
    if (error instanceof SyntaxError && 'body' in error) { response.status(422).json({ detail: 'Invalid JSON body' }); return; }
    if (error instanceof Error && 'type' in error && error.type === 'entity.too.large') { response.status(413).json({ detail: 'Request body is too large' }); return; }
    // Express' default error handler prints diagnostics; unknown failures must stay non-secret.
    response.status(500).json({ detail: 'Internal Server Error' });
  };
  app.use(errors);
  return app;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const port = Number(process.env.PORT ?? '8001');
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new RangeError('PORT must be a TCP port');
  create_app().listen(port, process.env.HOST ?? 'localhost');
}
