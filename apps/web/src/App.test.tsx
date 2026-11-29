import '@testing-library/jest-dom/vitest'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import type { AccessRequestStatus, JingleDiagnostic, JingleHistory, JingleProgress } from './types'

const account = { homeAccountId: 'home', environment: 'example.test', tenantId: 'tenant', username: 'operator@example.test', localAccountId: 'local' }
const estimate = { model_and_safety_max_usd: '0.03', speech_max_usd: '0.02', total_max_usd: '0.05' }
const output = {
  output_id: 'output-1', run_id: 'run-1', brief_id: 'brief-1', variant: 'spoken',
  duration_seconds: 12, render_seconds: 1, numeric_gates: {}, components: [],
  azure_usage: {}, evaluation: null, status: 'Pending',
  audio_url: '/api/outputs/output-1/audio', evidence_url: '/api/outputs/output-1/evidence',
}
const run = {
  run_id: 'run-1', mode: 'azure', brief_ids: ['brief-1'], status: 'completed',
  created_at: '2026-11-18T12:00:00Z', outputs: [output],
  attempt: { attempt_id: 'attempt-1', status: 'awaiting_reconciliation', estimated_cost_usd: '0.02', actual_cost_usd: null, jingle_estimate: estimate, jingle_ai_actual_cost_usd: null },
}

function installMocks(options: {
  denied?: boolean
  status?: AccessRequestStatus
  admin?: boolean
  history?: JingleHistory
  failDecision?: boolean
  failGenerate?: boolean
  waitForGeneration?: Promise<void>
  progressStage?: () => string | null
  progressSnapshot?: (generated: boolean) => JingleProgress
  failRefreshAfterGenerate?: boolean
  email?: string | null
  failBudgetLoad?: boolean
  incompleteUsage?: boolean
  diagnosticResponse?: 'found' | 'missing' | 'error'
  diagnosticStatus?: JingleDiagnostic['status']
  diagnosticReasons?: JingleDiagnostic['failure_reasons']
  providerEvents?: JingleDiagnostic['provider_events']
  noProviderEvents?: boolean
  waitForDiagnostic?: Promise<void>
} = {}) {
  let denied = Boolean(options.denied)
  let status = options.status ?? 'none'
  let history: JingleHistory = options.history ?? { generation_available: true, estimate, unavailable_reason: null, estimate_unavailable_reason: null, runs: [] }
  let generated = false
  let requests = [{ request_id: 'request-1', subject: 'requester-1', email: options.email === undefined ? 'requester@example.test' : options.email, created_at: '2026-11-18T12:00:00Z' }]
  const users = [
    { issuer: 'https://identity.example.test/tenant/v2.0', subject: 'existing-user', enabled: true, admin: true, paid_speech: true },
    { issuer: 'https://identity.example.test/tenant/v2.0', subject: 'current-user', enabled: true, admin: true, paid_speech: true },
  ]
  const balance = {
    budget_enforced: false, limit_usd: null, charged_usd: '1.25', remaining_usd: null,
    estimated_usage_usd: '1.25', known_estimated_usage_usd: '1.25', unknown_estimate_count: 0,
    lyric_reserved_usd: '0.62', lyric_actual_usd: '0.05',
  }
  const budgets = {
    text: { ...balance, estimated_usage_usd: options.incompleteUsage ? null : '1', known_estimated_usage_usd: '1',
      unknown_estimate_count: options.incompleteUsage ? 2 : 0 },
    speech: { ...balance, estimated_usage_usd: '0.25' },
    actuals: { speech_usd: '0.1', ai_usd: '0', unreconciled_speech_attempts: 1 },
    unattributed_text_usd: '0.5',
    lyric_reservations: [],
    users: users.map(user => ({ issuer: user.issuer, subject: user.subject, ...balance })),
  }
  const logoutPopup = vi.fn(async () => undefined)
  class Client {
    activeAccount: typeof account | null = null
    initialize = vi.fn(async () => undefined)
    handleRedirectPromise = vi.fn(async () => null)
    getActiveAccount = () => this.activeAccount
    getAllAccounts = () => this.activeAccount ? [this.activeAccount] : []
    setActiveAccount = (next: typeof account | null) => { this.activeAccount = next }
    loginPopup = vi.fn(async () => ({ account }))
    logoutPopup = logoutPopup
    acquireTokenSilent = vi.fn(async () => ({ accessToken: 'test-access-token' }))
    acquireTokenPopup = vi.fn(async () => ({ accessToken: 'test-access-token' }))
  }
  Object.defineProperty(window, 'msal', { configurable: true, value: {
    PublicClientApplication: Client, BrowserCacheLocation: { SessionStorage: 'sessionStorage' },
    InteractionRequiredAuthError: class extends Error {},
  } })
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = new URL(String(input), window.location.origin).pathname
    if (path === '/api/config') return Response.json({ setup_status: 'ready', client_id: 'client', authority: 'https://identity.example.test/tenant', scope_prefix: 'api://service' })
    if (path === '/api/identity') return Response.json({ issuer: users[0]!.issuer, subject: 'current-user' })
    if (path === '/api/access') {
      if (denied) return Response.json({ detail: 'Application access denied' }, { status: 403 })
      return Response.json({ issuer: users[0]!.issuer, subject: 'current-user', admin: options.admin !== false, paid_speech: false })
    }
    if (path === '/api/budget') return Response.json({ detail: 'Retired test dependency' }, { status: 503 })
    if (path === '/api/admin/budgets') {
      if (init?.method === 'PUT') return Response.json({ detail: 'Budget limits retired' }, { status: 410 })
      if (options.failBudgetLoad) return Response.json({ detail: 'Persistent storage is unavailable' }, { status: 503 })
      return Response.json(budgets)
    }
    if (path === '/api/access-requests') {
      if (init?.method === 'POST') status = 'pending'
      else if (status === 'approved') denied = false
      return Response.json({ status })
    }
    if (path === '/api/jingles') {
      if (init?.method === 'POST') {
        await options.waitForGeneration
        generated = true
        history = { generation_available: true, estimate: null, unavailable_reason: null, estimate_unavailable_reason: 'Pricing unavailable', runs: [run] }
        return options.failGenerate ? Response.json({ detail: 'Provider failed' }, {
          status: 502, headers: { 'X-Earwyrm-Diagnostic-Id': 'a08940a6-6b20-42b0-98ab-66b98b51e013' },
        }) : Response.json(run)
      }
      if (generated && options.failRefreshAfterGenerate) return Response.json({ detail: 'Status unavailable' }, { status: 503 })
      return Response.json(history)
    }
    if (/^\/api\/jingles\/[^/]+\/progress$/.test(path)) {
      const progress = options.progressSnapshot?.(generated)
      if (progress) return Response.json(progress)
      if (!options.progressStage) return Response.json({ detail: 'Unavailable' }, { status: 503 })
      return Response.json({ stage: options.progressStage(), stage_durations_ms: {}, current_stage_elapsed_ms: null })
    }
    if (path === '/api/attempts/attempt-1/reconcile') {
      history = { generation_available: true, estimate, unavailable_reason: null, estimate_unavailable_reason: null, runs: [{ ...run, attempt: { ...run.attempt, status: 'reconciled', actual_cost_usd: '0.015', jingle_ai_actual_cost_usd: '0.025' } }] }
      return Response.json({ status: 'reconciled' })
    }
    if (path === '/api/outputs/output-1/audio') return new Response(new Blob(['audio'], { type: 'audio/wav' }))
    if (path === '/api/outputs/output-1/evidence') return Response.json({ source: 'AI' })
    if (path === '/api/outputs/output-1/evaluation') return Response.json({ status: 'Pass' })
    if (path === '/api/admin/users') return Response.json(init?.method === 'PUT' ? { status: 'updated' } : { users })
    if (path === '/api/admin/access-requests') return Response.json({ requests })
    if (path.startsWith('/api/admin/jingle-diagnostics/')) {
      await options.waitForDiagnostic
      if (options.diagnosticResponse === 'missing') return Response.json({ detail: 'Not found' }, { status: 404 })
      if (options.diagnosticResponse === 'error') return Response.json({ detail: 'Storage unavailable' }, { status: 503 })
      return Response.json({
        diagnostic_id: 'a08940a6-6b20-42b0-98ab-66b98b51e013',
        stage: 'voice', status: options.diagnosticStatus ?? 'outcome_unknown', created_at: '2026-11-18T12:00:00Z', updated_at: '2026-11-18T12:01:00Z',
        failure_reasons: options.diagnosticReasons ?? null,
        provider_events: options.noProviderEvents ? [] : options.providerEvents ?? [{ stage: 'score', operation: 'compose_score', http_status: 400, error_code: 'unsupported_parameter', parameter: 'max_completion_tokens', request_id: null }],
      })

    }
    if (path === '/api/admin/access-requests/request-1/decision') {
      const request = requests[0]
      requests = []
      if (options.failDecision) return Response.json({ detail: 'The request was already decided' }, { status: 409 })
      if (request && JSON.parse(String(init?.body)).decision === 'approved') users.push({ issuer: users[0]!.issuer, subject: request.subject, enabled: true, admin: false, paid_speech: false })
      return Response.json({ status: 'saved' })
    }
    return Response.json({ detail: `Unexpected request: ${path}` }, { status: 404 })
  })
  vi.stubGlobal('fetch', fetchMock)
  return { fetchMock, logoutPopup }
}

async function signIn(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole('button', { name: 'Sign in with Entra External ID' }))
}

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  Reflect.deleteProperty(window, 'msal')
})

describe('Jingle workspace', () => {
  it('allows unpriced generation despite historical unknown usage but blocks an active submission', async () => {
    const user = userEvent.setup()
    let finish!: () => void
    const pending = new Promise<void>(resolve => { finish = resolve })
    const unpriced = { ...run, attempt: { ...run.attempt, jingle: true, jingle_estimate: null, estimated_cost_usd: null, status: 'failed_or_unknown' } }
    const { fetchMock } = installMocks({ history: {
      generation_available: true, estimate: null, unavailable_reason: null, estimate_unavailable_reason: 'Pricing unavailable', runs: [unpriced],
    }, waitForGeneration: pending })
    render(<App />)
    await signIn(user)
    expect(await screen.findByText('Estimated cost: Unavailable · Speech estimate after generation: Unavailable')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Load protected audio' })).toBeVisible()
    await user.type(screen.getByLabelText('Describe your jingle'), 'An original bike shop ad')
    const generate = screen.getByRole('button', { name: 'Generate jingle' })
    expect(generate).toBeEnabled()
    await user.click(generate)
    expect(generate).toBeDisabled()
    await user.click(generate)
    expect(fetchMock.mock.calls.filter(([input, init]) => String(input).endsWith('/api/jingles') && init?.method === 'POST')).toHaveLength(1)
    finish()
    await waitFor(() => expect(screen.getByLabelText('Describe your jingle')).toHaveValue(''))
    await user.type(screen.getByLabelText('Describe your jingle'), 'Another original bike shop ad')
    await waitFor(() => expect(generate).toBeEnabled())
  })

  it.each([
    ['0', '0.00'],
    ['0.000000000001', '0.01'],
    ['0.070000000000', '0.07'],
    ['0.999999999999', '1.00'],
    ['1.230000000001', '1.24'],
  ])('rounds the displayed estimate %s up to %s without changing recorded actuals', async (raw, displayed) => {
    const user = userEvent.setup()
    const preciseEstimate = { model_and_safety_max_usd: raw, speech_max_usd: raw, total_max_usd: raw }
    installMocks({ history: {
      generation_available: true, estimate: preciseEstimate, unavailable_reason: null, estimate_unavailable_reason: null,
      runs: [{ ...run, attempt: { ...run.attempt, jingle_estimate: preciseEstimate, estimated_cost_usd: raw, actual_cost_usd: '0.015', jingle_ai_actual_cost_usd: '0.025' } }],
    } })
    render(<App />)
    await signIn(user)
    expect(await screen.findByText(`Estimated cost: $${displayed}`)).toBeVisible()
    expect(screen.getByText(`AI and safety: $${displayed} · Speech: $${displayed}. Hosting is not included.`)).toBeVisible()
    expect(screen.getByText(`Estimated cost: $${displayed} · Speech estimate after generation: $${displayed}`)).toBeVisible()
    await user.click(screen.getByText('Attempt attempt-1 · awaiting_reconciliation'))
    expect(screen.getByText(`Speech estimate: $${displayed}`)).toBeVisible()
    expect(screen.getByText('Actual cost: $0.040 (AI services and Speech; hosting excluded)')).toBeVisible()
  })

  it('creates one paid jingle directly from text and plays protected audio', async () => {
    const user = userEvent.setup()
    const { fetchMock } = installMocks()
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:audio'), revokeObjectURL: vi.fn() }))
    render(<App />)
    await signIn(user)
    expect(await screen.findByText('Estimated cost: $0.05')).toBeVisible()
    expect(screen.getByText(/Generate starts paid provider calls/)).toBeVisible()
    const prompt = screen.getByLabelText('Describe your jingle')
    expect(prompt).toHaveAttribute('maxLength', '400')
    await user.type(prompt, 'A cheerful bike shop jingle')
    await user.click(screen.getByRole('button', { name: 'Generate jingle' }))
    const request = fetchMock.mock.calls.find(([input, init]) => String(input).endsWith('/api/jingles') && init?.method === 'POST')
    expect(JSON.parse(String(request?.[1]?.body))).toEqual({
      description: 'A cheerful bike shop jingle', progress_id: expect.stringMatching(/^[a-f0-9-]{36}$/),
    })
    expect(new Headers(request?.[1]?.headers).get('Authorization')).toBe('Bearer test-access-token')
    expect(await screen.findByText('Actual cost: Pending or unknown')).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Load protected audio' }))
    expect(await screen.findByLabelText('spoken audio for run-1')).toHaveAttribute('src', 'blob:audio')
    expect(fetchMock.mock.calls.some(([input]) => String(input).endsWith('/api/renders/estimate'))).toBe(false)
  })

  it('highlights only reported stages and keeps the last reported step on failure', async () => {
    const user = userEvent.setup()
    let finish!: () => void
    const pending = new Promise<void>(resolve => { finish = resolve })
    let stage = 'lyrics'
    let revisitedLyrics = false
    installMocks({
      waitForGeneration: pending,
      progressStage: () => stage,
      progressSnapshot: generated => {
        if (generated) return {
          stage: 'safety', stage_durations_ms: { brief: 1800, lyrics: 2200, safety: 1500 }, current_stage_elapsed_ms: null,
          stage_diagnostics: {
            lyrics: { summary: '2 writing attempts; outcome: accepted.' },
            safety: { summary: 'Generation stopped: moderation_rejected.', provider_calls: 2, last_operation: 'moderation', last_http_status: 400, error_code: 'content_filter' },
          },
        }
        if (stage === 'lyrics') {
          return revisitedLyrics
            ? { stage: 'lyrics', stage_durations_ms: { brief: 1800, lyrics: 2200 }, current_stage_elapsed_ms: 700 }
            : {
              stage: 'lyrics', stage_durations_ms: { brief: 1800, lyrics: 900 }, current_stage_elapsed_ms: 1300,
              stage_diagnostics: { lyrics: { provider_calls: 3, last_operation: 'generate', last_http_status: 200 } },
            }
        }
        return { stage: 'safety', stage_durations_ms: { brief: 1800, lyrics: 2200, safety: 400 }, current_stage_elapsed_ms: 600 }
      },
      failGenerate: true,
    })
    render(<App />)
    await signIn(user)
    await user.type(await screen.findByLabelText('Describe your jingle'), 'Bike shop')
    await user.click(screen.getByRole('button', { name: 'Generate jingle' }))
    const list = screen.getByRole('list', { name: 'How your jingle gets made' })
    const [brief, lyrics, safety, score] = within(list).getAllByRole('listitem')
    await waitFor(() => expect(lyrics).toHaveAttribute('aria-current', 'step'))
    expect(brief).toHaveTextContent('Done')
    expect(brief).toHaveTextContent('Duration: 1.8s')
    expect(lyrics).toHaveTextContent('Elapsed: 2.2s')
    await user.click(within(lyrics!).getByText('Step diagnostics'))
    expect(within(lyrics!).getByText('Recorded provider calls: 3')).toBeVisible()
    expect(within(lyrics!).getByText('Last HTTP status: 200')).toBeVisible()
    await user.click(within(brief!).getByText('Step diagnostics'))
    expect(within(brief!).getByText('Step diagnostics unavailable.')).toBeVisible()
    expect(safety).not.toHaveAttribute('aria-current')
    stage = 'safety'
    await waitFor(() => expect(safety).toHaveAttribute('aria-current', 'step'))
    expect(safety).toHaveTextContent('Elapsed: 1s')
    expect(screen.getByText('Step 3 of 7: Screen the lyrics.')).toBeVisible()
    revisitedLyrics = true
    stage = 'lyrics'
    await waitFor(() => expect(lyrics).toHaveAttribute('aria-current', 'step'))
    expect(lyrics).toHaveTextContent('Elapsed: 2.9s')
    expect(safety).toHaveTextContent('Done')
    stage = 'safety'
    await waitFor(() => expect(safety).toHaveAttribute('aria-current', 'step'))
    finish()
    expect(await screen.findByRole('alert')).toHaveTextContent('Provider failed')
    expect(screen.getByRole('alert')).toHaveTextContent('Diagnostic ID: a08940a6-6b20-42b0-98ab-66b98b51e013')
    expect(screen.getByText('Generating jingle failed.')).toBeVisible()
    expect(safety).toHaveTextContent('Last reported')
    expect(safety).toHaveTextContent('Duration: 1.5s')
    await user.click(within(safety!).getByText('Step diagnostics'))
    expect(within(safety!).getByText('Generation stopped: moderation_rejected.')).toBeVisible()
    expect(safety).toHaveTextContent('Provider error code: content_filter')
    expect(lyrics).toHaveTextContent('2 writing attempts; outcome: accepted.')
    expect(safety).not.toHaveAttribute('aria-current')
    expect(score).not.toHaveTextContent('Done')
    expect(score).toHaveTextContent('Not reached')
  })

  it('shows final success timing and labels reached steps with missing timing as unavailable', async () => {
    const user = userEvent.setup()
    let finish!: () => void
    const pending = new Promise<void>(resolve => { finish = resolve })
    installMocks({
      waitForGeneration: pending,
      progressSnapshot: generated => generated
        ? {
          stage: 'mix',
          stage_durations_ms: { brief: 1800, lyrics: 2200, safety: 1000, score: 2500, backing: 5000, mix: 4800 },
          current_stage_elapsed_ms: null,
          stage_diagnostics: { mix: { summary: '2 audio versions saved.' } },
        }
        : {
          stage: 'voice',
          stage_durations_ms: { brief: 1800, lyrics: 2200, safety: 1000, score: 2500, backing: 5000 },
          current_stage_elapsed_ms: 1500,
        },
    })
    render(<App />)
    await signIn(user)
    await user.type(await screen.findByLabelText('Describe your jingle'), 'Bike shop')
    await user.click(screen.getByRole('button', { name: 'Generate jingle' }))
    const list = screen.getByRole('list', { name: 'How your jingle gets made' })
    const [, , , , , voice, mix] = within(list).getAllByRole('listitem')
    await waitFor(() => expect(voice).toHaveAttribute('aria-current', 'step'))
    expect(voice).toHaveTextContent('Elapsed: 1.5s')
    finish()
    expect(await screen.findByText('Jingle generated. Review and listen below.')).toBeVisible()
    expect(mix).toHaveTextContent('Duration: 4.8s')
    await user.click(within(mix!).getByText('Step diagnostics'))
    expect(within(mix!).getByText('2 audio versions saved.')).toBeVisible()
    expect(voice).toHaveTextContent('Timing unavailable')
  })

  it('refreshes history on failure without resubmitting or losing the prompt', async () => {
    const user = userEvent.setup()
    const { fetchMock } = installMocks({ failGenerate: true })
    render(<App />)
    await signIn(user)
    await user.type(await screen.findByLabelText('Describe your jingle'), 'Bike shop')
    await user.click(screen.getByText('Brand pronunciation hints (optional)'))
    await user.type(screen.getByLabelText('Pronunciation hints'), 'zyvox = zee fox')
    await user.click(screen.getByRole('button', { name: 'Generate jingle' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Some AI or speech calls may still be charged')
    expect(screen.getByLabelText('Describe your jingle')).toHaveValue('Bike shop')
    expect(screen.getByLabelText('Pronunciation hints')).toHaveValue('zyvox = zee fox')
    const submitted = fetchMock.mock.calls.find(([input, init]) => String(input).endsWith('/api/jingles') && init?.method === 'POST')
    expect(JSON.parse(String(submitted?.[1]?.body)).pronunciation_hints).toBe('zyvox = zee fox')
    expect(screen.getByText('Actual cost: Pending or unknown')).toBeVisible()
    expect(fetchMock.mock.calls.filter(([input, init]) => String(input).endsWith('/api/jingles') && init?.method === 'POST')).toHaveLength(1)
  })

  it('pauses generation if status refresh fails after a paid error', async () => {
    const user = userEvent.setup()
    installMocks({ failGenerate: true, failRefreshAfterGenerate: true })
    render(<App />)
    await signIn(user)
    await user.type(await screen.findByLabelText('Describe your jingle'), 'Bike shop')
    await user.click(screen.getByRole('button', { name: 'Generate jingle' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Run status could not be refreshed')
    expect(screen.getByRole('button', { name: 'Generate jingle' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Reload status' })).toBeVisible()
  })

  it('explains service unavailability without offering a paid action', async () => {
    const user = userEvent.setup()
    installMocks({ history: { generation_available: false, estimate: null, unavailable_reason: 'Speech is disabled', estimate_unavailable_reason: null, runs: [] } })
    render(<App />)
    await signIn(user)
    expect(await screen.findByText('Generation unavailable: Speech is disabled')).toBeVisible()
    await user.type(screen.getByLabelText('Describe your jingle'), 'Bike shop')
    expect(screen.getByRole('button', { name: 'Generate jingle' })).toBeDisabled()
  })

  it('reconciles verified costs and never plays legacy seeded outputs', async () => {
    const user = userEvent.setup()
    const legacy = { ...run, run_id: 'legacy', attempt: { attempt_id: 'attempt-legacy', status: 'failed_or_unknown', estimated_cost_usd: '0.1' }, outputs: [output] }
    const { fetchMock } = installMocks({ history: { generation_available: true, estimate: null, unavailable_reason: null, estimate_unavailable_reason: 'Pricing unavailable', runs: [run, legacy] } })
    render(<App />)
    await signIn(user)
    expect(await screen.findByText('Earlier Speech attempt')).toBeVisible()
    expect(screen.getAllByRole('button', { name: 'Load protected audio' })).toHaveLength(1)
    const summary = screen.getByText('Attempt attempt-1 · awaiting_reconciliation')
    await user.click(summary)
    const form = within(summary.parentElement!)
    await user.type(form.getByLabelText('Actual Speech cost in USD'), '0.015')
    await user.type(form.getByLabelText('Billing evidence reference'), 'invoice-1')
    await user.type(form.getByLabelText('Verified AI services cost in USD (optional)'), '0.025')
    await user.click(form.getByRole('button', { name: 'Record reconciliation' }))
    expect(await screen.findByText('Actual cost: $0.040 (AI services and Speech; hosting excluded)')).toBeVisible()
    const request = fetchMock.mock.calls.find(([input]) => String(input).endsWith('/api/attempts/attempt-1/reconcile'))
    expect(JSON.parse(String(request?.[1]?.body))).toEqual({ actual_cost_usd: '0.015', evidence_reference: 'invoice-1', ai_actual_cost_usd: '0.025' })
  })

  it('allows review and protected evidence for generated output', async () => {
    const user = userEvent.setup()
    const { fetchMock } = installMocks({ history: { generation_available: true, estimate, unavailable_reason: null, estimate_unavailable_reason: null, runs: [run] } })
    render(<App />)
    await signIn(user)
    await user.click(await screen.findByText('Review and evidence'))
    await user.click(screen.getByRole('button', { name: 'Load protected evidence' }))
    expect(await screen.findByText(/"source": "AI"/)).toBeVisible()
    await user.type(screen.getByLabelText('Brand transcription'), 'Bike shop')
    await user.type(screen.getByLabelText('Call to action transcription'), 'Come in')
    await user.selectOptions(screen.getByLabelText('Self rating'), 'usable with minor edits')
    await user.click(screen.getByRole('button', { name: 'Save review' }))
    await vi.waitFor(() => expect(fetchMock.mock.calls.some(([input]) => String(input).endsWith('/evaluation'))).toBe(true))
  })

  it('omits optional AI cost when reconciling a legacy attempt', async () => {
    const user = userEvent.setup()
    const legacy = { ...run, attempt: { attempt_id: 'attempt-1', status: 'awaiting_reconciliation', estimated_cost_usd: '0.02' }, outputs: [] }
    const { fetchMock } = installMocks({ history: { generation_available: true, estimate: null, unavailable_reason: null, estimate_unavailable_reason: 'Pricing unavailable', runs: [legacy] } })
    render(<App />)
    await signIn(user)
    await user.click(await screen.findByText('Attempt attempt-1 · awaiting_reconciliation'))
    expect(screen.queryByLabelText('Verified AI services cost in USD (optional)')).not.toBeInTheDocument()
    await user.type(screen.getByLabelText('Actual Speech cost in USD'), '0.01')
    await user.type(screen.getByLabelText('Billing evidence reference'), 'invoice')
    await user.click(screen.getByRole('button', { name: 'Record reconciliation' }))
    await vi.waitFor(() => expect(fetchMock.mock.calls.some(([input]) => String(input).endsWith('/reconcile'))).toBe(true))
    const request = fetchMock.mock.calls.find(([input]) => String(input).endsWith('/reconcile'))
    expect(JSON.parse(String(request?.[1]?.body))).toEqual({ actual_cost_usd: '0.01', evidence_reference: 'invoice' })
  })
})

describe('Authentication and access administration', () => {
  it('checks one job and distinguishes unknown outcome from available provider evidence', async () => {
    const user = userEvent.setup()
    let finish!: () => void
    const pending = new Promise<void>(resolve => { finish = resolve })
    const { fetchMock } = installMocks({ waitForDiagnostic: pending })
    render(<App />)
    await signIn(user)
    await user.click(await screen.findByRole('button', { name: 'Manage access' }))
    const input = screen.getByRole('textbox', { name: 'Diagnostic ID' })
    await user.type(input, 'a08940a6-6b20-42b0-98ab-66b98b51e013')
    await user.click(screen.getByRole('button', { name: 'Check job' }))
    expect(screen.getByRole('status')).toHaveTextContent('Checking job')
    finish()
    expect(await screen.findByText(/The outcome cannot be confirmed/)).toBeVisible()
    expect(screen.getByText('unsupported_parameter')).toBeVisible()
    expect(screen.getByText('max_completion_tokens')).toBeVisible()
    expect(screen.getByText('400')).toBeVisible()
    expect(screen.getByText('Unavailable')).toBeVisible()
    expect(fetchMock.mock.calls.some(([url]) => String(url).endsWith('/api/admin/jingle-diagnostics/a08940a6-6b20-42b0-98ab-66b98b51e013'))).toBe(true)
    await user.clear(input)
    expect(screen.queryByText('unsupported_parameter')).not.toBeInTheDocument()
  })

  it('distinguishes successful exchanges from a recorded job failure', async () => {
    const user = userEvent.setup()
    installMocks({
      diagnosticStatus: 'failed',
      diagnosticReasons: [{ code: 'unsupported_language', explanation: 'the description is not in a supported language' }],
      providerEvents: [{ stage: 'lyrics', operation: 'preflight', http_status: 200, error_code: null, parameter: null, request_id: '87935712-86cf-4862-bfdf-3da9b6686dc' }],
    })
    render(<App />)
    await signIn(user)
    await user.click(await screen.findByRole('button', { name: 'Manage access' }))
    await user.type(screen.getByRole('textbox', { name: 'Diagnostic ID' }), 'a08940a6-6b20-42b0-98ab-66b98b51e013')
    await user.click(screen.getByRole('button', { name: 'Check job' }))
    expect(await screen.findByText(/the description is not in a supported language/)).toBeVisible()
    expect(screen.getByText('87935712-86cf-4862-bfdf-3da9b6686dc')).toBeVisible()
    expect(screen.queryByText('Error code')).not.toBeInTheDocument()
    expect(screen.queryByText('Rejected parameter')).not.toBeInTheDocument()
    expect(screen.getByText(/successful provider response does not mean/i)).toBeVisible()
  })

  it('reveals model request and response only when the administrator opens the exchange', async () => {
    const user = userEvent.setup()
    installMocks({ providerEvents: [{
      stage: 'lyrics', operation: 'assess', http_status: 200, error_code: null, parameter: null, request_id: null,
      model_exchange: {
        request: { status: 'captured', text: '{"messages":[{"content":"private prompt"}]}' },
        response: { status: 'captured', text: '{"grounded":false}' },
      },
    }] })
    render(<App />)
    await signIn(user)
    await user.click(await screen.findByRole('button', { name: 'Manage access' }))
    await user.type(screen.getByRole('textbox', { name: 'Diagnostic ID' }), 'a08940a6-6b20-42b0-98ab-66b98b51e013')
    await user.click(screen.getByRole('button', { name: 'Check job' }))
    await user.click(await screen.findByText('View model request and response'))
    expect(screen.getByText(/private prompt/)).toBeVisible()
    expect(screen.getByText('{"grounded":false}')).toBeVisible()
  })

  it.each([
    ['missing', 'No diagnostic was found'],
    ['error', 'Storage unavailable'],
  ] as const)('reports a %s diagnostic lookup without retaining an old result', async (response, message) => {
    const user = userEvent.setup()
    installMocks({ diagnosticResponse: response })
    render(<App />)
    await signIn(user)
    await user.click(await screen.findByRole('button', { name: 'Manage access' }))
    await user.type(screen.getByRole('textbox', { name: 'Diagnostic ID' }), 'a08940a6-6b20-42b0-98ab-66b98b51e013')
    await user.click(screen.getByRole('button', { name: 'Check job' }))
    expect(await screen.findByText(new RegExp(message))).toBeVisible()
    expect(screen.queryByRole('heading', { name: 'Job result' })).not.toBeInTheDocument()
  })

  it.each([
    ['completed', 'Completed'],
    ['failed', 'Failed'],
    ['running', 'Running'],
  ] as const)('shows a %s job independently of missing provider evidence', async (status, label) => {
    const user = userEvent.setup()
    installMocks({ diagnosticStatus: status, noProviderEvents: true })
    render(<App />)
    await signIn(user)
    await user.click(await screen.findByRole('button', { name: 'Manage access' }))
    await user.type(screen.getByRole('textbox', { name: 'Diagnostic ID' }), 'a08940a6-6b20-42b0-98ab-66b98b51e013')
    await user.click(screen.getByRole('button', { name: 'Check job' }))
    expect(await screen.findByText(label)).toBeVisible()
    expect(screen.getByText('No provider evidence was recorded.')).toBeVisible()
  })

  it('shows informational usage and actuals without allowance or settlement controls', async () => {
    const user = userEvent.setup()
    const { fetchMock } = installMocks({ incompleteUsage: true })
    render(<App />)
    await signIn(user)
    expect(screen.queryByText(/Lifetime allowance/)).not.toBeInTheDocument()
    expect(fetchMock.mock.calls.some(([input]) => String(input).endsWith('/api/budget'))).toBe(false)
    await user.click(screen.getByRole('button', { name: 'Manage access' }))
    await user.click(screen.getByRole('button', { name: 'Usage' }))
    expect(await screen.findByText('Estimate unavailable (2 unknown entries). Known subtotal: $1.')).toBeVisible()
    expect(screen.getByText('Recorded lyric actuals: $0.05.')).toBeVisible()
    expect(screen.queryByRole('button', { name: /Edit .*budget/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Record verified lyric cost' })).not.toBeInTheDocument()
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'PUT')).toBe(false)
  })

  it('isolates unavailable usage from workspace and access loading and offers retry', async () => {
    const user = userEvent.setup()
    installMocks({ failBudgetLoad: true })
    render(<App />)
    await signIn(user)
    await user.click(await screen.findByRole('button', { name: 'Manage access' }))
    await user.click(screen.getByRole('button', { name: 'Usage' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Persistent storage is unavailable')
    expect(screen.getByRole('button', { name: 'Refresh usage' })).toBeEnabled()
    expect(screen.queryByLabelText('Budget limit (USD)')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Workspace' }))
    await user.type(screen.getByLabelText('Describe your jingle'), 'An upbeat bike shop ad')
    expect(screen.getByRole('button', { name: 'Generate jingle' })).toBeEnabled()
  })

  it('requests access, including resubmission after denial', async () => {
    const user = userEvent.setup()
    const { fetchMock } = installMocks({ denied: true, status: 'denied' })
    render(<App />)
    await signIn(user)
    expect(await screen.findByRole('heading', { name: 'Request access' })).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Request access again' }))
    expect(await screen.findByRole('status')).toHaveTextContent('Your request is pending review.')
    expect(fetchMock.mock.calls.some(([input, init]) => String(input).endsWith('/api/access-requests') && init?.method === 'POST')).toBe(true)
    expect(screen.queryByText('current-user')).not.toBeInTheDocument()
  })

  it('reloads approved access and hides administration for non-admins', async () => {
    const user = userEvent.setup()
    installMocks({ denied: true, status: 'approved', admin: false })
    render(<App />)
    await signIn(user)
    await user.click(await screen.findByRole('button', { name: 'Reload workspace' }))
    expect(await screen.findByRole('heading', { name: 'Create a jingle' })).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Manage access' })).not.toBeInTheDocument()
  })

  it('grants baseline access and clears permissions when editing another subject', async () => {
    const user = userEvent.setup()
    const { fetchMock } = installMocks()
    render(<App />)
    await signIn(user)
    await user.click(await screen.findByRole('button', { name: 'Manage access' }))
    await user.click(screen.getByRole('button', { name: 'Application access' }))
    const queue = await screen.findByRole('region', { name: 'Pending access requests' })
    expect(within(queue).getByText('Email: requester@example.test')).toBeVisible()
    const grant = within(queue).getByRole('button', { name: 'Grant access to requester-1' })
    grant.focus()
    await user.keyboard('{Enter}')
    expect(await screen.findByText(/requester-1: enabled, not administrator, paid Speech denied/)).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Edit existing-user' }))
    expect(screen.getByLabelText('Paid Speech access')).toBeChecked()
    await user.clear(screen.getByLabelText('Verified subject'))
    await user.type(screen.getByLabelText('Verified subject'), 'new-user')
    expect(screen.getByLabelText('Enabled')).not.toBeChecked()
    expect(screen.getByLabelText('Administrator')).not.toBeChecked()
    expect(screen.getByLabelText('Paid Speech access')).not.toBeChecked()
    const decision = fetchMock.mock.calls.find(([input]) => String(input).endsWith('/request-1/decision'))
    expect(JSON.parse(String(decision?.[1]?.body))).toEqual({ decision: 'approved' })
  })

  it('refreshes a failed access decision and keeps requests without email actionable', async () => {
    const user = userEvent.setup()
    installMocks({ failDecision: true, email: null })
    render(<App />)
    await signIn(user)
    await user.click(await screen.findByRole('button', { name: 'Manage access' }))
    await user.click(screen.getByRole('button', { name: 'Application access' }))
    expect(await screen.findByText('Email unavailable')).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Deny request from requester-1' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('The request was already decided')
    expect(screen.getByText('No pending access requests.')).toBeVisible()
  })

  it('keeps the workspace when the current user removes their admin permission', async () => {
    const user = userEvent.setup()
    installMocks()
    render(<App />)
    await signIn(user)
    await user.click(await screen.findByRole('button', { name: 'Manage access' }))
    await user.click(screen.getByRole('button', { name: 'Application access' }))
    await user.click(await screen.findByRole('button', { name: 'Edit current-user' }))
    await user.click(screen.getByLabelText('Administrator'))
    await user.click(screen.getByRole('button', { name: 'Save user access' }))
    expect(await screen.findByRole('heading', { name: 'Create a jingle' })).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Manage access' })).not.toBeInTheDocument()
  })

  it('keeps the session when sign-out fails', async () => {
    const user = userEvent.setup()
    const { logoutPopup } = installMocks()
    logoutPopup.mockRejectedValueOnce(new Error('Sign-out failed'))
    render(<App />)
    await signIn(user)
    await user.click(await screen.findByRole('button', { name: 'Sign out' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Sign-out failed')
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeEnabled()
  })
})
