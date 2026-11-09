import { OneSayError } from "../errors/onesay-error.js";
import { RTC_DATA_TRACK_LIMITS } from "../generated/rtc-connections.js";
import { invalid, mutationKey, operation, requireID } from "./operation.js";
import { validatePublicationAdmission } from "./publication.js";
export function copyDataFrame(frame) {
    if (!frame || !(frame.payload instanceof Uint8Array) || frame.payload.byteLength < RTC_DATA_TRACK_LIMITS.min_frame_bytes ||
        frame.payload.byteLength > RTC_DATA_TRACK_LIMITS.max_frame_bytes ||
        (frame.userTimestamp !== undefined && (typeof frame.userTimestamp !== "bigint" || frame.userTimestamp <= 0n || frame.userTimestamp > 0xffffffffffffffffn)))
        throw invalid("Invalid RTC data frame.");
    return { payload: new Uint8Array(frame.payload), ...(frame.userTimestamp === undefined ? {} : { userTimestamp: frame.userTimestamp }) };
}
export const dataTrackError = (error, resourceId) => error instanceof OneSayError
    ? new OneSayError(error.code, error.message, { retryable: error.retryable, type: error.type, status: error.status, requestId: error.requestId, resourceId: resourceId ?? error.resourceId })
    : new OneSayError("client_network_unavailable", "RTC data track operation failed.", { retryable: false, type: "sdk.rtc_data_track", resourceId });
/** Thin publication lifecycle around the official data-track pipeline. */
export function createDataTracks(context) {
    const entries = new Map();
    let disposed = false;
    const stopAll = () => { for (const entry of [...entries.values()])
        entry.stop(); };
    context.room.on("Reconnecting", stopAll);
    context.room.on("SignalReconnecting", stopAll);
    const publish = (input) => {
        try {
            requireID("src", input?.sourceId);
            const settings = { ...input }, connection = context.connection();
            if (disposed || context.closed())
                throw invalid("RTC connection is closed.");
            const existing = entries.get(settings.sourceId);
            if (existing) {
                if (settings.delegationId === existing.delegationId && (settings.idempotencyKey === undefined || settings.idempotencyKey === existing.key))
                    return existing.promise;
                throw invalid("This Source already has an SDK publication operation.", settings.sourceId);
            }
            if (context.publicationSlots.has(settings.sourceId))
                throw invalid("This Source already has an SDK publication operation.", settings.sourceId);
            if (context.publicationSlots.size >= 8)
                throw new OneSayError("quota_exceeded", "RTC local publication capacity is full.", { retryable: false });
            const key = mutationKey(settings.idempotencyKey, settings.delegationId), scope = operation(settings);
            context.publicationSlots.add(settings.sourceId);
            let track, snapshot, expires = 0, firstUseExpires = 0;
            let terminal = false, accepted = false, timer;
            let inflight;
            const stop = () => {
                if (terminal)
                    return;
                terminal = true;
                scope.cancel();
                inflight?.cancel();
                if (timer !== undefined)
                    clearTimeout(timer);
                entries.delete(settings.sourceId);
                context.publicationSlots.delete(settings.sourceId);
                if (track)
                    void track.unpublish().catch(() => { });
            };
            const live = () => !terminal && !disposed && !context.closed() && Date.now() < expires;
            const check = () => { if (!live())
                throw invalid("RTC data publication is stopped or expired.", snapshot?.publicationId); };
            const promise = Promise.resolve().then(async () => {
                let material;
                try {
                    scope.check();
                    if (terminal || disposed || context.closed())
                        throw invalid("RTC connection is closed.");
                    const response = await scope.race(context.prepare({ operationId: "createRTCPublication", idempotencyKey: key, ...(settings.delegationId === undefined ? {} : { delegationId: settings.delegationId }), path: { room_id: connection.roomId }, body: {
                            room_id: connection.roomId, app_session_id: connection.appSessionId, connection_id: connection.connectionId,
                            connection_generation: connection.generation, source_id: settings.sourceId, profile: "data.rtc.v1", media_direction: "input",
                        } }, scope));
                    material = response.data.binding_material;
                    scope.check();
                    const validated = validatePublicationAdmission(response.data, connection, settings.sourceId, "data.rtc.v1");
                    snapshot = validated.snapshot;
                    firstUseExpires = validated.expires;
                    expires = Date.parse(snapshot.authorityExpiresAt);
                    check();
                    if (Date.now() >= firstUseExpires)
                        throw invalid("RTC data publication material expired before native publish.", snapshot.publicationId);
                    const captured = await scope.race(context.room.publishDataTrack(material.bind_handle).then(value => {
                        if (scope.signal.aborted || !live() || Date.now() >= firstUseExpires) {
                            void value.unpublish().catch(() => { });
                            scope.check();
                            check();
                            throw invalid("RTC data publication material expired during native publish.", snapshot?.publicationId);
                        }
                        return value;
                    }));
                    track = captured;
                    scope.check();
                    check();
                    // This hard UX ceiling never confers continued quota or authority.
                    // The original server/native lease independently controls every frame.
                    timer = setTimeout(stop, Math.max(1, expires - Date.now()));
                    const send = (frame, options = {}) => {
                        let current;
                        try {
                            check();
                            if (inflight)
                                throw new OneSayError("resource_state_invalid", "A data frame or flush is already in progress.", { retryable: false, type: "sdk.rtc_data_backpressure", resourceId: snapshot?.publicationId });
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
                                // Keep one native frame outstanding until its buffer drains.
                                // This is not a delivery acknowledgment from a recipient.
                                await captured.flush();
                            });
                            return owned.race(task).then(() => { owned.check(); check(); }).catch(error => {
                                // Cancellation cannot recall an already handed-off native frame.
                                // Close this handle instead of opening another local send slot.
                                stop();
                                throw dataTrackError(error, snapshot?.publicationId);
                            }).finally(() => { owned.dispose(); if (inflight === owned)
                                inflight = undefined; });
                        }
                        catch (error) {
                            current?.dispose();
                            return Promise.reject(dataTrackError(error, snapshot?.publicationId));
                        }
                    };
                    let ending, endKey;
                    const result = Object.freeze({
                        get publication() { return snapshot; }, get state() { return live() ? "publishing" : "stopped"; },
                        push: (frame, options) => send(frame, options),
                        flush: (options) => send(undefined, options),
                        end(options = {}) {
                            if (ending)
                                return ending;
                            options = { ...options };
                            stop();
                            ending = Promise.resolve().then(async () => {
                                endKey ??= mutationKey(options.idempotencyKey, options.delegationId);
                                if (options.idempotencyKey !== undefined && options.idempotencyKey !== endKey)
                                    throw invalid("Retry publication end with the original idempotency key.", snapshot?.publicationId);
                                const next = await context.end(snapshot.publicationId, { ...options, idempotencyKey: endKey });
                                for (const field of ["publicationId", "roomId", "sourceId", "participantId", "signalId", "connectionId", "connectionGeneration", "generation", "profile"]) {
                                    if (next[field] !== snapshot[field])
                                        throw invalid("RTC end response changed publication ownership.", snapshot?.publicationId);
                                }
                                snapshot = next;
                                return next;
                            }).catch(error => { throw dataTrackError(error, snapshot?.publicationId); });
                            void ending.catch(() => { ending = undefined; });
                            return ending;
                        },
                    });
                    accepted = true;
                    return result;
                }
                catch (error) {
                    throw dataTrackError(error, snapshot?.publicationId);
                }
                finally {
                    if (material)
                        material.bind_handle = "";
                    scope.dispose();
                    if (!accepted)
                        stop();
                }
            });
            entries.set(settings.sourceId, { key, delegationId: settings.delegationId, promise, stop });
            return promise;
        }
        catch (error) {
            return Promise.reject(dataTrackError(error));
        }
    };
    return { publish, dispose() { if (disposed)
            return; disposed = true; stopAll(); context.room.off("Reconnecting", stopAll); context.room.off("SignalReconnecting", stopAll); } };
}
