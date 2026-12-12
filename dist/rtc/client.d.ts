import type { BrowserAuthConfig } from "../auth/token-provider.ts";
import { type ContractProtocolOptions } from "../control/contract-protocol.ts";
import { type SdkRegion } from "../control/region.ts";
import { type FetchTransport } from "../control/client.ts";
import type { SdkEnvironment } from "../generated/sdk-contract.ts";
import type { RTCAudioSession, RTCPublication } from "./publication-types.ts";
import type { RTCAgents } from "./agent-types.ts";
import type { RTCDataTracks } from "./data-track-types.ts";
import { type RTCConnectionQuality } from "./quality.ts";
import { type RTCParticipantLeftReason, type RTCRoomPresence } from "./presence.ts";
import type { RTCPeerId, RTCSessionData } from "./stock-data-types.ts";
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
    signal?: AbortSignal | undefined;
    timeoutMs?: number | undefined;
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
    /** Optional microphone Source identifier covered at connection admission (requires contractProtocol 2 or later). */
    microphoneSourceId?: string;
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
    /** Opaque session-scoped handles for currently connected remote peers; empty while closed. */
    readonly peers: readonly RTCPeerId[];
    /** Changes only (read peers for the initial list), microtask-coalesced; at most 32 listeners, isolated errors, released on close. */
    onPeersChanged(listener: (peers: readonly RTCPeerId[]) => void): () => void;
    readonly audio: RTCAudioSession;
    /** Token-authorized direct Room data packets, streams and RPC with zero Control calls after join. */
    readonly data: RTCSessionData;
    readonly dataTracks: RTCDataTracks;
    readonly connection: RTCConnection;
    /** Public identifier of the microphone publication covered at connection admission, or null when none was prepared. */
    readonly microphonePublicationId: string | null;
    /** Client-side capability views read from the join response and join token (never authority).
     * autoSubscribe: LiveKit subscribes this session to every member's audio by its join grant.
     * canPublishMicrophone / canPublishData: whether the join token permits direct microphone or data publishing. */
    readonly capabilities: Readonly<{
        audio: boolean;
        dataPackets: boolean;
        dataTracks: boolean;
        e2ee: boolean;
        autoSubscribe: boolean;
        canPublishMicrophone: boolean;
        canPublishData: boolean;
    }>;
    /** Hangs up: LiveKit's own disconnect, with no server request and no Consent (as in LiveKit's own clients). The server learns of it
     * from LiveKit's participant_left and ends the connection when the participant has not reconnected within about a minute. Returns
     * the last connection snapshot read, not refreshed (its state may still be active); options are accepted for compatibility and
     * unused. To end another connection, use RTCClient.revoke. */
    close(options?: RTCMutationOptions): Promise<RTCConnection>;
}
/** A connection Control has admitted for this browser that has not joined the Room yet (RTCClient.prepare): LiveKit's token stage,
 * before its Room.connect. Decide what must be decided before the join here (for example an Agent on the covered microphone
 * publication), then join() once. The admitted material stays inside the SDK; its join token's own lifetime bounds the join, judged by
 * LiveKit, never by this browser's clock. */
export interface RTCPreparedConnection {
    readonly connection: RTCConnection;
    /** As RTCSession.microphonePublicationId: the microphone publication covered at admission, or null when none was prepared. */
    readonly microphonePublicationId: string | null;
    /** The join token's grants as the session's capabilities will report them (client-side views, never authority), known before the join:
     * whether LiveKit will subscribe the session to the Room's audio and let it publish the microphone or data. */
    readonly grants: Readonly<{
        autoSubscribe: boolean;
        canPublishMicrophone: boolean;
        canPublishData: boolean;
    }>;
    /** Joins the Room with the admitted material (LiveKit's Room.connect) and returns the session, exactly as connect() would have. Every
     * call returns the same join; after discard() it is refused. prepare()'s signal and timeoutMs still apply; the deadline paused while
     * the connection waited for this call. */
    join(): Promise<RTCSession>;
    /** Drops the admitted material without joining: local only, no request. The server's connection stays revocable with revoke(). */
    discard(): void;
}
export interface RTCClient {
    readonly agents: RTCAgents;
    connect(options: RTCConnectOptions): Promise<RTCSession>;
    /** Admission only: createRTCConnection (with its preparation waits) and the checks of its answer, as connect() does them, without
     * joining. connect() is prepare() then join(). */
    prepare(options: RTCConnectOptions): Promise<RTCPreparedConnection>;
    endPublication(roomId: string, publicationId: string, options?: RTCMutationOptions): Promise<RTCPublication>;
    get(connectionId: string, options?: RTCOperationOptions): Promise<RTCConnection>;
    revoke(connectionId: string, options?: RTCMutationOptions): Promise<RTCConnection>;
}
export type RTCClientOptions = ContractProtocolOptions & {
    environment?: SdkEnvironment | undefined;
    region?: SdkRegion | undefined;
    tokenProvider: BrowserAuthConfig["tokenProvider"];
    fetch?: FetchTransport | undefined;
};
/** Internal composition entry: package consumers use OneSayClient.rtc. */
export declare function createRTCClient(options: RTCClientOptions): RTCClient;
