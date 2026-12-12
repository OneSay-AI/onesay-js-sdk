import type { ControlRequestInput } from "../control/request-plan.ts";
import { OneSayError } from "../errors/onesay-error.ts";
import { normalizeConsentAction, type ConsentAgentExecutionCreateInput } from "../generated/consent-confirmation.ts";
import type { AgentExecutionResponse, AgentPlaybackObservation } from "../generated/rtc-connections.ts";
import type { RTCAgents, RTCAgentExecution, RTCAgentPlayback, RTCCreateAgentOptions } from "./agent-types.ts";
import type { RTCMutationOptions, RTCOperationOptions } from "./client.ts";
import { invalid, mutationKey, operation, requireID } from "./operation.ts";

type AgentRequest = (input: Omit<ControlRequestInput, "environment">, scope: ReturnType<typeof operation>) => Promise<unknown>;
const createKeys = new Set(["roomId", "appSessionId", "mode", "publicationIds", "maxDurationSeconds", "resultProfile", "idempotencyKey", "signal", "timeoutMs"]);
function optionsShape(value: unknown, allowed: ReadonlySet<string>): void {
  if (!value || typeof value !== "object" || Array.isArray(value) || Object.keys(value).some(key => !allowed.has(key))) {
    throw invalid("Invalid RTC Agent options.");
  }
}
function snapshot(options: RTCCreateAgentOptions): ConsentAgentExecutionCreateInput {
  optionsShape(options, createKeys);
  requireID("room", options.roomId); requireID("appsess", options.appSessionId);
  // The call length is optional (no call ends by time); when given it is still checked and sent.
  if (!Array.isArray(options.publicationIds) || options.publicationIds.length > 32 ||
      options.publicationIds.some(id => typeof id !== "string") ||
      (options.maxDurationSeconds !== undefined && !Number.isSafeInteger(options.maxDurationSeconds))) {
    throw invalid("Invalid RTC Agent input selection or duration.");
  }
  // Detach all caller-owned state before canonical normalization/token lookup.
  // This is input validation only: the server remains the sole authority.
  return { room_id: options.roomId, app_session_id: options.appSessionId, mode: options.mode,
    publication_ids: [...options.publicationIds],
    ...(options.maxDurationSeconds === undefined ? {} : { max_duration_seconds: options.maxDurationSeconds }),
    ...(options.resultProfile === undefined ? {} : { result_profile: options.resultProfile }) };
}
function playback(value: AgentPlaybackObservation | null): RTCAgentPlayback | null {
  if (value === null) return null;
  const f = value.facts;
  return Object.freeze({ sequence: value.sequence, observedAt: value.observed_at, expiresAt: value.expires_at,
    facts: Object.freeze({ outputPublicationId: f.output_publication_id, outputSourceId: f.output_source_id,
      generatedAudioMs: f.generated_audio_ms, detached: f.detached, fault: f.fault,
      remoteHearing: f.remote_hearing, speechSourceCorrelation: f.speech_source_correlation,
      speech: f.speech === null ? null : Object.freeze({ sequence: f.speech.sequence, phase: f.speech.phase }),
      source: f.source === null ? null : Object.freeze({ outputEpoch: f.source.output_epoch, sourceSegment: f.source.source_segment,
        phase: f.source.phase, nativePositionMs: f.source.native_position_ms }),
    }),
  });
}
function project(response: AgentExecutionResponse, roomId: string, executionId?: string,
  input?: ConsentAgentExecutionCreateInput, stopping = false): RTCAgentExecution {
  const r = response.data;
  const rPubs = r.publication_ids ?? [];
  const inPubs = input?.publication_ids ?? [];
  // The requested length does not bound expires_at: with the project's call length setting off, the Control API keeps the call
  // to the AppSession's deadline. The generated decoder still holds created_at < expires_at <= created_at + 1200 s.
  if (r.room_id !== roomId || (executionId !== undefined && r.agent_execution_id !== executionId) ||
      (stopping && r.desired_state !== "stopped") || (input !== undefined &&
      (r.app_session_id !== input.app_session_id || r.mode !== input.mode ||
       rPubs.length !== inPubs.length || rPubs.some(id => !inPubs.includes(id))))) {
    throw invalid("RTC Agent response does not match the requested resource and input scope.", executionId);
  }
  return Object.freeze({ agentExecutionId: r.agent_execution_id, roomId: r.room_id, appSessionId: r.app_session_id,
    mode: r.mode, publicationIds: Object.freeze([...rPubs]), desiredState: r.desired_state, observedState: r.observed_state,
    createdAt: r.created_at, updatedAt: r.updated_at, expiresAt: r.expires_at,
    stopRequestedAt: r.stop_requested_at, effectiveStoppedAt: r.effective_stopped_at, playback: playback(r.playback) });
}
function failure(error: unknown, executionId?: string): OneSayError {
  if (error instanceof OneSayError) return new OneSayError(error.code, error.message, { retryable: error.retryable,
    type: error.type, status: error.status, requestId: error.requestId, resourceId: executionId });
  return new OneSayError("client_network_unavailable", "RTC Agent control request failed.", {
    retryable: true, type: "sdk.rtc_agents", resourceId: executionId });
}

/** Internal composition only. No native object, authority cache or retry loop. */
export function createAgents(request: AgentRequest): RTCAgents {
  const resource = async (roomId: string, executionId: string, settings: RTCMutationOptions, stop: boolean) => {
    let scope: ReturnType<typeof operation> | undefined;
    try {
      requireID("room", roomId); requireID("aexec", executionId);
      optionsShape(settings, new Set(stop ? ["signal", "timeoutMs", "idempotencyKey"] : ["signal", "timeoutMs"]));
      const key = stop ? mutationKey(settings.idempotencyKey) : undefined;
      scope = operation({ signal: settings.signal, timeoutMs: settings.timeoutMs });
      const response = await request({ operationId: stop ? "stopAgentExecution" : "getAgentExecution",
        path: { room_id: roomId, agent_execution_id: executionId }, ...(stop ? { body: {}, idempotencyKey: key } : {}) }, scope) as AgentExecutionResponse;
      scope.check();
      return project(response, roomId, executionId, undefined, stop);
    } catch (error) { throw failure(error, executionId); }
    finally { scope?.dispose(); }
  };
  return Object.freeze({
    async create(options: RTCCreateAgentOptions): Promise<RTCAgentExecution> {
      let scope: ReturnType<typeof operation> | undefined;
      try {
        const detached = snapshot(options), key = mutationKey(options.idempotencyKey);
        scope = operation({ signal: options.signal, timeoutMs: options.timeoutMs });
        scope.check();
        let input: ConsentAgentExecutionCreateInput;
        try {
          const action = await scope.race(normalizeConsentAction({ action_id: "agent.execution.create", input: detached }));
          if (action.action_id !== "agent.execution.create") throw invalid("Invalid RTC Agent action.");
          input = action.input;
        } catch { scope.check(); throw invalid("Invalid RTC Agent creation input."); }
        scope.check();
        const response = await request({ operationId: "createAgentExecution", path: { room_id: input.room_id }, body: input,
          idempotencyKey: key }, scope) as AgentExecutionResponse;
        scope.check();
        return project(response, input.room_id, undefined, input);
      } catch (error) { throw failure(error); }
      finally { scope?.dispose(); }
    },
    get: (roomId: string, executionId: string, settings: RTCOperationOptions = {}) => resource(roomId, executionId, settings, false),
    stop: (roomId: string, executionId: string, settings: RTCMutationOptions = {}) => resource(roomId, executionId, settings, true),
  });
}
