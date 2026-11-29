import type { BrowserAuthConfig } from "../auth/token-provider.ts";
import { type FetchTransport } from "../control/client.ts";
import type { SdkEnvironment } from "../generated/sdk-contract.ts";
import type { RTCAudioSession, RTCPublication } from "./publication-types.ts";
import type { RTCSetSubscriptionsOptions } from "./subscription-types.ts";
import type { RTCAgents } from "./agent-types.ts";
import type { RTCPackets, RTCSessionPackets } from "./packet-types.ts";
import type { RTCDataTracks } from "./data-track-types.ts";
import { type RTCConnectionQuality } from "./quality.ts";
import { type RTCParticipantLeftReason, type RTCRoomPresence } from "./presence.ts";
/** These are server observations for UX, never client authority. No native material is returned. */
export type RTCConnection = Readonly<{
    connectionId: string;
    roomId: string;
    participantId: string;
    appSessionId: string;
    generation: number;
    state: "prepared" | "active" | "revoking" | "revoked" | "closed";
    expiresAt: string;
    revokedAt: string | null;
}>;
export type RTCSessionState = "connected" | "reconnecting" | "closed";
export type RTCOperationOptions = {
    signal?: AbortSignal;
    timeoutMs?: number;
};
export type RTCMutationOptions = RTCOperationOptions & {
    idempotencyKey?: string;
    /** Exact operation selector only. Requires the original Consent-bound key;
     * it supplies no identity or permission and is not inherited by other actions. */
    delegationId?: string;
};
export type RTCConnectOptions = RTCMutationOptions & {
    roomId: string;
    appSessionId: string;
    /** Accept this complete policy before native join, using a distinct mutation
     * key and the enclosing connect deadline/signal. Omit for join-only behavior. */
    initialSubscriptions?: Pick<RTCSetSubscriptionsOptions, "publicationIds" | "expectedPolicyVersion" | "idempotencyKey" | "delegationId">;
    /** Select end-to-end audio frame encryption for this connection. The platform
     * issues the keys and can decrypt; this is not zero-knowledge encryption.
     * Unsupported browsers fail before admission; there is no unencrypted fallback. */
    mediaEncryption?: "e2ee";
};
export interface RTCSession {
    readonly state: RTCSessionState;
    /** Local native lifecycle for UI only. Changes are delivered after native
     * event handlers; synchronous transitions may coalesce to the latest state.
     * Read state for the initial value. At most 32 listeners; close delivers its
     * final local state then releases listeners. This is not effective revocation
     * or proof of native cleanup. Listener errors cannot affect the session. */
    onStateChanged(listener: (state: RTCSessionState) => void): () => void;
    /** Local native observation for UI only, never health, permission or Agent
     * authority. Unknown while reconnecting or closed. */
    readonly connectionQuality: RTCConnectionQuality;
    /** Changes only (read connectionQuality for the initial value). At most 32
     * listeners; exceptions are isolated. Close removes all subscriptions. */
    onConnectionQualityChanged(listener: (quality: RTCConnectionQuality) => void): () => void;
    /** Preview; may change before it is stable. Who is in the Room as this native session observes it: counts and this participant's
     * join order only, never an identity, native id, permission or presence proof. Zero while closed. */
    readonly presence: RTCRoomPresence;
    /** Preview. Changes only (read presence for the initial value), delivered after the native call that caused them; at most 32
     * listeners; exceptions are isolated; close releases them. */
    onPresenceChanged(listener: (presence: RTCRoomPresence) => void): () => void;
    /** Preview. Another participant left the Room, by its classified reason, observed while a listener is registered. A leave whose
     * reason is CLIENT_INITIATED, ROOM_DELETED or USER_REJECTED is reported at once. Any other leave is reported, by its class, only if the
     * same identity is still missing five seconds later. The participants this session's own full reconnect or a room move unwinds are not
     * reported. At most 32 listeners; exceptions are isolated; close releases them. */
    onParticipantLeft(listener: (reason: RTCParticipantLeftReason) => void): () => void;
    readonly audio: RTCAudioSession;
    readonly dataTracks: RTCDataTracks;
    readonly packets: RTCSessionPackets;
    readonly connection: RTCConnection;
    /** autoSubscribe: LiveKit subscribes this session to every member's audio by its join grant (a
     * voice room member, an Agent conversation's caller), as in LiveKit's own clients; no setSubscriptions is needed. A view of the
     * token only, never a permission. */
    readonly capabilities: Readonly<{
        audio: boolean;
        dataPackets: boolean;
        dataTracks: boolean;
        e2ee: boolean;
        autoSubscribe: boolean;
    }>;
    /** Hangs up: LiveKit's own disconnect, with no server request and no Consent (as in LiveKit's own clients). The server learns of it
     * from LiveKit's participant_left and ends the connection when the participant has not reconnected within about a minute. Returns
     * the last connection snapshot read, not refreshed (its state may still be active); options are accepted for compatibility and
     * unused. To end another connection, use RTCClient.revoke. */
    close(options?: RTCMutationOptions): Promise<RTCConnection>;
    refresh(options?: RTCOperationOptions): Promise<RTCConnection>;
}
export interface RTCClient {
    readonly agents: RTCAgents;
    readonly packets: RTCPackets;
    connect(options: RTCConnectOptions): Promise<RTCSession>;
    endPublication(roomId: string, publicationId: string, options?: RTCMutationOptions): Promise<RTCPublication>;
    get(connectionId: string, options?: RTCOperationOptions): Promise<RTCConnection>;
    revoke(connectionId: string, options?: RTCMutationOptions): Promise<RTCConnection>;
}
export type RTCClientOptions = {
    environment: SdkEnvironment;
    tokenProvider: BrowserAuthConfig["tokenProvider"];
    fetch?: FetchTransport;
};
/** Internal composition entry: package consumers use OneSayClient.rtc. */
export declare function createRTCClient(options: RTCClientOptions): RTCClient;
