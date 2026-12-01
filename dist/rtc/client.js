import { createBrowserAuth } from "../auth/token-provider.js";
import { resolveContractProtocolDeclaration } from "../control/contract-protocol.js";
import { buildBrowserControlRequest } from "../control/request-plan.js";
import { executeControlRequest } from "../control/client.js";
import { isPlainObject, parseStrictWireJSON } from "../control/strict-json.js";
import { OneSayError } from "../errors/onesay-error.js";
import { validRealtimeTimestamp } from "../realtime/timestamp.js";
import { SDK_ENVIRONMENTS } from "../generated/sdk-contract.js";
import { invalid, requireID, mutationKey, operation } from "./operation.js";
import { createAudioSession, projectPublication } from "./publication.js";
import { parseRTCJSON, RTC_CONNECTION_LIMITS } from "../generated/rtc-connections.js";
import { copySubscriptionIntent, createAudioSubscriptions } from "./subscription.js";
// Namespace import: selected-mode helpers are optional.
import * as nativeRoom from "./native-room.js";
import { createMediaKeySchedule } from "./media-keys.js";
import { createAgents } from "./agents.js";
import { createPackets } from "./packets.js";
import { createSessionPackets } from "./packet-session.js";
import { createDataTracks } from "./data-track.js";
import { createConnectionQuality } from "./quality.js";
import { createSessionStateObserver } from "./state-observer.js";
import { createRoomPresence } from "./presence.js";
import { joinTokenGrants } from "./join-grant-view.js";
import { createPeerObserver } from "./peers.js";
import { createStockSessionData } from "./stock-data-session.js";
import { createStockDataTracks } from "./stock-data-track.js";
const COVERED_PUB_ID = /^pub_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\s\S])/;
const COVERED_BIND_HANDLE = /^[a-f0-9]{64}(?![\s\S])/;
function decodeConnectionAdmission(wire, allowMicrophonePublication, onMicrophonePublication) {
    if (!allowMicrophonePublication) {
        return parseRTCJSON("RTCConnectionAdmissionResponse", wire);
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
/** The canonical answers to a connection read that mean the connection or its authority is gone. */
const TERMINAL_READ_CODES = new Set(["resource_not_found", "room_closed", "resource_owner_mismatch",
    "project_environment_mismatch", "principal_suspended", "device_revoked", "app_session_revoked", "app_session_closed"]);
/** A connection read whose resource is not this connection: its own type, the only sdk.* error that ends the session. */
const CONNECTION_MISMATCH = "sdk.rtc_connection_mismatch";
const mismatch = (message, connectionId) => new OneSayError("message_invalid", message, { retryable: false, type: CONNECTION_MISMATCH, resourceId: connectionId });
/**
 * A connection read that ends the session, an allow-list: a resource that is not this connection, or a canonical answer whose code says
 * the connection or its authority is gone. Never the network, a cancellation, a body that is not a canonical answer (a gateway page), a
 * 5xx, 408 or 429, any 401 (the caller's own credential), a caller's argument error, or a time-derived answer (grant_missing,
 * app_session_expired): the LiveKit session does not depend on them, and a revoked call still ends through LiveKit.
 */
function terminalRead(error) {
    if (!(error instanceof OneSayError))
        return false;
    if (error.code === "message_invalid" && error.type === CONNECTION_MISMATCH)
        return true;
    if (error.type.startsWith("sdk."))
        return false;
    const status = error.status;
    if (status === undefined || status >= 500 || status === 408 || status === 429)
        return false;
    return TERMINAL_READ_CODES.has(error.code);
}
function sameConnection(expected, actual) {
    for (const field of ["connectionId", "roomId", "participantId", "appSessionId", "generation"]) {
        if (expected[field] !== actual[field])
            throw mismatch("RTC response does not match the existing connection.", expected.connectionId);
    }
}
/** Internal composition entry: package consumers use OneSayClient.rtc. */
export function createRTCClient(options) {
    if (!options || !Object.hasOwn(SDK_ENVIRONMENTS, options.environment))
        throw invalid("Unknown OneSay environment. For environment \"custom\", call setCustomEndpoints first.");
    const validatedAuth = createBrowserAuth(options);
    const declaredProtocol = resolveContractProtocolDeclaration(options);
    const auth = { tokenProvider: validatedAuth.tokenProvider };
    const environment = options.environment, fetch = options.fetch;
    const request = async (input, scope, responseType = "RTCConnectionResponse", admissionOptions) => {
        scope.check();
        const plan = await scope.race(buildBrowserControlRequest({
            ...input,
            environment,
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
                    if (responseType === "RTCConnectionAdmissionResponse" && admissionOptions?.allowMicrophonePublication) {
                        return decodeConnectionAdmission(wire, true, admissionOptions.onMicrophonePublication);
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
        packets: createPackets((input, scope) => request(input, scope, "RTCPacketPolicyResponse")),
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
        async connect(settings) {
            // Plain JavaScript callers do not get TypeScript excess-property checks.
            // Never silently ignore an encryption/native option and join without it.
            const fields = new Set(["roomId", "appSessionId", "microphoneSourceId", "signal", "timeoutMs", "idempotencyKey", "delegationId", "initialSubscriptions", "mediaEncryption"]);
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
                if (declaredProtocol === null || declaredProtocol.protocol < 2) {
                    throw invalid("RTC microphoneSourceId requires declaring contractProtocol 2 or later.");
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
            const copied = settings.initialSubscriptions === undefined ? undefined : copySubscriptionIntent(settings.initialSubscriptions);
            const initial = copied === undefined ? undefined : { publicationIds: copied.publicationIds,
                expectedPolicyVersion: copied.expectedPolicyVersion, idempotencyKey: mutationKey(copied.idempotencyKey, copied.delegationId), delegationId: copied.delegationId };
            if (initial?.idempotencyKey === key)
                throw invalid("Initial RTC subscriptions require a distinct idempotency key.");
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
                // owner's Delegation and Consent) and returns microphone_publication when contractProtocol >= 2 is declared.
                const allowDeviceCoveredMicrophone = delegationId !== undefined && declaredProtocol !== null && declaredProtocol.protocol >= 2;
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
                const expires = Date.parse(material.expires_at), resourceExpiry = Date.parse(connection.expiresAt);
                const remaining = expires - Date.now();
                if (!Number.isFinite(expires) || !Number.isFinite(resourceExpiry) || remaining <= 0 || expires > resourceExpiry ||
                    remaining > RTC_CONNECTION_LIMITS.max_material_ttl_seconds * 1000 + 5000)
                    throw invalid("RTC connection material has an invalid lifetime.", connection.connectionId);
                const coveredInfo = readCoveredMicrophone();
                if (coveredInfo !== null) {
                    const micExpires = Date.parse(coveredInfo.bindingExpiresAt);
                    if (!Number.isFinite(micExpires) || micExpires > resourceExpiry) {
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
                const loading = nativeRoom.createRTCRuntime(encryption?.options).then(room => {
                    if (scope.signal.aborted) {
                        void room.disconnect().catch(() => { });
                        scope.check();
                    }
                    return room;
                });
                native = await scope.race(loading);
                const room = native;
                let state = "connected", snapshot = connection;
                let disconnecting;
                let detach = () => { }, disposeAudio = () => { }, disposePackets = () => { }, disposeStockData = () => { }, disposeData = () => { }, disposePresence = () => { }, disposePeers = () => { };
                const closed = () => state === "closed";
                const quality = createConnectionQuality(room, () => state);
                const stateObserver = createSessionStateObserver(() => state);
                let keys;
                const disconnect = () => {
                    state = "closed";
                    keys?.dispose();
                    quality.dispose();
                    disposePeers();
                    disposePresence();
                    disposeStockData();
                    disposePackets();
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
                } };
                const disconnected = () => { void disconnect().catch(() => { }); };
                room.on("Reconnecting", reconnecting);
                room.on("SignalReconnecting", reconnecting);
                room.on("Reconnected", reconnected);
                room.on("Disconnected", disconnected);
                detach = () => { room.off("Reconnecting", reconnecting); room.off("SignalReconnecting", reconnecting); room.off("Reconnected", reconnected); room.off("Disconnected", disconnected); };
                if (encryption) {
                    // Every read re-runs current server authority. A failed read, a denial or a lapse in issued
                    // coverage keeps the keys already installed and never closes the session, as LiveKit keeps its key ring: frames under a key
                    // this client lacks surface as LiveKit's EncryptionError, the Room stays connected and the next good read recovers. The
                    // server ends access by removing the participant (RoomService RemoveParticipant), not through this read; a request limit
                    // used up (429 rate_limited) therefore never ends a call.
                    keys = createMediaKeySchedule({ connectionId: connection.connectionId, generation: connection.generation, installer: encryption,
                        read: async () => {
                            const keyScope = operation({ timeoutMs: 10000 });
                            try {
                                return (await request({ operationId: "getRTCMediaKeys", path: { connection_id: snapshot.connectionId } }, keyScope, "RTCMediaKeysResponse")).data;
                            }
                            finally {
                                keyScope.dispose();
                            }
                        },
                        failed: () => { } });
                }
                const schedule = keys;
                const refreshKeys = schedule === undefined ? undefined : (keyScope) => keyScope.race(schedule.refresh());
                const tokenGrants = joinTokenGrants(material.access_token);
                const subscriptionContext = { room, connection: () => snapshot, closed, accepted: refreshKeys, grant: tokenGrants.autoSubscribe,
                    update: (input, updateScope) => request(input, updateScope, "RTCSubscriptionAdmissionResponse") };
                let initialController;
                if (initial) {
                    const controller = createAudioSubscriptions(subscriptionContext);
                    initialController = controller;
                    disposeAudio = () => controller.dispose();
                    await scope.race(controller.api.setSubscriptions({ ...initial, signal: scope.signal, timeoutMs }));
                }
                const checkJoin = () => {
                    scope.check();
                    initialController?.checkInitialUse();
                    if (closed() || expires <= Date.now()) {
                        throw invalid("RTC admission or initial subscription expired or disconnected during connection.", snapshot.connectionId);
                    }
                };
                if (schedule)
                    await scope.race(schedule.refresh());
                checkJoin();
                // The native connect keeps livekit-client's own timeouts and retry; the OneSay deadline pauses.
                await scope.native(room.connect(url.toString(), material.access_token));
                checkJoin();
                if (schedule) {
                    await scope.native(room.enableMediaEncryption());
                    schedule.start();
                    checkJoin();
                }
                initialController?.reconcile();
                checkJoin();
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
                    dataTracks: data.capabilities.data_tracks, e2ee: schedule !== undefined,
                    autoSubscribe: tokenGrants.autoSubscribe,
                    canPublishMicrophone: tokenGrants.canPublishMicrophone,
                    canPublishData: tokenGrants.canPublishData,
                });
                let closing;
                const publicationSlots = new Set();
                const publicationContext = { room, connection: () => snapshot, closed, publicationSlots, beforePublish: refreshKeys,
                    prepare: (input, scope) => request(input, scope, "RTCPublicationAdmissionResponse"),
                    end: (id, options) => client.endPublication(snapshot.roomId, id, options) };
                const audio = createAudioSession(publicationContext);
                const dataTracks = createDataTracks(publicationContext);
                const stockDataTracks = createStockDataTracks({ room, closed, publicationSlots });
                disposeData = () => { stockDataTracks.dispose(); dataTracks.dispose(); };
                const subscriptions = initialController ?? createAudioSubscriptions(subscriptionContext);
                const packets = createSessionPackets({ room, connection: () => snapshot, closed,
                    update: (input, scope) => request(input, scope, "RTCPacketPolicyResponse") });
                disposePackets = packets.dispose;
                const stockData = createStockSessionData({ room, closed });
                disposeStockData = stockData.dispose;
                disposeAudio = () => { subscriptions.dispose(); audio.dispose(); };
                const presence = createRoomPresence({ runtime: room, closed });
                disposePresence = presence.dispose;
                const peers = createPeerObserver({ runtime: room, closed });
                disposePeers = peers.dispose;
                const audioAPI = Object.freeze({
                    publishLocalMicrophone: audio.api.publishLocalMicrophone,
                    publishMicrophone: audio.api.publishMicrophone,
                    get subscriptionPolicy() { return subscriptions.api.subscriptionPolicy; },
                    get playbackEnabled() { return subscriptions.api.playbackEnabled; },
                    get agentStates() { return subscriptions.api.agentStates; },
                    onAgentStatesChanged: subscriptions.api.onAgentStatesChanged,
                    setPeerSubscribed: subscriptions.api.setPeerSubscribed,
                    setTrackSubscriptionPermissions: subscriptions.api.setTrackSubscriptionPermissions,
                    setSubscriptions: subscriptions.api.setSubscriptions,
                    enablePlayback: subscriptions.api.enablePlayback,
                });
                const session = Object.freeze({
                    get state() { return state; }, onStateChanged: stateObserver.subscribe, get connection() { return snapshot; }, microphonePublicationId, capabilities, audio: audioAPI, data: stockData.api, packets: packets.api,
                    get peers() { return peers.current; }, onPeersChanged: peers.subscribe,
                    get connectionQuality() { return quality.current; }, onConnectionQualityChanged: quality.subscribe,
                    get presence() { return presence.current; }, onPresenceChanged: presence.onPresenceChanged, onParticipantLeft: presence.onParticipantLeft,
                    dataTracks: Object.freeze({
                        publishTrack: stockDataTracks.publishTrack,
                        listRemoteTracks: stockDataTracks.listRemoteTracks,
                        onRemoteTracksChanged: stockDataTracks.onRemoteTracksChanged,
                        subscribeTrack: stockDataTracks.subscribeTrack,
                        publish: dataTracks.publish, get subscriptionPolicy() { return subscriptions.api.subscriptionPolicy; },
                        setSubscriptions: subscriptions.api.setSubscriptions, frames: subscriptions.frames,
                    }),
                    async refresh(settings = {}) {
                        try {
                            const next = await client.get(snapshot.connectionId, settings);
                            sameConnection(snapshot, next);
                            snapshot = next;
                            if (["revoking", "revoked", "closed"].includes(next.state))
                                await disconnect();
                            return snapshot;
                        }
                        catch (error) {
                            // A transient read failure (network, cancellation, a retryable answer) leaves the call as it is; only a terminal read ends it.
                            if (terminalRead(error))
                                void disconnect().catch(() => { });
                            throw error;
                        }
                    },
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
    };
    return Object.freeze(client);
}
