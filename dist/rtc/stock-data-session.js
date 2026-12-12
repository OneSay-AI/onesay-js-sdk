import { OneSayError } from "../errors/onesay-error.js";
import { invalid, operation } from "./operation.js";
const MAX_RELIABLE_PACKET_BYTES = 15_360;
const MAX_LOSSY_PACKET_BYTES = 1_024;
const MAX_STREAM_BYTES = 64 * 1024;
const MAX_STREAM_DURATION_MS = 60_000;
const MAX_CONCURRENT_STREAMS = 16;
const MAX_STREAM_FRAMES = 1_024;
const MAX_RPC_PAYLOAD_BYTES = 65_536;
const MAX_CONCURRENT_RPCS = 16;
const MIN_RPC_TIMEOUT_MS = 8_000;
const MAX_RPC_TIMEOUT_MS = 60_000;
const DEFAULT_RPC_TIMEOUT_MS = 15_000;
const RESERVED_MEDIA_KEY_ROTATION_TOPIC = "onesay.e2ee.rotate";
const encoder = new TextEncoder();
const textBytes = (value) => encoder.encode(value).byteLength;
const printableText = (value, max) => typeof value === "string" && value.length > 0 && value.length <= max && textBytes(value) <= max && !/[\u0000-\u001f\u007f]/.test(value);
const metadataText = (value, max) => typeof value === "string" && value.length <= max && textBytes(value) <= max && !/[\u0000-\u001f\u007f]/.test(value);
const sendKeys = new Set(["topic", "payload", "reliable", "peers", "signal", "timeoutMs"]);
const rpcCallKeys = new Set(["method", "peer", "payload", "timeoutMs", "signal"]);
const packetError = (error) => error instanceof OneSayError
    ? error
    : new OneSayError("client_network_unavailable", "RTC data packet handoff failed.", { retryable: false, type: "sdk.rtc_packets" });
const streamError = (error) => error instanceof OneSayError
    ? new OneSayError(error.code, error.message, { retryable: error.retryable, type: error.type })
    : new OneSayError("client_network_unavailable", "RTC stream operation failed.", { retryable: false, type: "sdk.rtc_stream" });
const rpcFailed = () => new OneSayError("client_network_unavailable", "RTC RPC operation failed.", { retryable: false, type: "sdk.rtc_rpc" });
function resolveTargetIdentities(room, peers) {
    if (peers === undefined)
        return undefined;
    if (!Array.isArray(peers) || peers.length < 1 || peers.length > 64) {
        throw invalid("Invalid target peer selection.");
    }
    const copied = [...peers];
    if (copied.some(peer => !printableText(peer, 64)) || new Set(copied).size !== copied.length) {
        throw invalid("Target peers must be unique valid peer handles.");
    }
    const resolver = room.resolvePeerIdentity;
    if (typeof resolver !== "function")
        throw invalid("Target peer resolution is unavailable.");
    const identities = [];
    for (const peer of copied) {
        const identity = resolver(peer);
        if (!identity)
            throw invalid("Target peer is not connected to this Room.");
        identities.push(identity);
    }
    return identities;
}
/** Token-authorized direct Room data packets, streams and RPC (zero post-join Control requests). */
export function createStockSessionData(context) {
    const { room } = context;
    let disposed = false;
    let inFlightPackets = 0;
    const packetListeners = new Set();
    const packetOps = new Set();
    let detachPackets;
    const streamLeases = new Set();
    const streamHandlers = new Map();
    function openStreamLease(options) {
        if (disposed || context.closed())
            throw invalid("RTC connection is closed.");
        if (streamLeases.size >= MAX_CONCURRENT_STREAMS)
            throw invalid("RTC stream concurrency is exhausted.");
        if (options.timeoutMs !== undefined && (!Number.isSafeInteger(options.timeoutMs) || options.timeoutMs < 1 || options.timeoutMs > MAX_STREAM_DURATION_MS)) {
            throw invalid("Invalid RTC stream timeout.");
        }
        const scope = operation({ signal: options.signal, timeoutMs: options.timeoutMs ?? MAX_STREAM_DURATION_MS });
        let ended = false, pending = 0, textWriterHeld = false, cleanup;
        const release = () => { if (ended && pending === 0 && !textWriterHeld)
            streamLeases.delete(value); };
        const finish = () => {
            if (ended)
                return;
            ended = true;
            scope.signal.removeEventListener("abort", stop);
            cleanup?.();
            cleanup = undefined;
            scope.dispose();
            release();
        };
        const stop = () => { finish(); scope.cancel(); };
        const value = {
            signal: scope.signal, stop, finish,
            holdTextWriter() { textWriterHeld = true; },
            releaseTextWriter() { textWriterHeld = false; release(); },
            onStop(cb) { cleanup = cb; if (ended) {
                cleanup();
                cleanup = undefined;
            } },
            check() { scope.check(); if (ended || disposed || context.closed())
                throw invalid("RTC stream is no longer usable."); },
            async run(start) {
                value.check();
                pending++;
                let native;
                try {
                    native = Promise.resolve(start());
                }
                catch (error) {
                    pending--;
                    release();
                    throw error;
                }
                const observed = native.finally(() => { pending--; release(); });
                try {
                    const result = await scope.race(observed);
                    value.check();
                    return result;
                }
                catch (error) {
                    scope.check();
                    throw error;
                }
            },
        };
        streamLeases.add(value);
        scope.signal.addEventListener("abort", stop, { once: true });
        if (scope.signal.aborted)
            stop();
        return value;
    }
    const streamPayload = (content, text, max) => {
        if (text ? typeof content !== "string" : !(content instanceof Uint8Array))
            throw invalid("Invalid RTC stream content.");
        if ((typeof content === "string" ? content.length : content.byteLength) > max)
            throw invalid("RTC stream byte limit exceeded.");
        const bytes = typeof content === "string" ? textBytes(content) : content.byteLength;
        if (bytes > max)
            throw invalid("RTC stream byte limit exceeded.");
        return { copy: (typeof content === "string" ? content : new Uint8Array(content)), bytes };
    };
    const buildStreamNative = (options, allowedKeys, bytes) => {
        if (!options || typeof options !== "object" || Array.isArray(options) ||
            Object.keys(options).some(key => !allowedKeys.includes(key))) {
            throw invalid("Invalid RTC stream options.");
        }
        const input = options;
        if (!printableText(input.topic, 64) || input.topic === RESERVED_MEDIA_KEY_ROTATION_TOPIC)
            throw invalid("Invalid RTC stream topic.");
        const identities = resolveTargetIdentities(room, input.peers);
        if (input.totalBytes !== undefined && (!Number.isSafeInteger(input.totalBytes) || input.totalBytes < 0 || input.totalBytes > MAX_STREAM_BYTES)) {
            throw invalid("Invalid RTC stream total size.");
        }
        if (bytes && (input.name !== undefined && !metadataText(input.name, 256) || input.mimeType !== undefined &&
            (!metadataText(input.mimeType, 128) || !/^[A-Za-z0-9!#$&^_.+-]+\/[A-Za-z0-9!#$&^_.+-]+$/.test(input.mimeType)))) {
            throw invalid("Invalid byte stream metadata.");
        }
        return {
            topic: input.topic,
            ...(identities === undefined ? {} : { identities }),
            ...(input.totalBytes === undefined ? {} : { totalBytes: input.totalBytes }),
            ...(bytes && input.name !== undefined ? { name: input.name } : {}),
            ...(bytes && input.mimeType !== undefined ? { mimeType: input.mimeType } : {}),
        };
    };
    const sendStreamOnce = async (options, text) => {
        let owned;
        try {
            if (disposed || context.closed())
                throw invalid("RTC connection is closed.");
            const native = buildStreamNative(options, text ? ["topic", "peers", "signal", "timeoutMs", "text"] : ["topic", "peers", "signal", "timeoutMs", "bytes", "mimeType", "name"], !text);
            const body = streamPayload(text ? options.text : options.bytes, text, MAX_STREAM_BYTES);
            owned = openStreamLease(options);
            const active = owned;
            await active.run(() => {
                if (!text)
                    return room.sendBytes(body.copy, native);
                active.holdTextWriter();
                return Promise.resolve(room.sendText(body.copy, native)).then(() => { active.releaseTextWriter(); });
            });
            owned.finish();
        }
        catch (error) {
            owned?.stop();
            throw streamError(error);
        }
    };
    const openStreamWriter = async (options, text) => {
        let owned;
        try {
            if (disposed || context.closed())
                throw invalid("RTC connection is closed.");
            const native = buildStreamNative(options, text ? ["topic", "peers", "signal", "timeoutMs", "totalBytes"] : ["topic", "peers", "signal", "timeoutMs", "totalBytes", "mimeType", "name"], !text);
            owned = openStreamLease(options);
            const active = owned;
            let writer = await active.run(() => {
                if (!text)
                    return room.streamBytes(native);
                active.holdTextWriter();
                try {
                    return Promise.resolve(room.streamText(native)).catch(error => { active.releaseTextWriter(); throw error; });
                }
                catch (error) {
                    active.releaseTextWriter();
                    throw error;
                }
            });
            let busy = false, written = 0;
            active.onStop(() => { writer = undefined; });
            return Object.freeze({
                async write(content) {
                    try {
                        active.check();
                        if (busy || !writer)
                            throw invalid("RTC stream already has an outstanding write or close.");
                        const body = streamPayload(content, text, MAX_STREAM_BYTES - written);
                        if (native.totalBytes !== undefined && written + body.bytes > native.totalBytes)
                            throw invalid("RTC stream declared size exceeded.");
                        busy = true;
                        await active.run(() => writer.write(body.copy));
                        written += body.bytes;
                    }
                    catch (error) {
                        active.stop();
                        throw streamError(error);
                    }
                    finally {
                        busy = false;
                    }
                },
                async close() {
                    try {
                        active.check();
                        if (busy || !writer || native.totalBytes !== undefined && written !== native.totalBytes) {
                            throw invalid("RTC stream cannot close before all declared bytes are written.");
                        }
                        busy = true;
                        await active.run(() => Promise.resolve(writer.close()).then(() => { active.releaseTextWriter(); }));
                        active.finish();
                    }
                    catch (error) {
                        active.stop();
                        throw streamError(error);
                    }
                    finally {
                        busy = false;
                    }
                },
                abort() { active.stop(); },
            });
        }
        catch (error) {
            owned?.stop();
            throw streamError(error);
        }
    };
    const registerStream = (topic, listener, text) => {
        if (disposed || context.closed())
            throw invalid("RTC connection is closed.");
        const key = `${text ? "text" : "bytes"}:${topic}`;
        if (!printableText(topic, 64) || topic === RESERVED_MEDIA_KEY_ROTATION_TOPIC || typeof listener !== "function" || streamHandlers.has(key) || streamHandlers.size >= 64) {
            throw invalid("RTC stream handler requires a unique valid topic.");
        }
        const readers = new Set();
        const receive = (reader) => {
            let owned;
            try {
                if (disposed || context.closed() || !streamHandlers.has(key))
                    return;
                const peer = reader.peerId, info = reader.info;
                if (!peer || info.topic !== topic ||
                    typeof info.id !== "string" || !/^[A-Za-z0-9_-]{1,128}$/.test(info.id) ||
                    !metadataText(info.mimeType, 128) || (text && info.mimeType !== "text/plain") ||
                    (info.name !== undefined && !metadataText(info.name, 256)) ||
                    (info.totalBytes !== undefined && (!Number.isSafeInteger(info.totalBytes) || info.totalBytes < 0 || info.totalBytes > MAX_STREAM_BYTES))) {
                    return;
                }
                owned = openStreamLease({});
                owned.check();
                const active = owned;
                readers.add(active);
                let iterator, started = false, busy = false, complete = false, bytes = 0, frames = 0;
                active.onStop(() => {
                    readers.delete(active);
                    const current = iterator;
                    iterator = undefined;
                    if (current?.return) {
                        try {
                            void Promise.resolve(current.return()).catch(() => { });
                        }
                        catch { /* best-effort cleanup */ }
                    }
                });
                const value = Object.freeze({
                    peer, topic, mimeType: info.mimeType,
                    ...(info.totalBytes === undefined ? {} : { totalBytes: info.totalBytes }),
                    ...(info.name === undefined ? {} : { name: info.name }),
                    cancel: active.stop,
                    [Symbol.asyncIterator]() {
                        active.check();
                        if (started)
                            throw invalid("An RTC stream has only one consumer.");
                        started = true;
                        iterator = reader.iterate(active.signal);
                        return {
                            async next() {
                                if (complete)
                                    return { done: true, value: undefined };
                                try {
                                    active.check();
                                    if (busy || !iterator)
                                        throw invalid("RTC stream reader is unavailable or already reading.");
                                    busy = true;
                                    const result = await active.run(() => iterator.next());
                                    if (result.done) {
                                        if (info.totalBytes !== undefined && bytes !== info.totalBytes)
                                            throw invalid("RTC stream ended before its declared size.");
                                        complete = true;
                                        active.finish();
                                        return { done: true, value: undefined };
                                    }
                                    const body = streamPayload(result.value, text, MAX_STREAM_BYTES - bytes);
                                    if (++frames > MAX_STREAM_FRAMES || (info.totalBytes !== undefined && bytes + body.bytes > info.totalBytes)) {
                                        throw invalid("RTC stream receive limit exceeded.");
                                    }
                                    bytes += body.bytes;
                                    return { done: false, value: body.copy };
                                }
                                catch (error) {
                                    active.stop();
                                    throw streamError(error);
                                }
                                finally {
                                    busy = false;
                                }
                            },
                            async return() { active.stop(); return { done: true, value: undefined }; },
                        };
                    },
                });
                void Promise.resolve(listener(value)).catch(() => active.stop());
            }
            catch {
                owned?.stop();
            }
        };
        try {
            const detach = text
                ? room.onTextStream(topic, receive)
                : room.onByteStream(topic, receive);
            let removed = false;
            const stop = () => {
                if (removed)
                    return;
                removed = true;
                streamHandlers.delete(key);
                for (const reader of readers)
                    reader.stop();
                try {
                    detach();
                }
                catch { /* best-effort cleanup */ }
            };
            streamHandlers.set(key, stop);
            return stop;
        }
        catch (error) {
            throw streamError(error);
        }
    };
    const streamsAPI = Object.freeze({
        sendText: options => sendStreamOnce(options, true),
        sendBytes: options => sendStreamOnce(options, false),
        streamText: options => openStreamWriter(options, true),
        streamBytes: options => openStreamWriter(options, false),
        onTextStream: (topic, listener) => registerStream(topic, listener, true),
        onByteStream: (topic, listener) => registerStream(topic, listener, false),
    });
    const rpcRegistrations = new Map();
    const rpcScopes = new Set();
    let pendingRPCs = 0;
    const validRPCPayload = (value) => typeof value === "string" && value.length <= MAX_RPC_PAYLOAD_BYTES && textBytes(value) <= MAX_RPC_PAYLOAD_BYTES;
    async function runRPC(timeoutMs, signal, start, registration) {
        if (disposed || context.closed())
            throw invalid("RTC connection is closed.");
        if (pendingRPCs >= MAX_CONCURRENT_RPCS)
            throw invalid("RTC RPC resources are exhausted.");
        const scope = operation({ signal, timeoutMs });
        try {
            scope.check();
        }
        catch (error) {
            scope.dispose();
            throw error;
        }
        rpcScopes.add(scope);
        registration?.scopes.add(scope);
        pendingRPCs++;
        const work = Promise.resolve().then(() => { scope.check(); return start(); });
        const observed = work.finally(() => { pendingRPCs--; rpcScopes.delete(scope); registration?.scopes.delete(scope); });
        try {
            const result = await scope.race(observed);
            scope.check();
            if (disposed || context.closed() || !validRPCPayload(result))
                throw rpcFailed();
            return result;
        }
        catch {
            scope.check();
            throw rpcFailed();
        }
        finally {
            scope.dispose();
        }
    }
    const rpcAPI = Object.freeze({
        async call(options) {
            if (disposed || context.closed())
                throw invalid("RTC connection is closed.");
            if (!options || typeof options !== "object" || Array.isArray(options) ||
                Object.keys(options).some(key => !rpcCallKeys.has(key)) ||
                !printableText(options.method, 64) || !printableText(options.peer, 64) || !validRPCPayload(options.payload)) {
                throw invalid("Invalid RTC RPC call options.");
            }
            if (options.timeoutMs !== undefined && (!Number.isSafeInteger(options.timeoutMs) || options.timeoutMs < MIN_RPC_TIMEOUT_MS || options.timeoutMs > MAX_RPC_TIMEOUT_MS)) {
                throw invalid("The RTC RPC timeout must be between 8000 and 60000 ms.");
            }
            const identity = room.resolvePeerIdentity?.(options.peer);
            if (!identity)
                throw invalid("Target peer is not connected to this Room.");
            const timeout = options.timeoutMs ?? DEFAULT_RPC_TIMEOUT_MS;
            return runRPC(timeout, options.signal, () => room.callRPC(options.method, identity, options.payload, timeout));
        },
        register(method, handler) {
            if (disposed || context.closed())
                throw invalid("RTC connection is closed.");
            if (!printableText(method, 64) || typeof handler !== "function" || rpcRegistrations.has(method) || rpcRegistrations.size >= 32) {
                throw invalid("RTC RPC handler is unavailable or exceeds the session limit.");
            }
            const registration = { detach: () => { }, scopes: new Set() };
            try {
                registration.detach = room.registerRPC(method, async (request) => {
                    const peer = request.peerId;
                    if (disposed || context.closed() || rpcRegistrations.get(method) !== registration || !peer ||
                        !validRPCPayload(request.payload) || !Number.isSafeInteger(request.timeoutMs) ||
                        request.timeoutMs < 1 || request.timeoutMs > MAX_RPC_TIMEOUT_MS) {
                        throw rpcFailed();
                    }
                    return runRPC(request.timeoutMs, undefined, () => handler(Object.freeze({ peer, payload: request.payload })), registration);
                });
            }
            catch {
                throw rpcFailed();
            }
            rpcRegistrations.set(method, registration);
            return () => {
                if (rpcRegistrations.get(method) !== registration)
                    return;
                rpcRegistrations.delete(method);
                for (const scope of registration.scopes)
                    scope.cancel();
                try {
                    registration.detach();
                }
                catch { /* best-effort cleanup */ }
            };
        },
    });
    // --- Packets ---
    const onRuntimePacket = (packet) => {
        if (disposed || context.closed() || !packet.peerId || !(packet.payload instanceof Uint8Array))
            return;
        const topic = typeof packet.topic === "string" ? packet.topic : "";
        if (topic.length > 64 || topic === RESERVED_MEDIA_KEY_ROTATION_TOPIC)
            return;
        const limit = packet.reliable ? MAX_RELIABLE_PACKET_BYTES : MAX_LOSSY_PACKET_BYTES;
        if (packet.payload.byteLength > limit)
            return;
        const peer = packet.peerId;
        for (const listener of [...packetListeners]) {
            if (disposed || context.closed())
                break;
            if (!packetListeners.has(listener))
                continue;
            try {
                listener(Object.freeze({ peer, topic, reliable: packet.reliable, payload: new Uint8Array(packet.payload) }));
            }
            catch { /* Application callbacks are isolated from the transport. */ }
        }
    };
    const api = Object.freeze({
        streams: streamsAPI,
        rpc: rpcAPI,
        async send(options) {
            let scope;
            try {
                if (disposed || context.closed())
                    throw invalid("RTC connection is closed.");
                if (!options || typeof options !== "object" || Array.isArray(options) ||
                    Object.keys(options).some(key => !sendKeys.has(key)) ||
                    !(options.payload instanceof Uint8Array) || !printableText(options.topic, 64) ||
                    options.topic === RESERVED_MEDIA_KEY_ROTATION_TOPIC ||
                    (options.reliable !== undefined && typeof options.reliable !== "boolean")) {
                    throw invalid("Invalid packet send options.");
                }
                const reliable = options.reliable ?? false;
                const limit = reliable ? MAX_RELIABLE_PACKET_BYTES : MAX_LOSSY_PACKET_BYTES;
                if (options.payload.byteLength > limit)
                    throw invalid("Packet payload exceeds the selected transport limit.");
                if (inFlightPackets >= 8)
                    throw invalid("RTC packet concurrency is exhausted.");
                const identities = resolveTargetIdentities(room, options.peers);
                const payload = new Uint8Array(options.payload);
                scope = operation(options);
                packetOps.add(scope);
                scope.check();
                inFlightPackets++;
                let sending;
                try {
                    sending = Promise.resolve(typeof room.sendRoomPacket === "function"
                        ? room.sendRoomPacket(payload, options.topic, reliable, identities)
                        : room.sendPacket(payload, options.topic, identities ?? [], reliable));
                }
                catch (error) {
                    inFlightPackets--;
                    throw error;
                }
                const settled = sending.finally(() => { inFlightPackets--; });
                await scope.race(settled);
                scope.check();
            }
            catch (error) {
                throw packetError(error);
            }
            finally {
                if (scope) {
                    packetOps.delete(scope);
                    scope.dispose();
                }
            }
        },
        onMessage(listener) {
            if (disposed || context.closed() || typeof listener !== "function" || packetListeners.has(listener) || packetListeners.size >= 32) {
                throw invalid("Data message listener is unavailable or exceeds the session limit.");
            }
            if (!detachPackets)
                detachPackets = room.onPacket(onRuntimePacket);
            packetListeners.add(listener);
            return () => {
                packetListeners.delete(listener);
                if (packetListeners.size === 0) {
                    detachPackets?.();
                    detachPackets = undefined;
                }
            };
        },
    });
    return {
        api,
        dispose() {
            if (disposed)
                return;
            disposed = true;
            for (const scope of packetOps)
                scope.cancel();
            packetOps.clear();
            packetListeners.clear();
            detachPackets?.();
            detachPackets = undefined;
            for (const stop of [...streamHandlers.values()])
                stop();
            for (const active of [...streamLeases])
                active.stop();
            streamLeases.clear();
            for (const scope of rpcScopes)
                scope.cancel();
            for (const reg of rpcRegistrations.values()) {
                try {
                    reg.detach();
                }
                catch { /* cleanup */ }
            }
            rpcRegistrations.clear();
        },
    };
}
