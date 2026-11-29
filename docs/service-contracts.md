---
title: Services and contracts
description: Find the local tools, their runtime boundaries, and the canonical schemas.
---

[Back to the README](../README.md)

## Overview

The [web app](audio-poc/web-app.md) uses real Model Context Protocol (MCP)
calls for collaborative chat, screened lyric writing and arrangement previews.
The API connects MCP SDK clients to its lyric and melody servers over linked
in-process transports, closes both ends after each operation, and independently
checks resource digests. No public MCP endpoint or separate deployment is needed.
The fifteen-minute MCP operation deadline covers the writer's existing bounded
provider stages; individual credential/HTTP waits and retry counts are unchanged.
Existing non-chat rendering and the [CLI](audio-poc/rendering.md) remain direct.
There is no general queue worker.

## Run the MCP tools locally

With the [local prerequisites](../README.md#try-it-without-azure) installed,
run `npm ci` and `npm run build` at the repository root. For stdio, configure
your MCP client to run `node` with one of these arguments and set its working
directory to the repository root. Use `node` directly to avoid npm banners
on the protocol stream.

| Service | Stdio argument | Tool names |
|---|---|---|
| Lyric and Hook Writer | `apps/api/dist/lyric_mcp.js` | `suggest_jingle`, `write_lyrics` |
| Melody and Arrangement | `apps/api/dist/melody_mcp.js` | `compose_arrangement`, `get_render_job` |

For Streamable HTTP, run `npm run lyric-mcp -- --transport streamable-http --port 8002`
or `npm run melody-mcp -- --transport streamable-http --port 8003` and connect
to `/mcp` on `127.0.0.1` at that port. These loopback endpoints are
unauthenticated; do not expose them publicly.

### Lyric writer

`suggest_jingle` accepts a lyric `request` and one to twelve bounded `messages`
ending with a user message. It screens conversation context and returns advice
plus a creative direction, not approved lyrics or instructions to execute tools.
It never invokes another tool automatically. The writer accepts an optional
`creative_direction`, which is screened and cannot replace advertiser facts.

`write_lyrics` takes a `request` object with a brief, spoken or vocoded product
path, and English lyric constraints for a 30-second spot. See the
[lyric schemas](../apps/api/src/lyrics.ts) for exact fields and statuses.
It returns screened lyrics or an explicit held, rejected, or unavailable
outcome. It does not compose or render audio.

Grounding checks apply to factual advertiser claims, including implied benefits
and promises, not ordinary invitations, subjective mood or non-factual musical
imagery. Unsupported-claim retries request simpler, fact-based wording.
For browser jingles, if the third candidate fails grounding, the fourth attempt
uses a conservative invitation-only opening when it fits the brand, exact closing
line and dictionary-based meter. This recovery candidate still requires independent
grounding, language, risk and both Content Safety checks. It does not add paid calls
or bypass refusals, enabled human-review holds or unavailable services. If no conservative
opening fits, the final model attempt remains available.
Remaining browser lyric exhaustion is reported as a temporary service failure
with retry guidance, not a request to correct the description. Detailed failed
rules remain in request diagnostics; fixed-input errors still explain what needs
attention.

Advertising-risk human-review holds are disabled by default. Set
`EARWYRM_LYRICS_REQUIRE_HUMAN_REVIEW=true` in the API or standalone lyric MCP
environment to enable holds for model-flagged risk and keyword matches such as
prices, superlatives and regulated categories. Use literal `true` or `false`;
other values are configuration errors. Grounding, language, imitation,
moderation and protected-material checks remain mandatory. Existing held lyric
options stay held; generate new lyrics after changing the setting. Broadcast
approval is still required.

Set `LYRIC_FOUNDRY_ENDPOINT`, `LYRIC_MODEL_DEPLOYMENT`, and
`LYRIC_CONTENT_SAFETY_ENDPOINT` for paid generation. Both endpoints must be
HTTPS resource roots. Use a model deployment supporting strict structured
output and a `DefaultAzureCredential` identity with Cognitive Services OpenAI
User and Cognitive Services User on the respective resources. The Azure web
workflow provisions a shared Foundry account for these APIs and configures
the app's managed identity. Chat and lyrics share one model deployment; Speech
uses the speech synthesis API rather than the chat endpoint. Startup makes
no paid calls; a configured tool invocation does. Do not retry around
screening or send held lyrics to audio automatically.

### Melody and arrangement

`compose_arrangement` takes a `request` object with a `logical_job_id`, lyrics
and syllable timing, and optional duration and seed. See the
[composition schema](../apps/api/src/melody.ts) for exact fields. The tool
screens the melody, writes backing WAV and MIDI, and commits one queued job.
It does not call Speech. Asset references are private MCP resources.

Retry a lost response using the same normalized request and `logical_job_id`.
The tool returns the existing job; a changed payload under that ID conflicts.
Use `get_render_job` for status rather than publishing a second job. A
similarity pass covers only the [bounded references](../apps/api/src/similarity.ts)
and history in the selected store, not copyright clearance.
Fixed references use the maximum seven-interval fragment match. Retained outputs
use the full shorter melody, aligned anywhere in the longer melody, so sharing
one short phrase does not reject an otherwise different jingle. Both use the
0.85 matching-block threshold and ignore transposition and tempo. Exact and
near-duplicate history melodies remain blocked. Rejected saved scores are not
automatically regenerated through another paid provider call.

### Browser chat and exact vocals

Authenticated `/api/chat` exposes explicit `discuss`, `write`, and `compose`
actions. Discussion and writing require paid entitlement, `LYRIC_ENABLED=true`
and literal per-action consent. They share the lyric model and Content Safety
configuration above; their charges are separate from Speech estimates.

The web API also requires `LYRIC_MODEL_CALL_MAX_USD`,
`LYRIC_SAFETY_CALL_MAX_USD`, `LYRIC_PER_ACTION_CAP_USD`, and
`LYRIC_TOTAL_BUDGET_USD`. Use positive USD decimals approved for the exact
deployment and screening configuration. The first two amounts upper-bound one
model and one Content Safety request, respectively. For the model, include the
deployment's full input context at uncached pricing and up to 1,200 output
tokens, including reasoning tokens if applicable. Score composition allows
2,400 output tokens and reserves twice the configured model-call ceiling,
including twice the input allowance, to remain conservative. If that reserve
exceeds a configured budget cap, generation is unavailable until an
administrator adjusts the cap. For Content Safety, cover the more expensive of
moderation and protected-material detection and all
billable units in that request. Use metered deployments with verifiable prices.

| Action | Max model requests | Max safety requests |
|---|---:|---:|
| Discuss | 2 | 2 |
| Write a draft | 9 | 2 |
| Generate 3 lyric options | 27 | 6 |
| Compose a score | 1 | 0 |

The API reserves the entire action cost before contacting either provider.
Requests larger than 64 KiB after serialization are blocked by the web
adapter. Failed and partial actions retain their reservation until the
applicable reconciliation path completes. For lyric generation, a failed or
partial result and provider token counts do not verify billed dollars. An
administrator can replace a pending lyric reservation with an actual amount
only when attributable billing evidence supports it. The app stores the
evidence reference but does not fetch or independently verify Azure billing
data. If evidence cannot establish a request-specific amount, the reservation
stays pending at its original cap. Settlement replaces the reserve with the
recorded actual; correction and reopening append audit events, and reopening
restores the pending hold.

The cumulative allowance is shared by all users of the database, persists
across restarts, and does not automatically reset or credit unused calls. It is
an app-side upper-bound ledger, not Azure invoice tracking or a
subscription-wide cap. Standalone MCP does not use this web ledger.

The web app's deterministic `/api/arrangements` previews and `/api/chat` `compose`
action do not call the score model. Paid score composition is separate and
requires an owner-scoped, accepted lyric option plus literal per-request consent
(`confirm_paid_generation: true`). The UI requires a one-shot confirmation for
the selected option and shows the maximum model-call cost first.

Each `/api/score/compose` provider attempt makes at most one structured
score-model request. The route uses the same Foundry deployment and text budget
settings above, reserves twice the `LYRIC_MODEL_CALL_MAX_USD` ceiling before the
provider call, and shares `LYRIC_TOTAL_BUDGET_USD` with chat and lyric
generation. It validates the returned versioned score, screens the resulting
melody, then compiles and renders tempo-aware MIDI and backing audio locally.
The score, provider provenance and digest-bearing artifacts use the durable job
store.
Before rendering a v2 score, the application extends an undersized form to the
smallest fitting length, up to 12 bars. Tempo, key, hook, tracks, and every lyric
syllable are preserved, with intro, phrase rests, and two cadence bars reserved.
The 25-second vocal limit still applies; lyrics that exceed the bounded capacity
are rejected. This local adjustment makes no additional model call and also
applies when recovering an already-saved score. The paid ledger retains the
original provider score; rendered artifacts and the API response contain the
fitted form. V1 scores and already-fitting v2 forms retain their existing length.

The score job ID is stable for the accepted option. Repeating the same request
recovers the committed score and artifacts without another model call; changed
input under the same ID conflicts. If rendering fails after the score is
committed, retry that same request to recover the render without another
provider call. If the provider outcome is ambiguous, the API returns
`provider_outcome_unknown` with `retryable: false` and blocks another attempt.
An application administrator may use
`POST /api/admin/score-reservations/reconcile` only after provider and billing
evidence confirms that the request was not accepted. The API records a bounded
evidence reference; it does not verify the external provider or billing record.
If a process stopped while the ledger still says `submitted`, the administrator
must stop the original submitter and additionally send
`confirmed_submission_stopped: true`. Do not infer this from elapsed time.
The recorded attempt number fences late result/failure writes. Reconciled
retries recheck the current shared total and retain or increase the original
reservation to cover the current model-call ceiling; they never refund it.

Successful paid score composition publishes the same owner-scoped playable
preview shape used by deterministic composition. The listening workspace can
select it for vocals on the exact committed backing, MIDI and syllable timing,
including tempo-derived fractional durations. Repeating the accepted option
recovers its score and published preview without another model call.

Score inference exposes OpenTelemetry API client spans and a duration histogram
in seconds, with provider-reported input/output token counts when present.
Missing counts remain unknown; they are not estimated from bytes. The runtime
host must register the SDK, exporter, context propagator and required resource
attributes (`service.name`, `service.version`, `deployment.environment` and
`telemetry.sdk.*`). Without host setup this API instrumentation is a no-op;
export has not been verified by the offline tests. Prompts, briefs, lyrics,
contact details and raw provider output are not emitted.

The `/api/chat` `compose` action accepts only an owner-scoped, accepted,
immutable lyric option. Its stable logical ID recovers one private deterministic
music preview after a lost response, including partially published runs. The
web preview's completed status means its backing is available, not that the
composition queue job delivered vocals. That queue row stays queued; this flow
consumes committed artifacts synchronously.

Paid vocal rendering selects the published job with `composition_selections`
and its accepted option with `lyric_selections`. The existing estimate and
confirmation bind the exact brief, lyric, job and backing digest. The renderer
loads protected MCP WAV, MIDI and score resources; it does not recompose, resize,
or compare the arrangement against its own history. Both spoken and vocoded
mixes fit complete Speech word intervals to committed syllable notes and retain
the original duration. Mixing ducks and normalizes the backing; the final mix
is not byte-identical to the instrumental WAV.

Syllables use dictionary counts and orthographic slices, not phoneme alignment.
Sung output is an approximate demo, not natural singing. All results retain
human broadcast review and paid usage reconciliation. Transcripts are bounded
page memory per advertiser and clear on sign-out or reload; accepted options
and protected previews persist in existing storage.

## Look up schemas

Run `npm run contracts` to print the versioned JSON Schema catalog. The
[contract source](../apps/api/src/contracts.ts) composes the canonical Zod
definitions, including render messages, job status, quality, provenance, and
approval. The catalog is not a single request body, and a validated quality
report is not a broadcast approval.

The separate [platform scaffold](../apps/api/src/platform_service.ts) exposes
contracts and health but does not integrate generation: `POST /jobs` returns
`501`. For the browser API, use [the web server source](../apps/api/src/web_app.ts)
and [its tests](../apps/api/tests/web_app.test.ts) as the current reference.
