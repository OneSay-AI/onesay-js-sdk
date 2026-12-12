import type { BrowserAuthConfig } from "../auth/token-provider.ts";
import { createBrowserAuth } from "../auth/token-provider.ts";
import { resolveContractProtocolDeclaration, type ContractProtocolOptions } from "../control/contract-protocol.ts";
import { resolveSdkRegion, type SdkRegion } from "../control/region.ts";
import { buildBrowserControlRequest, resolveSdkEnvironment, type ControlRequestInput } from "../control/request-plan.ts";
import { executeControlRequest, type FetchTransport } from "../control/client.ts";
import { isPlainObject, parseStrictWireJSON } from "../control/strict-json.ts";
import { OneSayError } from "../errors/onesay-error.ts";
import { validRealtimeTimestamp } from "../realtime/timestamp.ts";
import type { SdkEnvironment } from "../generated/sdk-contract.ts";
import { SDK_ENVIRONMENTS } from "../generated/sdk-contract.ts";
import { invalid, requireID, mutationKey, operation } from "./operation.ts";
import { createAudioSession, projectPublication } from "./publication.ts";
import type { RTCAudioSession, RTCPublication } from "./publication-types.ts";
import { parseRTCJSON, RTC_CONNECTION_LIMITS, type RTCConnectionResource,
  type RTCConnectionAdmissionResponse, type RTCConnectionResponse, type RTCPublicationResponse,
  type RTCRoomPreparationAcceptedResponse } from "../generated/rtc-connections.ts";
import { createAudioSubscriptions } from "./subscription.ts";
// Namespace import: selected-mode helpers are optional.
import * as nativeRoom from "./native-room.ts";
import { createMediaKeyController, type MediaKeyController, type RTCMediaKeysWireResource } from "./media-keys.ts";
import { createAgents } from "./agents.ts";
import type { RTCAgents } from "./agent-types.ts";
import type { RTCDataTracks } from "./data-track-types.ts";
import { createConnectionQuality, type RTCConnectionQuality } from "./quality.ts";
import { createSessionStateObserver } from "./state-observer.ts";
import { createRoomPresence, type RTCParticipantLeftReason, type RTCRoomPresence } from "./presence.ts";
import { joinTokenGrants } from "./join-grant-view.ts";
import { createPeerObserver } from "./peers.ts";
import { createStockSessionData } from "./stock-data-session.ts";
import type { RTCPeerId, RTCSessionData } from "./stock-data-types.ts";
import { createStockDataTracks } from "./stock-data-track.ts";

/** These are server observations for UX, never client authority. No native material is returned. */
export type RTCConnection = Readonly<{
  connectionId: string; roomId: string; participantId: string; appSessionId: string;
  generation: number; state: "prepared" | "active" | "revoking" | "revoked" | "closed";
  expiresAt: string; revokedAt: string | null;
}>;
export type RTCSessionState = "connected" | "reconnecting" | "closed";
export type RTCOperationOptions = { signal?: AbortSignal | undefined; timeoutMs?: number | undefined };
export type RTCMutationOptions = RTCOperationOptions & {
  idempotencyKey?: string;
  /** Exact operation selector only. Requires the original Consent-bound key;
   * it supplies no identity or permission and is not inherited by other actions. */
  delegationId?: string;
};
export type RTCConnectOptions = RTCMutationOptions & {
  roomId: string; appSessionId: string;
  /** Optional microphone Source identifier covered at connection admission (requires contractProtocol 2 or later). */
  microphoneSourceId?: string;
  /** Select end-to-end audio frame encryption for this connection. The platform
   * issues the keys and can decrypt; this is not zero-knowledge encryption.
   * Unsupported browsers fail before admission; there is no unencrypted fallback. */
  mediaEncryption?: "e2ee";
};
export interface RTCSession {
  readonly state: RTCSessionState;
  /** Local native lifecycle for UI only. Changes are delivered after native
   * event handlers; synchronous transitions may coalesce to the latest state.
   * Read state for the initial value. At most 32 listeners; close delivers its
   * final local state then releases listeners. This is not effective revocation
   * or proof of native cleanup. Listener errors cannot affect the session. */
  onStateChanged(listener: (state: RTCSessionState) => void): () => void;
  /** Local native observation for UI only, never health, permission or Agent
   * authority. Unknown while reconnecting or closed. */
  readonly connectionQuality: RTCConnectionQuality;
  /** Changes only (read connectionQuality for the initial value). At most 32
   * listeners; exceptions are isolated. Close removes all subscriptions. */
  onConnectionQualityChanged(listener: (quality: RTCConnectionQuality) => void): () => void;
  /** Preview; may change before it is stable. Who is in the Room as this native session observes it: counts and this participant's
   * join order only, never an identity, native id, permission or presence proof. Zero while closed. */
  readonly presence: RTCRoomPresence;
  /** Preview. Changes only (read presence for the initial value), delivered after the native call that caused them; at most 32
   * listeners; exceptions are isolated; close releases them. */
  onPresenceChanged(listener: (presence: RTCRoomPresence) => void): () => void;
  /** Preview. Another participant left the Room, by its classified reason, observed while a listener is registered. A leave whose
   * reason is CLIENT_INITIATED, ROOM_DELETED or USER_REJECTED is reported at once. Any other leave is reported, by its class, only if the
   * same identity is still missing five seconds later. The participants this session's own full reconnect or a room move unwinds are not
   * reported. At most 32 listeners; exceptions are isolated; close releases them. */
  onParticipantLeft(listener: (reason: RTCParticipantLeftReason) => void): () => void;
  /** Opaque session-scoped handles for currently connected remote peers; empty while closed. */
  readonly peers: readonly RTCPeerId[];
  /** Changes only (read peers for the initial list), microtask-coalesced; at most 32 listeners, isolated errors, released on close. */
  onPeersChanged(listener: (peers: readonly RTCPeerId[]) => void): () => void;
  readonly audio: RTCAudioSession;
  /** Token-authorized direct Room data packets, streams and RPC with zero Control calls after join. */
  readonly data: RTCSessionData;
  readonly dataTracks: RTCDataTracks;
  readonly connection: RTCConnection;
  /** Public identifier of the microphone publication covered at connection admission, or null when none was prepared. */
  readonly microphonePublicationId: string | null;
  /** Client-side capability views read from the join response and join token (never authority).
   * autoSubscribe: LiveKit subscribes this session to every member's audio by its join grant.
   * canPublishMicrophone / canPublishData: whether the join token permits direct microphone or data publishing. */
  readonly capabilities: Readonly<{
    audio: boolean; dataPackets: boolean; dataTracks: boolean; e2ee: boolean;
    autoSubscribe: boolean; canPublishMicrophone: boolean; canPublishData: boolean;
  }>;
  /** Hangs up: LiveKit's own disconnect, with no server request and no Consent (as in LiveKit's own clients). The server learns of it
   * from LiveKit's participant_left and ends the connection when the participant has not reconnected within about a minute. Returns
   * the last connection snapshot read, not refreshed (its state may still be active); options are accepted for compatibility and
   * unused. To end another connection, use RTCClient.revoke. */
  close(options?: RTCMutationOptions): Promise<RTCConnection>;
}
/** A connection Control has admitted for this browser that has not joined the Room yet (RTCClient.prepare): LiveKit's token stage,
 * before its Room.connect. Decide what must be decided before the join here (for example an Agent on the covered microphone
 * publication), then join() once. The admitted material stays inside the SDK; its join token's own lifetime bounds the join, judged by
 * LiveKit, never by this browser's clock. */
export interface RTCPreparedConnection {
  readonly connection: RTCConnection;
  /** As RTCSession.microphonePublicationId: the microphone publication covered at admission, or null when none was prepared. */
  readonly microphonePublicationId: string | null;
  /** The join token's grants as the session's capabilities will report them (client-side views, never authority), known before the join:
   * whether LiveKit will subscribe the session to the Room's audio and let it publish the microphone or data. */
  readonly grants: Readonly<{ autoSubscribe: boolean; canPublishMicrophone: boolean; canPublishData: boolean }>;
  /** Joins the Room with the admitted material (LiveKit's Room.connect) and returns the session, exactly as connect() would have. Every
   * call returns the same join; after discard() it is refused. prepare()'s signal and timeoutMs still apply; the deadline paused while
   * the connection waited for this call. */
  join(): Promise<RTCSession>;
  /** Drops the admitted material without joining: local only, no request. The server's connection stays revocable with revoke(). */
  discard(): void;
}
export interface RTCClient {
  readonly agents: RTCAgents;
  connect(options: RTCConnectOptions): Promise<RTCSession>;
  /** Admission only: createRTCConnection (with its preparation waits) and the checks of its answer, as connect() does them, without
   * joining. connect() is prepare() then join(). */
  prepare(options: RTCConnectOptions): Promise<RTCPreparedConnection>;
  endPublication(roomId: string, publicationId: string, options?: RTCMutationOptions): Promise<RTCPublication>;
  get(connectionId: string, options?: RTCOperationOptions): Promise<RTCConnection>;
  revoke(connectionId: string, options?: RTCMutationOptions): Promise<RTCConnection>;
}
export type RTCClientOptions = ContractProtocolOptions & {
  environment?: SdkEnvironment | undefined;
  region?: SdkRegion | undefined;
  tokenProvider: BrowserAuthConfig["tokenProvider"];
  fetch?: FetchTransport | undefined;
};

const COVERED_PUB_ID = /^pub_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\s\S])/;
const COVERED_BIND_HANDLE = /^[a-f0-9]{64}(?![\s\S])/;
const MEDIA_KEY_CONN_ID = /^conn_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\s\S])/;
const MEDIA_KEY_IDENTITY = /^[a-f0-9]{32}(?![\s\S])/;
const MEDIA_KEY_ROOT_VERSION = /^[a-z0-9][a-z0-9._-]{0,63}(?![\s\S])/;
const MEDIA_KEY_BASE64 = /^[A-Za-z0-9+/]{43}=(?![\s\S])/;
const MEDIA_KEY_MAX_WIRE_TOKENS = 3072;

type RTCMediaKeysEnvelope = Readonly<{ data: RTCMediaKeysWireResource }>;

function validMediaKeyGenerationWire(value: unknown): boolean {
  if (!isPlainObject(value)) return false;
  const keys = Reflect.ownKeys(value);
  if (keys.length !== 3 || !Object.hasOwn(value, "key_generation") || !Object.hasOwn(value, "key_index") || !Object.hasOwn(value, "key")) {
    return false;
  }
  return typeof value.key_generation === "number" && Number.isSafeInteger(value.key_generation) && value.key_generation >= 0 &&
    typeof value.key_index === "number" && Number.isSafeInteger(value.key_index) && value.key_index >= 0 && value.key_index <= 15 &&
    typeof value.key === "string" && MEDIA_KEY_BASE64.test(value.key);
}

function validMediaKeyEpochWire(value: unknown): boolean {
  if (!isPlainObject(value)) return false;
  const keys = Reflect.ownKeys(value);
  if (keys.length !== 5 || !Object.hasOwn(value, "epoch") || !Object.hasOwn(value, "key_index") ||
      !Object.hasOwn(value, "starts_at") || !Object.hasOwn(value, "ends_at") || !Object.hasOwn(value, "key")) {
    return false;
  }
  return typeof value.epoch === "number" && Number.isSafeInteger(value.epoch) && value.epoch >= 0 &&
    typeof value.key_index === "number" && Number.isSafeInteger(value.key_index) && value.key_index >= 0 && value.key_index <= 15 &&
    typeof value.starts_at === "string" && validRealtimeTimestamp(value.starts_at) &&
    typeof value.ends_at === "string" && validRealtimeTimestamp(value.ends_at) &&
    typeof value.key === "string" && MEDIA_KEY_BASE64.test(value.key);
}

function validMediaKeyParticipantWire(value: unknown, isReceiver: boolean, generationMode: boolean): boolean {
  if (!isPlainObject(value)) return false;
  const allowed = isReceiver
    ? new Set(["publication_id", "publisher_identity", "current_key", "keys"])
    : new Set(["publisher_identity", "current_key", "keys"]);
  if (Reflect.ownKeys(value).some(k => typeof k !== "string" || !allowed.has(k))) return false;
  if (typeof value.publisher_identity !== "string" || !MEDIA_KEY_IDENTITY.test(value.publisher_identity)) return false;
  if (isReceiver && Object.hasOwn(value, "publication_id")) {
    if (typeof value.publication_id !== "string" || !COVERED_PUB_ID.test(value.publication_id)) return false;
  }
  if (generationMode) {
    if (!Object.hasOwn(value, "current_key") || !validMediaKeyGenerationWire(value.current_key)) return false;
    if (Object.hasOwn(value, "keys")) {
      if (!Array.isArray(value.keys) || value.keys.length < 1 || value.keys.length > 2 || !value.keys.every(validMediaKeyEpochWire)) return false;
    }
    return true;
  }
  if (isReceiver && !Object.hasOwn(value, "publication_id")) return false;
  if (!Array.isArray(value.keys) || value.keys.length < 1 || value.keys.length > 2 || !value.keys.every(validMediaKeyEpochWire)) return false;
  return true;
}

function decodeMediaKeysResponse(wire: Uint8Array): RTCMediaKeysEnvelope {
  const parsed = parseStrictWireJSON(wire, {
    maxBytes: RTC_CONNECTION_LIMITS.max_wire_bytes,
    tokens: MEDIA_KEY_MAX_WIRE_TOKENS,
    depth: RTC_CONNECTION_LIMITS.json_max_depth,
  });
  if (!isPlainObject(parsed) || Reflect.ownKeys(parsed).length !== 1 || !isPlainObject(parsed.data)) {
    throw invalid("RTC response is not a valid OneSay media keys envelope.");
  }
  const data = parsed.data;
  const allowed = new Set(["connection_id", "connection_generation", "media_encryption", "key_model", "root_version", "issued_at", "expires_at", "sender", "receivers"]);
  if (Reflect.ownKeys(data).some(k => typeof k !== "string" || !allowed.has(k))) {
    throw invalid("RTC media keys response contains unsupported fields.");
  }
  if (typeof data.connection_id !== "string" || !MEDIA_KEY_CONN_ID.test(data.connection_id) ||
      typeof data.connection_generation !== "number" || !Number.isSafeInteger(data.connection_generation) || data.connection_generation < 1 ||
      data.media_encryption !== "e2ee" ||
      typeof data.root_version !== "string" || !MEDIA_KEY_ROOT_VERSION.test(data.root_version) ||
      typeof data.issued_at !== "string" || !validRealtimeTimestamp(data.issued_at) ||
      !Array.isArray(data.receivers)) {
    throw invalid("RTC media keys response is invalid.");
  }
  const hasKeyModel = Object.hasOwn(data, "key_model");
  if (hasKeyModel && data.key_model !== "generation") {
    throw invalid("RTC media keys response key_model is invalid.");
  }
  const generationMode = hasKeyModel && data.key_model === "generation";
  if (Object.hasOwn(data, "expires_at")) {
    if (typeof data.expires_at !== "string" || !validRealtimeTimestamp(data.expires_at)) {
      throw invalid("RTC media keys response expires_at is invalid.");
    }
  } else if (!generationMode) {
    throw invalid("RTC media keys response missing expires_at.");
  }
  if (data.receivers.length > (generationMode ? 64 : 8)) {
    throw invalid("RTC media keys response exceeds receiver limit.");
  }
  if (data.sender !== null && !validMediaKeyParticipantWire(data.sender, false, generationMode)) {
    throw invalid("RTC media keys response sender is invalid.");
  }
  if (!data.receivers.every(r => validMediaKeyParticipantWire(r, true, generationMode))) {
    throw invalid("RTC media keys response receiver is invalid.");
  }
  return { data: data as unknown as RTCMediaKeysWireResource };
}

type CoveredMicrophoneInfo = Readonly<{ publicationId: string; bindingExpiresAt: string }>;

function decodeConnectionAdmission(
  wire: Uint8Array,
  allowMicrophonePublication: boolean,
  onMicrophonePublication?: (info: CoveredMicrophoneInfo) => void,
): RTCConnectionAdmissionResponse {
  if (!allowMicrophonePublication) {
    const response = parseRTCJSON("RTCConnectionAdmissionResponse", wire) as RTCConnectionAdmissionResponse;
    if (Object.hasOwn(response.data, "microphone_publication")) {
      throw invalid("Unexpected RTC microphone publication admission on a connection that did not request one.");
    }
    return response;
  }
  const parsed = parseStrictWireJSON(wire, {
    maxBytes: RTC_CONNECTION_LIMITS.max_wire_bytes,
    tokens: RTC_CONNECTION_LIMITS.json_max_tokens,
    depth: RTC_CONNECTION_LIMITS.json_max_depth,
  });
  if (!isPlainObject(parsed) || Object.keys(parsed).length !== 1 || !isPlainObject(parsed.data)) {
    throw invalid("RTC response is not a valid OneSay connection envelope.");
  }
  const rawData = parsed.data;
  if (!Object.hasOwn(rawData, "microphone_publication")) {
    return parseRTCJSON("RTCConnectionAdmissionResponse", wire) as RTCConnectionAdmissionResponse;
  }
  const micPub = rawData.microphone_publication;
  if (!isPlainObject(micPub)) throw invalid("RTC microphone publication admission is invalid.");
  const micKeys = Reflect.ownKeys(micPub);
  if (micKeys.length !== 2 || !micKeys.includes("publication_id") || !micKeys.includes("binding_material")) {
    throw invalid("RTC microphone publication admission contains unsupported fields.");
  }
  const pubId = micPub.publication_id;
  const binding = micPub.binding_material;
  if (typeof pubId !== "string" || !COVERED_PUB_ID.test(pubId) || !isPlainObject(binding)) {
    throw invalid("RTC microphone publication admission is invalid.");
  }
  const bindingKeys = Reflect.ownKeys(binding);
  if (bindingKeys.length !== 3 || !bindingKeys.includes("type") || !bindingKeys.includes("bind_handle") || !bindingKeys.includes("expires_at")) {
    throw invalid("RTC microphone publication binding material contains unsupported fields.");
  }
  const bindingType = binding.type;
  const bindHandle = binding.bind_handle;
  const bindingExpiresAt = binding.expires_at;
  if (
    bindingType !== "rtc.publication.v1" ||
    typeof bindHandle !== "string" || !COVERED_BIND_HANDLE.test(bindHandle) ||
    typeof bindingExpiresAt !== "string" || bindingExpiresAt.length < 20 || bindingExpiresAt.length > 35 ||
    !validRealtimeTimestamp(bindingExpiresAt)
  ) {
    throw invalid("RTC microphone publication binding material is invalid.");
  }
  // Clear short-lived binding material immediately; never retain or expose it on the session.
  binding.bind_handle = "";
  const { microphone_publication: _omitted, ...strippedData } = rawData;
  const response = parseRTCJSON("RTCConnectionAdmissionResponse", JSON.stringify({ data: strippedData })) as RTCConnectionAdmissionResponse;
  onMicrophonePublication?.(Object.freeze({ publicationId: pubId, bindingExpiresAt }));
  return response;
}

function project(resource: RTCConnectionResource): RTCConnection {
  return Object.freeze({ connectionId: resource.connection_id, roomId: resource.room_id, participantId: resource.participant_id,
    appSessionId: resource.app_session_id, generation: resource.connection_generation, state: resource.state,
    expiresAt: resource.expires_at, revokedAt: resource.revoked_at });
}

const CONNECTION_MISMATCH = "sdk.rtc_connection_mismatch";
const mismatch = (message: string, connectionId: string): OneSayError => new OneSayError("message_invalid", message,
  { retryable: false, type: CONNECTION_MISMATCH, resourceId: connectionId });

// RTCClient.prepare: what connect() hands to the hold, and the module-private key that alone lets connect() hold an admitted connection
// before the join (no caller can pass it, so connect() itself is unchanged for every caller).
type AdmittedConnection = Readonly<{ connection: RTCConnection; microphonePublicationId: string | null; grants: RTCPreparedConnection["grants"] }>;
type AdmittedHold = (admitted: AdmittedConnection) => Promise<void>;
const PREPARE_HOLD: unique symbol = Symbol("onesay.rtc.prepare");

/** Internal composition entry: package consumers use OneSayClient.rtc. */
export function createRTCClient(options: RTCClientOptions): RTCClient {
  // An absent environment is Production; one the SDK does not know is refused, as before.
  if (!options || (options.environment !== undefined && (typeof options.environment !== "string" ||
      !Object.hasOwn(SDK_ENVIRONMENTS, options.environment)))) throw invalid("Unknown OneSay environment. For environment \"custom\", call setCustomEndpoints first.");
  const validatedAuth = createBrowserAuth(options);
  const declaredProtocol = resolveContractProtocolDeclaration(options);
  const auth = { tokenProvider: validatedAuth.tokenProvider };
  const environment = resolveSdkEnvironment(options.environment), region = options.region, fetch = options.fetch;
  if (region !== undefined) {
    try { resolveSdkRegion(environment, region); } catch (error) {
      throw invalid(error instanceof OneSayError ? error.message : "Unknown OneSay region for the selected environment.");
    }
  }
  const request = async (
    input: Omit<ControlRequestInput, "environment" | "region">,
    scope: ReturnType<typeof operation>,
    responseType: "RTCConnectionAdmissionResponse" | "RTCConnectionResponse" | "RTCMediaKeysResponse" | "RTCPublicationResponse" | "AgentExecutionResponse" = "RTCConnectionResponse",
    admissionOptions?: { allowMicrophonePublication?: boolean; onMicrophonePublication?: (info: CoveredMicrophoneInfo) => void },
  ) => {
    scope.check();
    const plan = await scope.race(buildBrowserControlRequest({
      ...input,
      environment,
      ...(region === undefined ? {} : { region }),
      ...(declaredProtocol === null ? {} : { contractProtocol: declaredProtocol.protocol }),
    }, auth));
    scope.check();
    const response = await scope.race(executeControlRequest(plan, {
      fetch, signal: scope.signal, maxResponseBytes: RTC_CONNECTION_LIMITS.max_wire_bytes,
      decodeSuccessBody: (wire, status) => {
        // A not-yet-ready Room answers createRTCConnection with 202 accepted;
        // the shape is accepted only with that status, and 202 only with it.
        const accepted = responseType === "RTCConnectionAdmissionResponse" && status === 202;
        if (status === 202 && !accepted) throw invalid("RTC response is not a valid OneSay connection envelope.");
        try {
          if (accepted) return parseRTCJSON("RTCRoomPreparationAcceptedResponse", wire);
          if (responseType === "RTCConnectionAdmissionResponse") {
            return decodeConnectionAdmission(wire, Boolean(admissionOptions?.allowMicrophonePublication), admissionOptions?.onMicrophonePublication);
          }
          if (responseType === "RTCMediaKeysResponse") {
            return decodeMediaKeysResponse(wire);
          }
          return parseRTCJSON(responseType, wire);
        } catch { throw invalid("RTC response is not a valid OneSay connection envelope."); }
      },
    }));
    if (!response || typeof response !== "object" || !Object.hasOwn(response, "data")) throw invalid("RTC response has no connection envelope.");
    return response;
  };
  const resourceOperation = async (connectionId: string, settings: RTCMutationOptions, revoke: boolean) => {
    requireID("conn", connectionId);
    const scope = operation(settings);
    try {
      const response = await request({ operationId: revoke ? "revokeRTCConnection" : "getRTCConnection",
        path: { connection_id: connectionId }, ...(revoke ? { body: {}, idempotencyKey: mutationKey(settings.idempotencyKey, settings.delegationId), ...(settings.delegationId === undefined ? {} : { delegationId: settings.delegationId }) } : {}) }, scope) as RTCConnectionResponse;
      if (response.data.connection_id !== connectionId) throw mismatch("RTC response targets another connection.", connectionId);
      return project(response.data);
    } catch (error) {
      if (error instanceof OneSayError) throw new OneSayError(error.code, error.message, { retryable: error.retryable,
        type: error.type, status: error.status, requestId: error.requestId, resourceId: connectionId });
      throw new OneSayError("client_network_unavailable", "RTC control request failed.", { retryable: true, resourceId: connectionId });
    } finally { scope.dispose(); }
  };
  const client: RTCClient = {
    agents: createAgents((input, scope) => request(input, scope, "AgentExecutionResponse")),
    async endPublication(roomId, publicationId, settings = {}) {
      requireID("room", roomId); requireID("pub", publicationId);
      const scope = operation(settings);
      try {
        const response = await request({ operationId: "endRTCPublication", path: { room_id: roomId, publication_id: publicationId },
          body: {}, idempotencyKey: mutationKey(settings.idempotencyKey, settings.delegationId), ...(settings.delegationId === undefined ? {} : { delegationId: settings.delegationId }) }, scope, "RTCPublicationResponse") as RTCPublicationResponse;
        if (response.data.room_id !== roomId || response.data.publication_id !== publicationId || response.data.desired_state !== "ended") throw invalid("RTC end response targets another publication.", publicationId);
        return projectPublication(response.data);
      } catch (error) {
        if (error instanceof OneSayError) throw new OneSayError(error.code, error.message, { retryable: error.retryable,
          type: error.type, status: error.status, requestId: error.requestId, resourceId: publicationId });
        throw new OneSayError("client_network_unavailable", "RTC publication end request failed.", { retryable: true, resourceId: publicationId });
      } finally { scope.dispose(); }
    },
    get: (id, settings = {}) => resourceOperation(id, settings, false),
    revoke: (id, settings = {}) => resourceOperation(id, settings, true),
    async connect(settings, ...internal: unknown[]) {
      // prepare() only (PREPARE_HOLD is module-private): the hold that keeps the admitted connection before the join.
      const hold = internal[0] === PREPARE_HOLD && typeof internal[1] === "function" ? internal[1] as AdmittedHold : undefined;
      // Plain JavaScript callers do not get TypeScript excess-property checks.
      // Never silently ignore an encryption/native/retired option and join without it.
      const fields = new Set(["roomId", "appSessionId", "microphoneSourceId", "signal", "timeoutMs", "idempotencyKey", "delegationId", "mediaEncryption"]);
      if (!settings || typeof settings !== "object" || Array.isArray(settings) ||
          ![Object.prototype, null].includes(Object.getPrototypeOf(settings)) ||
          Reflect.ownKeys(settings).some(key => typeof key !== "string" || !fields.has(key))) {
        throw invalid("RTC connection options contain unsupported fields. Native and key-provider options are not supported.");
      }
      if (settings.mediaEncryption !== undefined && settings.mediaEncryption !== "e2ee") throw invalid("RTC media encryption must be e2ee when selected.");
      const encrypted = settings.mediaEncryption === "e2ee";
      requireID("room", settings?.roomId); requireID("appsess", settings?.appSessionId);
      let microphoneSourceId: string | undefined;
      if (settings.microphoneSourceId !== undefined) {
        if (declaredProtocol !== null && declaredProtocol.protocol < 2) {
          throw invalid("RTC microphoneSourceId requires contractProtocol 2 or later.");
        }
        if (settings.delegationId !== undefined) {
          throw invalid("RTC microphoneSourceId is not supported on delegated connections; name the Device's microphone Source in the rtc.connection.create Delegation and Consent instead.");
        }
        requireID("src", settings.microphoneSourceId);
        microphoneSourceId = settings.microphoneSourceId;
      }
      const roomId = settings.roomId, appSessionId = settings.appSessionId;
      const signal = settings.signal, timeoutMs = settings.timeoutMs;
      const delegationId = settings.delegationId, key = mutationKey(settings.idempotencyKey, delegationId);
      const scope = operation({ signal, timeoutMs });
      let native: Awaited<ReturnType<typeof nativeRoom.createRTCRuntime>> | undefined;
      let connection: RTCConnection | undefined;
      let material: RTCConnectionAdmissionResponse["data"]["connection_material"] | undefined;
      let disposeNative: (() => Promise<void>) | undefined;
      let encryption: nativeRoom.NativeMediaKeys | undefined;
      let accepted = false;
      try {
        // Warm the upstream runtime import beside admission (the Room still waits for it).
        if (!scope.signal.aborted) nativeRoom.preloadRTCRuntime();
        // Selected mode fails before admission when this runtime cannot encrypt.
        if (encrypted) encryption = await scope.race(nativeRoom.prepareNativeMediaKeys(scope.signal));
        // While the Room's native runtime is not ready the server
        // accepts the request (202) and that key keeps replaying the accepted
        // result. Wait the advertised interval, then ask again with a derived
        // key. A delegated request needs its own Consent per key, so it is
        // returned to the caller instead.
        let response: RTCConnectionAdmissionResponse | RTCRoomPreparationAcceptedResponse;
        let coveredMicrophone: CoveredMicrophoneInfo | null = null;
        const readCoveredMicrophone = (): CoveredMicrophoneInfo | null => coveredMicrophone;
        // A delegated Device create omits microphone_source_id on the wire (Control matches the Source named in the
        // owner's Delegation and Consent) and returns microphone_publication under default contract protocol 5 (or any declared protocol >= 2).
        const allowDeviceCoveredMicrophone = delegationId !== undefined && (declaredProtocol === null || declaredProtocol.protocol >= 2);
        const admissionOptions = {
          allowMicrophonePublication: microphoneSourceId !== undefined || allowDeviceCoveredMicrophone,
          onMicrophonePublication: (info: CoveredMicrophoneInfo) => { coveredMicrophone = info; },
        };
        for (let attempt = 0; ; attempt++) {
          coveredMicrophone = null;
          const attemptKey = attempt === 0 ? key : `${key}:ready-${attempt}`;
          response = await request({ operationId: "createRTCConnection", idempotencyKey: attemptKey, ...(delegationId === undefined ? {} : { delegationId }),
            body: { room_id: roomId, app_session_id: appSessionId, ...(encrypted ? { media_encryption: "e2ee" } : {}), ...(microphoneSourceId === undefined ? {} : { microphone_source_id: microphoneSourceId }) } }, scope, "RTCConnectionAdmissionResponse", admissionOptions) as RTCConnectionAdmissionResponse | RTCRoomPreparationAcceptedResponse;
          if (!("state" in response.data) || response.data.state !== "preparing") break;
          if (response.data.room_id !== roomId) throw invalid("RTC preparation targets another Room.");
          if (delegationId !== undefined || attempt >= 20 || `${key}:ready-${attempt + 1}`.length > 255) {
            throw new OneSayError("resource_state_invalid", "The RTC Room is still being prepared; retry with a new idempotency key.", { retryable: true, type: "sdk.rtc_connect" });
          }
          const delay = response.data.retry_after_ms;
          await scope.race(new Promise<void>(resolve => setTimeout(resolve, delay)));
        }
        if (!("connection_material" in response.data)) throw invalid("RTC admission has no connection material.");
        const data = (response as RTCConnectionAdmissionResponse).data;
        connection = project(data); material = data.connection_material;
        if (connection.roomId !== roomId || connection.appSessionId !== appSessionId ||
            !["prepared", "active"].includes(connection.state) || connection.revokedAt !== null) throw invalid("RTC admission does not match the requested active scope.", connection.connectionId);
        // Validate timestamp presence, RFC 3339 format, and server-to-server expiry ordering ONLY.
        // Never refuse material by comparing expiry against the local wall clock;
        // the RTC server judges token expiration authoritatively with its own clock.
        if (!validRealtimeTimestamp(material.expires_at) || !validRealtimeTimestamp(connection.expiresAt)) {
          throw invalid("RTC connection material has an invalid lifetime.", connection.connectionId);
        }
        const expires = Date.parse(material.expires_at), resourceExpiry = Date.parse(connection.expiresAt);
        if (!Number.isFinite(expires) || !Number.isFinite(resourceExpiry) || expires > resourceExpiry) {
          throw invalid("RTC connection material has an invalid lifetime.", connection.connectionId);
        }
        const coveredInfo = readCoveredMicrophone();
        if (coveredInfo !== null) {
          const micExpires = Date.parse(coveredInfo.bindingExpiresAt);
          if (!validRealtimeTimestamp(coveredInfo.bindingExpiresAt) || !Number.isFinite(micExpires) || micExpires > resourceExpiry) {
            throw invalid("RTC microphone publication material has an invalid lifetime.", connection.connectionId);
          }
        }
        const microphonePublicationId = coveredInfo?.publicationId ?? null;
        let url: URL;
        try { url = new URL(material.server_url); }
        catch { throw invalid("RTC connection endpoint is invalid.", connection.connectionId); }
        if (url.username || url.password || url.search || url.hash || !url.hostname ||
            !(url.protocol === "wss:" || (url.protocol === "ws:" && url.hostname === "127.0.0.1" && url.port))) throw invalid("RTC connection endpoint is invalid.", connection.connectionId);
        // The token's grants as the session's capabilities report them, read once here so prepare() can show them before the join.
        const tokenGrants = joinTokenGrants(material.access_token);
        // prepare(): the admitted connection waits here, before LiveKit's join, until prepare()'s caller joins or discards it. The OneSay
        // deadline pauses meanwhile, as in a native phase; only cancellation (the caller's signal) ends the wait early.
        if (hold) { await scope.native(hold(Object.freeze({ connection, microphonePublicationId, grants: tokenGrants }))); scope.check(); }
        const loading = nativeRoom.createRTCRuntime(encryption?.options).then(room => {
          if (scope.signal.aborted) { void room.disconnect().catch(() => {}); scope.check(); }
          return room;
        });
        native = await scope.race(loading);
        const room = native;
        let state: RTCSessionState = "connected";
        const snapshot = connection;
        let disconnecting: Promise<void> | undefined;
        let detach = () => {}, detachMediaKeys = () => {}, disposeAudio = () => {}, disposeStockData = () => {}, disposeData = () => {}, disposePresence = () => {}, disposePeers = () => {};
        const closed = (): boolean => state === "closed";
        const quality = createConnectionQuality(room, () => state);
        const stateObserver = createSessionStateObserver(() => state);
        let keys: MediaKeyController | undefined;
        const disconnect = (): Promise<void> => {
          state = "closed";
          detachMediaKeys(); keys?.dispose(); quality.dispose(); disposePeers(); disposePresence(); disposeStockData(); disposeData(); disposeAudio(); detach();
          disconnecting ??= room.disconnect().finally(() => encryption?.dispose()).catch(() => { throw new OneSayError("client_network_unavailable", "RTC local cleanup failed.", { retryable: true, type: "sdk.rtc_cleanup", resourceId: snapshot.connectionId }); });
          stateObserver.close();
          return disconnecting;
        };
        disposeNative = disconnect;
        const reconnecting = () => { if (!closed()) { state = "reconnecting"; quality.changed(); stateObserver.changed(); } };
        const reconnected = () => { if (!closed()) { state = "connected"; quality.changed(); stateObserver.changed(); keys?.onReconnected(); } };
        const disconnected = () => { void disconnect().catch(() => {}); };
        room.on("Reconnecting", reconnecting);
        room.on("SignalReconnecting", reconnecting);
        room.on("Reconnected", reconnected);
        room.on("Disconnected", disconnected);
        detach = () => { room.off("Reconnecting", reconnecting); room.off("SignalReconnecting", reconnecting); room.off("Reconnected", reconnected); room.off("Disconnected", disconnected); };
        if (encryption) {
          // Keys are fetched once at join and refreshed only on server-origin reliable rotation
          // notices ("onesay.e2ee.rotate", participant === undefined), Room reconnect, or bounded
          // self-healing (EncryptionError / unknown TrackSubscribed). A failed refresh keeps installed
          // keys and never disconnects the Room; access removal is enforced server-side.
          keys = createMediaKeyController({
            connectionId: connection.connectionId,
            roomId: connection.roomId,
            generation: connection.generation,
            localIdentity: () => room.packetIdentity(),
            installer: encryption,
            read: async () => {
              const keyScope = operation({ timeoutMs: 10000 });
              try {
                return (await request({ operationId: "getRTCMediaKeys", path: { connection_id: snapshot.connectionId } }, keyScope, "RTCMediaKeysResponse") as RTCMediaKeysEnvelope).data;
              } finally { keyScope.dispose(); }
            },
          });
          const detachNotice = room.onMediaKeyRotationNotice?.(payload => keys?.onRotationNotice(payload)) ?? (() => {});
          const detachEncError = room.onEncryptionError?.(identity => keys?.onEncryptionError(identity)) ?? (() => {});
          const detachTrackSub = room.onTrackSubscribed?.(identity => keys?.onTrackSubscribed(identity)) ?? (() => {});
          detachMediaKeys = () => { detachNotice(); detachEncError(); detachTrackSub(); };
        }
        const mediaKeyController = keys;
        const checkJoin = () => {
          scope.check();
          if (closed()) {
            throw invalid("RTC admission disconnected during connection.", snapshot.connectionId);
          }
        };
        if (mediaKeyController) await scope.race(mediaKeyController.refresh());
        checkJoin();
        // The native connect keeps livekit-client's own timeouts and retry; the OneSay deadline pauses.
        await scope.native(room.connect(url.toString(), material.access_token));
        checkJoin();
        if (mediaKeyController) { await scope.native(room.enableMediaEncryption()); checkJoin(); }
        // Native SDK memory necessarily observes the token. No SDK store, public
        // session property, error cause or logger receives connection material.
        material.access_token = ""; material = undefined;
        // Joining consumed the short material. As in LiveKit's own clients, the token's lifetime bounds the join only: the joined
        // session lasts until LiveKit disconnects it (money exhaustion or revocation through RoomService) or the caller closes it.
        // No local clock ends it: a call ends only when its money runs out, it is revoked, or someone hangs up.
        const capabilities = Object.freeze({
          audio: data.capabilities.audio, dataPackets: data.capabilities.data_packets,
          // Only this session's selected mode is reported, never server discovery alone.
          dataTracks: data.capabilities.data_tracks, e2ee: mediaKeyController !== undefined,
          autoSubscribe: tokenGrants.autoSubscribe,
          canPublishMicrophone: tokenGrants.canPublishMicrophone,
          canPublishData: tokenGrants.canPublishData,
        });
        let closing: Promise<RTCConnection> | undefined;
        const publicationSlots = new Set<string>();
        const audio = createAudioSession({ room, closed, publicationSlots });
        const stockDataTracks = createStockDataTracks({ room, closed, publicationSlots });
        disposeData = () => { stockDataTracks.dispose(); };
        const subscriptions = createAudioSubscriptions({ room, connection: () => snapshot, closed });
        const stockData = createStockSessionData({ room, closed });
        disposeStockData = stockData.dispose;
        disposeAudio = () => { subscriptions.dispose(); audio.dispose(); };
        const presence = createRoomPresence({ runtime: room, closed });
        disposePresence = presence.dispose;
        const peers = createPeerObserver({ runtime: room, closed });
        disposePeers = peers.dispose;
        const audioAPI: RTCAudioSession = Object.freeze({
          publishLocalMicrophone: audio.api.publishLocalMicrophone,
          get playbackEnabled() { return subscriptions.api.playbackEnabled; },
          get agentStates() { return subscriptions.api.agentStates; },
          onAgentStatesChanged: subscriptions.api.onAgentStatesChanged,
          setPeerSubscribed: subscriptions.api.setPeerSubscribed,
          setTrackSubscriptionPermissions: subscriptions.api.setTrackSubscriptionPermissions,
          enablePlayback: subscriptions.api.enablePlayback,
        });
        const session: RTCSession = Object.freeze({
          get state() { return state; }, onStateChanged: stateObserver.subscribe, get connection() { return snapshot; }, microphonePublicationId, capabilities, audio: audioAPI, data: stockData.api,
          get peers() { return peers.current; }, onPeersChanged: peers.subscribe,
          get connectionQuality() { return quality.current; }, onConnectionQualityChanged: quality.subscribe,
          get presence() { return presence.current; }, onPresenceChanged: presence.onPresenceChanged, onParticipantLeft: presence.onParticipantLeft,
          dataTracks: Object.freeze({
            publishTrack: stockDataTracks.publishTrack,
            listRemoteTracks: stockDataTracks.listRemoteTracks,
            onRemoteTracksChanged: stockDataTracks.onRemoteTracksChanged,
            subscribeTrack: stockDataTracks.subscribeTrack,
          }),
          close(_settings: RTCMutationOptions = {}) {
            if (closing) return closing;
            // Hanging up is LiveKit's own disconnect (livekit-client Room.disconnect), with no server authorization, as in LiveKit's own
            // clients. The server learns of it from LiveKit's participant_left webhook, which settles usage and presence; it ends the
            // connection when the participant has not reconnected within LiveKit's client reconnect window. No revoke and no
            // confirmation request is made here; revoke() stays a separate operation.
            closing = (async () => { await disconnect(); return snapshot; })();
            void closing.catch(() => { closing = undefined; });
            return closing;
          },
        });
        accepted = true; return session;
      } catch (error) {
        if (error instanceof OneSayError) {
          // Drop third-party causes: they may contain URLs, credentials or native objects.
          throw new OneSayError(error.code, error.message, { retryable: error.retryable, type: error.type, status: error.status,
            requestId: error.requestId, resourceId: connection?.connectionId ?? error.resourceId });
        }
        throw new OneSayError("client_network_unavailable", "RTC connection could not be established.", {
          retryable: true, type: "sdk.rtc_connect", resourceId: connection?.connectionId,
        });
      } finally {
        if (material) material.access_token = "";
        if (!accepted) scope.cancel();
        scope.dispose();
        if (!accepted) {
          // Observe cleanup without delaying a cancelled call indefinitely. The
          // server binding remains queryable/revocable using error.resourceId.
          if (disposeNative) void disposeNative().catch(() => {});
          else if (native) void native.disconnect().finally(() => encryption?.dispose()).catch(() => {});
          else encryption?.dispose();
        }
      }
    },
    prepare(settings) {
      // LiveKit's own two stages, the token and then Room.connect, so that a caller can decide what belongs before the join (an Agent on
      // the admitted microphone publication, for example). It is connect() itself, held once admitted: the same options, checks,
      // preparation waits, join and cleanup.
      return new Promise<RTCPreparedConnection>((resolve, reject) => {
        let admitted = false;
        const connect = client.connect as (options: RTCConnectOptions, ...internal: unknown[]) => Promise<RTCSession>;
        const joining = connect(settings, PREPARE_HOLD, (value: AdmittedConnection) => new Promise<void>((join, drop) => {
          admitted = true;
          let state: "held" | "joining" | "discarded" = "held";
          const discarded = () => invalid("The prepared RTC connection was discarded.", value.connection.connectionId);
          resolve(Object.freeze({
            connection: value.connection,
            microphonePublicationId: value.microphonePublicationId,
            grants: value.grants,
            join() {
              if (state === "discarded") return Promise.reject(discarded());
              if (state === "held") { state = "joining"; join(); }
              return joining;
            },
            discard() {
              if (state !== "held") return;
              state = "discarded";
              drop(discarded());
            },
          }));
        }));
        // Before the admission answers, a failure is prepare()'s; after it, it is join()'s (and observed here when nobody joins).
        joining.catch(error => { if (!admitted) reject(error); });
      });
    },
  };
  return Object.freeze(client);
}
