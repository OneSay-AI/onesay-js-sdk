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
    // policy is what is in effect here; accepted is the last policy whose acceptance by the server reached this side, which the caller needs for its
    // next call. They differ only where the media keys of an accepted choice could not be read. An answer that was lost is in neither.
    let policy = null, accepted = null;
    let bindings = [];
    let pending;
    let playback;
    const attached = new Map();
    // The accepted bindings this policy has already attached. A selected binding follows its native
    // publication when a full reconnect rebuilds it or its sender republishes it (same bind handle and publisher identity), as an
    // upstream application re-applies its subscription intent; a binding never attached still needs the first-use window.
    const selected = new Set();
    // True once the server accepted a choice of this caller: from then on the connection receives, of the other people, that choice and nothing
    // else. An Agent's audio is not part of the choice where LiveKit subscribes by the join grant: setSubscriptions does not end it there.
    let chosen = false;
    // True while the accepted choice in effect has material that could not be used here (a wrong clock, an abort as the answer came): who is not named is
    // ended, which needs no material, and who is named and was not selected before is not played.
    let held = false;
    const refused = new WeakSet();
    const mutedPeers = new Set();
    const live = () => !disposed && !context.closed() && expires > Date.now();
    const checkInitialUse = () => {
        if (!live() || firstUseExpires <= Date.now())
            throw invalid("RTC subscription material is no longer valid for initial use.", context.connection().connectionId);
    };
    // With a canSubscribe join (every guide token: the Agent-output class at
    // mint) LiveKit's autoSubscribe delivers the Agent's voice with no setSubscriptions, so the Agent's state comes from that subscribed
    // output too: each auto-subscribed remote audio whose publisher is a LiveKit Agent participant (ParticipantKind.AGENT, attribute
    // lk.agent.state, the kind and the attribute livekit/components-js useVoiceAssistant reads). Not as there: every subscribed audio track is
    // listed, whatever its source, and not the audio a worker publishes on behalf of an Agent. LiveKit's own subscription carries no OneSay publication
    // binding, so such an entry has an empty publicationId and sourceId and generation 0; a policy-selected publication keeps its own.
    const autoSubscribedAgentStates = () => {
        if (!context.grant || disposed || context.closed())
            return [];
        const selectedByPolicy = new Set([...attached.values()].map(entry => entry.publication));
        return room.remoteAudioPublications().filter(publication => !selectedByPolicy.has(publication) && publication.playback &&
            publication.agentState !== "unknown").slice(0, 8).map(publication => ({ publicationId: "", generation: 0, sourceId: "", state: publication.agentState }));
    };
    const agentStates = createSubscribedAgentStateObserver({
        closed: () => disposed || context.closed(),
        observe: listener => room.onAgentStateChanged(listener),
        read: () => [...(live() ? (policy?.allowedPublications ?? []).filter(p => p.profile === "audio.rtc.v1").map(p => ({
                publicationId: p.publicationId, generation: p.generation, sourceId: p.sourceId,
                state: attached.get(p.publicationId)?.publication.agentState ?? "unknown",
            })) : []), ...autoSubscribedAgentStates()],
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
        if (context.grant && entry.publication.fromAgent === true)
            return;
        // Marked once it was asked: what could not be asked is asked again by narrow.
        try {
            entry.publication.subscribe(false);
            refused.add(entry.publication);
        }
        catch { /* narrow repeats it; native disconnect also cleans up */ }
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
        // One publication whose native call throws does not keep the others from being selected or played; the next event tries it again.
        let failure;
        for (const [id, publication] of next) {
            try {
                let entry = attached.get(id);
                if (!entry) {
                    // Recorded before the native call, which can take effect and still throw: what was left out again is then unsubscribed. On a canSubscribe join
                    // the record of a call that threw is taken back, and the next event makes the call again.
                    entry = { publication };
                    attached.set(id, entry);
                    refused.delete(publication);
                    try {
                        publication.subscribe(true);
                    }
                    catch (error) {
                        if (context.grant)
                            attached.delete(id);
                        throw error;
                    }
                    selected.add(id);
                }
                const track = publication.playback;
                if (entry.track && entry.track !== track) {
                    detach(entry);
                }
                if (wantedPlayback && track && !entry.element) {
                    entry.element = track.attach();
                    entry.track = track;
                }
            }
            catch (error) {
                if (!context.grant)
                    throw error;
                failure ??= { error };
            }
        }
        dataReaders.reconcile();
        agentStates.changed();
        if (failure)
            throw failure.error;
    };
    // A canSubscribe join is LiveKit's own subscription (pkg/rtc/room.go onTrackPublished
    // subscribes it at the join). Its remote audio plays as livekit/components-js RoomAudioRenderer plays it: one attached element per
    // subscribed remote audio track (livekit-client track.attach(), as shipped), once the caller enabled playback from a user gesture
    // (startAudio). A track a server-selected policy already attached keeps that attachment. No request and no authority: LiveKit decided.
    const granted = new Map();
    const releaseGranted = () => {
        const previous = [...granted.values()];
        granted.clear();
        for (const entry of previous) {
            try {
                entry.element.pause();
            }
            catch { /* continue local cleanup */ }
            try {
                entry.track.detach(entry.element);
            }
            catch { /* continue local cleanup */ }
            try {
                entry.element.srcObject = null;
            }
            catch { /* continue local cleanup */ }
            try {
                entry.element.remove();
            }
            catch { /* continue local cleanup */ }
        }
    };
    // After a choice, what the join's canSubscribe subscribed and the caller did not name is unsubscribed as a LiveKit application does
    // (RemoteTrackPublication.setSubscribed(false), once per native publication), whether it was there at the choice, came later or was
    // rebuilt by a full reconnect. Named is the current policy's unambiguous mapping; with no mapping left nothing is.
    const named = () => {
        const publications = new Set([...attached.values()].map(entry => entry.publication));
        for (const binding of bindings) {
            if (!policy?.allowedPublications.some(value => value.publicationId === binding.publication_id && value.profile === "audio.rtc.v1"))
                continue;
            const matches = room.audioPublications(binding.publisher_identity).filter(publication => publication.bindingName === binding.bind_handle);
            if (matches.length === 1)
                publications.add(matches[0]);
        }
        return publications;
    };
    const narrow = () => {
        if (!context.grant || !chosen || disposed || context.closed())
            return;
        const keep = named();
        for (const publication of room.remoteAudioPublications()) {
            if (publication.fromAgent === true || keep.has(publication) || refused.has(publication))
                continue;
            try {
                publication.subscribe(false);
                refused.add(publication);
            }
            catch { /* the next event repeats it; it is not played meanwhile */ }
        }
    };
    const reconcileGranted = () => {
        if (!context.grant || disposed || context.closed() || !wantedPlayback) {
            releaseGranted();
            return;
        }
        const selectedByPolicy = new Set([...attached.values()].map(entry => entry.publication));
        const keep = chosen ? named() : undefined;
        const present = new Set();
        for (const publication of room.remoteAudioPublications()) {
            if (selectedByPolicy.has(publication) || (publication.peerId && mutedPeers.has(publication.peerId)) ||
                (keep && (held || !keep.has(publication)) && publication.fromAgent !== true))
                continue;
            const track = publication.playback;
            if (!track)
                continue;
            present.add(publication);
            const entry = granted.get(publication);
            if (entry && entry.track === track)
                continue;
            if (entry) {
                granted.delete(publication);
                try {
                    entry.element.pause();
                    entry.track.detach(entry.element);
                    entry.element.remove();
                }
                catch { /* local */ }
            }
            granted.set(publication, { track, element: track.attach() });
        }
        for (const [publication, entry] of [...granted]) {
            if (present.has(publication))
                continue;
            granted.delete(publication);
            try {
                entry.element.pause();
            }
            catch { /* continue */ }
            try {
                entry.track.detach(entry.element);
            }
            catch { /* continue */ }
            try {
                entry.element.srcObject = null;
            }
            catch { /* continue */ }
            try {
                entry.element.remove();
            }
            catch { /* continue */ }
        }
    };
    // Event callbacks never forward native exceptions or native objects to users.
    const changed = () => {
        try {
            reconcile();
        }
        catch {
            if (!context.grant)
                stop();
        }
        try {
            narrow();
        }
        catch { /* the next event repeats it */ }
        try {
            reconcileGranted();
        }
        catch {
            releaseGranted();
        }
    };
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
    // Playback that could not be enabled ends what plays. Where LiveKit subscribes by the join grant it ends no subscription (as a refused
    // startAudio in livekit-client ends none): the next enablePlayback plays what is named. Elsewhere it ends the selection.
    const playbackFailed = () => {
        wantedPlayback = false;
        if (context.grant && !disposed && !context.closed()) {
            for (const entry of attached.values())
                detach(entry);
            try {
                narrow();
            }
            catch { /* the next event repeats it */ }
        }
        else
            stop();
        releaseGranted();
    };
    const api = Object.freeze({
        get subscriptionPolicy() { return accepted; },
        get agentStates() { return agentStates.current; },
        onAgentStatesChanged: agentStates.subscribe,
        get playbackEnabled() { return !disposed && !context.closed() && wantedPlayback && room.canPlaybackAudio; },
        setPeerSubscribed(peer, subscribed) {
            if (disposed || context.closed())
                throw invalid("RTC connection is closed.");
            if (typeof peer !== "string" || !peer.length || peer.length > 64 || typeof subscribed !== "boolean") {
                throw invalid("Invalid peer subscription options.");
            }
            const pubs = room.peerAudioPublications?.(peer) ?? [];
            if (pubs.length === 0 && room.resolvePeerIdentity?.(peer) === undefined) {
                throw invalid("Target peer is not connected to this Room.");
            }
            if (!subscribed) {
                mutedPeers.add(peer);
                for (const publication of pubs) {
                    const entry = granted.get(publication);
                    if (entry) {
                        granted.delete(publication);
                        try {
                            entry.element.pause();
                        }
                        catch { /* continue */ }
                        try {
                            entry.track.detach(entry.element);
                        }
                        catch { /* continue */ }
                        try {
                            entry.element.srcObject = null;
                        }
                        catch { /* continue */ }
                        try {
                            entry.element.remove();
                        }
                        catch { /* continue */ }
                    }
                    publication.subscribe(false);
                }
            }
            else {
                mutedPeers.delete(peer);
                for (const publication of pubs) {
                    refused.delete(publication);
                    publication.subscribe(true);
                }
                reconcileGranted();
            }
        },
        setTrackSubscriptionPermissions(options) {
            if (disposed || context.closed())
                throw invalid("RTC connection is closed.");
            if (!options || typeof options !== "object" || Array.isArray(options) || typeof options.allowAll !== "boolean" ||
                (options.allowedPeers !== undefined && (!Array.isArray(options.allowedPeers) || options.allowedPeers.length > 64 ||
                    options.allowedPeers.some(peer => typeof peer !== "string" || !peer.length || peer.length > 64) ||
                    new Set(options.allowedPeers).size !== options.allowedPeers.length))) {
                throw invalid("Invalid track subscription permission options.");
            }
            if (typeof room.setTrackSubscriptionPermissions !== "function") {
                throw invalid("Subscription permissions are unavailable.");
            }
            const ok = room.setTrackSubscriptionPermissions(options.allowAll, options.allowedPeers);
            if (!ok)
                throw invalid("One or more target peers are not connected to this Room.");
        },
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
                // Where LiveKit subscribes by the join grant, what is in effect (LiveKit's own subscription, or the last accepted choice) stays until
                // a choice is accepted: a refused or lost call changes nothing. Elsewhere a replacement ends the previous selection at once.
                const keep = context.grant === true;
                if (!keep)
                    stop();
                const check = () => { scope.check(); if (disposed || context.closed())
                    throw invalid("RTC connection is closed."); };
                const promise = Promise.resolve().then(async () => {
                    let material;
                    let known, readingKeys = false;
                    const readKeys = async () => { if (context.accepted) {
                        readingKeys = true;
                        await context.accepted(scope);
                        readingKeys = false;
                        check();
                    } };
                    const prepare = () => { dataReaders.clear(); for (const id of [...selected])
                        if (!ids.includes(id))
                            selected.delete(id); };
                    try {
                        check();
                        const response = await context.update({ operationId: "updateRTCSubscriptions", path: { room_id: connection.roomId }, idempotencyKey: key, ...(settings.delegationId === undefined ? {} : { delegationId: settings.delegationId }), body: {
                                room_id: connection.roomId, app_session_id: connection.appSessionId, connection_id: connection.connectionId,
                                connection_generation: connection.generation, expected_policy_version: settings.expectedPolicyVersion, publication_ids: ids,
                            } }, scope);
                        material = response.data.subscription_material;
                        const data = response.data, deadline = Date.parse(material.expires_at), hard = Date.parse(data.authority_expires_at);
                        const renewableProfiles = ids.length > 0 && data.allowed_publications.every(target => target.profile === "audio.rtc.v1" || target.profile === "data.rtc.v1");
                        const mismatch = () => invalid("RTC subscription admission does not match the requested connection and publications.");
                        if (data.room_id !== connection.roomId || data.app_session_id !== connection.appSessionId || data.connection_id !== connection.connectionId ||
                            data.connection_generation !== connection.generation || data.participant_id !== connection.participantId ||
                            data.policy_version !== settings.expectedPolicyVersion + 1 || data.allowed_publications.length !== ids.length ||
                            data.allowed_publications.some((target, i) => target.publication_id !== ids[i]))
                            throw mismatch();
                        const next = Object.freeze({ roomId: data.room_id, appSessionId: data.app_session_id, connectionId: data.connection_id,
                            connectionGeneration: data.connection_generation, participantId: data.participant_id, policyVersion: data.policy_version,
                            effectivePolicyVersion: data.effective_policy_version, authorityExpiresAt: data.authority_expires_at,
                            updatedAt: data.updated_at, effectiveAt: data.effective_at,
                            allowedPublications: Object.freeze(data.allowed_publications.map(p => Object.freeze({ publicationId: p.publication_id,
                                generation: p.publication_generation, sourceId: p.source_id, signalId: p.signal_id, participantId: p.participant_id, profile: p.profile }))),
                        });
                        // Shown from here on, also where the material below cannot be used or the keys cannot be read: the server has accepted it, and the
                        // caller's next call has to name this version. An abort that came with the answer does not undo that.
                        const nextBindings = material.bindings.map(binding => ({ ...binding }));
                        if (keep) {
                            accepted = next;
                            known = { policy: next, bindings: nextBindings };
                        }
                        check();
                        if (!Number.isFinite(deadline) || deadline <= Date.now() || deadline > Date.parse(connection.expiresAt) ||
                            !Number.isFinite(hard) || deadline > hard || hard > Date.parse(connection.expiresAt) ||
                            (!renewableProfiles && deadline !== hard) || deadline - Date.now() > 65000)
                            throw mismatch();
                        if (keep) {
                            await readKeys();
                            if (deadline <= Date.now())
                                throw invalid("RTC subscription material is no longer valid for initial use.", connection.connectionId);
                            prepare();
                        }
                        policy = accepted = next;
                        bindings = nextBindings;
                        chosen = true;
                        held = false;
                        known = undefined;
                        // The admission's hard end is checked above for consistency only. Once installed, playback lasts until LiveKit ends
                        // it (LiveKit unsubscribes or disconnects on money exhaustion or revocation) or the caller changes or closes it.
                        firstUseExpires = deadline;
                        expires = Number.POSITIVE_INFINITY;
                        if (!keep && context.accepted) {
                            await context.accepted(scope);
                            check();
                        }
                        reconcile();
                        narrow();
                        reconcileGranted();
                        checkInitialUse();
                        check();
                        return policy;
                    }
                    catch (error) {
                        if (!keep || disposed || context.closed())
                            stop();
                        else {
                            if (known && !readingKeys) {
                                // The server accepted this set and its material cannot be used here. Ending who it does not name needs none; its bindings only say who is named.
                                prepare();
                                policy = known.policy;
                                bindings = known.bindings;
                                chosen = true;
                                held = true;
                                firstUseExpires = 0;
                                expires = Number.POSITIVE_INFINITY;
                                try {
                                    reconcile();
                                }
                                catch { /* the next event repeats it */ }
                            }
                            // The choice in effect (this one, if it was installed before a native call threw) still ends who it does not name.
                            try {
                                narrow();
                            }
                            catch { /* the next event repeats it */ }
                            try {
                                reconcileGranted();
                            }
                            catch {
                                releaseGranted();
                            }
                        }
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
                narrow();
                reconcileGranted();
                starting = room.startAudio();
            }
            catch (error) {
                current.dispose();
                playbackFailed();
                return Promise.reject(safeError(error, context.connection().connectionId));
            }
            const promise = current.race(starting).then(() => {
                current.check();
                if (disposed || context.closed())
                    throw invalid("RTC connection closed during playback activation.");
            }).catch(error => { playbackFailed(); throw safeError(error, context.connection().connectionId); })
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
                narrow();
                reconcileGranted();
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
            mutedPeers.clear();
            agentStates.dispose();
            wantedPlayback = false;
            pending?.scope.cancel();
            playback?.scope.cancel();
            stop();
            releaseGranted();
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
