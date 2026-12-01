import type { RTCSubscribedAgentState } from "./subscribed-agent-state.ts";
import type { RTCMutationOptions, RTCOperationOptions } from "./client.ts";
import type { RTCPeerId } from "./stock-data-types.ts";
export type RTCTrackSubscriptionPermissionsOptions = {
    /** When true, every participant in the Room may subscribe to this participant's published tracks. */
    allowAll: boolean;
    /** Explicit peers permitted to subscribe to this participant's published tracks when allowAll is false. */
    allowedPeers?: readonly RTCPeerId[];
};
/** Accepted server intent. Playback does not advance effectivePolicyVersion. */
export type RTCSubscriptionPolicy = Readonly<{
    roomId: string;
    appSessionId: string;
    connectionId: string;
    connectionGeneration: number;
    participantId: string;
    policyVersion: number;
    effectivePolicyVersion: number | null;
    authorityExpiresAt: string;
    updatedAt: string;
    effectiveAt: string | null;
    allowedPublications: ReadonlyArray<Readonly<{
        publicationId: string;
        generation: number;
        sourceId: string;
        signalId: string;
        participantId: string;
        profile: "audio.rtc.v1" | "data.rtc.v1";
    }>>;
}>;
export type RTCSetSubscriptionsOptions = RTCMutationOptions & {
    /** Replaces the whole desired set of the other participants' publications; [] stops them all. Where the join token lets LiveKit subscribe
     * this session, an Agent's audio is not affected. Maximum eight. */
    publicationIds: readonly string[];
    /** Zero creates the first policy; subsequent updates use the accepted version. */
    expectedPolicyVersion: number;
};
export interface RTCAudioSubscriptions {
    /** @deprecated Use default autoSubscribe and setPeerSubscribed() for local per-peer control with zero Control calls. */
    readonly subscriptionPolicy: RTCSubscriptionPolicy | null;
    /** Local browser observation for UX only, never a permission. */
    readonly playbackEnabled: boolean;
    /** Untrusted, low-frequency native UI observations for currently selected
     * audio publications only. Missing/ambiguous/non-Agent native mappings are
     * unknown. Never proves execution authority, model activity or remote hearing.
     * With a join token that carries canSubscribe, LiveKit's own subscription delivers the Agent's voice with no setSubscriptions;
     * each such Agent output is listed too, with an empty publicationId and sourceId and generation 0 (LiveKit's subscription names no
     * OneSay publication; read client.rtc.agents.get for it). */
    readonly agentStates: readonly RTCSubscribedAgentState[];
    /** Changes only; read agentStates initially. At most32 listeners, one native
     * observer, coalesced microtask delivery. Session close releases observers. */
    onAgentStatesChanged(listener: (states: readonly RTCSubscribedAgentState[]) => void): () => void;
    /** Enables or disables local subscription to one remote peer's audio tracks directly on the media runtime (zero Control calls). */
    setPeerSubscribed(peer: RTCPeerId, subscribed: boolean): void;
    /** Controls which peers may subscribe to this participant's published tracks directly on the media runtime (zero Control calls). */
    setTrackSubscriptionPermissions(options: RTCTrackSubscriptionPermissionsOptions): void;
    /** @deprecated Use default autoSubscribe and setPeerSubscribed() for local subscription control with zero Control calls.
     * Where the join token carries canSubscribe, LiveKit subscribes everything at the join; after an accepted call, of the other participants
     * only what was named is received, and an Agent's audio is not affected. Where it does not, only the publications the
     * server accepted are received; it does not accept the publication of an Agent started in the Room today. Pass your own idempotencyKey: after a
     * lost answer, repeat the call at once with the same key and version (answered for about 45 seconds, 60 for an empty set); later, use a new key and
     * the version subscriptionPolicy shows and, if it is refused with resource_state_invalid, another new key and that version plus one, with a new confirmation. */
    setSubscriptions(options: RTCSetSubscriptionsOptions): Promise<RTCSubscriptionPolicy>;
    /** Call directly from a user gesture where browser playback policy requires it. A refused activation ends no subscription of a
     * canSubscribe join: call it again. Elsewhere it ends the selection. */
    enablePlayback(options?: RTCOperationOptions): Promise<void>;
}
