import type { RTCSubscribedAgentState } from "./subscribed-agent-state.ts";
import type { RTCOperationOptions } from "./client.ts";
import type { RTCPeerId } from "./stock-data-types.ts";
export type RTCTrackSubscriptionPermissionsOptions = {
    /** When true, every participant in the Room may subscribe to this participant's published tracks. */
    allowAll: boolean;
    /** Explicit peers permitted to subscribe to this participant's published tracks when allowAll is false. */
    allowedPeers?: readonly RTCPeerId[];
};
export interface RTCAudioSubscriptions {
    /** Local browser observation for UX only, never a permission. */
    readonly playbackEnabled: boolean;
    /** Untrusted, low-frequency native UI observations for currently subscribed Agent audio tracks.
     * Never proves execution authority, model activity or remote hearing. LiveKit's own subscription names no
     * OneSay publication, so each entry has an empty publicationId and sourceId and generation 0 (read client.rtc.agents.get for the execution). */
    readonly agentStates: readonly RTCSubscribedAgentState[];
    /** Changes only; read agentStates initially. At most 32 listeners, one native
     * observer, coalesced microtask delivery. Session close releases observers. */
    onAgentStatesChanged(listener: (states: readonly RTCSubscribedAgentState[]) => void): () => void;
    /** Enables or disables local subscription to one remote peer's audio tracks directly on the media runtime (zero Control calls). */
    setPeerSubscribed(peer: RTCPeerId, subscribed: boolean): void;
    /** Controls which peers may subscribe to this participant's published tracks directly on the media runtime (zero Control calls). */
    setTrackSubscriptionPermissions(options: RTCTrackSubscriptionPermissionsOptions): void;
    /** Call directly from a user gesture where browser playback policy requires it. A refused activation ends no subscription: call it again. */
    enablePlayback(options?: RTCOperationOptions): Promise<void>;
}
