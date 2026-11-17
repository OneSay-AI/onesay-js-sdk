import { OneSayError } from "../errors/onesay-error.js";
import { createPackets } from "./packets.js";
import { invalid, operation, requireID } from "./operation.js";
import { createSessionStreams } from "./stream-session.js";
import { createSessionRPC } from "./rpc-session.js";
const topicPattern = /^app\.[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)*(?![\s\S])/;
const identityPattern = /^[a-f0-9]{32}(?![\s\S])/;
const sendKeys = new Set(["payload", "topic", "participantIds", "reliable", "signal", "timeoutMs"]);
const scopeKeys = ["roomId", "appSessionId", "connectionId", "connectionGeneration"];
/** Product packet composition. Local checks and signed mapping aid UX only;
 * actual original-instance authority, rate accounting and replay stay server-side. */
export function createSessionPackets(context) {
    const { room } = context;
    const original = context.connection();
    let disposed = false, reconnecting = false, epoch = 0, updating = false, inFlight = 0;
    let policy = null, expires = 0, self = "";
    let selfHandle;
    let bindings = new Map();
    const listeners = new Set();
    const operations = new Set();
    let detachPackets;
    let streams;
    let rpc;
    const clear = () => {
        epoch++;
        policy = null;
        expires = 0;
        self = "";
        selfHandle = undefined;
        bindings.clear();
        for (const scope of operations)
            scope.cancel();
        streams?.clear();
        rpc?.clear();
    };
    // A reconnect interrupts what is in flight (packet operations, stream and RPC state) but keeps the accepted policy and its
    // bindings, as LiveKit's client keeps the session; the session is not usable until Reconnected.
    const interrupt = () => {
        epoch++;
        for (const scope of operations)
            scope.cancel();
        streams?.clear();
        rpc?.clear();
    };
    const usable = () => {
        if (!policy || reconnecting)
            return false;
        const connection = context.connection();
        // Neither the policy's hard end nor the connection's expires_at ends an installed mapping; the
        // connection's state, revocation and the session's close do.
        if (disposed || context.closed() || expires <= Date.now() || !["prepared", "active"].includes(connection.state) ||
            connection.participantId !== original.participantId || connection.appSessionId !== original.appSessionId ||
            connection.revokedAt !== null || connection.roomId !== policy.roomId || connection.connectionId !== policy.connectionId ||
            connection.generation !== policy.connectionGeneration || room.packetIdentity() !== self ||
            !selfHandle || room.packetParticipant(self) !== selfHandle) {
            clear();
            return false;
        }
        for (const binding of bindings.values()) {
            if (binding.handle && room.packetParticipant(binding.identity) !== binding.handle) {
                clear();
                return false;
            }
        }
        return true;
    };
    // Each resume or full reconnect counts once; a departure decided after one began belongs to it (LiveKit's client unwinds every
    // remote participant just before RoomEvent.Reconnecting).
    let reconnects = 0;
    const reconnectingNow = () => { reconnecting = true; reconnects++; interrupt(); };
    const disconnected = () => { reconnecting = false; clear(); };
    const reconnected = () => {
        if (!reconnecting)
            return;
        reconnecting = false;
        // A full reconnect gives the local participant a new SID and rebuilds the remote participant objects: re-resolve the same
        // server-issued identities.
        if (!policy)
            return;
        if (room.packetIdentity() !== self) {
            clear();
            return;
        }
        selfHandle = room.packetParticipant(self);
        for (const binding of bindings.values())
            binding.handle = room.packetParticipant(binding.identity);
    };
    const departed = () => {
        const seen = reconnects;
        queueMicrotask(() => { if (!reconnecting && reconnects === seen)
            clear(); });
    };
    const events = ["SignalReconnecting", "Reconnecting"];
    for (const event of events)
        room.on(event, reconnectingNow);
    room.on("Disconnected", disconnected);
    room.on("Reconnected", reconnected);
    room.on("ParticipantDisconnected", departed);
    const receive = (packet) => {
        if (!usable() || !policy || !(packet.payload instanceof Uint8Array) || !packet.topic ||
            packet.topic.length > 64 || !topicPattern.test(packet.topic) || !policy.receiveTopics.includes(packet.topic))
            return;
        const limit = packet.reliable ? policy.reliableMaxWireBytes : policy.lossyMaxWireBytes;
        if (limit === 0 || packet.payload.byteLength > Math.min(limit, packet.reliable ? 15360 : 1024))
            return;
        // Participant updates may arrive after the successful HTTP policy response.
        // Bind an unseen sender only from the actual upstream participant lookup,
        // never payload metadata. Once observed, object/SID replacement invalidates
        // the mapping. Server authority still checks the original connection pair.
        const matches = [...bindings].filter(([, binding]) => room.packetParticipant(binding.identity) === packet.sender);
        if (matches.length !== 1 || !policy.receiveFromParticipantIds.includes(matches[0][0]))
            return;
        matches[0][1].handle ??= packet.sender;
        const participantId = matches[0][0], receivedEpoch = epoch;
        // Isolate every listener from upstream and from other listeners. A throwing
        // application callback must not affect native event processing.
        for (const listener of [...listeners]) {
            if (epoch !== receivedEpoch || !usable())
                break;
            if (!listeners.has(listener))
                continue;
            try {
                listener(Object.freeze({ participantId, topic: packet.topic, reliable: packet.reliable, payload: new Uint8Array(packet.payload) }));
            }
            catch { /* Application callbacks have no authority or transport effects. */ }
        }
    };
    streams = createSessionStreams({ room, policy: () => usable() ? policy : null, expires: () => expires,
        sendIdentity: participantId => bindings.get(participantId)?.identity,
        sourceParticipant: sender => {
            if (!usable())
                return undefined;
            const matches = [...bindings].filter(([, binding]) => room.packetParticipant(binding.identity) === sender);
            if (matches.length !== 1)
                return undefined;
            matches[0][1].handle ??= sender;
            return matches[0][0];
        },
    });
    rpc = createSessionRPC({ room, policy: () => usable() ? policy : null, expires: () => expires,
        sendIdentity: participantId => bindings.get(participantId)?.identity,
        sourceParticipant: sender => {
            if (!usable())
                return undefined;
            const matches = [...bindings].filter(([, binding]) => room.packetParticipant(binding.identity) === sender);
            if (matches.length !== 1)
                return undefined;
            matches[0][1].handle ??= sender;
            return matches[0][0];
        },
    });
    const api = Object.freeze({
        get policy() { return usable() ? policy : null; },
        streams: streams.api,
        rpc: rpc.api,
        async updatePolicy(options) {
            if (!options || typeof options !== "object" || Array.isArray(options) || scopeKeys.some(key => Object.hasOwn(options, key)))
                throw invalid("Packet session scope cannot be overridden.");
            if (disposed || context.closed() || reconnecting || updating || context.connection().participantId !== original.participantId ||
                context.connection().appSessionId !== original.appSessionId || context.connection().connectionId !== original.connectionId ||
                context.connection().roomId !== original.roomId || context.connection().generation !== original.generation)
                throw invalid("Packet session is unavailable or already updating.");
            clear();
            updating = true;
            let scope;
            try {
                scope = operation(options);
                operations.add(scope);
                scope.check();
                const started = epoch, connection = context.connection();
                const control = createPackets(context.update, (response, accepted) => {
                    scope.check();
                    const current = context.connection(), material = response.data.packet_material;
                    const localHandle = room.packetParticipant(material.self_identity);
                    const until = Date.parse(material.expires_at), hard = Date.parse(accepted.authorityExpiresAt), now = Date.now();
                    if (disposed || context.closed() || reconnecting || epoch !== started ||
                        current.roomId !== connection.roomId || current.appSessionId !== connection.appSessionId || current.participantId !== connection.participantId ||
                        current.connectionId !== connection.connectionId || current.generation !== connection.generation ||
                        !["prepared", "active"].includes(current.state) || current.revokedAt !== null ||
                        material.type !== "livekit.packet.v1" || material.participant_id !== connection.participantId ||
                        !identityPattern.test(material.self_identity) || material.self_identity !== room.packetIdentity() || !localHandle ||
                        !Number.isFinite(until) || !Number.isFinite(hard) || until <= now || until > now + 65000 || until > hard || hard > Date.parse(current.expiresAt)) {
                        throw invalid("Packet material does not match the original live session.");
                    }
                    const peers = [...new Set([...accepted.sendToParticipantIds, ...accepted.receiveFromParticipantIds,
                            ...(accepted.streams?.sendToParticipantIds ?? []), ...(accepted.streams?.receiveFromParticipantIds ?? []),
                            ...(accepted.rpc?.sendToParticipantIds ?? []), ...(accepted.rpc?.receiveFromParticipantIds ?? [])])].sort();
                    if (material.bindings.length !== peers.length || peers.length > 64)
                        throw invalid("Packet material has an incomplete peer set.");
                    const next = new Map(), identities = new Set(), handles = new Set();
                    material.bindings.forEach((binding, index) => {
                        const handle = room.packetParticipant(binding.peer_identity);
                        if (binding.participant_id !== peers[index] || !identityPattern.test(binding.peer_identity) ||
                            identities.has(binding.peer_identity) || (handle !== undefined && handles.has(handle)) ||
                            ((binding.participant_id === connection.participantId) !== (binding.peer_identity === material.self_identity)))
                            throw invalid("Packet material contains an unknown or ambiguous peer.");
                        identities.add(binding.peer_identity);
                        if (handle)
                            handles.add(handle);
                        next.set(binding.participant_id, { identity: binding.peer_identity, handle });
                    });
                    // First use consumes the original short-lived lookup material. Keep this same installed mapping and Stream/RPC state
                    // until LiveKit disconnects the call or the policy is replaced; the hard end above is checked for admission consistency only.
                    policy = accepted;
                    bindings = next;
                    expires = Number.POSITIVE_INFINITY;
                    self = material.self_identity;
                    selfHandle = localHandle;
                });
                return await control.updatePolicy({ ...options, roomId: connection.roomId, appSessionId: connection.appSessionId,
                    connectionId: connection.connectionId, connectionGeneration: connection.generation, signal: scope.signal });
            }
            finally {
                if (scope) {
                    operations.delete(scope);
                    scope.dispose();
                }
                updating = false;
            }
        },
        async send(options) {
            let scope;
            try {
                if (!options || typeof options !== "object" || Object.keys(options).some(key => !sendKeys.has(key)) ||
                    !(options.payload instanceof Uint8Array) || typeof options.topic !== "string" || options.topic.length > 64 || !topicPattern.test(options.topic) ||
                    (options.reliable !== undefined && typeof options.reliable !== "boolean") || !Array.isArray(options.participantIds) ||
                    options.participantIds.length < 1 || options.participantIds.length > 32)
                    throw invalid("Invalid packet send options.");
                const participantIds = [...options.participantIds], topic = options.topic, reliable = options.reliable ?? false;
                participantIds.forEach(id => requireID("part", id));
                if (new Set(participantIds).size !== participantIds.length)
                    throw invalid("Packet recipients must be unique.");
                if (!usable() || !policy || inFlight >= 8 || !policy.sendTopics.includes(topic) ||
                    participantIds.some(id => !policy.sendToParticipantIds.includes(id)))
                    throw invalid("Packet send requires a current matching session policy.");
                const limit = reliable ? policy.reliableMaxWireBytes : policy.lossyMaxWireBytes;
                if (limit === 0 || options.payload.byteLength > Math.min(limit, reliable ? 15360 : 1024))
                    throw invalid("Packet payload exceeds the selected wire ceiling.");
                const payload = new Uint8Array(options.payload), identities = participantIds.map(id => bindings.get(id).identity);
                scope = operation(options);
                operations.add(scope);
                scope.check();
                inFlight++;
                let sending;
                try {
                    sending = Promise.resolve(room.sendPacket(payload, topic, identities, reliable));
                }
                catch (error) {
                    inFlight--;
                    throw error;
                }
                // Cancellation does not free the outstanding-native-call bound early.
                const settled = sending.finally(() => { inFlight--; });
                await scope.race(settled);
                scope.check();
            }
            catch (error) {
                if (error instanceof OneSayError)
                    throw error;
                throw new OneSayError("client_network_unavailable", "RTC packet handoff failed.", { retryable: false, type: "sdk.rtc_packets" });
            }
            finally {
                if (scope) {
                    operations.delete(scope);
                    scope.dispose();
                }
            }
        },
        onPacket(listener) {
            if (disposed || context.closed() || typeof listener !== "function" || listeners.has(listener) || listeners.size >= 32)
                throw invalid("Packet listener is unavailable or exceeds the session limit.");
            if (!detachPackets)
                detachPackets = room.onPacket(receive);
            listeners.add(listener);
            return () => { listeners.delete(listener); if (listeners.size === 0) {
                detachPackets?.();
                detachPackets = undefined;
            } };
        },
    });
    return { api, dispose() {
            if (disposed)
                return;
            disposed = true;
            clear();
            streams?.dispose();
            rpc?.dispose();
            listeners.clear();
            detachPackets?.();
            detachPackets = undefined;
            for (const event of events)
                room.off(event, reconnectingNow);
            room.off("Disconnected", disconnected);
            room.off("Reconnected", reconnected);
            room.off("ParticipantDisconnected", departed);
        } };
}
