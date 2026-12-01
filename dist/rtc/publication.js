import { OneSayError } from "../errors/onesay-error.js";
import { invalid, operation } from "./operation.js";
export function projectPublication(p) {
    return Object.freeze({ publicationId: p.publication_id, signalId: p.signal_id, roomId: p.room_id, participantId: p.participant_id,
        sourceId: p.source_id, connectionId: p.connection_id, connectionGeneration: p.connection_generation, generation: p.publication_generation,
        profile: p.profile, mediaDirection: p.media_direction, desiredState: p.desired_state, state: p.state,
        authorityExpiresAt: p.authority_expires_at, requestedEndAt: p.requested_end_at, startedAt: p.started_at, endedAt: p.ended_at });
}
const safeError = (error, resourceId) => error instanceof OneSayError
    ? new OneSayError(error.code, error.message, { retryable: error.retryable, type: error.type, status: error.status, requestId: error.requestId, resourceId: resourceId ?? error.resourceId })
    : new OneSayError("client_network_unavailable", "RTC audio operation failed.", { retryable: true, type: "sdk.rtc_audio", resourceId });
// Capture failures arrive classified by livekit-client's own MediaDeviceFailure.getFailure (native-room.ts, captureMicrophone): only
// the reason crosses, never the native message. A denied permission or a missing microphone is not retryable (retrying changes
// neither) and has its own code; a microphone another capture holds is explicit resource_busy, never preemption.
const captureFailure = (error, resourceId) => {
    switch (typeof error === "object" && error !== null ? error.failure : undefined) {
        case "PermissionDenied":
            return new OneSayError("client_permission_denied", "Microphone permission was denied.", { retryable: false, resourceId });
        case "NotFound":
            return new OneSayError("client_device_not_found", "No microphone was found.", { retryable: false, resourceId });
        case "DeviceInUse":
            return new OneSayError("resource_busy", "Microphone is held by another capture.", { retryable: true, resourceId });
        default:
            return new OneSayError("client_audio_capture_failed", "Microphone capture could not start.", { retryable: true, resourceId });
    }
};
/** Internal SDK composition; native objects never appear on the public surface. */
export function createAudioSession(context) {
    const localMicrophones = new Map();
    const slots = context.publicationSlots ?? new Set();
    const localMicKeys = new Set(["deviceId", "signal", "timeoutMs"]);
    let nextLocalSlot = 0;
    let disposed = false;
    const api = Object.freeze({
        publishLocalMicrophone(options = {}) {
            try {
                if (!options || typeof options !== "object" || Array.isArray(options) ||
                    Object.keys(options).some(key => !localMicKeys.has(key))) {
                    throw invalid("Invalid microphone options.");
                }
                const settings = { ...options };
                if (disposed || context.closed())
                    throw invalid("RTC connection is closed.");
                if (settings.deviceId !== undefined && (typeof settings.deviceId !== "string" || !settings.deviceId.length || settings.deviceId.length > 512)) {
                    throw invalid("Invalid microphone selection.");
                }
                if (slots.size >= 8)
                    throw new OneSayError("quota_exceeded", "RTC local publication capacity is full.", { retryable: false });
                const slotKey = `local-mic:${++nextLocalSlot}`;
                const scope = operation(settings);
                slots.add(slotKey);
                let track;
                let state = "stopped";
                let accepted = false, terminal = false;
                let changing, stopping;
                const releaseLocal = () => {
                    if (terminal)
                        return;
                    terminal = true;
                    state = "stopped";
                    scope.cancel();
                    localMicrophones.delete(slotKey);
                    slots.delete(slotKey);
                };
                const stopImmediate = () => {
                    const current = track;
                    track = undefined;
                    releaseLocal();
                    if (current) {
                        current.stop();
                        void current.unpublish().catch(() => { });
                    }
                };
                const check = () => { scope.check(); if (terminal || disposed || context.closed())
                    throw invalid("RTC audio operation is closed."); };
                localMicrophones.set(slotKey, { stop: stopImmediate });
                return Promise.resolve().then(async () => {
                    try {
                        check();
                        if (context.beforePublish) {
                            await context.beforePublish(scope);
                            check();
                        }
                        let capturing;
                        try {
                            capturing = context.room.captureMicrophone(settings.deviceId);
                        }
                        catch (error) {
                            throw captureFailure(error);
                        }
                        // Capture (a permission prompt waits for the user) and the native publish are native phases with
                        // livekit-client's own bounds; the OneSay deadline pauses meanwhile.
                        track = await scope.native(capturing.then(captured => {
                            if (scope.signal.aborted || terminal || disposed || context.closed()) {
                                captured.stop();
                                check();
                            }
                            return captured;
                        }).catch(error => { if (error instanceof OneSayError)
                            throw error; throw captureFailure(error); }));
                        check();
                        const captured = track;
                        const publishing = captured.publish().then(published => {
                            if (scope.signal.aborted || terminal || disposed || context.closed()) {
                                captured.stop();
                                void captured.unpublish().catch(() => { });
                                check();
                            }
                            return published;
                        });
                        await scope.native(publishing);
                        check();
                        state = "publishing";
                        const changeMute = (muted, opts = {}) => {
                            if (changing)
                                return Promise.reject(invalid("An audio state change is already in progress."));
                            let current;
                            try {
                                current = operation(opts);
                            }
                            catch (error) {
                                return Promise.reject(safeError(error));
                            }
                            changing = Promise.resolve().then(async () => {
                                try {
                                    current.check();
                                    if (state === "stopped" || disposed || context.closed())
                                        throw invalid("RTC audio is stopped.");
                                    await current.native(muted ? captured.mute() : captured.unmute());
                                    current.check();
                                    if (terminal)
                                        throw invalid("RTC audio stopped during the operation.");
                                    state = muted ? "muted" : "publishing";
                                }
                                catch (error) {
                                    stopImmediate();
                                    throw safeError(error);
                                }
                                finally {
                                    current.dispose();
                                    changing = undefined;
                                }
                            });
                            return changing;
                        };
                        const handle = Object.freeze({
                            get state() { return state; },
                            mute: (opts) => changeMute(true, opts),
                            unmute: (opts) => changeMute(false, opts),
                            stop(opts = {}) {
                                if (stopping)
                                    return stopping;
                                let stopScope;
                                try {
                                    stopScope = operation(opts);
                                    stopScope.check();
                                }
                                catch (error) {
                                    stopScope?.dispose();
                                    return Promise.reject(safeError(error));
                                }
                                const active = track;
                                track = undefined;
                                releaseLocal();
                                if (active)
                                    active.stop();
                                const ownedScope = stopScope;
                                stopping = Promise.resolve().then(async () => {
                                    try {
                                        if (active)
                                            await ownedScope.native(active.unpublish());
                                        ownedScope.check();
                                    }
                                    catch (error) {
                                        throw safeError(error);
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
                        throw safeError(error);
                    }
                    finally {
                        scope.dispose();
                        if (!accepted)
                            stopImmediate();
                    }
                });
            }
            catch (error) {
                return Promise.reject(safeError(error));
            }
        },
    });
    return { api, dispose() {
            disposed = true;
            for (const entry of [...localMicrophones.values()])
                entry.stop();
            localMicrophones.clear();
        } };
}
