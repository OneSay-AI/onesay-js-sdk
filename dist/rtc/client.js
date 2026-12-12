import { createBrowserAuth } from "../auth/token-provider.js";
import { resolveContractProtocolDeclaration } from "../control/contract-protocol.js";
import { resolveSdkRegion } from "../control/region.js";
import { buildBrowserControlRequest, resolveSdkEnvironment } from "../control/request-plan.js";
import { executeControlRequest } from "../control/client.js";
import { isPlainObject, parseStrictWireJSON } from "../control/strict-json.js";
import { OneSayError } from "../errors/onesay-error.js";
import { validRealtimeTimestamp } from "../realtime/timestamp.js";
import { SDK_ENVIRONMENTS } from "../generated/sdk-contract.js";
import { invalid, requireID, mutationKey, operation } from "./operation.js";
import { createAudioSession, projectPublication } from "./publication.js";
import { parseRTCJSON, RTC_CONNECTION_LIMITS } from "../generated/rtc-connections.js";
import { createAudioSubscriptions } from "./subscription.js";
// Namespace import: selected-mode helpers are optional.
import * as nativeRoom from "./native-room.js";
import { createMediaKeyController } from "./media-keys.js";
import { createAgents } from "./agents.js";
import { createConnectionQuality } from "./quality.js";
import { createSessionStateObserver } from "./state-observer.js";
import { createRoomPresence } from "./presence.js";
import { joinTokenGrants } from "./join-grant-view.js";
import { createPeerObserver } from "./peers.js";
import { createStockSessionData } from "./stock-data-session.js";
import { createStockDataTracks } from "./stock-data-track.js";
const COVERED_PUB_ID = /^pub_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\s\S])/;
const COVERED_BIND_HANDLE = /^[a-f0-9]{64}(?![\s\S])/;
const MEDIA_KEY_CONN_ID = /^conn_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\s\S])/;
const MEDIA_KEY_IDENTITY = /^[a-f0-9]{32}(?![\s\S])/;
const MEDIA_KEY_ROOT_VERSION = /^[a-z0-9][a-z0-9._-]{0,63}(?![\s\S])/;
const MEDIA_KEY_BASE64 = /^[A-Za-z0-9+/]{43}=(?![\s\S])/;
const MEDIA_KEY_MAX_WIRE_TOKENS = 3072;
function validMediaKeyGenerationWire(value) {
    if (!isPlainObject(value))
        return false;
    const keys = Reflect.ownKeys(value);
    if (keys.length !== 3 || !Object.hasOwn(value, "key_generation") || !Object.hasOwn(value, "key_index") || !Object.hasOwn(value, "key")) {
        return false;
    }
    return typeof value.key_generation === "number" && Number.isSafeInteger(value.key_generation) && value.key_generation >= 0 &&
        typeof value.key_index === "number" && Number.isSafeInteger(value.key_index) && value.key_index >= 0 && value.key_index <= 15 &&
        typeof value.key === "string" && MEDIA_KEY_BASE64.test(value.key);
}
function validMediaKeyEpochWire(value) {
    if (!isPlainObject(value))
        return false;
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
function validMediaKeyParticipantWire(value, isReceiver, generationMode) {
    if (!isPlainObject(value))
        return false;
    const allowed = isReceiver
        ? new Set(["publication_id", "publisher_identity", "current_key", "keys"])
        : new Set(["publisher_identity", "current_key", "keys"]);
    if (Reflect.ownKeys(value).some(k => typeof k !== "string" || !allowed.has(k)))
        return false;
    if (typeof value.publisher_identity !== "string" || !MEDIA_KEY_IDENTITY.test(value.publisher_identity))
        return false;
    if (isReceiver && Object.hasOwn(value, "publication_id")) {
        if (typeof value.publication_id !== "string" || !COVERED_PUB_ID.test(value.publication_id))
            return false;
    }
    if (generationMode) {
        if (!Object.hasOwn(value, "current_key") || !validMediaKeyGenerationWire(value.current_key))
            return false;
        if (Object.hasOwn(value, "keys")) {
            if (!Array.isArray(value.keys) || value.keys.length < 1 || value.keys.length > 2 || !value.keys.every(validMediaKeyEpochWire))
                return false;
        }
        return true;
    }
    if (isReceiver && !Object.hasOwn(value, "publication_id"))
        return false;
    if (!Array.isArray(value.keys) || value.keys.length < 1 || value.keys.length > 2 || !value.keys.every(validMediaKeyEpochWire))
        return false;
    return true;
}
function decodeMediaKeysResponse(wire) {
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
    }
    else if (!generationMode) {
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
    return { data: data };
}
function decodeConnectionAdmission(wire, allowMicrophonePublication, onMicrophonePublication) {
    if (!allowMicrophonePublication) {
        const response = parseRTCJSON("RTCConnectionAdmissionResponse", wire);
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
        return parseRTCJSON("RTCConnectionAdmissionResponse", wire);
    }
    const micPub = rawData.microphone_publication;
    if (!isPlainObject(micPub))
        throw invalid("RTC microphone publication admission is invalid.");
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
    if (bindingType !== "rtc.publication.v1" ||
        typeof bindHandle !== "string" || !COVERED_BIND_HANDLE.test(bindHandle) ||
        typeof bindingExpiresAt !== "string" || bindingExpiresAt.length < 20 || bindingExpiresAt.length > 35 ||
        !validRealtimeTimestamp(bindingExpiresAt)) {
        throw invalid("RTC microphone publication binding material is invalid.");
    }
    // Clear short-lived binding material immediately; never retain or expose it on the session.
    binding.bind_handle = "";
    const { microphone_publication: _omitted, ...strippedData } = rawData;
    const response = parseRTCJSON("RTCConnectionAdmissionResponse", JSON.stringify({ data: strippedData }));
    onMicrophonePublication?.(Object.freeze({ publicationId: pubId, bindingExpiresAt }));
    return response;
}
function project(resource) {
    return Object.freeze({ connectionId: resource.connection_id, roomId: resource.room_id, participantId: resource.participant_id,
        appSessionId: resource.app_session_id, generation: resource.connection_generation, state: resource.state,
        expiresAt: resource.expires_at, revokedAt: resource.revoked_at });
}
const CONNECTION_MISMATCH = "sdk.rtc_connection_mismatch";
const mismatch = (message, connectionId) => new OneSayError("message_invalid", message, { retryable: false, type: CONNECTION_MISMATCH, resourceId: connectionId });
const PREPARE_HOLD = Symbol("onesay.rtc.prepare");
/** Internal composition entry: package consumers use OneSayClient.rtc. */
export function createRTCClient(options) {
    // An absent environment is Production; one the SDK does not know is refused, as before.
    if (!options || (options.environment !== undefined && (typeof options.environment !== "string" ||
        !Object.hasOwn(SDK_ENVIRONMENTS, options.environment))))
        throw invalid("Unknown OneSay environment. For environment \"custom\", call setCustomEndpoints first.");
    const validatedAuth = createBrowserAuth(options);
    const declaredProtocol = resolveContractProtocolDeclaration(options);
    const auth = { tokenProvider: validatedAuth.tokenProvider };
    const environment = resolveSdkEnvironment(options.environment), region = options.region, fetch = options.fetch;
    if (region !== undefined) {
        try {
            resolveSdkRegion(environment, region);
        }
        catch (error) {
            throw invalid(error instanceof OneSayError ? error.message : "Unknown OneSay region for the selected environment.");
        }
    }
    const request = async (input, scope, responseType = "RTCConnectionResponse", admissionOptions) => {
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
                if (status === 202 && !accepted)
                    throw invalid("RTC response is not a valid OneSay connection envelope.");
                try {
                    if (accepted)
                        return parseRTCJSON("RTCRoomPreparationAcceptedResponse", wire);
                    if (responseType === "RTCConnectionAdmissionResponse") {
                        return decodeConnectionAdmission(wire, Boolean(admissionOptions?.allowMicrophonePublication), admissionOptions?.onMicrophonePublication);
                    }
                    if (responseType === "RTCMediaKeysResponse") {
                        return decodeMediaKeysResponse(wire);
                    }
                    return parseRTCJSON(responseType, wire);
                }
                catch {
                    throw invalid("RTC response is not a valid OneSay connection envelope.");
                }
            },
        }));
        if (!response || typeof response !== "object" || !Object.hasOwn(response, "data"))
            throw invalid("RTC response has no connection envelope.");
        return response;
    };
    const resourceOperation = async (connectionId, settings, revoke) => {
        requireID("conn", connectionId);
        const scope = operation(settings);
        try {
            const response = await request({ operationId: revoke ? "revokeRTCConnection" : "getRTCConnection",
                path: { connection_id: connectionId }, ...(revoke ? { body: {}, idempotencyKey: mutationKey(settings.idempotencyKey, settings.delegationId), ...(settings.delegationId === undefined ? {} : { delegationId: settings.delegationId }) } : {}) }, scope);
            if (response.data.connection_id !== connectionId)
                throw mismatch("RTC response targets another connection.", connectionId);
            return project(response.data);
        }
        catch (error) {
            if (error instanceof OneSayError)
                throw new OneSayError(error.code, error.message, { retryable: error.retryable,
                    type: error.type, status: error.status, requestId: error.requestId, resourceId: connectionId });
            throw new OneSayError("client_network_unavailable", "RTC control request failed.", { retryable: true, resourceId: connectionId });
        }
        finally {
            scope.dispose();
        }
    };
    const client = {
        agents: createAgents((input, scope) => request(input, scope, "AgentExecutionResponse")),
        async endPublication(roomId, publicationId, settings = {}) {
            requireID("room", roomId);
            requireID("pub", publicationId);
            const scope = operation(settings);
            try {
                const response = await request({ operationId: "endRTCPublication", path: { room_id: roomId, publication_id: publicationId },
                    body: {}, idempotencyKey: mutationKey(settings.idempotencyKey, settings.delegationId), ...(settings.delegationId === undefined ? {} : { delegationId: settings.delegationId }) }, scope, "RTCPublicationResponse");
                if (response.data.room_id !== roomId || response.data.publication_id !== publicationId || response.data.desired_state !== "ended")
                    throw invalid("RTC end response targets another publication.", publicationId);
                return projectPublication(response.data);
            }
            catch (error) {
                if (error instanceof OneSayError)
                    throw new OneSayError(error.code, error.message, { retryable: error.retryable,
                        type: error.type, status: error.status, requestId: error.requestId, resourceId: publicationId });
                throw new OneSayError("client_network_unavailable", "RTC publication end request failed.", { retryable: true, resourceId: publicationId });
            }
            finally {
                scope.dispose();
            }
        },
        get: (id, settings = {}) => resourceOperation(id, settings, false),
        revoke: (id, settings = {}) => resourceOperation(id, settings, true),
        async connect(settings, ...internal) {
            // prepare() only (PREPARE_HOLD is module-private): the hold that keeps the admitted connection before the join.
            const hold = internal[0] === PREPARE_HOLD && typeof internal[1] === "function" ? internal[1] : undefined;
            // Plain JavaScript callers do not get TypeScript excess-property checks.
            // Never silently ignore an encryption/native/retired option and join without it.
            const fields = new Set(["roomId", "appSessionId", "microphoneSourceId", "signal", "timeoutMs", "idempotencyKey", "delegationId", "mediaEncryption"]);
            if (!settings || typeof settings !== "object" || Array.isArray(settings) ||
                ![Object.prototype, null].includes(Object.getPrototypeOf(settings)) ||
                Reflect.ownKeys(settings).some(key => typeof key !== "string" || !fields.has(key))) {
                throw invalid("RTC connection options contain unsupported fields. Native and key-provider options are not supported.");
            }
            if (settings.mediaEncryption !== undefined && settings.mediaEncryption !== "e2ee")
                throw invalid("RTC media encryption must be e2ee when selected.");
            const encrypted = settings.mediaEncryption === "e2ee";
            requireID("room", settings?.roomId);
            requireID("appsess", settings?.appSessionId);
            let microphoneSourceId;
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
            let native;
            let connection;
            let material;
            let disposeNative;
            let encryption;
            let accepted = false;
            try {
                // Warm the upstream runtime import beside admission (the Room still waits for it).
                if (!scope.signal.aborted)
                    nativeRoom.preloadRTCRuntime();
                // Selected mode fails before admission when this runtime cannot encrypt.
                if (encrypted)
                    encryption = await scope.race(nativeRoom.prepareNativeMediaKeys(scope.signal));
                // While the Room's native runtime is not ready the server
                // accepts the request (202) and that key keeps replaying the accepted
                // result. Wait the advertised interval, then ask again with a derived
                // key. A delegated request needs its own Consent per key, so it is
                // returned to the caller instead.
                let response;
                let coveredMicrophone = null;
                const readCoveredMicrophone = () => coveredMicrophone;
                // A delegated Device create omits microphone_source_id on the wire (Control matches the Source named in the
                // owner's Delegation and Consent) and returns microphone_publication under default contract protocol 5 (or any declared protocol >= 2).
                const allowDeviceCoveredMicrophone = delegationId !== undefined && (declaredProtocol === null || declaredProtocol.protocol >= 2);
                const admissionOptions = {
                    allowMicrophonePublication: microphoneSourceId !== undefined || allowDeviceCoveredMicrophone,
                    onMicrophonePublication: (info) => { coveredMicrophone = info; },
                };
                for (let attempt = 0;; attempt++) {
                    coveredMicrophone = null;
                    const attemptKey = attempt === 0 ? key : `${key}:ready-${attempt}`;
                    response = await request({ operationId: "createRTCConnection", idempotencyKey: attemptKey, ...(delegationId === undefined ? {} : { delegationId }),
                        body: { room_id: roomId, app_session_id: appSessionId, ...(encrypted ? { media_encryption: "e2ee" } : {}), ...(microphoneSourceId === undefined ? {} : { microphone_source_id: microphoneSourceId }) } }, scope, "RTCConnectionAdmissionResponse", admissionOptions);
                    if (!("state" in response.data) || response.data.state !== "preparing")
                        break;
                    if (response.data.room_id !== roomId)
                        throw invalid("RTC preparation targets another Room.");
                    if (delegationId !== undefined || attempt >= 20 || `${key}:ready-${attempt + 1}`.length > 255) {
                        throw new OneSayError("resource_state_invalid", "The RTC Room is still being prepared; retry with a new idempotency key.", { retryable: true, type: "sdk.rtc_connect" });
                    }
                    const delay = response.data.retry_after_ms;
                    await scope.race(new Promise(resolve => setTimeout(resolve, delay)));
                }
                if (!("connection_material" in response.data))
                    throw invalid("RTC admission has no connection material.");
                const data = response.data;
                connection = project(data);
                material = data.connection_material;
                if (connection.roomId !== roomId || connection.appSessionId !== appSessionId ||
                    !["prepared", "active"].includes(connection.state) || connection.revokedAt !== null)
                    throw invalid("RTC admission does not match the requested active scope.", connection.connectionId);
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
                let url;
                try {
                    url = new URL(material.server_url);
                }
                catch {
                    throw invalid("RTC connection endpoint is invalid.", connection.connectionId);
                }
                if (url.username || url.password || url.search || url.hash || !url.hostname ||
                    !(url.protocol === "wss:" || (url.protocol === "ws:" && url.hostname === "127.0.0.1" && url.port)))
                    throw invalid("RTC connection endpoint is invalid.", connection.connectionId);
                // The token's grants as the session's capabilities report them, read once here so prepare() can show them before the join.
                const tokenGrants = joinTokenGrants(material.access_token);
                // prepare(): the admitted connection waits here, before LiveKit's join, until prepare()'s caller joins or discards it. The OneSay
                // deadline pauses meanwhile, as in a native phase; only cancellation (the caller's signal) ends the wait early.
                if (hold) {
                    await scope.native(hold(Object.freeze({ connection, microphonePublicationId, grants: tokenGrants })));
                    scope.check();
                }
                const loading = nativeRoom.createRTCRuntime(encryption?.options).then(room => {
                    if (scope.signal.aborted) {
                        void room.disconnect().catch(() => { });
                        scope.check();
                    }
                    return room;
                });
                native = await scope.race(loading);
                const room = native;
                let state = "connected";
                const snapshot = connection;
                let disconnecting;
                let detach = () => { }, detachMediaKeys = () => { }, disposeAudio = () => { }, disposeStockData = () => { }, disposeData = () => { }, disposePresence = () => { }, disposePeers = () => { };
                const closed = () => state === "closed";
                const quality = createConnectionQuality(room, () => state);
                const stateObserver = createSessionStateObserver(() => state);
                let keys;
                const disconnect = () => {
                    state = "closed";
                    detachMediaKeys();
                    keys?.dispose();
                    quality.dispose();
                    disposePeers();
                    disposePresence();
                    disposeStockData();
                    disposeData();
                    disposeAudio();
                    detach();
                    disconnecting ??= room.disconnect().finally(() => encryption?.dispose()).catch(() => { throw new OneSayError("client_network_unavailable", "RTC local cleanup failed.", { retryable: true, type: "sdk.rtc_cleanup", resourceId: snapshot.connectionId }); });
                    stateObserver.close();
                    return disconnecting;
                };
                disposeNative = disconnect;
                const reconnecting = () => { if (!closed()) {
                    state = "reconnecting";
                    quality.changed();
                    stateObserver.changed();
                } };
                const reconnected = () => { if (!closed()) {
                    state = "connected";
                    quality.changed();
                    stateObserver.changed();
                    keys?.onReconnected();
                } };
                const disconnected = () => { void disconnect().catch(() => { }); };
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
                                return (await request({ operationId: "getRTCMediaKeys", path: { connection_id: snapshot.connectionId } }, keyScope, "RTCMediaKeysResponse")).data;
                            }
                            finally {
                                keyScope.dispose();
                            }
                        },
                    });
                    const detachNotice = room.onMediaKeyRotationNotice?.(payload => keys?.onRotationNotice(payload)) ?? (() => { });
                    const detachEncError = room.onEncryptionError?.(identity => keys?.onEncryptionError(identity)) ?? (() => { });
                    const detachTrackSub = room.onTrackSubscribed?.(identity => keys?.onTrackSubscribed(identity)) ?? (() => { });
                    detachMediaKeys = () => { detachNotice(); detachEncError(); detachTrackSub(); };
                }
                const mediaKeyController = keys;
                const checkJoin = () => {
                    scope.check();
                    if (closed()) {
                        throw invalid("RTC admission disconnected during connection.", snapshot.connectionId);
                    }
                };
                if (mediaKeyController)
                    await scope.race(mediaKeyController.refresh());
                checkJoin();
                // The native connect keeps livekit-client's own timeouts and retry; the OneSay deadline pauses.
                await scope.native(room.connect(url.toString(), material.access_token));
                checkJoin();
                if (mediaKeyController) {
                    await scope.native(room.enableMediaEncryption());
                    checkJoin();
                }
                // Native SDK memory necessarily observes the token. No SDK store, public
                // session property, error cause or logger receives connection material.
                material.access_token = "";
                material = undefined;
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
                let closing;
                const publicationSlots = new Set();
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
                const audioAPI = Object.freeze({
                    publishLocalMicrophone: audio.api.publishLocalMicrophone,
                    get playbackEnabled() { return subscriptions.api.playbackEnabled; },
                    get agentStates() { return subscriptions.api.agentStates; },
                    onAgentStatesChanged: subscriptions.api.onAgentStatesChanged,
                    setPeerSubscribed: subscriptions.api.setPeerSubscribed,
                    setTrackSubscriptionPermissions: subscriptions.api.setTrackSubscriptionPermissions,
                    enablePlayback: subscriptions.api.enablePlayback,
                });
                const session = Object.freeze({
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
                    close(_settings = {}) {
                        if (closing)
                            return closing;
                        // Hanging up is LiveKit's own disconnect (livekit-client Room.disconnect), with no server authorization, as in LiveKit's own
                        // clients. The server learns of it from LiveKit's participant_left webhook, which settles usage and presence; it ends the
                        // connection when the participant has not reconnected within LiveKit's client reconnect window. No revoke and no
                        // confirmation request is made here; revoke() stays a separate operation.
                        closing = (async () => { await disconnect(); return snapshot; })();
                        void closing.catch(() => { closing = undefined; });
                        return closing;
                    },
                });
                accepted = true;
                return session;
            }
            catch (error) {
                if (error instanceof OneSayError) {
                    // Drop third-party causes: they may contain URLs, credentials or native objects.
                    throw new OneSayError(error.code, error.message, { retryable: error.retryable, type: error.type, status: error.status,
                        requestId: error.requestId, resourceId: connection?.connectionId ?? error.resourceId });
                }
                throw new OneSayError("client_network_unavailable", "RTC connection could not be established.", {
                    retryable: true, type: "sdk.rtc_connect", resourceId: connection?.connectionId,
                });
            }
            finally {
                if (material)
                    material.access_token = "";
                if (!accepted)
                    scope.cancel();
                scope.dispose();
                if (!accepted) {
                    // Observe cleanup without delaying a cancelled call indefinitely. The
                    // server binding remains queryable/revocable using error.resourceId.
                    if (disposeNative)
                        void disposeNative().catch(() => { });
                    else if (native)
                        void native.disconnect().finally(() => encryption?.dispose()).catch(() => { });
                    else
                        encryption?.dispose();
                }
            }
        },
        prepare(settings) {
            // LiveKit's own two stages, the token and then Room.connect, so that a caller can decide what belongs before the join (an Agent on
            // the admitted microphone publication, for example). It is connect() itself, held once admitted: the same options, checks,
            // preparation waits, join and cleanup.
            return new Promise((resolve, reject) => {
                let admitted = false;
                const connect = client.connect;
                const joining = connect(settings, PREPARE_HOLD, (value) => new Promise((join, drop) => {
                    admitted = true;
                    let state = "held";
                    const discarded = () => invalid("The prepared RTC connection was discarded.", value.connection.connectionId);
                    resolve(Object.freeze({
                        connection: value.connection,
                        microphonePublicationId: value.microphonePublicationId,
                        grants: value.grants,
                        join() {
                            if (state === "discarded")
                                return Promise.reject(discarded());
                            if (state === "held") {
                                state = "joining";
                                join();
                            }
                            return joining;
                        },
                        discard() {
                            if (state !== "held")
                                return;
                            state = "discarded";
                            drop(discarded());
                        },
                    }));
                }));
                // Before the admission answers, a failure is prepare()'s; after it, it is join()'s (and observed here when nobody joins).
                joining.catch(error => { if (!admitted)
                    reject(error); });
            });
        },
    };
    return Object.freeze(client);
}
