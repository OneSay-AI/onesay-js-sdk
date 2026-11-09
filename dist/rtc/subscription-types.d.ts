import type { RTCSubscribedAgentState } from "./subscribed-agent-state.ts";
import type { RTCMutationOptions, RTCOperationOptions } from "./client.ts";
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
    /** Replaces the whole desired set; [] disables all reception. Maximum eight. */
    publicationIds: readonly string[];
    /** Zero creates the first policy; subsequent updates use the accepted version. */
    expectedPolicyVersion: number;
};
export interface RTCAudioSubscriptions {
    readonly subscriptionPolicy: RTCSubscriptionPolicy | null;
    /** Local browser observation for UX only, never a permission. */
    readonly playbackEnabled: boolean;
    /** Untrusted, low-frequency native UI observations for currently selected
     * audio publications only. Missing/ambiguous/non-Agent native mappings are
     * unknown. Never proves execution authority, model activity or remote hearing. */
    readonly agentStates: readonly RTCSubscribedAgentState[];
    /** Changes only; read agentStates initially. At most32 listeners, one native
     * observer, coalesced microtask delivery. Session close releases observers. */
    onAgentStatesChanged(listener: (states: readonly RTCSubscribedAgentState[]) => void): () => void;
    setSubscriptions(options: RTCSetSubscriptionsOptions): Promise<RTCSubscriptionPolicy>;
    /** Call directly from a user gesture where browser playback policy requires it. */
    enablePlayback(options?: RTCOperationOptions): Promise<void>;
}
