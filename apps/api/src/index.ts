import { TaskRequest, AudioInput, VisionInput, EmbeddingInput, ImageInput, RagQueryRequest, KnowledgeIngestRequest } from "../../../packages/contracts/src/index.js";
import { verifyNestAiToken, requireCapability, readNestAiTokenHeader, type NestAiClaims } from "../../../packages/auth/src/index.js";
import { verifyFirebaseAppCheckToken } from "../../../packages/app-check/src/index.js";
import { classifyPrivacy, redactSensitiveText } from "../../../packages/privacy-firewall/src/index.js";
import { scanPromptInjection, type PromptGuardDecision } from "../../../packages/prompt-guard/src/index.js";
import { getTask, type TaskDefinition } from "../../../packages/task-registry/src/index.js";
import { promptGuardPolicy } from "../../../packages/policy-engine/src/index.js";
import { routeCandidates, type RouteDecision } from "../../../packages/router/src/index.js";
import {
  generateWithCloudflare,
  generateWithGemini,
  generateWithGroq,
  generateWithMistral,
  streamWithCloudflare,
  streamWithGemini,
  streamWithGroq,
  streamWithMistral,
  transcribeWithCloudflare,
  transcribeWithGroq,
  extractDocumentTextWithCloudflare,
  extractDocumentsTextWithCloudflare,
  embedWithCloudflare,
  generateImageWithCloudflare,
  classifyPromptGuardWithGroq,
  rerankWithCloudflare,
  probeGroq,
  probeGemini,
  probeMistral,
  type ProviderProbeResult,
  type GenerateRequest,
  type GenerateResult,
  type WorkersAiBinding,
} from "../../../packages/providers/src/index.js";
import { assertProviderFreeQuota, assertModelFreeQuota, assertWithinFreeBudget } from "../../../packages/cost-guard/src/index.js";
import { safeTrace, persistTrace, recordProviderHealthSample, evaluateSloAlerts } from "../../../packages/observability/src/index.js";
import { incrementUsage, getDimensionalUsage, incrementDimensionalUsage, recordRuntimeEvent, type D1DatabaseLike } from "../../../packages/usage-ledger/src/index.js";
import { buildTaskPrompt } from "../../../packages/prompt-registry/src/index.js";
import { getStructuredContract, validateStructuredText, assertGroundedEvidenceInput, verifyGroundedEvidence } from "../../../packages/structured-output/src/index.js";
import { CircuitBreaker, executeWithSafeFallback } from "../../../packages/resilience/src/index.js";
import type { Locale } from "../../../packages/i18n/src/index.js";
import { cacheGet, cachePut, type KvNamespaceLike } from "../../../packages/cache/src/index.js";
import { createJob, enqueueJob, getJobForScope, getJobResult, nextAttempt, putJobResult, retryDelaySeconds, updateJobStatus, type JobEnvelope, type QueueLike } from "../../../packages/jobs/src/index.js";
import { buildMissionControlOverview, controlPlaneApps, controlPlaneTasks, controlPlaneProviders, controlPlaneAudit, controlPlaneKnowledge, controlPlaneEvaluations, controlPlaneObservability, controlPlaneCostQuota, syncStaticControlPlane, recordEvaluationProbe, createControlPlaneDraft, promoteControlPlaneDraft, recordPromptDraftEvaluation, getPromptDraftInstructions, getActivePromptOverride, applyActiveRoutePreference, applyActivePolicyOverlay, controlPlanePromptsResolved, controlPlaneRoutesResolved, controlPlanePoliciesResolved } from "../../../packages/control-plane/src/index.js";
import { validateAppManifest, assertManifestTaskOwnership, persistAppManifest } from "../../../packages/app-manifest/src/index.js";
import { verifyGitHubWorkloadToken } from "../../../packages/workload-auth/src/index.js";
import { queryKnowledge, upsertKnowledge, persistKnowledgeSource, ragOrganizationHash, ragScopedSourceId, applyRerankResults, type VectorizeLike, type RetrievedEvidence } from "../../../packages/rag/src/index.js";
import { getR2Usage, putR2Object, r2Utf8Size, reconcileR2Inventory, type R2BucketLike } from "../../../packages/r2-storage/src/index.js";
import { assertEvalTargetAllowed } from "../../../packages/evaluation-lab/src/index.js";
import { assertFreeSyntheticEvalInput } from "../../../packages/evaluation-lab/src/free-only-eval.js";
import { isLegacyNestLocalCreditFlow, assertCommercialEntitlement, quoteNestLocalTask, grantCredits, revokePaidCredits, getCreditBalance, reserveCredits, finalizeCredits, releaseStaleReservations, recordProviderCost, sha256, type CreditReservation, type CommercialDatabase } from "../../../packages/commercial-credits/src/index.js";

type RateLimiter = { limit(input: { key: string }): Promise<{ success: boolean }> };

export type Env = {
  AI: WorkersAiBinding;
  AI_RATE_LIMITER: RateLimiter;
  DB: D1DatabaseLike;
  CACHE?: KvNamespaceLike;
  JOBS?: QueueLike<JobEnvelope>;
  JOBS_DLQ?: QueueLike<{ job: JobEnvelope; error: string }>;
  VECTORIZE?: VectorizeLike;
  KNOWLEDGE_BUCKET?: R2BucketLike;
  GROQ_API_KEY?: string;
  GEMINI_API_KEY?: string;
  MISTRAL_API_KEY?: string;
  NVIDIA_API_KEY?: string;
  HUB_JWKS_URL: string;
  HUB_TOKEN_ISSUER: string;
  NESTAI_TOKEN_AUDIENCE: string;
  FIREBASE_PROJECT_NUMBER: string;
  APP_CHECK_REQUIRED: "true" | "false";
  AI_BILLING_MODE: "FREE_ONLY";
  ALLOW_PAID_FALLBACK: "false";
  AUTO_UPGRADE_PROVIDER: "false";
  AI_ALL_ENABLED: "true" | "false";
  AI_EXTERNAL_PROVIDERS_ENABLED: "true" | "false";
  AI_PAID_ENABLED: "false";
  AI_COMMERCIAL_CREDITS_ENABLED?: "true" | "false";
  AI_TOOLS_WRITE_ENABLED: "true" | "false";
  AI_CONNECT_ENABLED?: "true" | "false";
  AI_FINANCE_ENABLED?: "true" | "false";
  AI_NESTLUME_ENABLED?: "true" | "false";
  AI_LUMEVIA_ENABLED?: "true" | "false";
  AI_LUMEVIA_DEMO_ENABLED?: "true" | "false";
  LUMEVIA_APP_CHECK_APP_ID?: string;
  AI_NESTAFFILIATE_ENABLED?: "true" | "false";
  AI_NESTLOCAL_ENABLED?: "true" | "false";
  AI_NESTJOURNEY_ENABLED?: "true" | "false";
  AI_MUSICSCALE_ENABLED?: "true" | "false";
  AI_HUB_ENABLED?: "true" | "false";
  AI_JOBS_ENABLED?: "true" | "false";
  AI_CACHE_ENABLED?: "true" | "false";
  AI_VECTORIZE_ENABLED?: "true" | "false";
  AI_R2_WRITES_ENABLED?: "true" | "false";
  AI_PROMPT_GUARD_ENABLED?: "true" | "false";
  AI_RAG_RERANK_ENABLED?: "true" | "false";
  AI_BGE_M3_ENABLED?: "true" | "false";
  AI_LOCAL_WEBGPU_ENABLED?: "true" | "false";
  AI_NVIDIA_EVAL_ENABLED?: "true" | "false";
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8" } });
}

function errorCode(error: unknown): string {
  return error instanceof Error ? error.message : "INTERNAL_ERROR";
}

function statusFor(code: string): number {
  if (code.startsWith("AUTH_") || code.startsWith("APP_CHECK_")) return 401;
  if (code === "TASK_NOT_REGISTERED" || code === "AI_CREDIT_RESERVATION_NOT_FOUND") return 404;
  if (code === "AI_INPUT_TOO_LARGE") return 413;
  if (code === "AI_MONTHLY_CREDITS_EXHAUSTED" || code === "AI_TRIAL_CREDITS_EXHAUSTED") return 402;
  if (code.includes("IDEMPOTENCY") || code.includes("REPLAY") || code.includes("FINALIZATION_CONFLICT")) return 409;
  if (code === "TRIAL_EXPIRED" || code.startsWith("AI_HUB_ENTITLEMENT_")) return 403;
  if (code.startsWith("AI_CREDIT_") || code === "AI_CREDITS_NOT_ENABLED") return 422;
  if (code.startsWith("COST_GUARD_") || code.startsWith("R2_") || code === "RATE_LIMITED") return 429;
  if (code.startsWith("PRIVACY_") || code.startsWith("PROMPT_GUARD_") || code.startsWith("OUTPUT_SCHEMA_") || code.startsWith("EVIDENCE_") || code === "ROUTER_NO_ELIGIBLE_MODEL") return 422;
  if (code === "AI_DISABLED" || code === "APP_AI_DISABLED") return 503;
  if (code === "PROVIDER_TIMEOUT") return 504;
  return 500;
}

type JwksKey = JsonWebKey & { kid?: string; alg?: string; use?: string };
let jwksCache: { expiresAt: number; keys: JwksKey[] } | null = null;

export function resetHubJwksCacheForTests(): void {
  jwksCache = null;
}
const breaker = new CircuitBreaker({ failureThreshold: 3, openMs: 30_000 });

async function resolveHubPublicJwk(token: string, env: Env): Promise<JsonWebKey> {
  const header = readNestAiTokenHeader(token);
  const now = Date.now();
  if (!jwksCache || jwksCache.expiresAt <= now) {
    const response = await fetch(env.HUB_JWKS_URL, { headers: { accept: "application/json" } });
    if (!response.ok) throw new Error("AUTH_JWKS_UNAVAILABLE");
    const body = await response.json() as { keys?: JwksKey[] };
    if (!Array.isArray(body.keys) || body.keys.length === 0) throw new Error("AUTH_JWKS_EMPTY");
    jwksCache = { keys: body.keys, expiresAt: now + 300_000 };
  }
  const key = header.kid
    ? jwksCache.keys.find((candidate) => candidate.kid === header.kid)
    : jwksCache.keys.length === 1 ? jwksCache.keys[0] : undefined;
  if (!key) throw new Error("AUTH_KEY_NOT_FOUND");
  if (key.kty !== "EC" || key.crv !== "P-256") throw new Error("AUTH_KEY_UNSUPPORTED");
  return key;
}

function appFlag(task: TaskDefinition, env: Env): "true" | "false" | undefined {
  const flags: Record<string, "true" | "false" | undefined> = {
    connect: env.AI_CONNECT_ENABLED,
    nestfinance: env.AI_FINANCE_ENABLED,
    nestlume: env.AI_NESTLUME_ENABLED,
    nestaffiliate: env.AI_NESTAFFILIATE_ENABLED,
    nestlocal: env.AI_NESTLOCAL_ENABLED,
    nestjourney: env.AI_NESTJOURNEY_ENABLED,
    musicscale: env.AI_MUSICSCALE_ENABLED,
    millionsnest: env.AI_HUB_ENABLED,
  };
  return flags[task.app];
}

function assertKillSwitches(task: TaskDefinition, env: Env): void {
  if (env.AI_ALL_ENABLED !== "true") throw new Error("AI_DISABLED");
  if (task.app === "lumevia" && (env.AI_LUMEVIA_ENABLED !== "true" || (task.id === "lumevia.demo.compose" && env.AI_LUMEVIA_DEMO_ENABLED !== "true"))) throw new Error("APP_AI_DISABLED");
  if (appFlag(task, env) === "false") throw new Error("APP_AI_DISABLED");
}

function availableProviders(env: Env): string[] {
  const result = ["cloudflare"];
  if (env.AI_EXTERNAL_PROVIDERS_ENABLED === "true") {
    if (env.GROQ_API_KEY) result.push("groq");
    if (env.GEMINI_API_KEY) result.push("gemini");
    if (env.MISTRAL_API_KEY) result.push("mistral");
  }
  return result;
}

async function providerSecretFingerprint(secret: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(secret));
  return Array.from(new Uint8Array(digest))
    .slice(0, 8)
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

async function cachedProviderProbe(
  env: Env,
  provider: "groq" | "gemini" | "mistral",
): Promise<ProviderProbeResult> {
  const secret =
    provider === "groq" ? env.GROQ_API_KEY :
    provider === "gemini" ? env.GEMINI_API_KEY :
    env.MISTRAL_API_KEY;

  if (!secret) return { provider, state: "unconfigured" };
  const fingerprint = await providerSecretFingerprint(secret);
  const cacheKey = "provider-probe:v2:" + provider + ":" + fingerprint;

  if (env.CACHE) {
    const cached = await env.CACHE.get(cacheKey);
    if (cached) {
      try {
        return JSON.parse(cached) as ProviderProbeResult;
      } catch {
        await env.CACHE.delete(cacheKey);
      }
    }
  }

  const result =
    provider === "groq" ? await probeGroq(secret) :
    provider === "gemini" ? await probeGemini(secret) :
    await probeMistral(secret);

  if (env.CACHE) {
    await env.CACHE.put(cacheKey, JSON.stringify(result), {
      expirationTtl: result.state === "ready" ? 21_600 : 3_600,
    });
  }
  return result;
}

async function authenticateAdminRequest(request: Request, env: Env): Promise<NestAiClaims> {
  const authorization = request.headers.get("authorization");
  if (!authorization?.startsWith("Bearer ")) throw new Error("AUTH_MISSING_BEARER");

  const organizationId = request.headers.get("x-millionsnest-org");
  if (!organizationId) throw new Error("AUTH_TENANT_REQUIRED");

  const appHeader = request.headers.get("x-millionsnest-app");
  if (appHeader !== "nestai") throw new Error("AUTH_APP_HEADER_MISMATCH");

  const token = authorization.slice(7);
  const publicJwk = await resolveHubPublicJwk(token, env);
  const claims = await verifyNestAiToken(token, {
    issuer: env.HUB_TOKEN_ISSUER,
    audience: env.NESTAI_TOKEN_AUDIENCE,
    publicJwk,
    expectedOrganizationId: organizationId,
    expectedAppId: "nestai",
  });
  requireCapability(claims, "ai:admin");

  if (claims.tokenType !== "service" && env.APP_CHECK_REQUIRED === "true") {
    const appCheckToken = request.headers.get("x-firebase-appcheck");
    if (!appCheckToken) throw new Error("APP_CHECK_REQUIRED");
    if (!claims.appCheckAppId) throw new Error("APP_CHECK_BINDING_MISSING");
    await verifyFirebaseAppCheckToken(appCheckToken, {
      projectNumber: env.FIREBASE_PROJECT_NUMBER,
      expectedAppId: claims.appCheckAppId,
    });
  }
  return claims;
}

async function authenticateScopedRequest(request: Request, env: Env): Promise<NestAiClaims> {
  const authorization = request.headers.get("authorization");
  if (!authorization?.startsWith("Bearer ")) throw new Error("AUTH_MISSING_BEARER");

  const organizationId = request.headers.get("x-millionsnest-org");
  if (!organizationId) throw new Error("AUTH_TENANT_REQUIRED");
  const appId = request.headers.get("x-millionsnest-app");
  if (!appId) throw new Error("AUTH_APP_HEADER_MISMATCH");

  const token = authorization.slice(7);
  const publicJwk = await resolveHubPublicJwk(token, env);
  const claims = await verifyNestAiToken(token, {
    issuer: env.HUB_TOKEN_ISSUER,
    audience: env.NESTAI_TOKEN_AUDIENCE,
    publicJwk,
    expectedOrganizationId: organizationId,
    expectedAppId: appId,
  });
  requireCapability(claims, "ai:run");

  if (claims.tokenType !== "service" && env.APP_CHECK_REQUIRED === "true") {
    const appCheckToken = request.headers.get("x-firebase-appcheck");
    if (!appCheckToken) throw new Error("APP_CHECK_REQUIRED");
    if (!claims.appCheckAppId) throw new Error("APP_CHECK_BINDING_MISSING");
    await verifyFirebaseAppCheckToken(appCheckToken, {
      projectNumber: env.FIREBASE_PROJECT_NUMBER,
      expectedAppId: claims.appCheckAppId,
    });
  }
  return claims;
}

async function authenticateRequest(args: {
  request: Request;
  env: Env;
  task: TaskDefinition;
  organizationId: string;
}): Promise<NestAiClaims> {
  const authorization = args.request.headers.get("authorization");
  if (!authorization?.startsWith("Bearer ")) throw new Error("AUTH_MISSING_BEARER");

  const appHeader = args.request.headers.get("x-millionsnest-app");
  if (!appHeader || appHeader !== args.task.app) throw new Error("AUTH_APP_HEADER_MISMATCH");

  const token = authorization.slice(7);
  const publicJwk = await resolveHubPublicJwk(token, args.env);
  const claims = await verifyNestAiToken(token, {
    issuer: args.env.HUB_TOKEN_ISSUER,
    audience: args.env.NESTAI_TOKEN_AUDIENCE,
    publicJwk,
    expectedOrganizationId: args.organizationId,
    expectedAppId: args.task.app,
  });
  requireCapability(claims, args.task.capability);
  if (args.task.app === "lumevia") {
    const guest = args.task.id === "lumevia.demo.compose";
    if (new URL(args.request.url).pathname !== "/v1/run" || (guest ? claims.tokenType !== "guest" || claims.organizationId !== "public:lumevia" : claims.tokenType !== "user" || claims.organizationId !== "studio:lumevia")) throw new Error("AUTH_LUMEVIA_SCOPE_DENIED");
    if (!args.env.LUMEVIA_APP_CHECK_APP_ID || claims.appCheckAppId !== args.env.LUMEVIA_APP_CHECK_APP_ID || args.env.APP_CHECK_REQUIRED !== "true") throw new Error("APP_CHECK_LUMEVIA_DENIED");
  }

  // A new credit policy can only meter certified NestLocal text /run calls.
  // Other entry points fail closed instead of quietly providing unmetered paid features.
  if (isLegacyNestLocalCreditFlow(args.env.AI_COMMERCIAL_CREDITS_ENABLED, args.task.app) &&
      !["/v1/run", "/v1/credits/quote"].includes(new URL(args.request.url).pathname)) {
    throw new Error("AI_CREDIT_TASK_UNCERTIFIED");
  }

  if (claims.tokenType === "guest") {
    if (claims.organizationId !== "public:" + args.task.app) throw new Error("AUTH_GUEST_TENANT_DENIED");
    if (!["P0_PUBLIC", "P1_INTERNAL"].includes(args.task.defaultSensitivity)) {
      throw new Error("AUTH_GUEST_SENSITIVITY_DENIED");
    }
  }

  if (claims.tokenType !== "service" && args.env.APP_CHECK_REQUIRED === "true") {
    const appCheckToken = args.request.headers.get("x-firebase-appcheck");
    if (!appCheckToken) throw new Error("APP_CHECK_REQUIRED");
    if (!claims.appCheckAppId) throw new Error("APP_CHECK_BINDING_MISSING");
    await verifyFirebaseAppCheckToken(appCheckToken, {
      projectNumber: args.env.FIREBASE_PROJECT_NUMBER,
      expectedAppId: claims.appCheckAppId,
    });
  }

  return claims;
}

async function withTimeout<T>(work: (signal: AbortSignal) => Promise<T>, timeoutMs: number): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await Promise.race([
      work(controller.signal),
      new Promise<T>((_, reject) => {
        setTimeout(() => reject(new Error("PROVIDER_TIMEOUT")), timeoutMs);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

async function generateForRoute(env: Env, request: GenerateRequest): Promise<GenerateResult> {
  const started = Date.now();
  try {
    let result: GenerateResult;
    if (request.route.provider === "cloudflare") result = await generateWithCloudflare(env.AI, request);
    else if (request.route.provider === "groq") result = await generateWithGroq(env.GROQ_API_KEY ?? "", request);
    else if (request.route.provider === "gemini") result = await generateWithGemini(env.GEMINI_API_KEY ?? "", request);
    else if (request.route.provider === "mistral") result = await generateWithMistral(env.MISTRAL_API_KEY ?? "", request);
    else throw new Error("PROVIDER_NOT_IMPLEMENTED");

    await recordProviderHealthSample(env.DB, {
      providerId: request.route.provider,
      success: true,
      durationMs: Date.now() - started,
      circuitState: breaker.snapshot(request.route.provider + ":" + request.route.providerModelId).state,
    });
    return result;
  } catch (error) {
    await recordProviderHealthSample(env.DB, {
      providerId: request.route.provider,
      success: false,
      durationMs: Date.now() - started,
      errorCode: errorCode(error),
      circuitState: breaker.snapshot(request.route.provider + ":" + request.route.providerModelId).state,
    });
    throw error;
  }
}

async function streamForRoute(env: Env, request: GenerateRequest): Promise<AsyncIterable<string>> {
  if (request.route.provider === "cloudflare") return streamWithCloudflare(env.AI, request);
  if (request.route.provider === "groq") return streamWithGroq(env.GROQ_API_KEY ?? "", request);
  if (request.route.provider === "gemini") return streamWithGemini(env.GEMINI_API_KEY ?? "", request);
  if (request.route.provider === "mistral") return streamWithMistral(env.MISTRAL_API_KEY ?? "", request);
  throw new Error("PROVIDER_NOT_IMPLEMENTED");
}

async function emitTrace(env: Env, trace: Awaited<ReturnType<typeof safeTrace>>): Promise<void> {
  await persistTrace(env.DB, trace);
  console.log(JSON.stringify(trace));
}

function sse(event: string, data: unknown): Uint8Array {
  return new TextEncoder().encode("event: " + event + "\ndata: " + JSON.stringify(data) + "\n\n");
}

async function nextWithDeadline<T>(
  iterator: AsyncIterator<T>,
  deadlineMs: number,
  signal: AbortSignal,
): Promise<IteratorResult<T>> {
  if (signal.aborted) throw new Error("CLIENT_ABORTED");
  const remaining = deadlineMs - Date.now();
  if (remaining <= 0) throw new Error("PROVIDER_TIMEOUT");
  return Promise.race([
    iterator.next(),
    new Promise<IteratorResult<T>>((_, reject) => {
      const timer = setTimeout(() => reject(new Error("PROVIDER_TIMEOUT")), remaining);
      signal.addEventListener("abort", () => {
        clearTimeout(timer);
        reject(new Error("CLIENT_ABORTED"));
      }, { once: true });
    }),
  ]);
}

async function quotaEligibleCandidates(
  env: Env,
  claims: NestAiClaims,
  task: TaskDefinition,
  organizationId: string,
  candidates: RouteDecision[],
): Promise<RouteDecision[]> {
  const eligible: RouteDecision[] = [];

  for (const candidate of candidates) {
    try {
      const [providerUsage, appUsage, organizationUsage, userUsage] = await Promise.all([
        getDimensionalUsage(env.DB, {
          scopeType: "provider",
          scopeId: candidate.provider,
          provider: candidate.provider,
        }),
        getDimensionalUsage(env.DB, {
          scopeType: "app",
          scopeId: task.app,
          provider: candidate.provider,
        }),
        getDimensionalUsage(env.DB, {
          scopeType: "organization",
          scopeId: organizationId,
          provider: candidate.provider,
        }),
        getDimensionalUsage(env.DB, {
          scopeType: "user",
          scopeId: claims.sub,
          provider: candidate.provider,
        }),
      ]);

      assertProviderFreeQuota(candidate.provider, providerUsage.provider_calls, task.priority);
      assertWithinFreeBudget(
        { requestsToday: appUsage.requests, providerCallsToday: appUsage.provider_calls },
        { maxRequestsPerDay: 700, maxProviderCallsPerDay: 700 },
      );
      assertWithinFreeBudget(
        { requestsToday: organizationUsage.requests, providerCallsToday: organizationUsage.provider_calls },
        { maxRequestsPerDay: 300, maxProviderCallsPerDay: 300 },
      );
      assertWithinFreeBudget(
        { requestsToday: userUsage.requests, providerCallsToday: userUsage.provider_calls },
        { maxRequestsPerDay: 100, maxProviderCallsPerDay: 100 },
      );

      eligible.push(candidate);
    } catch {
      continue;
    }
  }

  if (eligible.length === 0) throw new Error("COST_GUARD_PROVIDER_LIMIT");
  return eligible;
}

async function recordProviderAttempt(
  env: Env,
  claims: NestAiClaims,
  task: TaskDefinition,
  organizationId: string,
  provider: string,
): Promise<void> {
  await Promise.all([
    incrementUsage(env.DB, organizationId, provider),
    incrementDimensionalUsage(env.DB, [
      { scopeType: "provider", scopeId: provider, provider },
      { scopeType: "provider", scopeId: provider, provider, task: task.id },
      { scopeType: "app", scopeId: task.app, provider },
      { scopeType: "organization", scopeId: organizationId, provider },
      { scopeType: "user", scopeId: claims.sub, provider },
      { scopeType: "app", scopeId: task.app, provider, task: task.id },
      { scopeType: "organization", scopeId: organizationId, provider, task: task.id },
    ]),
  ]);
}

async function runPromptGuard(
  env: Env,
  text: string,
  options: {
    untrustedExternalContent: boolean;
    appId: string;
    organizationId: string;
    sensitivity: ReturnType<typeof classifyPrivacy>["sensitivity"];
  },
): Promise<PromptGuardDecision> {
  if (
    env.AI_PROMPT_GUARD_ENABLED !== "true" ||
    options.sensitivity === "P3_SENSITIVE" ||
    options.sensitivity === "P4_RESTRICTED"
  ) {
    return scanPromptInjection({
      text,
      classify: async () => "LABEL_0",
      untrustedExternalContent: options.untrustedExternalContent,
    });
  }

  const minimized = redactSensitiveText(text, "P1_INTERNAL");
  return scanPromptInjection({
    text: minimized,
    untrustedExternalContent: options.untrustedExternalContent,
    classify: async (segment) => {
      const usage = await getDimensionalUsage(env.DB, {
        scopeType: "provider",
        scopeId: "groq",
        provider: "groq",
        task: "security.prompt_injection.detect",
      });
      assertModelFreeQuota("groq:prompt-guard-2-86m", usage.provider_calls, "critical");
      const result = await withTimeout(
        (signal) => classifyPromptGuardWithGroq(env.GROQ_API_KEY ?? "", segment, signal),
        5_000,
      );
      await incrementDimensionalUsage(env.DB, [
        { scopeType: "provider", scopeId: "groq", provider: "groq", task: "security.prompt_injection.detect" },
        { scopeType: "app", scopeId: options.appId, provider: "groq", task: "security.prompt_injection.detect" },
        { scopeType: "organization", scopeId: options.organizationId, provider: "groq", task: "security.prompt_injection.detect" },
      ]);
      return result.label;
    },
  });
}

function assertPromptGuardPolicy(decision: PromptGuardDecision, source: "user" | "retrieved"): void {
  const action = promptGuardPolicy({
    verdict: decision.verdict,
    source,
    criticalAction: false,
  });
  if (action === "ALLOW") return;
  if (action === "QUARANTINE") throw new Error("RAG_UNTRUSTED_CONTENT_QUARANTINED");
  throw new Error(decision.verdict === "malicious" ? "PROMPT_GUARD_BLOCKED" : "PROMPT_GUARD_REVIEW_REQUIRED");
}

function assertGuestSensitivity(claims: NestAiClaims, sensitivity: ReturnType<typeof classifyPrivacy>["sensitivity"]): void {
  if (claims.tokenType === "guest" && sensitivity !== "P0_PUBLIC" && sensitivity !== "P1_INTERNAL") {
    throw new Error("AUTH_GUEST_SENSITIVITY_DENIED");
  }
}

type PreparedTaskExecution = {
  parsed: ReturnType<typeof TaskRequest.parse>;
  task: TaskDefinition;
  organizationId: string;
  claims: NestAiClaims;
  sensitivity: ReturnType<typeof classifyPrivacy>["sensitivity"];
  locale: Locale;
};

async function prepareTaskExecution(
  request: Request,
  env: Env,
  expectedModality: TaskDefinition["modality"],
): Promise<PreparedTaskExecution> {
  const raw = await request.json();
  const parsed = TaskRequest.parse(raw);
  const task = getTask(parsed.task);
  if (task.modality !== expectedModality) throw new Error("TASK_MODALITY_MISMATCH");
  assertKillSwitches(task, env);

  const organizationId = parsed.context.organizationId;
  if (!organizationId) throw new Error("AUTH_TENANT_REQUIRED");
  const claims = await authenticateRequest({ request, env, task, organizationId });

  const rate = await env.AI_RATE_LIMITER.limit({ key: claims.organizationId + ":" + claims.sub });
  if (!rate.success) {
    await recordRuntimeEvent(env.DB, { id: crypto.randomUUID(), eventType: "rate_limited", appId: task.app, task: task.id });
    throw new Error("RATE_LIMITED");
  }

  const privacy = classifyPrivacy(parsed.input, task.defaultSensitivity);
  assertGuestSensitivity(claims, privacy.sensitivity);
  if (!privacy.externalAllowed) {
    await recordRuntimeEvent(env.DB, { id: crypto.randomUUID(), eventType: "privacy_rejected", appId: task.app, task: task.id });
    throw new Error("PRIVACY_RESTRICTED_EXTERNAL_BLOCK");
  }

  if (task.modality === "text") {
    const serializedInput = typeof parsed.input === "string" ? parsed.input : JSON.stringify(parsed.input);
    const guard = await runPromptGuard(env, serializedInput, {
      untrustedExternalContent: false,
      appId: task.app,
      organizationId,
      sensitivity: privacy.sensitivity,
    });
    if (guard.verdict !== "benign") {
      await recordRuntimeEvent(env.DB, {
        id: crypto.randomUUID(),
        eventType: "prompt_guard_flagged",
        appId: task.app,
        task: task.id,
      });
    }
    assertPromptGuardPolicy(guard, "user");
  }

  return {
    parsed,
    task,
    organizationId,
    claims,
    sensitivity: privacy.sensitivity,
    locale: (parsed.context.locale ?? claims.locale ?? "pt-BR") as Locale,
  };
}

async function buildResolvedTaskPrompt(
  env: Env,
  args: Parameters<typeof buildTaskPrompt>[0],
): Promise<ReturnType<typeof buildTaskPrompt>> {
  const override = await getActivePromptOverride(env.DB, args.taskId);
  return buildTaskPrompt({
    ...args,
    ...(override ? {
      instructionsOverride: override.instructions,
      promptVersionOverride: override.version,
    } : {}),
  });
}

async function safeCandidates(
  env: Env,
  prepared: PreparedTaskExecution,
  modality: TaskDefinition["modality"],
  needsStructuredOutput = false,
): Promise<RouteDecision[]> {
  let candidates = routeCandidates({
    sensitivity: prepared.sensitivity,
    billingMode: env.AI_BILLING_MODE,
    modality,
    allowedProviders: prepared.task.allowedProviders,
    blockedProviders: prepared.task.blockedProviders,
    availableProviders: availableProviders(env),
    needsStructuredOutput,
  });
  candidates = await applyActivePolicyOverlay(env.DB, candidates);
  candidates = await applyActiveRoutePreference(env.DB, prepared.task.id, candidates);
  if (candidates.length === 0) throw new Error("ROUTER_NO_ELIGIBLE_MODEL");
  return quotaEligibleCandidates(env, prepared.claims, prepared.task, prepared.organizationId, candidates);
}


function serviceClaimsForJob(job: JobEnvelope): NestAiClaims {
  const now = Math.floor(Date.now() / 1000);
  return {
    iss: "nestai:queue",
    aud: "nestai",
    sub: "job:" + job.id,
    organizationId: job.organizationId,
    appId: job.appId,
    capabilities: ["ai:run"],
    scopes: ["ai:run"],
    locale: job.locale,
    tokenType: "service",
    iat: now,
    exp: now + 900,
  };
}

async function executeJobEnvelope(env: Env, job: JobEnvelope): Promise<unknown> {
  const task = getTask(job.task);
  if (task.app !== job.appId) throw new Error("JOB_APP_TASK_MISMATCH");
  assertKillSwitches(task, env);

  const privacy = classifyPrivacy(job.payload, task.defaultSensitivity);
  if (!privacy.externalAllowed) throw new Error("PRIVACY_RESTRICTED_EXTERNAL_BLOCK");

  const claims = serviceClaimsForJob(job);
  const parsed = TaskRequest.parse({
    task: task.id,
    input: job.payload,
    context: { organizationId: job.organizationId, locale: job.locale },
  });
  const prepared: PreparedTaskExecution = {
    parsed,
    task,
    organizationId: job.organizationId,
    claims,
    sensitivity: privacy.sensitivity,
    locale: job.locale,
  };

  if (task.modality === "text") {
    assertGroundedEvidenceInput(task.id, job.payload);
    const structured = getStructuredContract(task.id);
    const candidates = await safeCandidates(env, prepared, "text", structured !== null);
    const prompt = await buildResolvedTaskPrompt(env, { taskId: task.id, locale: job.locale, input: job.payload });
    const execution = await executeWithSafeFallback({
      candidates: task.id === "affiliate.pin.strategy" ? candidates.filter((candidate, index, all) => all.findIndex((other) => other.provider === candidate.provider) === index).slice(0, 2) : candidates,
      keyOf: (candidate) => candidate.provider + ":" + candidate.providerModelId,
      breaker,
      maxRetriesPerCandidate: task.id === "affiliate.pin.strategy" ? 0 : 1,
      execute: async ({ candidate }) => {
        await recordProviderAttempt(env, claims, task, job.organizationId, candidate.provider);
        return withTimeout(
          (signal) => generateForRoute(env, {
            route: candidate,
            messages: prompt.messages,
            maxTokens: task.maxOutputTokens,
            ...(structured ? { responseSchema: structured.jsonSchema } : {}),
            signal,
          }),
          task.timeoutMs,
        );
      },
    });
    const result = validateStructuredText(task.id, execution.result.text);
    verifyGroundedEvidence(task.id, job.payload, result);
    return result;
  }

  if (task.modality === "audio") {
    const input = AudioInput.parse(job.payload);
    const candidates = await safeCandidates(env, prepared, "audio");
    const execution = await executeWithSafeFallback({
      candidates,
      keyOf: (candidate) => candidate.provider + ":" + candidate.providerModelId,
      breaker,
      maxRetriesPerCandidate: 1,
      execute: async ({ candidate }) => {
        await recordProviderAttempt(env, claims, task, job.organizationId, candidate.provider);
        if (candidate.provider === "cloudflare") {
          return withTimeout(
            () => transcribeWithCloudflare(env.AI, candidate.providerModelId, input.audioBase64, input.language),
            task.timeoutMs,
          );
        }
        if (candidate.provider === "groq") {
          return withTimeout(
            (signal) => transcribeWithGroq(env.GROQ_API_KEY ?? "", candidate.providerModelId, {
              audioBase64: input.audioBase64,
              mimeType: input.mimeType,
              ...(input.fileName ? { fileName: input.fileName } : {}),
              ...(input.language ? { language: input.language } : {}),
              signal,
            }),
            task.timeoutMs,
          );
        }
        throw new Error("PROVIDER_MODALITY_UNSUPPORTED");
      },
    });
    return execution.result;
  }

  if (task.modality === "vision") {
    const input = VisionInput.parse(job.payload);
    await recordProviderAttempt(env, claims, task, job.organizationId, "cloudflare");
    const convertedInput = "files" in input
      ? await withTimeout(
          () => extractDocumentsTextWithCloudflare(env.AI, {
            files: input.files.map((file) => ({
              base64: file.fileBase64,
              mimeType: file.mimeType,
              fileName: file.fileName,
              ...(file.label ? { label: file.label } : {}),
            })),
            locale: job.locale,
          }),
          Math.min(task.timeoutMs, 25_000),
        )
      : [await withTimeout(
          () => extractDocumentTextWithCloudflare(env.AI, {
            base64: input.fileBase64,
            mimeType: input.mimeType,
            fileName: input.fileName,
            locale: job.locale,
          }),
          Math.min(task.timeoutMs, 25_000),
        ).then((item) => ({
          fileName: input.fileName,
          ...("label" in input && input.label ? { label: input.label } : {}),
          text: item.text,
          ...(item.tokens !== undefined ? { tokens: item.tokens } : {}),
        }))];
    const structured = getStructuredContract(task.id);
    const candidates = await safeCandidates(env, prepared, "text", structured !== null);
    const prompt = await buildResolvedTaskPrompt(env, {
      taskId: task.id,
      locale: job.locale,
      input: {
        files: convertedInput.map(({ fileName, label, text }) => ({
          fileName,
          ...(label ? { label } : {}),
          extractedText: text,
        })),
        context: input.context ?? {},
      },
    });
    const execution = await executeWithSafeFallback({
      candidates,
      keyOf: (candidate) => candidate.provider + ":" + candidate.providerModelId,
      breaker,
      maxRetriesPerCandidate: 1,
      execute: async ({ candidate }) => {
        await recordProviderAttempt(env, claims, task, job.organizationId, candidate.provider);
        return withTimeout(
          (signal) => generateForRoute(env, {
            route: candidate,
            messages: prompt.messages,
            maxTokens: task.maxOutputTokens,
            ...(structured ? { responseSchema: structured.jsonSchema } : {}),
            signal,
          }),
          task.timeoutMs,
        );
      },
    });
    return validateStructuredText(task.id, execution.result.text);
  }

  if (task.modality === "embedding") {
    const input = EmbeddingInput.parse(job.payload);
    const [candidate] = await safeCandidates(env, prepared, "embedding");
    if (!candidate || candidate.provider !== "cloudflare") throw new Error("ROUTER_NO_ELIGIBLE_MODEL");
    await recordProviderAttempt(env, claims, task, job.organizationId, candidate.provider);
    const vectors = await withTimeout(
      () => embedWithCloudflare(env.AI, candidate.providerModelId, input.texts),
      task.timeoutMs,
    );
    return { vectors, dimensions: vectors[0]?.length ?? 0 };
  }

  if (task.modality === "image") {
    const input = ImageInput.parse(job.payload);
    const [candidate] = await safeCandidates(env, prepared, "image");
    if (!candidate || candidate.provider !== "cloudflare") throw new Error("ROUTER_NO_ELIGIBLE_MODEL");
    const imageUsage = await getDimensionalUsage(env.DB, {
      scopeType: "provider",
      scopeId: candidate.provider,
      provider: candidate.provider,
      task: task.id,
    });
    if (imageUsage.provider_calls >= 20) throw new Error("COST_GUARD_IMAGE_DAILY_LIMIT");
    await recordProviderAttempt(env, claims, task, job.organizationId, candidate.provider);
    return withTimeout(
      () => generateImageWithCloudflare(env.AI, candidate.providerModelId, {
        prompt: input.prompt,
        ...(input.steps !== undefined ? { steps: input.steps } : {}),
        ...(input.seed !== undefined ? { seed: input.seed } : {}),
      }),
      task.timeoutMs,
    );
  }

  throw new Error("JOB_MODALITY_UNSUPPORTED");
}

type QueueMessageLike<T> = {
  body: T;
  ack(): void;
};

type QueueBatchLike<T> = {
  messages: Array<QueueMessageLike<T>>;
};

export async function handleQueueBatch(batch: QueueBatchLike<JobEnvelope>, env: Env): Promise<void> {
  for (const message of batch.messages) {
    const job = message.body;
    try {
      await updateJobStatus(env.DB, job.id, "running", job.attempt, { payloadStored: false });
      const result = await executeJobEnvelope(env, job);
      if (!env.CACHE) throw new Error("JOB_RESULT_STORE_UNAVAILABLE");
      await putJobResult(env.CACHE, {
        jobId: job.id,
        organizationId: job.organizationId,
        appId: job.appId,
        result,
        ttlSeconds: 3600,
      });
      await updateJobStatus(env.DB, job.id, "succeeded", job.attempt, {
        payloadStored: false,
        resultStored: true,
        resultTtlSeconds: 3600,
      });
      message.ack();
    } catch (error) {
      const code = errorCode(error);
      try {
        const retryJob = nextAttempt(job);
        if (!env.JOBS) throw new Error("JOB_QUEUE_UNAVAILABLE");
        await env.JOBS.send(retryJob, { delaySeconds: retryDelaySeconds(retryJob.attempt) });
        await updateJobStatus(env.DB, job.id, "queued", retryJob.attempt, {
          payloadStored: false,
          lastError: code,
          retryScheduled: true,
        });
      } catch {
        await updateJobStatus(env.DB, job.id, "dead_lettered", job.attempt, {
          payloadStored: false,
          lastError: code,
        });
        if (env.JOBS_DLQ) {
          await env.JOBS_DLQ.send({ job, error: code });
        }
      }
      message.ack();
    }
  }
}

export async function handleRequest(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);

  if (request.method === "GET" && (url.pathname === "/health" || url.pathname === "/v1/health")) {
    let d1 = "ready";
    try {
      await env.DB.prepare("SELECT 1 AS ok").first();
    } catch {
      d1 = "degraded";
    }
    const providers = {
      cloudflare: "ready",
      groq: env.GROQ_API_KEY ? "ready" : "unconfigured",
      gemini: env.GEMINI_API_KEY ? "lab" : "unconfigured",
      mistral: env.MISTRAL_API_KEY ? "lab" : "unconfigured",
    };
    const state = d1 === "ready" ? "operational" : "degraded";
    return json({
      ok: state === "operational",
      state,
      service: "nestai",
      billingMode: env.AI_BILLING_MODE,
      appCheck: env.APP_CHECK_REQUIRED === "true" ? "required" : "optional",
      layers: {
        edge: "ready",
        auth: "ready",
        config: "ready",
        d1,
        kv: env.CACHE && env.AI_CACHE_ENABLED === "true" ? "ready" : "unconfigured",
        queue: env.JOBS && env.AI_JOBS_ENABLED === "true" ? "ready" : "unconfigured",
        vectorize: env.VECTORIZE && env.AI_VECTORIZE_ENABLED === "true"
          ? "ready"
          : env.AI_VECTORIZE_ENABLED === "false" ? "blocked" : "unconfigured",
        r2: env.KNOWLEDGE_BUCKET && env.AI_R2_WRITES_ENABLED === "true"
          ? "ready"
          : env.AI_R2_WRITES_ENABLED === "false" ? "write_locked" : "unconfigured",
      },
      providers,
    });
  }

  if (request.method === "GET" && url.pathname === "/v1/health/providers") {
    const [groq, gemini, mistral] = await Promise.all([
      cachedProviderProbe(env, "groq"),
      cachedProviderProbe(env, "gemini"),
      cachedProviderProbe(env, "mistral"),
    ]);
    return json({
      ok: true,
      service: "nestai",
      billingMode: env.AI_BILLING_MODE,
      probes: { groq, gemini, mistral },
    });
  }

  if (request.method === "POST" && url.pathname === "/v1/apps/register") {
    const requestId = request.headers.get("x-request-id") || crypto.randomUUID();
    try {
      const authorization = request.headers.get("authorization");
      if (!authorization?.startsWith("Bearer ")) throw new Error("WORKLOAD_AUTH_MISSING");
      const raw = await request.json();
      const manifest = validateAppManifest(raw);
      assertManifestTaskOwnership(manifest);
      const claims = await verifyGitHubWorkloadToken(authorization.slice(7), {
        audience: "nestai-app-register",
        repositoryOwner: "prdanielcunha",
        expectedRepository: manifest.owner.repository,
      });
      await persistAppManifest(env.DB, manifest, { ...(claims.ref ? { ref: claims.ref } : {}), ...(claims.sha ? { sha: claims.sha } : {}) });
      return json({
        requestId,
        registered: true,
        appId: manifest.appId,
        manifestVersion: manifest.schemaVersion,
        repository: manifest.owner.repository,
        tasks: manifest.ai.tasks,
      });
    } catch (error) {
      const code = errorCode(error);
      const status = code.startsWith("WORKLOAD_") ? 401 : code.startsWith("APP_MANIFEST_") ? 422 : 400;
      return json({ requestId, error: code }, status);
    }
  }

  if (url.pathname === "/v1/credits/balance" && request.method === "GET") {
    const requestId = request.headers.get("x-request-id") || crypto.randomUUID();
    try {
      if (env.AI_COMMERCIAL_CREDITS_ENABLED !== "true") throw new Error("AI_CREDITS_NOT_ENABLED");
      const claims = await authenticateScopedRequest(request, env);
      if (claims.appId !== "nestlocal" || claims.tokenType === "guest") throw new Error("AUTH_CAPABILITY_DENIED");
      assertCommercialEntitlement(claims.aiEntitlement, claims.appId);
      const balance = await getCreditBalance(env.DB as CommercialDatabase, {
        organizationId: claims.organizationId, appId: claims.appId,
      });
      return json({requestId,...balance});
    } catch(error) {
      const code=errorCode(error);
      return json({requestId,error:code},statusFor(code));
    }
  }

  if (url.pathname === "/v1/credits/quote" && request.method === "POST") {
    const requestId = request.headers.get("x-request-id") || crypto.randomUUID();
    try {
      if (env.AI_COMMERCIAL_CREDITS_ENABLED !== "true") throw new Error("AI_CREDITS_NOT_ENABLED");
      const body = await request.json() as { task?: string; context?: { organizationId?: string } };
      const task = getTask(String(body.task??""));
      if (task.app !== "nestlocal" || task.modality !== "text") throw new Error("AI_CREDIT_TASK_UNCERTIFIED");
      if (!body.context?.organizationId) throw new Error("AUTH_TENANT_REQUIRED");
      const claims = await authenticateRequest({
        request,env,task,organizationId:body.context.organizationId,
      });
      assertCommercialEntitlement(claims.aiEntitlement, task.app);
      const quote = quoteNestLocalTask(task.id);
      const balance = await getCreditBalance(env.DB as CommercialDatabase,{
        organizationId: claims.organizationId, appId: task.app,
      });
      return json({requestId,quote,balance});
    } catch(error) {
      const code=errorCode(error);
      return json({requestId,error:code},statusFor(code));
    }
  }

  if (url.pathname === "/v1/credits/grants" && request.method === "POST") {
    const requestId = request.headers.get("x-request-id") || crypto.randomUUID();
    try {
      if (env.AI_COMMERCIAL_CREDITS_ENABLED !== "true") throw new Error("AI_CREDITS_NOT_ENABLED");
      const org = request.headers.get("x-millionsnest-org");
      const app = request.headers.get("x-millionsnest-app");
      const bearer = request.headers.get("authorization");
      if (!org || app !== "nestlocal" || !bearer?.startsWith("Bearer ")) throw new Error("AUTH_GRANT_SERVICE_REQUIRED");
      const token = bearer.slice(7);
      const claims = await verifyNestAiToken(token,{
        issuer:env.HUB_TOKEN_ISSUER,audience:env.NESTAI_TOKEN_AUDIENCE,
        publicJwk:await resolveHubPublicJwk(token,env),expectedOrganizationId:org,expectedAppId:app,
      });
      if (claims.tokenType !== "service" || !claims.capabilities.includes("ai:credits.grant") ||
          !claims.scopes?.includes("credits:grant")) throw new Error("AUTH_GRANT_SERVICE_REQUIRED");
      const body = await request.json() as {
        source?: string; sourceRef?: string; grantVersion?: number; amount?: number;
        beginsAt?: string; expiresAt?: string;
      };
      // No browser/client can create a grant. Hub owns trial/billing and signs this command.
      if (!body.source || !["trial","plan","addon","legacy"].includes(body.source)) throw new Error("AI_CREDIT_INVALID_SOURCE");
      const result=await grantCredits(env.DB as CommercialDatabase,{
        organizationId:claims.organizationId,appId:claims.appId,
        source:body.source as "trial"|"plan"|"addon"|"legacy",
        sourceRef:String(body.sourceRef??""),grantVersion:Number(body.grantVersion),
        amount:Number(body.amount),beginsAt:String(body.beginsAt??""),expiresAt:String(body.expiresAt??""),
      });
      return json({requestId,...result},result.created?201:200);
    } catch(error) {
      const code=errorCode(error);
      return json({requestId,error:code},statusFor(code));
    }
  }

  /** Revoke unused paid credits after Stripe refund or chargeback. This is
   * service-to-service only; the original grant and consumption history stay
   * immutable for financial audit.
   */
  if(url.pathname==="/v1/credits/grants/revoke" && request.method==="POST"){
    const requestId=request.headers.get("x-request-id")||crypto.randomUUID();
    try{
      if(env.AI_COMMERCIAL_CREDITS_ENABLED!=="true")throw Error("AI_CREDITS_NOT_ENABLED");
      const org=request.headers.get("x-millionsnest-org");
      const app=request.headers.get("x-millionsnest-app");
      const bearer=request.headers.get("authorization");
      if(!org||app!=="nestlocal"||!bearer?.startsWith("Bearer "))
        throw Error("AUTH_GRANT_SERVICE_REQUIRED");
      const token=bearer.slice(7);
      const claims=await verifyNestAiToken(token,{
        issuer:env.HUB_TOKEN_ISSUER,audience:env.NESTAI_TOKEN_AUDIENCE,
        publicJwk:await resolveHubPublicJwk(token,env),
        expectedOrganizationId:org,expectedAppId:app,
      });
      if(claims.tokenType!=="service"||
        !claims.capabilities.includes("ai:credits.revoke")||
        !claims.scopes?.includes("credits:revoke"))
        throw Error("AUTH_GRANT_SERVICE_REQUIRED");
      const body=await request.json() as {sourceRef?:unknown;reason?:unknown};
      const result=await revokePaidCredits(env.DB as CommercialDatabase,{
        organizationId:claims.organizationId,appId:claims.appId,
        sourceRef:String(body.sourceRef??""),
        reason:String(body.reason??"") as "refund"|"dispute"|"chargeback"|"billing_correction",
      });
      return json({requestId,...result},200);
    }catch(error){
      const code=errorCode(error);
      return json({requestId,error:code},statusFor(code));
    }
  }

  if (request.method === "GET" && url.pathname.startsWith("/v1/admin/")) {
    try {
      await authenticateAdminRequest(request, env);
      if (url.pathname === "/v1/admin/overview") return json(await buildMissionControlOverview(env.DB));
      if (url.pathname === "/v1/admin/apps") return json({ apps: controlPlaneApps() });
      if (url.pathname === "/v1/admin/tasks") return json({ tasks: controlPlaneTasks() });
      if (url.pathname === "/v1/admin/providers") return json({ providers: controlPlaneProviders() });
      if (url.pathname === "/v1/admin/routes") return json({ routes: await controlPlaneRoutesResolved(env.DB) });
      if (url.pathname === "/v1/admin/prompts") return json({ prompts: await controlPlanePromptsResolved(env.DB) });
      if (url.pathname === "/v1/admin/knowledge") return json(await controlPlaneKnowledge(env.DB));
      if (url.pathname === "/v1/admin/evals") return json(await controlPlaneEvaluations(env.DB));
      if (url.pathname === "/v1/admin/observability") return json(await controlPlaneObservability(env.DB));
      if (url.pathname === "/v1/admin/cost") return json(await controlPlaneCostQuota(env.DB));
      if (url.pathname === "/v1/admin/policies") return json({ policies: await controlPlanePoliciesResolved(env.DB) });
      if (url.pathname === "/v1/admin/audit") return json({ events: await controlPlaneAudit(env.DB, Number(url.searchParams.get("limit") ?? 100)) });
      return json({ error: "NOT_FOUND" }, 404);
    } catch (error) {
      const code = errorCode(error);
      return json({ error: code }, statusFor(code));
    }
  }

  if (request.method === "POST" && url.pathname === "/v1/admin/config/drafts") {
    const requestId = request.headers.get("x-request-id") || crypto.randomUUID();
    try {
      const claims = await authenticateAdminRequest(request, env);
      const body = await request.json() as { resource?: string; id?: string; config?: unknown };
      const resource = String(body.resource ?? "");
      const id = String(body.id ?? "");
      let result;
      if (resource === "prompt") {
        result = await createControlPlaneDraft(env.DB, {
          resource: "prompt",
          id,
          config: (body.config ?? {}) as { instructions: Partial<Record<"pt-BR" | "en" | "es", string>> },
          actorId: claims.sub,
        });
      } else if (resource === "route") {
        result = await createControlPlaneDraft(env.DB, {
          resource: "route",
          id,
          config: (body.config ?? {}) as { providerOrder: string[] },
          actorId: claims.sub,
        });
      } else if (resource === "policy" && id === "core") {
        result = await createControlPlaneDraft(env.DB, {
          resource: "policy",
          id: "core",
          config: (body.config ?? {}) as { extraBlockedProviders: string[] },
          actorId: claims.sub,
        });
      } else {
        throw new Error("CONTROL_PLANE_RESOURCE_INVALID");
      }
      return json({ requestId, ...result }, 201);
    } catch (error) {
      const code = errorCode(error);
      return json({ requestId, error: code }, code.startsWith("CONTROL_PLANE_") ? 422 : statusFor(code));
    }
  }

  if (request.method === "POST" && url.pathname === "/v1/admin/config/promote") {
    const requestId = request.headers.get("x-request-id") || crypto.randomUUID();
    try {
      const claims = await authenticateAdminRequest(request, env);
      const body = await request.json() as { resource?: "prompt" | "route" | "policy"; id?: string; version?: number };
      if (!body.resource || !body.id || !Number.isInteger(body.version)) throw new Error("CONTROL_PLANE_PROMOTION_INVALID");
      const result = await promoteControlPlaneDraft(env.DB, {
        resource: body.resource,
        id: body.id,
        version: Number(body.version),
        actorId: claims.sub,
      });
      return json({ requestId, ...result });
    } catch (error) {
      const code = errorCode(error);
      return json({ requestId, error: code }, code.startsWith("CONTROL_PLANE_") ? 422 : statusFor(code));
    }
  }

  if (request.method === "POST" && url.pathname === "/v1/admin/prompts/evaluate") {
    const requestId = request.headers.get("x-request-id") || crypto.randomUUID();
    const started = Date.now();
    let promptId = "";
    let version = 0;
    let actorId = "";
    try {
      const claims = await authenticateAdminRequest(request, env);
      actorId = claims.sub;
      const body = await request.json() as {
        promptId?: string;
        version?: number;
        locale?: Locale;
        input?: unknown;
        sanitized?: boolean;
        sensitivity?: "P0_PUBLIC" | "P1_INTERNAL";
      };
      promptId = String(body.promptId ?? "");
      version = Number(body.version ?? 0);
      if (!body.sanitized) throw new Error("CONTROL_PLANE_PROMPT_EVAL_SANITIZED_REQUIRED");
      if (body.sensitivity !== "P0_PUBLIC" && body.sensitivity !== "P1_INTERNAL") {
        throw new Error("CONTROL_PLANE_PROMPT_EVAL_SENSITIVITY_DENIED");
      }
      const locale = body.locale === "en" || body.locale === "es" ? body.locale : "pt-BR";
      const task = getTask(promptId);
      if (task.modality !== "text") throw new Error("CONTROL_PLANE_PROMPT_EVAL_TEXT_ONLY");
      const instructions = await getPromptDraftInstructions(env.DB, promptId, version);
      const privacy = classifyPrivacy(body.input, body.sensitivity);
      if (!privacy.externalAllowed) throw new Error("PRIVACY_RESTRICTED_EXTERNAL_BLOCK");

      const parsed = TaskRequest.parse({
        task: task.id,
        input: body.input ?? "Synthetic evaluation input.",
        context: { organizationId: "global", locale },
      });
      const prepared: PreparedTaskExecution = {
        parsed,
        task,
        organizationId: "global",
        claims,
        sensitivity: body.sensitivity,
        locale,
      };
      const structured = getStructuredContract(task.id);
      const candidates = await safeCandidates(env, prepared, "text", structured !== null);
      const prompt = buildTaskPrompt({
        taskId: task.id,
        locale,
        input: body.input ?? "Synthetic evaluation input.",
        instructionsOverride: instructions,
        promptVersionOverride: version,
      });
      const execution = await executeWithSafeFallback({
        candidates,
        keyOf: (candidate) => candidate.provider + ":" + candidate.providerModelId,
        breaker,
        maxRetriesPerCandidate: 1,
        execute: async ({ candidate }) => {
          await recordProviderAttempt(env, claims, task, "global", candidate.provider);
          return withTimeout(
            (signal) => generateForRoute(env, {
              route: candidate,
              messages: prompt.messages,
              maxTokens: task.maxOutputTokens,
              signal,
            }),
            task.timeoutMs,
          );
        },
      });
      const validated = validateStructuredText(task.id, execution.result.text);
      const latencyMs = Date.now() - started;
      const runId = await recordPromptDraftEvaluation(env.DB, {
        promptId,
        version,
        passed: true,
        latencyMs,
        actorId,
        report: {
          sanitized: true,
          sensitivity: body.sensitivity,
          provider: execution.result.provider,
          model: execution.result.model,
          structured: structured !== null,
          outputStored: false,
        },
      });
      return json({
        requestId,
        runId,
        promptId,
        version,
        latencyMs,
        result: validated,
        meta: { providerClass: "free", fallbackUsed: execution.fallbackUsed, retries: execution.retries },
      });
    } catch (error) {
      const code = errorCode(error);
      if (actorId && promptId && Number.isInteger(version) && version > 0) {
        await recordPromptDraftEvaluation(env.DB, {
          promptId,
          version,
          passed: false,
          latencyMs: Date.now() - started,
          actorId,
          report: { errorCode: code, outputStored: false },
        }).catch(() => undefined);
      }
      return json({ requestId, error: code }, code.startsWith("CONTROL_PLANE_") ? 422 : statusFor(code));
    }
  }

  if (request.method === "POST" && url.pathname === "/v1/admin/evals/probe") {
    const requestId = request.headers.get("x-request-id") || crypto.randomUUID();
    const started = Date.now();
    try {
      const claims = await authenticateAdminRequest(request, env);
      // Evaluation Lab is explicitly synthetic and FREE_ONLY, never paid routing.
      if (env.AI_BILLING_MODE !== "FREE_ONLY" || env.ALLOW_PAID_FALLBACK !== "false" ||
          env.AUTO_UPGRADE_PROVIDER !== "false") throw new Error("EVAL_FREE_ONLY_REQUIRED");
      const body = await request.json() as {
        targetId?: string;
        sanitized?: boolean;
        sensitivity?: "P0_PUBLIC" | "P1_INTERNAL" | "P2_PERSONAL" | "P3_SENSITIVE" | "P4_RESTRICTED";
        prompt?: string;
        texts?: string[];
        query?: string;
        contexts?: string[];
      };
      const target = assertEvalTargetAllowed({
        targetId: String(body.targetId ?? ""),
        sanitized: body.sanitized === true,
        sensitivity: body.sensitivity ?? "P0_PUBLIC",
        customerTraffic: false,
      });
      assertFreeSyntheticEvalInput(target, body);
      if (target.provider === "nvidia-nim") {
        // NVIDIA evaluation credits are not an approved recurring FREE_ONLY pool.
        throw new Error("EVAL_NVIDIA_FREE_PLAN_UNVERIFIED");
      }
      if (target.id === "cloudflare:bge-m3" && env.AI_BGE_M3_ENABLED !== "true") {
        throw new Error("EVAL_BGE_M3_DISABLED");
      }
      if (target.provider !== "cloudflare" && env.AI_EXTERNAL_PROVIDERS_ENABLED !== "true") {
        throw new Error("EVAL_EXTERNAL_PROVIDERS_DISABLED");
      }
      const rate = await env.AI_RATE_LIMITER.limit({ key: "nestai:eval:" + claims.sub });
      if (!rate.success) throw new Error("RATE_LIMITED");
      const providerUsage = await getDimensionalUsage(env.DB, {
        scopeType: "provider", scopeId: target.provider, provider: target.provider,
      });
      assertProviderFreeQuota(target.provider, providerUsage.provider_calls, "background");
      // Reserve capacity before inference. Failed calls still consume upstream
      // requests, so preaccount the attempt instead of allowing an unmetered path.
      await incrementDimensionalUsage(env.DB, [
        { scopeType: "provider", scopeId: target.provider, provider: target.provider },
        { scopeType: "app", scopeId: "nestai", provider: target.provider, task: "eval.synthetic" },
        { scopeType: "organization", scopeId: claims.organizationId, provider: target.provider, task: "eval.synthetic" },
      ]);

      let result: unknown;
      if (target.kind === "text_model") {
        if (typeof body.prompt !== "string" || !body.prompt.trim()) throw new Error("EVAL_PROMPT_REQUIRED");
        const route: RouteDecision = {
          modelId: target.id as RouteDecision["modelId"],
          provider: target.provider,
          providerModelId: target.modelId,
          reason: ["evaluation_lab_only", "sanitized_input_required"],
        };
        const requestPayload: GenerateRequest = {
          route,
          messages: [{ role: "user", content: body.prompt }],
          maxTokens: 512,
        };
        result = target.provider === "groq"
          ? await generateWithGroq(env.GROQ_API_KEY ?? "", requestPayload)
          : target.provider === "gemini"
            ? await generateWithGemini(env.GEMINI_API_KEY ?? "", requestPayload)
            : await generateWithCloudflare(env.AI, requestPayload);
      } else if (target.kind === "embedding_model") {
        if (target.provider !== "cloudflare") throw new Error("EVAL_TARGET_PROVIDER_INVALID");
        const texts = Array.isArray(body.texts) ? body.texts.filter((item): item is string => typeof item === "string").slice(0, 16) : [];
        if (texts.length === 0) throw new Error("EVAL_TEXTS_REQUIRED");
        result = {
          vectors: await embedWithCloudflare(env.AI, target.modelId, texts),
        };
      } else {
        if (target.provider !== "cloudflare") throw new Error("EVAL_TARGET_PROVIDER_INVALID");
        if (typeof body.query !== "string" || !body.query.trim()) throw new Error("EVAL_QUERY_REQUIRED");
        const contexts = Array.isArray(body.contexts)
          ? body.contexts.filter((item): item is string => typeof item === "string").slice(0, 32)
          : [];
        if (contexts.length === 0) throw new Error("EVAL_CONTEXTS_REQUIRED");
        result = await rerankWithCloudflare(env.AI, body.query, contexts, Math.min(10, contexts.length));
      }

      const latencyMs = Date.now() - started;
      const runId = await recordEvaluationProbe(env.DB, {
        targetId: target.id,
        provider: target.provider,
        modelId: target.modelId,
        kind: target.kind,
        latencyMs,
        passed: true,
        report: {
          sanitized: true,
          sensitivity: body.sensitivity ?? "P0_PUBLIC",
          outputStored: false,
        },
      });

      return json({
        requestId,
        runId,
        target: target.id,
        stage: target.stage,
        latencyMs,
        result,
      });
    } catch (error) {
      const code = errorCode(error);
      return json({ requestId, error: code }, code.startsWith("EVAL_") ? 422 : statusFor(code));
    }
  }

  if (request.method === "POST" && url.pathname === "/v1/admin/knowledge/ingest") {
    const requestId = request.headers.get("x-request-id") || crypto.randomUUID();
    try {
      await authenticateAdminRequest(request, env);
      if (env.AI_VECTORIZE_ENABLED !== "true" || !env.VECTORIZE) throw new Error("RAG_VECTORIZE_UNAVAILABLE");
      const raw = await request.json();
      const input = KnowledgeIngestRequest.parse(raw);
      const privacy = classifyPrivacy(input.text, input.sensitivity);
      if (!privacy.externalAllowed) throw new Error("PRIVACY_RESTRICTED_EXTERNAL_BLOCK");

      const providerUsage = await getDimensionalUsage(env.DB, {
        scopeType: "provider",
        scopeId: "cloudflare",
        provider: "cloudflare",
      });
      assertProviderFreeQuota("cloudflare", providerUsage.provider_calls, "background");

      const embedded = await upsertKnowledge({
        vectorize: env.VECTORIZE,
        sourceId: input.sourceId,
        appId: input.appId,
        organizationId: input.organizationId,
        sensitivity: privacy.sensitivity,
        locale: input.locale,
        ...(input.title ? { title: input.title } : {}),
        ...(input.locatorPrefix ? { locatorPrefix: input.locatorPrefix } : {}),
        text: input.text,
        embed: async (texts) => {
          const vectors: number[][] = [];
          for (let index = 0; index < texts.length; index += 32) {
            const batch = texts.slice(index, index + 32);
            const chunkVectors = await embedWithCloudflare(env.AI, "@cf/google/embeddinggemma-300m", batch);
            vectors.push(...chunkVectors);
            await incrementDimensionalUsage(env.DB, [
              { scopeType: "provider", scopeId: "cloudflare", provider: "cloudflare", task: "rag.ingest" },
              { scopeType: "app", scopeId: input.appId, provider: "cloudflare", task: "rag.ingest" },
              { scopeType: "organization", scopeId: input.organizationId, provider: "cloudflare", task: "rag.ingest" },
            ]);
          }
          return vectors;
        },
      });
      let sourcePayloadStored = false;
      let sourceObjectKey: string | null = null;
      let r2QuotaHealth: string | null = null;

      if (env.AI_R2_WRITES_ENABLED === "true" && env.KNOWLEDGE_BUCKET) {
        try {
          const orgHash = await ragOrganizationHash(input.organizationId);
          const scopedSourceId = await ragScopedSourceId(input.organizationId, input.appId, input.sourceId);
          sourceObjectKey = "knowledge/" + orgHash + "/" + input.appId + "/" + scopedSourceId + ".txt";
          await putR2Object(env.KNOWLEDGE_BUCKET, env.DB, {
            key: sourceObjectKey,
            value: input.text,
            sizeBytes: r2Utf8Size(input.text),
            category: "knowledge",
            priority: "background",
            options: {
              httpMetadata: { contentType: "text/plain; charset=utf-8" },
              customMetadata: {
                appId: input.appId,
                sensitivity: privacy.sensitivity,
                locale: input.locale,
              },
            },
          });
          sourcePayloadStored = true;
          r2QuotaHealth = (await getR2Usage(env.DB)).health;
        } catch (r2Error) {
          const r2Code = errorCode(r2Error);
          if (!r2Code.startsWith("R2_")) throw r2Error;
          await recordRuntimeEvent(env.DB, {
            id: crypto.randomUUID(),
            eventType: "r2_degraded",
            appId: input.appId,
            task: "rag.ingest",
            organizationHash: await ragOrganizationHash(input.organizationId),
          });
        }
      }

      await persistKnowledgeSource(env.DB, {
        sourceId: input.sourceId,
        appId: input.appId,
        organizationId: input.organizationId,
        sensitivity: privacy.sensitivity,
        locale: input.locale,
        status: "ready",
        chunks: embedded.chunks,
        metadata: {
          title: input.title ?? null,
          locatorPrefix: input.locatorPrefix ?? null,
          sourcePayloadStored,
          sourceObjectKey,
        },
      });
      return json({
        requestId,
        sourceId: input.sourceId,
        status: "ready",
        chunks: embedded.chunks,
        storage: {
          r2: sourcePayloadStored ? "stored" : "degraded",
          quotaHealth: r2QuotaHealth,
        },
      }, 201);
    } catch (error) {
      const code = errorCode(error);
      const status = code.startsWith("RAG_") ? 503 : statusFor(code);
      return json({ requestId, error: code }, status);
    }
  }

  if (request.method === "POST" && url.pathname === "/v1/rag/query") {
    const requestId = request.headers.get("x-request-id") || crypto.randomUUID();
    const started = Date.now();
    try {
      if (env.AI_VECTORIZE_ENABLED !== "true" || !env.VECTORIZE) throw new Error("RAG_VECTORIZE_UNAVAILABLE");
      const raw = await request.json();
      const input = RagQueryRequest.parse(raw);
      const task = getTask(input.task);
      if (task.modality !== "text" || task.rag !== true) throw new Error("RAG_TASK_NOT_ALLOWED");
      assertKillSwitches(task, env);

      const organizationId = input.context.organizationId;
      const claims = await authenticateRequest({ request, env, task, organizationId });
      const rate = await env.AI_RATE_LIMITER.limit({ key: claims.organizationId + ":" + claims.sub });
      if (!rate.success) throw new Error("RATE_LIMITED");

      const privacy = classifyPrivacy(input.query, task.defaultSensitivity);
      assertGuestSensitivity(claims, privacy.sensitivity);
      if (!privacy.externalAllowed) throw new Error("PRIVACY_RESTRICTED_EXTERNAL_BLOCK");

      await recordProviderAttempt(env, claims, task, organizationId, "cloudflare");
      const [queryVector] = await embedWithCloudflare(env.AI, "@cf/google/embeddinggemma-300m", input.query);
      if (!queryVector) throw new Error("RAG_QUERY_EMBEDDING_EMPTY");

      const requestedTopK = Math.min(12, Math.max(1, input.topK ?? 6));
      const initialTopK = Math.min(20, Math.max(requestedTopK, requestedTopK * 3));
      const retrieved = await queryKnowledge({
        vectorize: env.VECTORIZE,
        appId: task.app,
        organizationId,
        maxSensitivity: task.defaultSensitivity,
        locale: input.context.locale,
        queryVector,
        topK: initialTopK,
      });

      const queryGuard = await runPromptGuard(env, input.query, {
        untrustedExternalContent: false,
        appId: task.app,
        organizationId,
        sensitivity: privacy.sensitivity,
      });
      assertPromptGuardPolicy(queryGuard, "user");

      const guardedEvidence: RetrievedEvidence[] = [];
      for (const item of retrieved) {
        const evidenceGuard = await runPromptGuard(env, item.text, {
          untrustedExternalContent: true,
          appId: task.app,
          organizationId,
          sensitivity: item.sensitivity,
        });
        if (promptGuardPolicy({
          verdict: evidenceGuard.verdict,
          source: "retrieved",
          criticalAction: false,
        }) === "ALLOW") {
          guardedEvidence.push(item);
        } else {
          await recordRuntimeEvent(env.DB, {
            id: crypto.randomUUID(),
            eventType: "rag_prompt_guard_quarantine",
            appId: task.app,
            task: task.id,
          });
        }
      }

      let evidence = guardedEvidence.slice(0, requestedTopK);
      if (env.AI_RAG_RERANK_ENABLED === "true" && guardedEvidence.length > 1) {
        try {
          const reranked = await withTimeout(
            () => rerankWithCloudflare(
              env.AI,
              input.query,
              guardedEvidence.map((item) => item.text),
              requestedTopK,
            ),
            5_000,
          );
          evidence = applyRerankResults(guardedEvidence, reranked, requestedTopK);
          await recordRuntimeEvent(env.DB, {
            id: crypto.randomUUID(),
            eventType: "rag_rerank_used",
            appId: task.app,
            provider: "cloudflare",
            task: task.id,
          });
        } catch {
          evidence = guardedEvidence.slice(0, requestedTopK);
          await recordRuntimeEvent(env.DB, {
            id: crypto.randomUUID(),
            eventType: "rag_rerank_fallback",
            appId: task.app,
            provider: "cloudflare",
            task: task.id,
          });
        }
      }

      if (evidence.length === 0) throw new Error("RAG_EVIDENCE_UNAVAILABLE");

      const parsed = TaskRequest.parse({
        task: task.id,
        input: input.query,
        context: {
          organizationId,
          locale: input.context.locale,
        },
      });
      const prepared: PreparedTaskExecution = {
        parsed,
        task,
        organizationId,
        claims,
        sensitivity: privacy.sensitivity,
        locale: input.context.locale,
      };
      const candidates = await safeCandidates(env, prepared, "text");
      const prompt = await buildResolvedTaskPrompt(env, {
        taskId: task.id,
        locale: input.context.locale,
        input: input.query,
        evidence: evidence.map((item) => ({
          text: item.text,
          evidence: item.evidence,
        })),
      });
      const execution = await executeWithSafeFallback({
        candidates,
        keyOf: (candidate) => candidate.provider + ":" + candidate.providerModelId,
        breaker,
        maxRetriesPerCandidate: 1,
        execute: async ({ candidate }) => {
          await recordProviderAttempt(env, claims, task, organizationId, candidate.provider);
          return withTimeout(
            (signal) => generateForRoute(env, {
              route: candidate,
              messages: prompt.messages,
              maxTokens: task.maxOutputTokens,
              signal,
            }),
            task.timeoutMs,
          );
        },
      });

      const trace = await safeTrace({
        traceId: requestId,
        task: task.id,
        appId: task.app,
        organizationId,
        sensitivity: privacy.sensitivity,
        provider: execution.result.provider,
        model: execution.result.model,
        promptVersion: prompt.promptVersion,
        durationMs: Date.now() - started,
        fallbackUsed: execution.fallbackUsed,
        retries: execution.retries,
        cached: false,
        outputValidation: "not_required",
        toolUsage: false,
        outcome: "success",
      });
      await emitTrace(env, trace);

      return json({
        requestId,
        task: task.id,
        version: task.version,
        result: {
          answer: execution.result.text,
          evidenceRefs: evidence.map((item) => item.evidence),
        },
        meta: {
          providerClass: "free",
          cached: false,
          fallbackUsed: execution.fallbackUsed,
          retries: execution.retries,
        },
      });
    } catch (error) {
      const code = errorCode(error);
      const status = code.startsWith("RAG_") ? 503 : statusFor(code);
      return json({ requestId, error: code }, status);
    }
  }

  if (request.method === "POST" && url.pathname === "/v1/jobs") {
    const requestId = request.headers.get("x-request-id") || crypto.randomUUID();
    try {
      if (env.AI_JOBS_ENABLED !== "true" || !env.JOBS || !env.CACHE) throw new Error("JOB_QUEUE_UNAVAILABLE");
      const raw = await request.json();
      const parsed = TaskRequest.parse(raw);
      const task = getTask(parsed.task);
      assertKillSwitches(task, env);
      if (task.priority !== "background") throw new Error("JOB_TASK_NOT_BACKGROUND");

      const organizationId = parsed.context.organizationId;
      if (!organizationId) throw new Error("AUTH_TENANT_REQUIRED");
      const claims = await authenticateRequest({ request, env, task, organizationId });
      if (claims.tokenType === "guest") throw new Error("AUTH_GUEST_JOBS_DENIED");

      const rate = await env.AI_RATE_LIMITER.limit({ key: claims.organizationId + ":" + claims.sub });
      if (!rate.success) throw new Error("RATE_LIMITED");

      const privacy = classifyPrivacy(parsed.input, task.defaultSensitivity);
  assertGuestSensitivity(claims, privacy.sensitivity);
      if (!privacy.externalAllowed) throw new Error("PRIVACY_RESTRICTED_EXTERNAL_BLOCK");

      const serialized = JSON.stringify(parsed.input);
      if (new TextEncoder().encode(serialized).byteLength > 96_000) {
        throw new Error("JOB_PAYLOAD_TOO_LARGE");
      }

      const job = createJob({
        organizationId,
        appId: task.app,
        task: task.id,
        payload: parsed.input,
        locale: (parsed.context.locale ?? claims.locale ?? "pt-BR") as Locale,
      });
      await enqueueJob(env.JOBS, env.DB, job);
      return json({
        requestId,
        jobId: job.id,
        status: "queued",
        statusUrl: "/v1/jobs/" + job.id,
      }, 202);
    } catch (error) {
      const code = errorCode(error);
      const status = code.startsWith("JOB_") ? 422 : statusFor(code);
      return json({ requestId, error: code }, status);
    }
  }

  const jobMatch = request.method === "GET" ? url.pathname.match(/^\/v1\/jobs\/([0-9a-f-]{36})$/i) : null;
  if (jobMatch?.[1]) {
    const requestId = request.headers.get("x-request-id") || crypto.randomUUID();
    try {
      const claims = await authenticateScopedRequest(request, env);
      const record = await getJobForScope(env.DB, {
        jobId: jobMatch[1],
        organizationId: claims.organizationId,
        appId: claims.appId,
      });
      if (!record) return json({ requestId, error: "JOB_NOT_FOUND" }, 404);
      const result = record.status === "succeeded" && env.CACHE
        ? await getJobResult<unknown>(env.CACHE, {
            jobId: record.jobId,
            organizationId: claims.organizationId,
            appId: claims.appId,
          })
        : null;
      return json({
        requestId,
        job: {
          id: record.jobId,
          task: record.taskId,
          status: record.status,
          attempt: record.attempt,
          createdAt: record.createdAt,
          updatedAt: record.updatedAt,
          ...(result !== null ? { result } : {}),
        },
      });
    } catch (error) {
      const code = errorCode(error);
      return json({ requestId, error: code }, statusFor(code));
    }
  }

  if (request.method === "POST" && url.pathname === "/v1/transcribe") {
    const requestId = request.headers.get("x-request-id") || crypto.randomUUID();
    const started = Date.now();
    try {
      const prepared = await prepareTaskExecution(request, env, "audio");
      const input = AudioInput.parse(prepared.parsed.input);
      const candidates = await safeCandidates(env, prepared, "audio");

      const execution = await executeWithSafeFallback({
        candidates,
        keyOf: (candidate) => candidate.provider + ":" + candidate.providerModelId,
        breaker,
        maxRetriesPerCandidate: 1,
        execute: async ({ candidate }) => {
          await recordProviderAttempt(env, prepared.claims, prepared.task, prepared.organizationId, candidate.provider);
          if (candidate.provider === "cloudflare") {
            return withTimeout(
              () => transcribeWithCloudflare(env.AI, candidate.providerModelId, input.audioBase64, input.language),
              prepared.task.timeoutMs,
            );
          }
          if (candidate.provider === "groq") {
            return withTimeout(
              (signal) => transcribeWithGroq(env.GROQ_API_KEY ?? "", candidate.providerModelId, {
                audioBase64: input.audioBase64,
                mimeType: input.mimeType,
                ...(input.fileName ? { fileName: input.fileName } : {}),
                ...(input.language ? { language: input.language } : {}),
                signal,
              }),
              prepared.task.timeoutMs,
            );
          }
          throw new Error("PROVIDER_MODALITY_UNSUPPORTED");
        },
      });

      const trace = await safeTrace({
        traceId: requestId,
        task: prepared.task.id,
        appId: prepared.task.app,
        organizationId: prepared.organizationId,
        sensitivity: prepared.sensitivity,
        provider: execution.candidate.provider,
        model: execution.candidate.providerModelId,
        durationMs: Date.now() - started,
        fallbackUsed: execution.fallbackUsed,
        retries: execution.retries,
        cached: false,
        outputValidation: "not_required",
        toolUsage: false,
        outcome: "success",
      });
      await emitTrace(env, trace);
      return json({
        requestId,
        task: prepared.task.id,
        version: prepared.task.version,
        result: execution.result,
        meta: { providerClass: "free", cached: false, fallbackUsed: execution.fallbackUsed, retries: execution.retries },
      });
    } catch (error) {
      const code = errorCode(error);
      console.error(JSON.stringify({ requestId, code, durationMs: Date.now() - started, modality: "audio" }));
      return json({ requestId, error: code }, statusFor(code));
    }
  }

  if (request.method === "POST" && url.pathname === "/v1/vision") {
    const requestId = request.headers.get("x-request-id") || crypto.randomUUID();
    const started = Date.now();
    try {
      const prepared = await prepareTaskExecution(request, env, "vision");
      const input = VisionInput.parse(prepared.parsed.input);

      // Conversion is intentionally Cloudflare-only for P3-capable OCR/document parsing.
      await recordProviderAttempt(env, prepared.claims, prepared.task, prepared.organizationId, "cloudflare");
      const convertedInput = "files" in input
        ? await withTimeout(
            () => extractDocumentsTextWithCloudflare(env.AI, {
              files: input.files.map((file) => ({
                base64: file.fileBase64,
                mimeType: file.mimeType,
                fileName: file.fileName,
                ...(file.label ? { label: file.label } : {}),
              })),
              locale: prepared.locale,
            }),
            Math.min(prepared.task.timeoutMs, 25_000),
          )
        : [await withTimeout(
            () => extractDocumentTextWithCloudflare(env.AI, {
              base64: input.fileBase64,
              mimeType: input.mimeType,
              fileName: input.fileName,
              locale: prepared.locale,
            }),
            Math.min(prepared.task.timeoutMs, 25_000),
          ).then((item) => ({
            fileName: input.fileName,
            ...("label" in input && input.label ? { label: input.label } : {}),
            text: item.text,
            ...(item.tokens !== undefined ? { tokens: item.tokens } : {}),
          }))];

      const structured = getStructuredContract(prepared.task.id);
      const textCandidates = await safeCandidates(env, prepared, "text", structured !== null);
      const prompt = await buildResolvedTaskPrompt(env, {
        taskId: prepared.task.id,
        locale: prepared.locale,
        input: {
          files: convertedInput.map(({ fileName, label, text }) => ({
            fileName,
            ...(label ? { label } : {}),
            extractedText: text,
          })),
          context: input.context ?? {},
        },
      });

      const execution = await executeWithSafeFallback({
        candidates: textCandidates,
        keyOf: (candidate) => candidate.provider + ":" + candidate.providerModelId,
        breaker,
        maxRetriesPerCandidate: 1,
        execute: async ({ candidate }) => {
          await recordProviderAttempt(env, prepared.claims, prepared.task, prepared.organizationId, candidate.provider);
          return withTimeout(
            (signal) => generateForRoute(env, {
              route: candidate,
              messages: prompt.messages,
              maxTokens: prepared.task.maxOutputTokens,
              responseSchema: structured?.jsonSchema,
              signal,
            }),
            prepared.task.timeoutMs,
          );
        },
      });

      const result = validateStructuredText(prepared.task.id, execution.result.text);
      const trace = await safeTrace({
        traceId: requestId,
        task: prepared.task.id,
        appId: prepared.task.app,
        organizationId: prepared.organizationId,
        sensitivity: prepared.sensitivity,
        provider: execution.candidate.provider,
        model: execution.candidate.providerModelId,
        promptVersion: prompt.promptVersion,
        durationMs: Date.now() - started,
        fallbackUsed: execution.fallbackUsed,
        retries: execution.retries,
        cached: false,
        outputValidation: structured ? "passed" : "not_required",
        toolUsage: false,
        outcome: "success",
      });
      await emitTrace(env, trace);
      return json({
        requestId,
        task: prepared.task.id,
        version: prepared.task.version,
        result,
        meta: {
          providerClass: "free",
          cached: false,
          fallbackUsed: execution.fallbackUsed,
          retries: execution.retries,
          humanReviewRequired: ["journey.form.extract","affiliate.screenshot.extract"].includes(prepared.task.id),
        },
      });
    } catch (error) {
      const code = errorCode(error);
      console.error(JSON.stringify({ requestId, code, durationMs: Date.now() - started, modality: "vision" }));
      return json({ requestId, error: code }, statusFor(code));
    }
  }

  if (request.method === "POST" && url.pathname === "/v1/embeddings") {
    const requestId = request.headers.get("x-request-id") || crypto.randomUUID();
    const started = Date.now();
    try {
      const prepared = await prepareTaskExecution(request, env, "embedding");
      const input = EmbeddingInput.parse(prepared.parsed.input);
      const [candidate] = await safeCandidates(env, prepared, "embedding");
      if (!candidate || candidate.provider !== "cloudflare") throw new Error("ROUTER_NO_ELIGIBLE_MODEL");
      await recordProviderAttempt(env, prepared.claims, prepared.task, prepared.organizationId, candidate.provider);
      const vectors = await withTimeout(
        () => embedWithCloudflare(env.AI, candidate.providerModelId, input.texts),
        prepared.task.timeoutMs,
      );
      const trace = await safeTrace({
        traceId: requestId,
        task: prepared.task.id,
        appId: prepared.task.app,
        organizationId: prepared.organizationId,
        sensitivity: prepared.sensitivity,
        provider: candidate.provider,
        model: candidate.providerModelId,
        durationMs: Date.now() - started,
        fallbackUsed: false,
        retries: 0,
        cached: false,
        outputValidation: "not_required",
        toolUsage: false,
        outcome: "success",
      });
      await emitTrace(env, trace);
      return json({
        requestId,
        task: prepared.task.id,
        version: prepared.task.version,
        result: { vectors, dimensions: vectors[0]?.length ?? 0 },
        meta: { providerClass: "free", cached: false, fallbackUsed: false, retries: 0 },
      });
    } catch (error) {
      const code = errorCode(error);
      console.error(JSON.stringify({ requestId, code, durationMs: Date.now() - started, modality: "embedding" }));
      return json({ requestId, error: code }, statusFor(code));
    }
  }

  if (request.method === "POST" && url.pathname === "/v1/image") {
    const requestId = request.headers.get("x-request-id") || crypto.randomUUID();
    const started = Date.now();
    try {
      const prepared = await prepareTaskExecution(request, env, "image");
      const input = ImageInput.parse(prepared.parsed.input);
      const [candidate] = await safeCandidates(env, prepared, "image");
      if (!candidate || candidate.provider !== "cloudflare") throw new Error("ROUTER_NO_ELIGIBLE_MODEL");

      const imageUsage = await getDimensionalUsage(env.DB, {
        scopeType: "provider",
        scopeId: candidate.provider,
        provider: candidate.provider,
        task: prepared.task.id,
      });
      if (imageUsage.provider_calls >= 20) throw new Error("COST_GUARD_IMAGE_DAILY_LIMIT");

      await recordProviderAttempt(env, prepared.claims, prepared.task, prepared.organizationId, candidate.provider);
      const result = await withTimeout(
        () => generateImageWithCloudflare(env.AI, candidate.providerModelId, { prompt: input.prompt, ...(input.steps !== undefined ? { steps: input.steps } : {}), ...(input.seed !== undefined ? { seed: input.seed } : {}) }),
        prepared.task.timeoutMs,
      );
      const trace = await safeTrace({
        traceId: requestId,
        task: prepared.task.id,
        appId: prepared.task.app,
        organizationId: prepared.organizationId,
        sensitivity: prepared.sensitivity,
        provider: candidate.provider,
        model: candidate.providerModelId,
        durationMs: Date.now() - started,
        fallbackUsed: false,
        retries: 0,
        cached: false,
        outputValidation: "not_required",
        toolUsage: false,
        outcome: "success",
      });
      await emitTrace(env, trace);
      return json({
        requestId,
        task: prepared.task.id,
        version: prepared.task.version,
        result,
        meta: { providerClass: "free", cached: false, fallbackUsed: false, retries: 0 },
      });
    } catch (error) {
      const code = errorCode(error);
      console.error(JSON.stringify({ requestId, code, durationMs: Date.now() - started, modality: "image" }));
      return json({ requestId, error: code }, statusFor(code));
    }
  }

  if (request.method === "POST" && url.pathname === "/v1/chat/stream") {
    const requestId = request.headers.get("x-request-id") || crypto.randomUUID();
    const started = Date.now();

    try {
      const raw = await request.json();
      const parsed = TaskRequest.parse(raw);
      const task = getTask(parsed.task);
      assertKillSwitches(task, env);
      if (!task.streaming) throw new Error("STREAM_NOT_ALLOWED_FOR_TASK");
      if (getStructuredContract(task.id)) throw new Error("STREAM_STRUCTURED_OUTPUT_UNSUPPORTED");

      const organizationId = parsed.context.organizationId;
      if (!organizationId) throw new Error("AUTH_TENANT_REQUIRED");

      const claims = await authenticateRequest({ request, env, task, organizationId });
      requireCapability(claims, "ai:stream");

      const rate = await env.AI_RATE_LIMITER.limit({ key: claims.organizationId + ":" + claims.sub });
      if (!rate.success) {
      await recordRuntimeEvent(env.DB, { id: crypto.randomUUID(), eventType: "rate_limited", appId: task.app, task: task.id });
      throw new Error("RATE_LIMITED");
    }

      const privacy = classifyPrivacy(parsed.input, task.defaultSensitivity);
  assertGuestSensitivity(claims, privacy.sensitivity);
      if (!privacy.externalAllowed) {
      await recordRuntimeEvent(env.DB, { id: crypto.randomUUID(), eventType: "privacy_rejected", appId: task.app, task: task.id });
      throw new Error("PRIVACY_RESTRICTED_EXTERNAL_BLOCK");
    }

      const candidates = routeCandidates({
        sensitivity: privacy.sensitivity,
        billingMode: env.AI_BILLING_MODE,
        modality: task.modality,
        allowedProviders: task.allowedProviders,
        blockedProviders: task.blockedProviders,
        availableProviders: availableProviders(env),
      });
      if (candidates.length === 0) throw new Error("ROUTER_NO_ELIGIBLE_MODEL");

      const quotaCandidates = await quotaEligibleCandidates(env, claims, task, organizationId, candidates);
      const locale = (parsed.context.locale ?? claims.locale ?? "pt-BR") as Locale;
      const prompt = await buildResolvedTaskPrompt(env, { taskId: task.id, locale, input: parsed.input });

      const execution = await executeWithSafeFallback({
        candidates: quotaCandidates,
        keyOf: (candidate) => candidate.provider + ":" + candidate.providerModelId,
        breaker,
        maxRetriesPerCandidate: 1,
        execute: async ({ candidate }) => {
          await recordProviderAttempt(env, claims, task, organizationId, candidate.provider);
          return withTimeout(
            (signal) => streamForRoute(env, {
              route: candidate,
              messages: prompt.messages,
              maxTokens: task.maxOutputTokens,
              signal,
            }),
            Math.min(task.timeoutMs, 5_000),
          );
        },
      });

      const upstream = execution.result[Symbol.asyncIterator]();
      const deadline = Date.now() + task.timeoutMs;
      let firstDeltaAt: number | undefined;
      let completed = false;

      const body = new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(sse("start", {
            requestId,
            task: task.id,
            version: task.version,
          }));

          void (async () => {
            try {
              while (true) {
                const item = await nextWithDeadline(upstream, deadline, request.signal);
                if (item.done) break;
                if (firstDeltaAt === undefined) firstDeltaAt = Date.now();
                controller.enqueue(sse("delta", { text: item.value }));
              }

              controller.enqueue(sse("usage", {
                providerClass: "free",
                fallbackUsed: execution.fallbackUsed,
                retries: execution.retries,
              }));
              controller.enqueue(sse("complete", { requestId }));
              completed = true;

              const trace = await safeTrace({
                traceId: requestId,
                task: task.id,
                appId: task.app,
                organizationId,
                sensitivity: privacy.sensitivity,
                provider: execution.candidate.provider,
                model: execution.candidate.providerModelId,
                promptVersion: prompt.promptVersion,
                durationMs: Date.now() - started,
                ttftMs: firstDeltaAt === undefined ? undefined : firstDeltaAt - started,
                fallbackUsed: execution.fallbackUsed,
                retries: execution.retries,
                cached: false,
                outputValidation: "not_required",
                toolUsage: false,
                outcome: "success",
              });
              await emitTrace(env, trace);
              controller.close();
            } catch (error) {
              const code = errorCode(error);
              controller.enqueue(sse("error", { requestId, error: code }));
              console.error(JSON.stringify({ requestId, code, durationMs: Date.now() - started, streaming: true }));
              controller.close();
            } finally {
              if (!completed && upstream.return) {
                try { await upstream.return(); } catch { /* best effort cancellation */ }
              }
            }
          })();
        },
        async cancel() {
          if (upstream.return) {
            try { await upstream.return(); } catch { /* best effort cancellation */ }
          }
        },
      });

      return new Response(body, {
        status: 200,
        headers: {
          "content-type": "text/event-stream; charset=utf-8",
          "cache-control": "no-cache, no-transform",
          "x-content-type-options": "nosniff",
        },
      });
    } catch (error) {
      const code = errorCode(error);
      console.error(JSON.stringify({ requestId, code, durationMs: Date.now() - started, streaming: true }));
      return json({ requestId, error: code }, statusFor(code));
    }
  }

  if (request.method !== "POST" || url.pathname !== "/v1/run") return json({ error: "NOT_FOUND" }, 404);

  const requestId = request.headers.get("x-request-id") || crypto.randomUUID();
  const started = Date.now();
  let creditHold: CreditReservation | null = null;
  let creditContext: { organizationId: string; appId: string } | null = null;

  try {
    const raw = await request.json();
    const parsed = TaskRequest.parse(raw);
    const task = getTask(parsed.task);
    if (task.modality !== "text") throw new Error("USE_MODALITY_ENDPOINT");
    assertKillSwitches(task, env);

    const organizationId = parsed.context.organizationId;
    if (!organizationId) throw new Error("AUTH_TENANT_REQUIRED");

    const claims = await authenticateRequest({ request, env, task, organizationId });
    if (task.app === "lumevia") {
      const guest = task.id === "lumevia.demo.compose";
      const input = parsed.input as { idea?: unknown };
      if (!input || typeof input !== "object" || Array.isArray(input) || Object.keys(input).length !== 1 || typeof input.idea !== "string" || !input.idea.trim() || input.idea.length > (guest ? 280 : 2500)) throw new Error("AI_INPUT_TOO_LARGE");
      // Atomic global admission limit per UTC day; independent of guest identities. Fail closed if unavailable.
      const admission = await env.DB.prepare("INSERT INTO lumevia_daily_admissions(day,mode,requests) VALUES (?1,?2,1) ON CONFLICT(day,mode) DO UPDATE SET requests=requests+1 WHERE requests < ?3 RETURNING requests").bind(new Date().toISOString().slice(0,10),guest?"demo":"studio",guest?30:100).first<{requests:number}>();
      if (!admission) throw new Error("RATE_LIMITED");
    }
    const creditPolicyApplies = isLegacyNestLocalCreditFlow(env.AI_COMMERCIAL_CREDITS_ENABLED, task.app);
    if (creditPolicyApplies) assertCommercialEntitlement(claims.aiEntitlement, task.app);

    const rate = await env.AI_RATE_LIMITER.limit({ key: claims.organizationId + ":" + claims.sub });
    if (!rate.success) {
      await recordRuntimeEvent(env.DB, { id: crypto.randomUUID(), eventType: "rate_limited", appId: task.app, task: task.id });
      throw new Error("RATE_LIMITED");
    }

    const privacy = classifyPrivacy(parsed.input, task.defaultSensitivity);
  assertGuestSensitivity(claims, privacy.sensitivity);
    if (!privacy.externalAllowed) {
      await recordRuntimeEvent(env.DB, { id: crypto.randomUUID(), eventType: "privacy_rejected", appId: task.app, task: task.id });
      throw new Error("PRIVACY_RESTRICTED_EXTERNAL_BLOCK");
    }

    assertGroundedEvidenceInput(task.id, parsed.input);
    const structuredContract = getStructuredContract(task.id);
    const locale = (parsed.context.locale ?? claims.locale ?? "pt-BR") as Locale;
    const prompt = await buildResolvedTaskPrompt(env, { taskId: task.id, locale, input: parsed.input });
    const cacheContext = {
      taskId: task.id,
      taskVersion: task.version,
      promptVersion: prompt.promptVersion,
      policyVersion: 1,
      locale,
      organizationId,
      sensitivity: privacy.sensitivity,
      input: parsed.input,
    };
    const cachedResult = await cacheGet<unknown>(env.CACHE, cacheContext, task.cache.mode);
    if (cachedResult !== null) {
      const trace = await safeTrace({
        traceId: requestId,
        task: task.id,
        appId: task.app,
        organizationId,
        sensitivity: privacy.sensitivity,
        promptVersion: prompt.promptVersion,
        durationMs: Date.now() - started,
        fallbackUsed: false,
        retries: 0,
        cached: true,
        outputValidation: structuredContract ? "passed" : "not_required",
        toolUsage: false,
        outcome: "success",
      });
      await emitTrace(env, trace);
      return json({
        requestId,
        task: task.id,
        version: task.version,
        result: cachedResult,
        meta: { providerClass: "free", cached: true, fallbackUsed: false, retries: 0 },
      });
    }

    const candidates = routeCandidates({
      sensitivity: privacy.sensitivity,
      billingMode: env.AI_BILLING_MODE,
      modality: task.modality,
      allowedProviders: task.allowedProviders,
      blockedProviders: task.blockedProviders,
      availableProviders: availableProviders(env),
      needsStructuredOutput: structuredContract !== null,
    });
    if (candidates.length === 0) throw new Error("ROUTER_NO_ELIGIBLE_MODEL");

    const quotaCandidates = await quotaEligibleCandidates(env, claims, task, organizationId, candidates);

    if (creditPolicyApplies) {
      const quote = quoteNestLocalTask(task.id);
      const idempotencyKey = request.headers.get("idempotency-key");
      if (!idempotencyKey) throw new Error("AI_CREDIT_IDEMPOTENCY_REQUIRED");
      const requestHash = await sha256(JSON.stringify({task:task.id,input:parsed.input,locale}));
      const reserved = await reserveCredits(env.DB as CommercialDatabase,{
        organizationId,appId:task.app,taskId:task.id,
        idempotencyKey,requestHash,maxCharge:quote.maxCharge,priceVersion:quote.priceVersion,
      }).catch((error: unknown) => {
        // Trial credit exhaustion must not imply the seven-day functional trial ended.
        if (errorCode(error) === "AI_MONTHLY_CREDITS_EXHAUSTED" &&
            claims.aiEntitlement?.accessState === "trial_active") {
          throw new Error("AI_TRIAL_CREDITS_EXHAUSTED");
        }
        throw error;
      });
      if (reserved.replayed) throw new Error(
        reserved.state === "settled" ? "AI_CREDIT_IDEMPOTENT_REPLAY" : "AI_CREDIT_REQUEST_IN_PROGRESS"
      );
      creditHold = reserved;
      creditContext = {organizationId,appId:task.app};
    }

    const execution = await executeWithSafeFallback({
      candidates: task.id === "affiliate.pin.strategy" ? quotaCandidates.filter((candidate, index, all) => all.findIndex((other) => other.provider === candidate.provider) === index).slice(0, 2) : quotaCandidates,
      keyOf: (candidate) => candidate.provider + ":" + candidate.providerModelId,
      breaker,
      maxRetriesPerCandidate: task.id === "affiliate.pin.strategy" ? 0 : 1,
      execute: async ({ candidate }) => {
        await recordProviderAttempt(env, claims, task, organizationId, candidate.provider);
        const providerOutput = await withTimeout(
          (signal) => generateForRoute(env, {
            route: candidate,
            messages: prompt.messages,
            maxTokens: task.maxOutputTokens,
            responseSchema: structuredContract?.jsonSchema,
            signal,
          }),
          task.timeoutMs,
        );
        // For the AI-first Pinterest strategist, malformed structured output
        // is an execution failure and MUST trigger the next FREE model.
        // Previously it was validated only AFTER fallback exhausted, making
        // one weak provider response turn into a total customer-facing outage.
        if (task.id === "affiliate.pin.strategy") {
          try {
            validateStructuredText(task.id, providerOutput.text);
          } catch {
            // The first free model returned unusable JSON: try the next FREE
            // provider instead of aborting the entire strategy workflow.
            // Do not include model output or private product text in the error.
            throw new Error("PROVIDER_TEMPORARY_INVALID_OUTPUT");
          }
        }
        return providerOutput;
      },
    });

    let outputValidation: "not_required" | "passed" | "failed" = structuredContract ? "passed" : "not_required";
    let result: unknown;
    try {
      result = validateStructuredText(task.id, execution.result.text);
      verifyGroundedEvidence(task.id, parsed.input, result);
    } catch (error) {
      outputValidation = "failed";
      throw error;
    }

    // A valid result settles the commercial charge before noncritical trace/cache work.
    if (creditHold && creditContext) {
      await finalizeCredits(env.DB as CommercialDatabase,{
        ...creditContext,reservationId:creditHold.reservationId,
        success:true,actualCharge:creditHold.maxCharge,
      });
      creditHold = null;
    }
    await recordProviderCost(env.DB as CommercialDatabase,{
      organizationId,appId:task.app,taskId:task.id,requestRef:requestId,
      providerId:execution.result.provider,modelId:execution.result.model,
      ...(execution.result.usage?.inputTokens !== undefined ? {tokensIn:execution.result.usage.inputTokens} : {}),
      ...(execution.result.usage?.outputTokens !== undefined ? {tokensOut:execution.result.usage.outputTokens} : {}),
      // Until verified account-level billing data exists, actual provider cost is unknown (NULL).
      actualMicroUsd:null,estimateMicroUsd:null,
    }).catch((error) => console.error(JSON.stringify({requestId,code:errorCode(error),stage:"cost_record"})));
    await cachePut(env.CACHE, cacheContext, task.cache.mode, task.cache.ttlSeconds, result);

    const trace = await safeTrace({
      traceId: requestId,
      task: task.id,
      appId: task.app,
      organizationId,
      sensitivity: privacy.sensitivity,
      provider: execution.result.provider,
      model: execution.result.model,
      promptVersion: prompt.promptVersion,
      durationMs: Date.now() - started,
      inputTokens: execution.result.usage?.inputTokens,
      outputTokens: execution.result.usage?.outputTokens,
      fallbackUsed: execution.fallbackUsed,
      retries: execution.retries,
      cached: false,
      outputValidation,
      toolUsage: false,
      outcome: "success",
    });
    await emitTrace(env, trace);

    return json({
      requestId,
      task: task.id,
      version: task.version,
      result,
      meta: {
        providerClass: "free",
        cached: false,
        fallbackUsed: execution.fallbackUsed,
        retries: execution.retries,
        ...(creditPolicyApplies ? { creditsCharged: 1 } : {}),
      },
    });
  } catch (error) {
    if (creditHold && creditContext) {
      await finalizeCredits(env.DB as CommercialDatabase,{
        ...creditContext,reservationId:creditHold.reservationId,success:false,actualCharge:0,
      }).catch((rollbackError)=>console.error(JSON.stringify({requestId,code:errorCode(rollbackError),stage:"credit_release"})));
    }
    const code = errorCode(error);
    console.error(JSON.stringify({ requestId, code, durationMs: Date.now() - started }));
    return json({ requestId, error: code }, statusFor(code));
  }
}

export async function handleScheduled(_controller: unknown, env: Env): Promise<void> {
  await syncStaticControlPlane(env.DB);
  await evaluateSloAlerts(env.DB);
  if (env.AI_COMMERCIAL_CREDITS_ENABLED === "true") {
    await releaseStaleReservations(env.DB as CommercialDatabase).catch((error)=>
      console.error(JSON.stringify({code:errorCode(error),task:"credits.release_stale"})));
  }

  const now = new Date();
  if (
    env.AI_R2_WRITES_ENABLED === "true" &&
    env.KNOWLEDGE_BUCKET &&
    now.getUTCHours() === 3 &&
    now.getUTCMinutes() < 15
  ) {
    try {
      await reconcileR2Inventory(env.KNOWLEDGE_BUCKET, env.DB, now);
    } catch (error) {
      await recordRuntimeEvent(env.DB, {
        id: crypto.randomUUID(),
        eventType: "r2_reconcile_failed",
        appId: "nestai",
        task: "storage.reconcile",
      }, now);
      console.error(JSON.stringify({ code: errorCode(error), task: "storage.reconcile" }));
    }
  }
}

const allowedBrowserOrigins = new Set([
  "https://ai.millionsnest.com",
  "https://millionsnest.com",
  "https://www.millionsnest.com",
  "https://musicscale.millionsnest.com",
  "https://nestfinance.millionsnest.com",
  "https://connect.millionsnest.com",
  "https://nestlocal.millionsnest.com",
  "https://nestjourney.millionsnest.com",
  "https://nestlume.millionsnest.com",
  "https://lumevia.millionsnest.com",
  "https://nestaffiliate.millionsnest.com",
]);

export async function handleBrowserRequest(request: Request, env: Env): Promise<Response> {
  const origin = request.headers.get("origin");
  const corsAllowed = origin !== null && allowedBrowserOrigins.has(origin);
  const url = new URL(request.url);
  const isApi = url.pathname.startsWith("/v1/") || url.pathname === "/health";

  if (request.method === "OPTIONS" && isApi) {
    if (!corsAllowed) return new Response(null, { status: 403 });
    return new Response(null, {
      status: 204,
      headers: {
        "access-control-allow-origin": origin,
        "access-control-allow-methods": "GET, POST, OPTIONS",
        "access-control-allow-headers": "authorization, content-type, accept, x-firebase-appcheck, x-millionsnest-app, x-millionsnest-org, x-request-id, idempotency-key",
        "access-control-max-age": "600",
        "vary": "Origin",
        "cache-control": "no-store",
      },
    });
  }

  const response = await handleRequest(request, env);
  if (!corsAllowed || !isApi) return response;
  const headers = new Headers(response.headers);
  headers.set("access-control-allow-origin", origin);
  headers.set("vary", headers.has("vary") ? headers.get("vary") + ", Origin" : "Origin");
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

export default { fetch: handleBrowserRequest, queue: handleQueueBatch, scheduled: handleScheduled };
