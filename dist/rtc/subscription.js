import { createSubscribedAgentStateObserver } from "./subscribed-agent-state.js";
import { OneSayError } from "../errors/onesay-error.js";
import { invalid, mutationKey, operation, requireID } from "./operation.js";
import { createDataTrackReaders } from "./data-track-readers.js";
const safeError = (error, resourceId) => error instanceof OneSayError
    ? new OneSayError(error.code, error.message, { retryable: error.retryable, type: error.type, status: error.status, requestId: error.requestId, resourceId })
    : new OneSayError("client_network_unavailable", "RTC subscription or playback operation failed.", { retryable: true, type: "sdk.rtc_audio", resourceId });
// Shared by connect's initial intent and subsequent replacements. Snapshot the
// complete caller-owned set before either operation performs asynchronous I/O.
export function copySubscriptionIntent(input) {
    if (!Array.isArray(input?.publicationIds) || input.publicationIds.length > 8)
        throw invalid("Select at most eight RTC publications.");
    const ids = [...input.publicationIds];
    for (const id of ids)
        requireID("pub", id);
    if (new Set(ids).size !== ids.length)
        throw invalid("RTC publication selection contains duplicates.");
    if (!Number.isSafeInteger(input.expectedPolicyVersion) || input.expectedPolicyVersion < 0 || input.expectedPolicyVersion >= Number.MAX_SAFE_INTEGER)
        throw invalid("Invalid expected RTC policy version.");
    return { ...input, publicationIds: ids };
}
/** Native track selection is convenience, not authority. The server must enforce
 * the same policy for clients bypassing this code and calling LiveKit directly. */
export function createAudioSubscriptions(context) {
    const { room } = context;
    let disposed = false, wantedPlayback = false, expires = 0, firstUseExpires = 0;
    let policy = null;
    let bindings = [];
    let pending;
    let playback;
    const attached = new Map();
    // The accepted bindings this policy has already attached. A selected binding follows its native
    // publication when a full reconnect rebuilds it or its sender republishes it (same bind handle and publisher identity), as an
    // upstream application re-applies its subscription intent; a binding never attached still needs the first-use window.
    const selected = new Set();
    const live = () => !disposed && !context.closed() && expires > Date.now();
    const checkInitialUse = () => {
        if (!live() || firstUseExpires <= Date.now())
            throw invalid("RTC subscription material is no longer valid for initial use.", context.connection().connectionId);
    };
    const agentStates = createSubscribedAgentStateObserver({
        closed: () => disposed || context.closed(),
        observe: listener => room.onAgentStateChanged(listener),
        read: () => live() ? (policy?.allowedPublications ?? []).filter(p => p.profile === "audio.rtc.v1").map(p => ({
            publicationId: p.publicationId, generation: p.generation, sourceId: p.sourceId,
            state: attached.get(p.publicationId)?.publication.agentState ?? "unknown",
        })) : [],
    });
    const dataReaders = createDataTrackReaders({ room, live, canStart: () => live() && Date.now() < firstUseExpires, bindings: () => bindings.filter(binding => policy?.allowedPublications.some(value => value.publicationId === binding.publication_id && value.profile === "data.rtc.v1")) });
    const detach = (entry) => {
        const element = entry.element, track = entry.track;
        entry.track = undefined;
        entry.element = undefined;
        if (!element)
            return;
        // One failing native cleanup must not prevent the other media elements,
        // unsubscribe requests or Room event handlers from being released.
        try {
            element.pause();
        }
        catch { /* continue local cleanup */ }
        try {
            track?.detach(element);
        }
        catch { /* clear browser media independently */ }
        try {
            element.srcObject = null;
        }
        catch { /* continue local cleanup */ }
        try {
            element.remove();
        }
        catch { /* continue local cleanup */ }
    };
    const release = (entry) => {
        detach(entry);
        try {
            entry.publication.subscribe(false);
        }
        catch { /* native disconnect also cleans up */ }
    };
    const stop = () => {
        dataReaders.clear();
        expires = 0;
        firstUseExpires = 0;
        bindings = [];
        selected.clear();
        const previous = [...attached.values()];
        attached.clear();
        for (const entry of previous)
            release(entry);
        agentStates.changed();
    };
    const reconcile = () => {
        if (!live()) {
            stop();
            return;
        }
        // At most eight server-issued bindings and eight retained attachments.
        const next = new Map();
        for (const binding of bindings) {
            if (!policy?.allowedPublications.some(value => value.publicationId === binding.publication_id && value.profile === "audio.rtc.v1"))
                continue;
            let match, duplicate = false;
            for (const publication of room.audioPublications(binding.publisher_identity)) {
                if (publication.bindingName !== binding.bind_handle)
                    continue;
                if (match) {
                    duplicate = true;
                    break;
                }
                match = publication;
            }
            // An ambiguous native mapping is never chosen by arrival order.
            // A previously selected mapping keeps playback until the server or the caller ends it, across a resume (the same object), a
            // full reconnect or a republish (a new object for the same binding). A binding never selected still needs live first-use
            // material. Neither this map nor the local clock grants server authority: the server decides every native subscription.
            if (match && !duplicate && (selected.has(binding.publication_id) || Date.now() < firstUseExpires))
                next.set(binding.publication_id, match);
        }
        for (const [id, entry] of attached) {
            if (next.get(id) === entry.publication)
                continue;
            attached.delete(id);
            release(entry);
        }
        for (const [id, publication] of next) {
            let entry = attached.get(id);
            if (!entry) {
                entry = { publication };
                attached.set(id, entry);
                selected.add(id);
                publication.subscribe(true);
            }
            const track = publication.playback;
            if (entry.track && entry.track !== track) {
                detach(entry);
            }
            if (wantedPlayback && track && !entry.element) {
                entry.track = track;
                entry.element = track.attach();
            }
        }
        dataReaders.reconcile();
        agentStates.changed();
    };
    // Event callbacks never forward native exceptions or native objects to users.
    const changed = () => { try {
        reconcile();
    }
    catch {
        stop();
    } };
    room.on("TrackPublished", changed);
    room.on("TrackUnpublished", changed);
    room.on("TrackSubscribed", changed);
    room.on("TrackUnsubscribed", changed);
    room.on("ParticipantDisconnected", changed);
    room.on("DataTrackPublished", changed);
    room.on("DataTrackUnpublished", changed);
    // No reset on Reconnecting / SignalReconnecting. LiveKit's client keeps a resumed session's publications and re-sends their
    // subscription state itself; a full reconnect unwinds the remote participants (ParticipantDisconnected, which releases the local
    // attachments above) and emits TrackPublished for the rebuilt ones after Reconnected.
    room.on("Reconnected", changed);
    // DataTrack frame readers keep their own rule: a reconnect ends an open reader, and a new one still needs the first-use window.
    const interruptReaders = () => { try {
        dataReaders.clear();
    }
    catch { /* local cleanup only */ } };
    room.on("Reconnecting", interruptReaders);
    room.on("SignalReconnecting", interruptReaders);
    const api = Object.freeze({
        get subscriptionPolicy() { return policy; },
        get agentStates() { return agentStates.current; },
        onAgentStatesChanged: agentStates.subscribe,
        get playbackEnabled() { return !disposed && !context.closed() && wantedPlayback && room.canPlaybackAudio; },
        setSubscriptions(input) {
            try {
                if (disposed || context.closed())
                    throw invalid("RTC connection is closed.");
                const settings = copySubscriptionIntent(input), ids = settings.publicationIds;
                const signature = JSON.stringify([ids, settings.expectedPolicyVersion, settings.delegationId]);
                if (pending) {
                    if (pending.signature === signature && (settings.idempotencyKey === undefined || settings.idempotencyKey === pending.key))
                        return pending.promise;
                    throw invalid("An RTC subscription update is already in progress.");
                }
                const key = mutationKey(settings.idempotencyKey, settings.delegationId), scope = operation(settings), connection = context.connection();
                stop();
                const check = () => { scope.check(); if (disposed || context.closed())
                    throw invalid("RTC connection is closed."); };
                const promise = Promise.resolve().then(async () => {
                    let material;
                    try {
                        check();
                        const response = await context.update({ operationId: "updateRTCSubscriptions", path: { room_id: connection.roomId }, idempotencyKey: key, ...(settings.delegationId === undefined ? {} : { delegationId: settings.delegationId }), body: {
                                room_id: connection.roomId, app_session_id: connection.appSessionId, connection_id: connection.connectionId,
                                connection_generation: connection.generation, expected_policy_version: settings.expectedPolicyVersion, publication_ids: ids,
                            } }, scope);
                        material = response.data.subscription_material;
                        check();
                        const data = response.data, deadline = Date.parse(material.expires_at), hard = Date.parse(data.authority_expires_at);
                        const renewableProfiles = ids.length > 0 && data.allowed_publications.every(target => target.profile === "audio.rtc.v1" || target.profile === "data.rtc.v1");
                        if (data.room_id !== connection.roomId || data.app_session_id !== connection.appSessionId || data.connection_id !== connection.connectionId ||
                            data.connection_generation !== connection.generation || data.participant_id !== connection.participantId ||
                            data.policy_version !== settings.expectedPolicyVersion + 1 || data.allowed_publications.length !== ids.length ||
                            data.allowed_publications.some((target, i) => target.publication_id !== ids[i]) ||
                            !Number.isFinite(deadline) || deadline <= Date.now() || deadline > Date.parse(connection.expiresAt) ||
                            !Number.isFinite(hard) || deadline > hard || hard > Date.parse(connection.expiresAt) ||
                            (!renewableProfiles && deadline !== hard) || deadline - Date.now() > 65000)
                            throw invalid("RTC subscription admission does not match the requested connection and publications.");
                        policy = Object.freeze({ roomId: data.room_id, appSessionId: data.app_session_id, connectionId: data.connection_id,
                            connectionGeneration: data.connection_generation, participantId: data.participant_id, policyVersion: data.policy_version,
                            effectivePolicyVersion: data.effective_policy_version, authorityExpiresAt: data.authority_expires_at,
                            updatedAt: data.updated_at, effectiveAt: data.effective_at,
                            allowedPublications: Object.freeze(data.allowed_publications.map(p => Object.freeze({ publicationId: p.publication_id,
                                generation: p.publication_generation, sourceId: p.source_id, signalId: p.signal_id, participantId: p.participant_id, profile: p.profile }))),
                        });
                        bindings = material.bindings.map(binding => ({ ...binding }));
                        // The admission's hard end is checked above for consistency only. Once installed, playback lasts until LiveKit ends
                        // it (LiveKit unsubscribes or disconnects on money exhaustion or revocation) or the caller changes or closes it.
                        firstUseExpires = deadline;
                        expires = Number.POSITIVE_INFINITY;
                        if (context.accepted) {
                            await context.accepted(scope);
                            check();
                        }
                        reconcile();
                        checkInitialUse();
                        check();
                        return policy;
                    }
                    catch (error) {
                        stop();
                        throw safeError(error, connection.connectionId);
                    }
                    finally {
                        if (material) {
                            for (const binding of material.bindings) {
                                binding.bind_handle = "";
                                binding.publisher_identity = "";
                            }
                            material.bindings = [];
                        }
                        scope.dispose();
                        pending = undefined;
                    }
                });
                pending = { key, signature, scope, promise };
                return promise;
            }
            catch (error) {
                return Promise.reject(safeError(error, context.connection().connectionId));
            }
        },
        enablePlayback(settings = {}) {
            if (playback)
                return playback.promise;
            let scope;
            try {
                if (disposed || context.closed())
                    throw invalid("RTC connection is closed.");
                scope = operation(settings);
                scope.check();
            }
            catch (error) {
                scope?.dispose();
                return Promise.reject(safeError(error, context.connection().connectionId));
            }
            const current = scope;
            wantedPlayback = true;
            // Keep the upstream call in the caller's user-gesture stack, before any await.
            let starting;
            try {
                reconcile();
                starting = room.startAudio();
            }
            catch (error) {
                current.dispose();
                wantedPlayback = false;
                stop();
                return Promise.reject(safeError(error, context.connection().connectionId));
            }
            const promise = current.race(starting).then(() => {
                current.check();
                if (disposed || context.closed())
                    throw invalid("RTC connection closed during playback activation.");
            }).catch(error => { wantedPlayback = false; stop(); throw safeError(error, context.connection().connectionId); })
                .finally(() => { current.dispose(); playback = undefined; });
            playback = { scope: current, promise };
            return promise;
        },
    });
    return { api, frames: dataReaders.frames, checkInitialUse,
        // Initial native connect may populate remote publications without emitting
        // TrackPublished. Reconcile that snapshot only against the accepted mapping.
        reconcile() {
            try {
                if (!live())
                    throw invalid("RTC subscription mapping is no longer active.");
                reconcile();
            }
            catch (error) {
                stop();
                throw safeError(error, context.connection().connectionId);
            }
        },
        dispose() {
            if (disposed)
                return;
            disposed = true;
            agentStates.dispose();
            wantedPlayback = false;
            pending?.scope.cancel();
            playback?.scope.cancel();
            stop();
            room.off("TrackPublished", changed);
            room.off("TrackUnpublished", changed);
            room.off("TrackSubscribed", changed);
            room.off("TrackUnsubscribed", changed);
            room.off("DataTrackPublished", changed);
            room.off("DataTrackUnpublished", changed);
            room.off("ParticipantDisconnected", changed);
            room.off("Reconnected", changed);
            room.off("Reconnecting", interruptReaders);
            room.off("SignalReconnecting", interruptReaders);
        } };
}
