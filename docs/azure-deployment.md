---
title: Deploy the web proof to Azure
description: Deploy the existing External ID web proof with PostgreSQL, Key Vault, and Azure Files media storage.
ms.date: 2026-11-16
ms.topic: how-to
---

[Back to the README](../README.md)

## Scope and limitations

[azure.yaml](../azure.yaml) deploys the existing same-origin web UI and API from
[Dockerfile.web](../Dockerfile.web). The app validates External ID access tokens
and delegated scopes itself. PostgreSQL stores web, authorization and melody
records; the private Azure Files share stores audio and working files and can
retain SQLite source data for migration and rollback. The deployment does not
create registrations, APIM, an AI model deployment, or a public MCP service.
Paid Speech and text are off by default.

The Container Apps workload profiles environment uses a dedicated VNet subnet,
while the web UI and API retain public HTTPS ingress. PostgreSQL public network
access is disabled. A private endpoint in a separate, nondelegated subnet and
the VNet-linked `privatelink.postgres.database.azure.com` zone provide database
connectivity without an outbound-IP allowlist. Key Vault, registry and other
Azure service access are unchanged.

> [!CAUTION]
> This is a disposable, single-user proof of concept. Azure Files
> managed-identity SMB mounting is a preview feature. The share still holds
> private media and working files; a successful test does not prove that data
> cannot be lost. Do not store data that you cannot afford to lose.

The Container Apps **environment** has a system-assigned identity. It receives
the account-scoped `Storage File Data SMB MI Admin` role for a classic Azure
Files SMB share. SMB OAuth and Kerberos are enabled; storage account keys are
not used. PostgreSQL stores structured records and enforces TLS-verified
connections. The share holds private audio and working files and can retain the
preserved SQLite source files during migration. The new share starts empty, so
existing local records and audio are not copied automatically.

The SMB mount uses the
[`nobrl` option](https://manpages.debian.org/bookworm/cifs-utils/mount.cifs.8.en.html),
which disables byte-range lock requests to the server. PostgreSQL, not the
share, is the runtime database. Keep any retained SQLite source in
rollback-journal mode and access it only during a quiesced migration; `nobrl`
does not make network-filesystem database access safe. See
[SQLite's network-filesystem caveats](https://www.sqlite.org/useovernet.html).

The advisory writer lock remains a best-effort safeguard and has not been
validated on Azure with `nobrl`. Do not rely on it for cross-replica or
cross-client exclusion. It does not constrain clients that ignore the lock.
Single-revision mode, one replica and one worker reduce contention but do not
guarantee that revisions or replacement replicas never overlap. Follow the
maintenance procedure below even when the lock appears to work.

## Prerequisites and costs

* Install Docker, Azure CLI with Bicep, a current Azure Developer CLI (`azd`),
  and the current Container Apps CLI extension.
* Use an isolated new azd environment and an Azure subscription with resource
  creation and `Microsoft.Authorization/roleAssignments/write` permissions.
  Register `Microsoft.App`, `Microsoft.ContainerRegistry`, `Microsoft.Storage`,
  `Microsoft.ManagedIdentity`, `Microsoft.Network`,
  `Microsoft.DBforPostgreSQL`, `Microsoft.KeyVault`, `Microsoft.Insights`, and
  `Microsoft.OperationalInsights` if required.
* Confirm preview support in the subscription and region, SMB network access
  on port 445, registry access, resource quota and authorization. RBAC role
  assignments can take time to propagate after provisioning.
* Verify the existing Key Vault uses Azure RBAC and permits template
  deployment. The deployment principal needs permission to read the selected
  secret for Bicep and inspect its version. The app's user-assigned identity
  receives `Key Vault Secrets User` only at that secret's scope.
* Review pricing and obtain billing approval before provisioning. The app keeps
  one replica running; PostgreSQL, Container Apps, Azure Files, registry images and
  storage, Log Analytics, and networking can incur charges. The initial
  PostgreSQL candidate is Burstable B2s with 32 GiB storage, seven-day local
  backups, and no geo-redundant backup. B2s has two vCores and 4 GiB of memory;
  burst-credit exhaustion can reduce performance. Storage auto-growth can
  increase charges. Check regional availability and the complete regional
  price before approving the preview.
* Inventory any existing environment and preview proposed changes before
  deploying. This template replaces the prior scaffold configuration; removing
  a resource from a template does not delete an existing Azure resource. Do not
  modify or delete existing resources or data without separate approval.

## Private network and replacement environment

Use a fresh `AZURE_ENV_NAME` when moving from the old environment without a
custom VNet. Container Apps cannot change an existing environment's network
type in place. The template creates an isolated `rg-<environment>` resource
group; it does not destroy or migrate the old environment, database or share.
Even for this disposable proof, review costs and obtain separate approval before
cleaning up old resources. The new web origin also needs its approved External
ID redirect URI.

The default VNet is `10.42.0.0/16`, with `10.42.0.0/23` delegated exclusively to
`Microsoft.App/environments` and `10.42.2.0/27` for private endpoints. If these
overlap an intended peered or on-premises network, change
`virtualNetworkAddressPrefix`, `containerAppsSubnetPrefix` and
`privateEndpointsSubnetPrefix` in the deployment parameters before provisioning.
Keep the subnets distinct and size the ACA subnet before creating the
environment; its size cannot be changed afterward.

The PostgreSQL server uses Private Link, not PostgreSQL delegated-subnet VNet
integration. Its public access is disabled and the template creates no
PostgreSQL firewall rules. The endpoint targets `postgresqlServer`; its DNS zone
group manages the private address record and the zone is linked to the ACA VNet.
Continue connecting with the server's ordinary
`<server>.postgres.database.azure.com` hostname and `sslmode=verify-full`,
not its private IP or a substituted TLS hostname.

Database initialization, imports, owner administration, backups and recovery
must run from an approved host in this VNet, a peered VNet, or a VPN-connected
network with private DNS resolution. A standard GitHub-hosted runner and a
normal internet-connected laptop cannot connect directly. For a fresh store,
the bootstrap workflow runs initialization inside a temporary Container Apps
Job in the private environment, without giving the GitHub runner database
access.

The bootstrap and deployment workflows also access the Key Vault data plane.
They run those jobs on a self-hosted Linux runner labeled
`earwyrm-private`; register an ephemeral, hardened runner in a VNet that can
reach the vault's private endpoint and resolve its private DNS name. A peered
VNet or VPN-connected runner network is also suitable. Keep credential-free
artifact preparation on GitHub-hosted runners. The private runner needs
outbound HTTPS access to GitHub Actions, Microsoft Entra ID, and Azure
management endpoints, but the Key Vault itself does not need public network
access. Do not allowlist GitHub-hosted runner IP ranges or enable the vault's
public endpoint as a workaround.

See [ACA VNet requirements](https://learn.microsoft.com/azure/container-apps/custom-virtual-networks)
and [PostgreSQL Private Link](https://learn.microsoft.com/azure/postgresql/network/concepts-networking-private-link).

## Existing External ID configuration

Use your existing External ID tenant's SPA and API registrations. These are
separate from the identity that deploys resources to the Azure subscription.
Do not substitute a workforce tenant issuer, generate another API registration,
or put Container Apps EasyAuth in front of this app.

Use the six Entra settings and delegated scopes in
[web app configuration](./audio-poc/web-app.md#set-up-local-sign-in).
For hosted sign-in, the SPA must have the deployed
HTTPS origin plus `/auth-callback.html` as an allowed SPA redirect URI, and the
appropriate delegated permissions and consent. Registration or consent changes
require separate approval by the tenant owner. Never put tokens, passwords or
Speech keys in `azd` configuration or command examples.

## Configure and deploy

Deployment is supported only through the manually dispatched
[GitHub workflow](../.github/workflows/deploy-web.yml), using GitHub OIDC
federation to a dedicated deployment service principal. Interactive `az login`
or `azd auth login`, client secrets, and automatic push-triggered deployments
are not supported. This does not change how browser users sign in to External ID.

Image builds use the root [.dockerignore](../.dockerignore). Keep
`**/node_modules` after the directory inclusion rules so workspace dependencies
and their npm symlinks stay out of the uploaded context. Otherwise azd packaging
can fail with `archive/tar: write too long`. The Dockerfile installs dependencies
from the lockfile inside the build stages.

Both deployment workflows call
[prepare-deployment.yml](../.github/workflows/prepare-deployment.yml) on a
separate GitHub-hosted runner with only `contents: read`, no environment,
and no Azure credentials or OIDC permission. That job installs dependencies,
compiles the deployment tooling, and builds the application image when needed.
It uploads a single immutable v4 artifact and exports its ID and payload SHA-256.
The environment-protected Azure job downloads that exact artifact ID from the
same run and fails on a missing or mismatched checksum before extraction or
Azure login. It runs the compiled tooling with Node, not npm or tsx, and only
loads and pushes the prebuilt image. No dependency lifecycle scripts or builds
run in the OIDC-enabled job. Only the required runtime dependency (Zod) travels
with the tooling; no build tools or full dependency tree are restored there.
The checksum protects the handoff, not the trustworthiness of dependencies:
review lockfile updates and protect the workflow and deployment-script sources.
The azd hooks require this verified payload and therefore run through the
approved workflow, not an unprepared local checkout.

After separate owner approval, create a GitHub environment named `earwyrm-web`
with required reviewers and restrict it to your approved deployment branch.
Configure the deployment application's federated credential with issuer
`https://token.actions.githubusercontent.com`, audience `api://AzureADTokenExchange`,
and subject `repo:<owner>/<repository>:environment:earwyrm-web`. The Azure owner
must grant that service principal resource-creation and role-assignment
permissions in the selected subscription. Do not run `azd pipeline config`
as an implicit authorization to create registrations, credentials or permissions.

Set these non-secret GitHub environment variables:

| Variable | Value |
|---|---|
| `AZURE_CLIENT_ID` | Deployment application's client ID, not the browser SPA ID |
| `AZURE_TENANT_ID` | Deployment service principal's Azure tenant ID |
| `AZURE_PRINCIPAL_ID` | Object ID of that tenant's service principal (enterprise application), not its application object or client ID |
| `AZURE_SUBSCRIPTION_ID` | Explicit approved subscription ID |
| `AZURE_ENV_NAME` | Isolated environment name, 3-20 lowercase letters, digits or hyphens, starting and ending with a letter or digit |
| `AZURE_LOCATION` | Approved region |
| `AZURE_KEY_VAULT_NAME` | Globally unique Key Vault name to bootstrap, or an existing RBAC-enabled vault |
| `AZURE_KEY_VAULT_RESOURCE_GROUP` | Resource group to bootstrap for that vault in the deployment subscription |
| `AZURE_POSTGRESQL_PASSWORD_SECRET_NAME` | PostgreSQL password secret name; bootstrap creates it only when absent |
| `AZURE_POSTGRESQL_ADMIN_LOGIN` | PostgreSQL administrator login |
| All six `ENTRA_*` settings above | Verbatim existing External ID values |

An Azure owner can retrieve the service principal object ID with
`az ad sp show --id "$AZURE_CLIENT_ID" --query id --output tsv`. Set
`AZURE_PRINCIPAL_ID` to that value, not the client ID.

Keep the GitHub environment `earwyrm-web` and its `AZURE_ENV_NAME` value
`earwyrm-central` when deploying the existing PoC. The latter targets
`rg-earwyrm-central`; changing it would select a different deployment.

### Bootstrap credential prerequisites

Before the first deployment preview, dispatch
[Bootstrap web prerequisites](../.github/workflows/bootstrap-web.yml), choose
`action: credentials`, and select `bootstrap_approved`. Publish the workflow to
the default branch first so GitHub exposes its manual dispatch. It uses the same protected `earwyrm-web`
environment, OIDC deployment identity and concurrency lock as deployment.
The credentials action does not create an identity, app, PostgreSQL server or network.

The workflow creates the configured vault resource group and vault only when
missing. New vaults use Standard SKU, Azure RBAC, template-deployment access,
90-day soft-delete retention and purge protection. Purge protection cannot be
disabled afterward. Existing vaults are not reconfigured; they must already
enable RBAC and template deployment, and the private runner must have network
and DNS access to the vault data plane. The workflow does not create the
initial Key Vault private endpoint. For a new vault that must keep public
network access disabled, provision the vault and a private endpoint reachable
from the runner before dispatching the credentials action.

Provisioning adds a Key Vault private endpoint and links its private DNS zone
to the application VNet. This lets the Container App resolve and access a
private vault at runtime; it does not grant GitHub-hosted runners access.

Bootstrap generates a cryptographically random PostgreSQL password only when
the selected secret is absent. It passes the password through a private
temporary file, removes that file on success or failure, and never logs the
password or puts it in command arguments, workflow outputs or GitHub variables.
An existing secret is retained without adding a version. Bootstrap does not
recover or purge soft-deleted vaults or secrets, and is not a rotation mechanism.
Do not run external credential creation or rotation concurrently with bootstrap.

The deployment principal needs resource-group/vault creation and role-assignment
creation/deletion permissions in the selected subscription and vault scope.
Bootstrap temporarily grants that principal `Key Vault Secrets Officer` at the
vault scope, then removes only its run-specific assignment in a `finally` block.
It leaves `Key Vault Secrets User` scoped to the selected secret for subsequent
deployment checks. Existing role assignments are preserved. Cancellation or
runner loss can interrupt cleanup; an Azure owner must inspect and remove any
leftover bootstrap writer assignment before retrying. The workflow logs the
run-specific assignment's generated UUID, not credentials, so the owner can
identify it without removing unrelated grants. Cleanup failures fail the
workflow explicitly.

RBAC propagation is retried for up to about five minutes per access check.
Authorization and firewall failures are not treated as an absent secret.
If bootstrap fails, inspect the safe operation diagnostic, correct permissions
or networking, then retry; an already-created password is retained. The principal
also needs the existing template-deployment permissions for later provisioning.
See [Key Vault RBAC](https://learn.microsoft.com/azure/key-vault/general/rbac-guide).

After bootstrap succeeds, dispatch a new `preview` in the deployment workflow.
Bootstrap success does not authorize provisioning or deployment.

### Initialize a fresh PostgreSQL store

After provisioning, dispatch [Bootstrap web prerequisites](../.github/workflows/bootstrap-web.yml)
again from the approved deployment branch, selecting `action: initialize-database`.
Select `database_initialization_approved`, `data_reset_approved`,
`maintenance_approved` and `other_writers_stopped` only after verifying their
conditions. Each approved run permanently resets the Earwyrm application tables
in the existing dedicated PostgreSQL database and clears the known Earwyrm
runtime data and media entries on the share. This action does not run credential
bootstrap or rotate passwords. It is not for migrations or repairs. Provide
`owner_issuer` and `owner_subject` from the verified `/api/identity` response
for the account that should receive initial administrator access. The workflow
rejects an issuer that does not match the app's configured External ID issuer.

The action verifies the isolated target, private PostgreSQL networking, app
database settings, managed identity, Key Vault reference, registry and media
mount. It stops the app and verifies zero replicas across all revisions. It
then publishes the verified, prebuilt image to the existing ACR and pins its
registry digest in a temporary Container Apps Job. Preparing the
initializer allows this action to run while the app still uses the temporary
nginx image after provisioning; no application-image deployment is required first.
The selected checkout must match the application version you intend to deploy.
The initializer creates the enabled administrator with paid Speech entitlement
in the same transaction as the new schemas. It does not enable Speech spending.
Do not provide an access token.
Publishing fails if image loading, tagging, registry login, pushing, or digest
resolution fails. It never runs the image on the Azure-credentialed runner.

If an older run failed with `az acr build returned invalid JSON` before the
temporary-job creation line, that action did not run the reset. The ACR build
may still have been queued. Publish the fix and dispatch a new initialization
run from the updated branch after verifying reset approval; re-running the old
Actions run uses its original code. No reprovisioning is needed for this
command-output failure.

The manual job runs `node apps/api/dist/bootstrap_database.js initialize-fresh`
inside the existing VNet-connected environment. It uses the app's user-assigned
registry identity, versionless Key Vault secret reference and existing Azure
Files mount. No password is retrieved by the runner, placed in arguments or
printed. Only required database, data-directory and verified owner identity
settings are copied. The job has one replica, one required completion, no
automatic retries and a five-minute replica timeout. The initializer drops
only the known Earwyrm tables, refuses unexpected PostgreSQL objects or unknown
share entries, clears known Earwyrm runtime data and media, and creates both
schemas and the initial administrator transactionally. It writes the
initialization marker last and validates the store before reporting success.

The action waits for successful execution and verifies temporary job deletion.
Failure or timeout fails the workflow. Once quiesced, the app is never
automatically resumed, whether initialization succeeds or fails.
Job logs may contain private details; inspect them only
through approved, restricted Azure access, not by dumping them into Actions.
A pre-existing initialization job blocks another run. Cancellation or runner
loss can interrupt cleanup: an owner must inspect the named job and database
state, verify all executions have stopped, and remove the leftover job before
retrying. Never infer that a failed workflow means the schema transaction did
not commit, and never delete data to make a retry pass.

The deployment principal needs permission to push registry images,
read image metadata, use the existing managed identity, manage and execute jobs,
and stop/inventory the app, in addition to the deployment gate's existing
permissions. No new role assignments are created by this action. Job
execution and retained registry images incur charges; the run-and-attempt-tagged
bootstrap image remains in ACR and requires separately approved retention or
cleanup. The private network and managed-identity share mount still require
validation in your Azure environment.

After success, run the web deployment. Re-running initialization on a populated
store intentionally fails. For existing SQLite data, use the approved import
procedure from a privately connected administration host instead.

### Deploy the PoC

The workflow logs both Azure CLI and azd in through GitHub OIDC. Its maintenance
gate verifies the CLI
subscription, tenant, service-principal type and client ID, and checks that the
vault permits RBAC and template deployment. It reads only the selected secret's
ID, never its value, and verifies that the latest version resolves before
inventorying or changing the target. No secret-version variable is required.
Bicep reads the latest value through a
secure deployment-time Key Vault reference; the Container App uses its
user-assigned identity and a versionless Key Vault reference to the same
secret, allowing Container Apps to refresh to the latest version automatically.
Do not rotate the secret between the gate and deployment. The deployment
owner must confirm `AZURE_PRINCIPAL_ID` belongs to that service principal.
Bicep intentionally assigns registry publishing to `ServicePrincipal`, not to
an interactive user. The parameter mapping is in
[main.parameters.json](../infra/main.parameters.json). No password is stored in
GitHub variables, azd configuration, Bicep outputs or command arguments.

For the existing PoC, configure [the shared AI settings](#shared-ai-configuration),
then dispatch **Approved web deployment** with the default `deploy` action.
Check `maintenance_approved` to authorize the run and confirm that all
external share writers are stopped. The run stops the app, provisions Azure
resources, verifies private PostgreSQL networking, publishes the web image,
and resumes the app. At startup, the app adds the access-request and jingle
diagnostic schemas to an existing PostgreSQL store regardless of `LYRIC_ENABLED`, then validates the
complete required schema before starting the worker. This additive upgrade
does not reset existing data. Paid-text tables are added only when
`LYRIC_ENABLED` is true; startup accepts the setting case-insensitively,
including Azure's `True` value. A failed upgrade or validation prevents the
worker from starting.
If chat remains unavailable after deployment, also verify the account's
`paid_speech` entitlement, text configuration, and usage-record schema.

`preview` is optional and still leaves an existing app stopped. Use
`provision` only if you need infrastructure without deploying the app, such
as when creating a fresh environment. It also leaves the app stopped. For a fresh, empty store,
run the bootstrap workflow's
[`initialize-database` action](#initialize-a-fresh-postgresql-store).
Alternatively, from an approved VNet-connected administration host, initialize
an explicitly empty store or import the backed-up SQLite stores by following
the [SQLite import steps](#import-existing-sqlite-data).
The host must resolve the ordinary server hostname to the private endpoint
address and establish a TLS-validated database connection. Do not enable public
database access for an import. Keep all source files and backups until cutover
is separately approved.

After a fresh initialization or import, verify the store before deploying.
Startup refuses an absent or incomplete PostgreSQL initialization marker.
Normal deployment does not authorize deletion or destructive migration.

The whole workflow is serialized with cancellation disabled. Do not run
another workflow or direct ARM/CLI deployment against the same share
concurrently. The hook checks do not replace Azure access controls; restrict
deployment permissions to the approved pipeline and authorized maintenance
operators.

In the workflow, `azd env get-values` shows `WEB_ENDPOINT`, `AZURE_RESOURCE_GROUP`,
`AZURE_CONTAINER_APP_NAME`, `AZURE_CONTAINER_ENVIRONMENT_NAME`,
`AZURE_STORAGE_ACCOUNT_NAME`, `AZURE_FILE_SHARE_NAME`,
`AZURE_POSTGRESQL_HOST`, `AZURE_POSTGRESQL_DATABASE` and
`AZURE_VIRTUAL_NETWORK_NAME`.

The first provision uses a temporary nginx image until the workflow publishes
the prebuilt web image and updates the app to its registry digest with
`az containerapp update --image`. `azd provision` alone does not deploy the application and may
reset an existing app to the bootstrap image. The approved workflow stops this
revision before returning from `provision`. Do not treat bootstrap health as
application readiness. If the mount fails, inspect Container Apps system logs,
RBAC propagation, preview availability, Kerberos settings, port 445 and storage
network rules. Do not enable account keys as a workaround.

Use the printed `WEB_ENDPOINT` to obtain the exact callback URI. Have the
registration owner approve and add it if it is missing, then validate sign-in.
`/healthz` only checks the process; `/api/config` checks identity metadata,
not the storage mount or a successful user login.

## Safe updates and maintenance

### Import existing SQLite data

Use an approved VNet-connected administration host and maintenance window.
Stop and verify all writers and [back up](#backup-and-restore) the complete data
directory, including SQLite databases and journals, the initialization marker,
private audio, and melody artifacts.

Set `EARWYRM_DATA_DIR` to the existing absolute directory and provide
`EARWYRM_DATABASE_URL` through a secure process environment or secret reference.
Require `sslmode=verify-full` with a trusted CA and an empty PostgreSQL target
schema. Do not pass credentials as command arguments.

```bash
npm run database -- import-sqlite
```

The import requires the existing `.earwyrm-initialized` marker and both SQLite
databases. It validates records and referenced artifacts, writes the
PostgreSQL initialization marker last, and rolls back PostgreSQL changes on
failure. When the SQLite web database has an `access_requests` table, its
current request records are imported; older SQLite sources without that table
remain valid. It does not delete SQLite or media, switch the app, or overwrite
a nonempty target. Verify the PostgreSQL-backed app before approving cutover.
Keep the backups and SQLite source. After PostgreSQL accepts new writes, do
not point the app at stale SQLite data; reverse migration requires separate
approval and reconciliation.

### Shared AI configuration

The normal workflow provisions one Microsoft Foundry `AIServices` account
(`S0`) and a model deployment shared by chat and lyrics. Voice and text are
enabled together; there are no per-feature approvals or dispatch switches.
Speech and Content Safety use their own endpoints on the shared account.
Paid score composition uses this same model deployment and existing text
settings. It adds no composer-specific deployment flag or mandatory preview
gate; each paid score request still requires explicit user consent.

Set these nonsecret variables once in the `earwyrm-web` GitHub environment,
and update them when optional pricing or model configuration changes:

| Variable | JSON fields |
|---|---|
| `EARWYRM_SPEECH_SETTINGS` | Optional: `usdPerMillionCharacters`, `rateSource`, `rateCheckedOn`; `{}` enables Speech without pricing |
| `EARWYRM_LYRIC_SETTINGS` | Required: `modelName`, `modelVersion`, `modelSku`, `modelCapacity`; optional: `modelCallMaxUsd`, `safetyCallMaxUsd` |

Set each settings variable to one JSON object. Use quoted strings for all
values except `modelCapacity`, which is a positive integer in Azure's
deployment capacity units. Use `Standard`, `GlobalStandard`, or
`DataZoneStandard` only after confirming the SKU's pricing, data residency,
and available quota for the chosen model and version. Set
`EARWYRM_AI_LOCATION` to override the application region before the first
provision. Never include a key or token. Use the regional S0 neural Speech rate
per million characters, a pricing URL or quote reference for `rateSource`, and
the date you checked it (`YYYY-MM-DD`) for `rateCheckedOn`. The deployment
attaches the new account ID and region automatically; no media-share file or
Speech key is needed. Missing or invalid price metadata makes estimates
unavailable, not generation unavailable. Deprecated `perRunCapUsd`,
`perActionCapUsd`, and `totalBudgetUsd` fields remain accepted for older JSON
but are ignored and no longer injected as runtime spending limits.

The deployment identity needs permission to create Cognitive Services
accounts, model deployments, and scoped role assignments. The existing
`paid_speech` entitlement still governs legacy requests; enabled baseline users
can generate full jingles. Application monetary caps do not govern requests.
Deployment does not make billable model or Speech calls
to test the endpoints. After deployment, verify managed identity, Speech word
timings, structured model output, and both Content Safety checks on the PoC.

Before enabling paid score use, verify that the selected model/version supports
the required structured output and confirm current uncached model pricing,
output-token limits, and available provider quota. The
deployment workflow does not test paid score generation or validate provider
timeout and billing reconciliation behavior.

Score telemetry is API-only: configure the process host's OpenTelemetry SDK,
exporter, context propagator, service name/version, deployment environment and
SDK resource attributes before relying on it. No in-process exporter or
destination is configured by the app. Offline tests verify content-free spans,
duration measurements and reported token counts, not export delivery.

#### Diagnose a failed browser jingle

Copy the **Diagnostic ID** from the failure message. It is also available as
`X-Earwyrm-Diagnostic-Id` on `POST /api/jingles` in the browser's Network tab.
An enabled administrator can open **Manage access**, select **Job diagnostics**,
and check that ID. The result shows the last recorded stage and outcome, plus
available provider operation, HTTP status, recognized error code, rejected
parameter and UUID request ID. Values outside the allowlist are unavailable.
For newly recorded failures, the result also shows allowlisted failure reasons
when the application can identify them. Successful HTTP responses do not have
error codes; a later validation or generation step can still fail. Older records
do not have saved failure reasons.
Provider events cover instrumented model and safety HTTP calls, not every
service or every failure. A successful provider response does not imply a
successful jingle.

An unknown outcome means the worker serving the lookup cannot confirm that a
recorded running request is still active. The request may have been interrupted
or may be running on another instance. Check the user's jingle history and
billing evidence before retrying; costs or results may exist. Billing totals
alone do not establish the job outcome.

Diagnostic records are retained for 30 days and are hidden after expiration;
physical cleanup occurs when another diagnostic is created. Requests made before
this feature do not have these records, and failed diagnostic writes can leave
an incomplete record. Initial diagnostic write failure prevents generation;
later failure is reported as an uncertain outcome.

New model exchanges include the request and response bodies for administrators.
These can contain customer descriptions, generated lyrics and other sensitive
content. Each body is limited to 64 KiB; the diagnostic reports when a body
exceeds that limit or cannot be read. Transport headers and endpoint URLs are not
captured, although customer or model content may itself include sensitive data.
Safety-service bodies are not captured. Older jobs do not
have model bodies. Model content is not written to diagnostic logs.

For additional process-level details, search the local API terminal or the
container **console** logs in Azure Container Apps for the ID. For older
requests, use your configured log destination if it retained the console stream.
This does not require an OpenTelemetry exporter.

The matching JSON lines have `scope: "earwyrm.jingle"`. Start with
`request_finished` for the final stage and HTTP status. Then check:

* `lyric_outcome` for the lyric step, result, and reason codes. For example,
  `rejected` with `model_refusal` is different from `retry_exhausted`
  with `cta_placement`.
* `lyric_attempt_failed` for the reason each candidate failed, including the
  final attempt.
* `provider_http` for the operation, elapsed milliseconds, and upstream HTTP
  status when a response was received. HTTP 200 does not mean that the model
  output passed validation.

For browser jingles, the API uses its own pronunciation-based syllable counts.
A disagreement with the counts reported by the model no longer rejects a draft
that otherwise passes validation. The actual meter and screening checks still
apply.

The logs do not include prompts, draft lyrics, provider responses, credentials,
or account IDs. They do not confirm charges and cannot explain requests made
before the diagnostic feature was deployed.

The `azure.yaml` web service selects `Dockerfile.web`. That image installs
FluidSynth and `fluid-soundfont-gm`, sets `EARWYRM_SOUNDFONT` to
`/usr/share/sounds/sf2/FluidR3_GM.sf2`, and retains the package notice at
`/usr/share/doc/fluid-soundfont-gm/copyright`. Verify non-root readability and
sampled rendering in the built image before deployment; this is a local image
check, not a deployment claim or a legal review of package attribution.

### Upgrade an existing PostgreSQL store

The cloud app runs the additive upgrade automatically. To run it manually for
repair, use the stopped-writer and backup procedures from a VNet-connected
host with the private database's connection environment:

```bash
npm run database -- upgrade --data-dir /absolute/path/to/private-data
```

This command can be repeated and refuses an uninitialized or incomplete
store. Do not use `initialize-fresh` to upgrade an existing store; it resets
application records and known runtime files.

The additive upgrade preserves usage, permissions, owner attribution and
legacy budget overrides, while making Speech/text/score estimate columns
nullable. Startup validation requires this migration; use the explicit upgrade
path for an existing store, never a reset. Old overrides and environment caps
no longer enforce spending limits. Administrators can use **Manage access** >
**Usage** for informational estimates and recorded actuals, without allowance
administration. Historical unknown usage does not block unrelated new jingles;
same-job recovery and unknown-outcome safeguards remain.
See [usage reporting](audio-poc/web-app.md#view-usage) for accounting semantics
and protected compatibility APIs.

### Diagnose container startup failures

The supervisor logs `Cloud web startup or worker failed` with the failing
`stage` and recognized error codes, without raw exception messages, connection
strings, credentials or filesystem paths. Worker failures also report the exit
status and signal. Earlier images emit only the generic failure message; that
message alone does not establish a cause. Deploy the diagnostics update through
the approved workflow before collecting the new fields.

* `configuration`: Check that `EARWYRM_DATA_DIR` is configured.
* `writer-lock`: Check the mounted share, UID permissions, competing writers and
  availability of `flock`. `EARWYRM_DATA_NOT_MOUNTED` means the path is not a
  mount in the container's mount table. Do not remove the lock or bypass checks.
* `database-configuration`: Check mutually exclusive URL/field settings,
  required fields and TLS configuration without printing their values.
* `database-preparation`: Check private DNS, connectivity, TLS and database
  authentication using the reported code. `28P01` indicates invalid database
  password authentication. An uninitialized/incomplete-store diagnostic requires
  reviewing the explicit initialization/import step; startup never initializes
  PostgreSQL automatically. Do not reinitialize an existing store.
* `worker`: Inspect the preceding worker logs and exit status or signal.

Unrecognized errors are withheld rather than logged verbatim. Share only the
stage, recognized codes, exit status and signal when requesting diagnostics.

### Maintain writer exclusion

[azure.yaml](../azure.yaml) registers fail-closed `preprovision` and `predeploy`
hooks using [deployment_gate.ts](../scripts/deployment_gate.ts). These hooks
require the approved GitHub OIDC context, the approved vault configuration and a resolvable latest
secret version. They inventory the isolated resource group and require
`runningStatus: Stopped` plus zero replicas for every revision, including
inactive ones. Transiently empty replicas on a running app do not pass. Any
running replica, missing or invalid inventory, wrong identity, unavailable
secret or CLI error blocks the command. A successful stop request is never
sufficient.

The gate logs recognized Azure command prefixes without arguments or resource
URLs. Failures report the specific safe validation message, a missing setting's
name, or the failed command with its exit status and a recognized Azure error
code when available. Invalid inventory responses report known schema field
names and issue codes. Raw CLI stdout/stderr, response values and user-defined
inventory keys are not logged. Use the last operation line to identify which
lookup failed; do not bypass the gate or dump credentials to diagnose it.
After publishing a diagnostics fix, dispatch a new preview against the updated
branch. Rerunning an old Actions run reuses that run's original commit.

The authorized workflow's `quiesce` action stops only the single app tagged
for this environment's `web` service and polls for zero replicas, timing out
after five minutes. Additional or unrelated apps in the group block the run
without being stopped. A new target with no app can proceed. Share clients
outside this target cannot be discovered by this check: their owners must stop
them and confirm `other_writers_stopped` before approving the run. Real SMB
locking is not assumed. The workflow's `resume` action requires exactly one
replica; this is not proof of application readiness or successful SMB mounting.

After provisioning and the second writer-quiescence check, the approved
workflow runs `node .deployment/tooling/deployment_gate.js verify-network`. The gate requires
exactly one tagged Flexible Server in `Ready` state with public network access
disabled. It checks that the app's environment uses a VNet in the isolated
resource group, exactly one approved endpoint targets that PostgreSQL server
from a separate subnet in the same VNet, and the endpoint DNS zone group and
completed VNet DNS link point to the expected private zone and VNet. Truncated,
missing, ambiguous or invalid inventories and Azure CLI errors fail closed.
The `resume` action repeats these checks before starting the app. No firewall
rules are created or deleted.

These are management-plane checks, not proof of live DNS resolution, routing
or database authentication. Before deployment, verify an actual connection with
full TLS certificate and hostname validation. The fresh-store initialization
job makes that connection inside the private environment; imports and other
administration require equivalent verification from the VNet-connected host.
After deploying, check app startup and a protected database-backed operation;
`/healthz` alone does not establish database readiness.

Do not use ordinary `azd up` as an update shortcut. Provisioning can start a
bootstrap revision, so the workflow quiesces and verifies it before deployment.
Failed or cancelled maintenance can leave the app stopped; keep it stopped until
an authorized operator has reviewed the failure. The gate does not
automatically resume an unsuccessful deployment.

Before any repeat deployment, backup or restore, arrange downtime and stop
**all** applications or clients that can write to the share. Stop the app using
the [Container Apps stop API](https://learn.microsoft.com/rest/api/resource-manager/containerapps/container-apps/stop?view=rest-resource-manager-containerapps-2026-07-01):

```bash
AZURE_RESOURCE_GROUP="$(azd env get-value AZURE_RESOURCE_GROUP)"
AZURE_CONTAINER_APP_NAME="$(azd env get-value AZURE_CONTAINER_APP_NAME)"
APP_ID="$(az containerapp show --resource-group "$AZURE_RESOURCE_GROUP" \
  --name "$AZURE_CONTAINER_APP_NAME" --query id -o tsv)"
az rest --method post \
  --url "https://management.azure.com${APP_ID}/stop?api-version=2026-07-01"
az containerapp revision list --resource-group "$AZURE_RESOURCE_GROUP" \
  --name "$AZURE_CONTAINER_APP_NAME" --all -o table
```

Check replicas for **each** revision with
`az containerapp replica list --resource-group "$AZURE_RESOURCE_GROUP" --name "$AZURE_CONTAINER_APP_NAME" --revision "<revision>"`.
Wait until no replica or other share client is running; a successful stop
request alone is not proof. If that cannot be confirmed, do not proceed. Test
this procedure in the target environment before relying on it.

For an approved update, use the gated workflow, inspect the proposed changes,
and preserve the existing share. For separately authorized maintenance recovery
or backup/restore, the operator may use the
corresponding [start API](https://learn.microsoft.com/rest/api/resource-manager/containerapps/container-apps/start?view=rest-resource-manager-containerapps-2026-07-01)
after maintenance:

```bash
az rest --method post \
  --url "https://management.azure.com${APP_ID}/start?api-version=2026-07-01"
```

Wait for the operation and check logs and replica state. These manual stop/start
commands are for approved maintenance, not an interactive deployment path. Do not run another
`azd up`, direct revision update or additional app against this share while
writers are active. Never treat a successful local lock test as proof that the
Azure SMB lock is reliable.

For PostgreSQL password rotation, stop the app and other writers first. Add the
new password as a new Key Vault secret version; no version variable needs
updating. Container Apps follows the latest version automatically, so keep
writers stopped until the database credential has been updated. Review the
preview, then use the gated provision operation to update the server credential
from the latest secret. Verify a fresh TLS-validated database connection
before deploying or resuming the app. Retain the old secret version and an
approved recovery path until verification succeeds. Rotating the Key Vault
secret alone does not change the PostgreSQL password. If the server update
fails, keep the app stopped and restore the previous password as the latest
Key Vault secret version, then restore the matching server credential through
an approved deployment.

## Backup and restore

Stop and verify all writers as above. Back up both persistence planes during the
same maintenance window so database records and referenced files remain
consistent.

From an approved administration host, create an encrypted PostgreSQL dump with
a trusted `pg_dump` client and full TLS certificate and host verification. Supply
the current database password through a temporary owner-only password file or
an approved secret manager, never as a command argument or shell-history value.
The host must reach the private endpoint through the VNet and resolve its
private DNS records, and must use the trusted system CA bundle. Do not enable
public database access for backups. The server retains seven days of local backups, but those are not an
independent off-server backup and do not include Azure Files data.

On the same stopped deployment, mount the share using a separately authorized
managed identity and [Azure Files managed-identity instructions](https://learn.microsoft.com/azure/storage/files/files-managed-identities).
That host needs network access and its own appropriate role assignment; the
Container Apps environment identity is not available there. Copy the **entire**
share, including hidden files, SQLite source files, journals, private audio and
working files, to an encrypted, access-controlled backup location outside this
share and storage account. Record the database dump time, share backup time and
access policy. A share snapshot can supplement the copy but is not an
independent backup and does not by itself make live data consistent.

Test restoration to a new isolated PostgreSQL server/database and a separate
mounted directory before replacing anything. Restore the database dump with a
trusted `pg_restore` client, then restore the file backup without modifying the
source. Preserve the original server, share and backups. Verify the initialization
marker and required schemas, compare expected records and ownership, and check
that every referenced audio and melody artifact exists and can be read by UID
10001. Start an isolated app against the restored targets and verify sign-in,
records and media retrieval. Do not switch live traffic until the recovery has
been separately approved.

For an approved recovery, provision separate database and file targets, restore
and verify both, and then update the deployment to reference those targets.
Review the preview before provisioning or deploying. Keep the original database,
share and independent backups until the restored app has passed acceptance;
do not delete or overwrite them. This recovery sequence requires a live test
before relying on it.

## Cloud acceptance

The implementation has not been validated against live Azure resources. After
separate approval, verify that the application reaches PostgreSQL using
certificate- and host-validated TLS and reaches the file share through its
managed identity. Exercise a revision update and confirm writer exclusion.
Sign in, select a synthetic brief, render an instrumental, compare and evaluate
it, and download the protected audio and evidence. Restart and retrieve the
same records and audio. Confirm a second user cannot read them, test a mount or
database failure, and perform a backup and isolated restore of both PostgreSQL
records and file data. Record failures honestly; do not enable paid Speech for
this check.

## Teardown

`azd down` can delete the resource group, file share and all application data.
Obtain separate approval, verify the subscription and environment, and verify
an independent backup before destructive teardown. Existing app registrations,
consent and unrelated resources need their own owner-approved treatment.
