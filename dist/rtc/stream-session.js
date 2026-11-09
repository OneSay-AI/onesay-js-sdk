import { OneSayError } from "../errors/onesay-error.js";
import { invalid, operation, requireID } from "./operation.js";
const topicPattern = /^app\.[A-Za-z0-9][A-Za-z0-9_-]*(?:\.[A-Za-z0-9][A-Za-z0-9_-]*)*(?![\s\S])/;
const commonKeys = ["topic", "participantIds", "signal", "timeoutMs"];
const encoder = new TextEncoder();
const streamError = (error) => error instanceof OneSayError
    ? new OneSayError(error.code, error.message, { retryable: error.retryable, type: error.type })
    : new OneSayError("client_network_unavailable", "RTC stream operation failed.", { retryable: false, type: "sdk.rtc_stream" });
const textBytes = (text) => encoder.encode(text).byteLength;
const metadataText = (value, max) => typeof value === "string" && value.length <= max &&
    textBytes(value) <= max && !/[\u0000-\u001f\u007f]/.test(value);
/** This component owns only bounded local UX and cancellation. The existing
 * packet owner supplies the original policy/material mapping and invalidation.
 * LiveKit owns all stream framing, ordering, buffering and retransmission. */
export function createSessionStreams(context) {
    const leases = new Set();
    const handlers = new Map();
    const receivedIDs = new Set();
    let issuedIDs = 0, disposed = false;
    const profile = () => {
        const value = context.policy()?.streams;
        if (disposed || !value)
            throw invalid("Streams require an explicit current session policy.");
        return value;
    };
    function lease(options, expected) {
        if (leases.size >= expected.maxConcurrentStreams || profile() !== expected)
            throw invalid("RTC stream concurrency is exhausted.");
        if (options.timeoutMs !== undefined && (!Number.isSafeInteger(options.timeoutMs) || options.timeoutMs < 1 || options.timeoutMs > 60000)) {
            throw invalid("Invalid RTC stream timeout.");
        }
        const remaining = Math.min(expected.maxDurationMs, context.expires() - Date.now(), options.timeoutMs ?? expected.maxDurationMs);
        if (remaining < 1)
            throw invalid("RTC stream policy expired.");
        const scope = operation({ signal: options.signal, timeoutMs: Math.floor(remaining) });
        let ended = false, pending = 0, textWriterHeld = false, cleanup;
        const release = () => {
            if (ended && pending === 0 && !textWriterHeld)
                leases.delete(value);
        };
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
            // Pinned LiveKit text writers retain an Engine.Closing listener until a
            // real close succeeds. Cancellation cannot dispose it without sending a
            // normal trailer, so keep its existing concurrency slot for this Room.
            holdTextWriter() { textWriterHeld = true; },
            releaseTextWriter() { textWriterHeld = false; release(); },
            onStop(callback) { cleanup = callback; if (ended) {
                cleanup();
                cleanup = undefined;
            } },
            check() {
                scope.check();
                if (ended || profile() !== expected)
                    throw invalid("RTC stream is no longer usable.");
            },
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
        leases.add(value);
        scope.signal.addEventListener("abort", stop, { once: true });
        if (scope.signal.aborted)
            stop();
        return value;
    }
    const request = (options, extras, bytes) => {
        if (!options || typeof options !== "object" || Array.isArray(options) ||
            Object.keys(options).some(key => ![...commonKeys, ...extras].includes(key)))
            throw invalid("Invalid RTC stream options.");
        const input = options;
        const p = profile();
        if (typeof input.topic !== "string" || input.topic.length > 64 || !topicPattern.test(input.topic) || !p.sendTopics.includes(input.topic) ||
            !Array.isArray(input.participantIds) || input.participantIds.length < 1 || input.participantIds.length > 32)
            throw invalid("Invalid RTC stream destination or topic.");
        const ids = [...input.participantIds];
        ids.forEach(id => requireID("part", id));
        if (new Set(ids).size !== ids.length || ids.some(id => !p.sendToParticipantIds.includes(id)))
            throw invalid("Stream recipients are not selected by this policy.");
        const identities = ids.map(id => context.sendIdentity(id));
        if (identities.some(id => id === undefined))
            throw invalid("RTC stream peer mapping is unavailable.");
        if (input.totalBytes !== undefined && (!Number.isSafeInteger(input.totalBytes) || input.totalBytes < 0 || input.totalBytes > p.maxStreamBytes))
            throw invalid("Invalid RTC stream total size.");
        if (bytes && (input.name !== undefined && !metadataText(input.name, 256) || input.mimeType !== undefined &&
            (!metadataText(input.mimeType, 128) || !/^[A-Za-z0-9!#$&^_.+-]+\/[A-Za-z0-9!#$&^_.+-]+$/.test(input.mimeType))))
            throw invalid("Invalid byte stream metadata.");
        return { p, native: { topic: input.topic, identities: identities,
                ...(input.totalBytes === undefined ? {} : { totalBytes: input.totalBytes }),
                ...(bytes && input.name !== undefined ? { name: input.name } : {}),
                ...(bytes && input.mimeType !== undefined ? { mimeType: input.mimeType } : {}) } };
    };
    const reserve = (options, p) => {
        if (issuedIDs + receivedIDs.size >= p.maxStreamIds)
            throw invalid("RTC stream ID allowance is exhausted.");
        const value = lease(options, p);
        value.check();
        issuedIDs++;
        return value;
    };
    const payload = (content, text, maximum) => {
        if (text ? typeof content !== "string" : !(content instanceof Uint8Array))
            throw invalid("Invalid RTC stream content.");
        if ((typeof content === "string" ? content.length : content.byteLength) > maximum)
            throw invalid("RTC stream byte limit exceeded.");
        const bytes = typeof content === "string" ? textBytes(content) : content.byteLength;
        if (bytes > maximum)
            throw invalid("RTC stream byte limit exceeded.");
        return { copy: (typeof content === "string" ? content : new Uint8Array(content)), bytes };
    };
    const once = async (options, text) => {
        let owned;
        try {
            const { p, native } = request(options, text ? ["text"] : ["bytes", "mimeType", "name"], !text);
            const body = payload(text ? options.text : options.bytes, text, p.maxStreamBytes);
            owned = reserve(options, p);
            const active = owned;
            await active.run(() => {
                if (!text)
                    return context.room.sendBytes(body.copy, native);
                // sendText's native multi-frame fallback also owns a text writer. Its
                // rejection does not reveal whether that writer was already created.
                active.holdTextWriter();
                return Promise.resolve(context.room.sendText(body.copy, native)).then(() => { active.releaseTextWriter(); });
            });
            owned.finish();
        }
        catch (error) {
            owned?.stop();
            throw streamError(error);
        }
    };
    const open = async (options, text) => {
        let owned;
        try {
            const { p, native } = request(options, text ? ["totalBytes"] : ["totalBytes", "mimeType", "name"], !text);
            owned = reserve(options, p);
            const active = owned;
            let writer = await active.run(() => {
                if (!text)
                    return context.room.streamBytes(native);
                active.holdTextWriter();
                try {
                    return Promise.resolve(context.room.streamText(native)).catch(error => {
                        active.releaseTextWriter();
                        throw error;
                    });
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
                        const body = payload(content, text, p.maxStreamBytes - written);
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
                        if (busy || !writer || native.totalBytes !== undefined && written !== native.totalBytes)
                            throw invalid("RTC stream cannot close before all declared bytes are written.");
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
    const register = (topic, listener, text) => {
        const p = profile(), key = `${text ? "text" : "bytes"}:${topic}`;
        if (typeof topic !== "string" || topic.length > 64 || !topicPattern.test(topic) || !p.receiveTopics.includes(topic) ||
            typeof listener !== "function" || handlers.has(key) || handlers.size >= 64)
            throw invalid("RTC stream handler requires a unique authorized topic.");
        const readers = new Set();
        const receive = (reader) => {
            let owned;
            try {
                if (profile() !== p || !handlers.has(key))
                    return;
                const participantId = context.sourceParticipant(reader.sender), info = reader.info;
                if (!participantId || !p.receiveFromParticipantIds.includes(participantId) || info.topic !== topic ||
                    typeof info.id !== "string" || !/^[A-Za-z0-9_-]{1,128}$/.test(info.id) ||
                    !metadataText(info.mimeType, 128) || text && info.mimeType !== "text/plain" ||
                    info.name !== undefined && !metadataText(info.name, 256) || info.totalBytes !== undefined &&
                    (!Number.isSafeInteger(info.totalBytes) || info.totalBytes < 0 || info.totalBytes > p.maxStreamBytes))
                    return;
                const id = `${participantId}:${info.id}`;
                if (receivedIDs.has(id) || issuedIDs + receivedIDs.size >= p.maxStreamIds)
                    return;
                owned = lease({}, p);
                owned.check();
                receivedIDs.add(id);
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
                        catch { /* Native cancellation is best effort. */ }
                    }
                });
                const value = Object.freeze({ participantId, topic, mimeType: info.mimeType,
                    ...(info.totalBytes === undefined ? {} : { totalBytes: info.totalBytes }), ...(info.name === undefined ? {} : { name: info.name }),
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
                                    if (busy || !iterator || context.sourceParticipant(reader.sender) !== participantId)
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
                                    const body = payload(result.value, text, p.maxStreamBytes - bytes);
                                    if (++frames > p.maxFramesPerStream || info.totalBytes !== undefined && bytes + body.bytes > info.totalBytes)
                                        throw invalid("RTC stream receive limit exceeded.");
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
                owned?.stop(); /* Application handlers and rejected native metadata cannot escape the native event callback. */
            }
        };
        try {
            const detach = text ? context.room.onTextStream(topic, receive)
                : context.room.onByteStream(topic, receive);
            let removed = false;
            const stop = () => {
                if (removed)
                    return;
                removed = true;
                handlers.delete(key);
                for (const reader of readers)
                    reader.stop();
                try {
                    detach();
                }
                catch { /* Local ownership is still released if native removal fails. */ }
            };
            handlers.set(key, stop);
            return stop;
        }
        catch (error) {
            throw streamError(error);
        }
    };
    const clear = () => {
        for (const stop of [...handlers.values()])
            stop();
        for (const active of [...leases])
            active.stop();
        receivedIDs.clear();
        issuedIDs = 0;
    };
    const api = Object.freeze({ sendText: options => once(options, true), sendBytes: options => once(options, false),
        streamText: options => open(options, true), streamBytes: options => open(options, false),
        onTextStream: (topic, listener) => register(topic, listener, true), onByteStream: (topic, listener) => register(topic, listener, false) });
    return { api, clear, dispose() { disposed = true; clear(); leases.clear(); } };
}
