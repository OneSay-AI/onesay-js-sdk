import { OneSayError } from "../errors/onesay-error.js";
import { RTC_DATA_TRACK_LIMITS } from "../generated/rtc-connections.js";
import { copyDataFrame, dataTrackError } from "./data-track.js";
import { invalid, operation } from "./operation.js";
const encoder = new TextEncoder();
const validTrackName = (value) => typeof value === "string" && value.length > 0 && value.length <= 64 &&
    encoder.encode(value).byteLength <= 64 && !/[\u0000-\u001f\u007f]/.test(value);
const publishKeys = new Set(["name", "signal", "timeoutMs"]);
const subscribeKeys = new Set(["peer", "name", "signal", "bufferSize"]);
/** Token-authorized direct Room DataTracks (zero post-join Control requests). */
export function createStockDataTracks(context) {
    const { room } = context;
    let disposed = false;
    let nextSlot = 0;
    let pendingNotify = false;
    let lastTrackSignature = "";
    const localTracks = new Map();
    const remoteReaders = new Map();
    const trackListeners = new Map();
    const listRemoteTracks = () => {
        if (disposed || context.closed())
            return Object.freeze([]);
        const list = (room.remoteDataPublications?.() ?? [])
            .filter((item) => typeof item.peerId === "string" && item.peerId.length > 0)
            .map(item => Object.freeze({ peer: item.peerId, name: item.bindingName }))
            .sort((a, b) => (a.peer < b.peer ? -1 : a.peer > b.peer ? 1 : a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
        return Object.freeze(list);
    };
    const trackSignature = (tracks) => tracks.map(t => `${t.peer}:${t.name}`).join("|");
    const locateRemote = (peer, name) => {
        if (disposed || context.closed())
            return undefined;
        const matches = (room.remoteDataPublications?.() ?? []).filter(item => item.peerId === peer && item.bindingName === name);
        return matches.length === 1 ? matches[0] : undefined;
    };
    const notifyTrackListeners = () => {
        if (disposed || pendingNotify || trackListeners.size === 0)
            return;
        pendingNotify = true;
        queueMicrotask(() => {
            pendingNotify = false;
            if (disposed || context.closed())
                return;
            const snapshot = listRemoteTracks();
            const sig = trackSignature(snapshot);
            if (sig === lastTrackSignature)
                return;
            lastTrackSignature = sig;
            for (const [listener, entry] of [...trackListeners]) {
                if (disposed || context.closed())
                    break;
                if (trackListeners.get(listener) !== entry)
                    continue;
                try {
                    listener(snapshot);
                }
                catch { /* UI listener errors are isolated. */ }
            }
        });
    };
    const reconcileReaders = () => {
        for (const [key, reader] of [...remoteReaders]) {
            const sep = key.indexOf("\u0000");
            const peer = key.slice(0, sep), name = key.slice(sep + 1);
            if (locateRemote(peer, name) !== reader.track)
                reader.stop();
        }
        notifyTrackListeners();
    };
    const stopAllLocal = () => { for (const entry of [...localTracks.values()])
        entry.stop(); };
    const stopAllReaders = () => { for (const reader of [...remoteReaders.values()])
        reader.stop(); };
    const onReconnecting = () => { stopAllLocal(); stopAllReaders(); };
    room.on("Reconnecting", onReconnecting);
    room.on("SignalReconnecting", onReconnecting);
    room.on("DataTrackPublished", reconcileReaders);
    room.on("DataTrackUnpublished", reconcileReaders);
    room.on("ParticipantDisconnected", reconcileReaders);
    room.on("Reconnected", reconcileReaders);
    const publishTrack = (input) => {
        try {
            if (disposed || context.closed())
                throw invalid("RTC connection is closed.");
            if (!input || typeof input !== "object" || Array.isArray(input) ||
                Object.keys(input).some(key => !publishKeys.has(key)) || !validTrackName(input.name)) {
                throw invalid("Invalid RTC data track name or options.");
            }
            if ([...localTracks.values()].some(entry => entry.name === input.name)) {
                throw new OneSayError("resource_state_invalid", "A local data track with this name is already active.", { retryable: false });
            }
            if (context.publicationSlots.size >= 8) {
                throw new OneSayError("quota_exceeded", "RTC local publication capacity is full.", { retryable: false });
            }
            const name = input.name;
            const slotKey = `stock-data:${++nextSlot}:${name}`;
            const scope = operation(input);
            context.publicationSlots.add(slotKey);
            let track;
            let terminal = false, accepted = false;
            let inflight;
            let stopping;
            const cleanup = () => {
                if (terminal)
                    return;
                terminal = true;
                scope.cancel();
                inflight?.cancel();
                localTracks.delete(slotKey);
                context.publicationSlots.delete(slotKey);
            };
            const stopNow = () => {
                cleanup();
                if (track) {
                    const current = track;
                    track = undefined;
                    void current.unpublish().catch(() => { });
                }
            };
            const live = () => !terminal && !disposed && !context.closed();
            const check = () => { if (!live())
                throw invalid("RTC data track is stopped."); };
            localTracks.set(slotKey, { name, stop: stopNow });
            return Promise.resolve().then(async () => {
                try {
                    scope.check();
                    check();
                    const captured = await scope.race(room.publishDataTrack(name).then(value => {
                        if (scope.signal.aborted || !live()) {
                            void value.unpublish().catch(() => { });
                            scope.check();
                            check();
                        }
                        return value;
                    }));
                    track = captured;
                    scope.check();
                    check();
                    const send = (frame, options = {}) => {
                        let current;
                        try {
                            check();
                            if (inflight) {
                                throw new OneSayError("resource_state_invalid", "A data frame or flush is already in progress.", { retryable: false, type: "sdk.rtc_data_backpressure" });
                            }
                            const copied = frame === undefined ? undefined : copyDataFrame(frame);
                            current = operation(options);
                            current.check();
                            inflight = current;
                            const owned = current;
                            const task = Promise.resolve().then(async () => {
                                owned.check();
                                check();
                                if (copied)
                                    await captured.push(copied);
                                owned.check();
                                check();
                                await captured.flush();
                            });
                            return owned.race(task).then(() => { owned.check(); check(); }).catch(error => {
                                stopNow();
                                throw dataTrackError(error);
                            }).finally(() => { owned.dispose(); if (inflight === owned)
                                inflight = undefined; });
                        }
                        catch (error) {
                            current?.dispose();
                            return Promise.reject(dataTrackError(error));
                        }
                    };
                    const handle = Object.freeze({
                        name,
                        get state() { return live() ? "publishing" : "stopped"; },
                        push: (frame, options) => send(frame, options),
                        flush: (options) => send(undefined, options),
                        stop(options = {}) {
                            if (stopping)
                                return stopping;
                            let stopScope;
                            try {
                                stopScope = operation(options);
                                stopScope.check();
                            }
                            catch (error) {
                                stopScope?.dispose();
                                return Promise.reject(dataTrackError(error));
                            }
                            const activeTrack = track;
                            track = undefined;
                            cleanup();
                            const ownedScope = stopScope;
                            stopping = Promise.resolve().then(async () => {
                                try {
                                    if (activeTrack)
                                        await ownedScope.native(activeTrack.unpublish());
                                    ownedScope.check();
                                }
                                catch (error) {
                                    throw dataTrackError(error);
                                }
                                finally {
                                    ownedScope.dispose();
                                }
                            });
                            return stopping;
                        },
                    });
                    accepted = true;
                    return handle;
                }
                catch (error) {
                    throw dataTrackError(error);
                }
                finally {
                    scope.dispose();
                    if (!accepted)
                        stopNow();
                }
            });
        }
        catch (error) {
            return Promise.reject(dataTrackError(error));
        }
    };
    const subscribeTrack = (options) => {
        if (disposed || context.closed())
            throw invalid("RTC connection is closed.");
        if (!options || typeof options !== "object" || Array.isArray(options) ||
            Object.keys(options).some(key => !subscribeKeys.has(key)) ||
            !validTrackName(options.peer) || !validTrackName(options.name)) {
            throw invalid("Invalid RTC data track subscription options.");
        }
        const { peer, name, signal } = options;
        const bufferSize = options.bufferSize ?? 1;
        if (!Number.isSafeInteger(bufferSize) || bufferSize < 1 || bufferSize > RTC_DATA_TRACK_LIMITS.frame_burst) {
            throw invalid("Invalid RTC data frame buffer size.");
        }
        const key = `${peer}\u0000${name}`;
        if (remoteReaders.has(key) || remoteReaders.size >= 8)
            throw invalid("RTC data reader capacity is full.");
        const track = locateRemote(peer, name);
        if (!track || signal?.aborted)
            throw invalid("RTC data track is unavailable.");
        const controller = new AbortController();
        let ended = false, pending = false, native;
        let rejectStopped = () => { };
        const stopped = new Promise((_, reject) => { rejectStopped = reject; });
        void stopped.catch(() => { });
        const stop = () => {
            if (ended)
                return;
            ended = true;
            remoteReaders.delete(key);
            signal?.removeEventListener("abort", stop);
            controller.abort();
            rejectStopped(invalid("RTC data reader closed or its remote track changed."));
            try {
                if (native?.return)
                    void Promise.resolve(native.return()).catch(() => { });
            }
            catch { /* bounded local cleanup */ }
        };
        signal?.addEventListener("abort", stop, { once: true });
        try {
            native = track.subscribe(controller.signal, bufferSize);
        }
        catch (error) {
            stop();
            throw dataTrackError(error);
        }
        remoteReaders.set(key, { track, stop });
        const iterator = Object.freeze({
            [Symbol.asyncIterator]() { return iterator; },
            async next() {
                if (ended)
                    return { done: true, value: undefined };
                if (pending)
                    throw invalid("An RTC data frame read is already in progress.");
                if (locateRemote(peer, name) !== track) {
                    stop();
                    throw invalid("RTC remote data track changed.");
                }
                pending = true;
                try {
                    const result = await Promise.race([native.next(), stopped]);
                    if (ended || locateRemote(peer, name) !== track)
                        throw invalid("RTC remote data track changed.");
                    if (result.done) {
                        stop();
                        return { done: true, value: undefined };
                    }
                    return { done: false, value: Object.freeze(copyDataFrame(result.value)) };
                }
                catch (error) {
                    stop();
                    throw dataTrackError(error);
                }
                finally {
                    pending = false;
                }
            },
            async return() { stop(); return { done: true, value: undefined }; },
        });
        return iterator;
    };
    const onRemoteTracksChanged = (listener) => {
        if (disposed || context.closed() || typeof listener !== "function" || trackListeners.has(listener) || trackListeners.size >= 32) {
            throw invalid("RTC data track listener is unavailable or exceeds the session limit.");
        }
        if (trackListeners.size === 0)
            lastTrackSignature = trackSignature(listRemoteTracks());
        const entry = {};
        trackListeners.set(listener, entry);
        return () => { if (trackListeners.get(listener) === entry)
            trackListeners.delete(listener); };
    };
    return {
        publishTrack,
        listRemoteTracks,
        onRemoteTracksChanged,
        subscribeTrack,
        dispose() {
            if (disposed)
                return;
            disposed = true;
            trackListeners.clear();
            stopAllLocal();
            stopAllReaders();
            room.off("Reconnecting", onReconnecting);
            room.off("SignalReconnecting", onReconnecting);
            room.off("DataTrackPublished", reconcileReaders);
            room.off("DataTrackUnpublished", reconcileReaders);
            room.off("ParticipantDisconnected", reconcileReaders);
            room.off("Reconnected", reconcileReaders);
        },
    };
}
