import type { RTCSubscribedAgentStateValue } from "./subscribed-agent-state.ts";
import type { RTCConnectionQuality } from "./quality.ts";
import type { RTCPeerId } from "./stock-data-types.ts";
export type RuntimeEvent = "Reconnecting" | "Reconnected" | "Disconnected" | "SignalReconnecting" | "TrackPublished" | "TrackUnpublished" | "TrackSubscribed" | "TrackUnsubscribed" | "ParticipantDisconnected" | "DataTrackPublished" | "DataTrackUnpublished";
export interface MicrophoneHandle {
    stop(): void;
    publish(bindingName?: string): Promise<void>;
    unpublish(): Promise<void>;
    mute(): Promise<void>;
    unmute(): Promise<void>;
}
export interface PlaybackHandle {
    attach(): HTMLMediaElement;
    detach(element: HTMLMediaElement): void;
}
export interface AudioPublicationHandle {
    readonly bindingName: string;
    readonly peerId?: RTCPeerId;
    readonly agentState: RTCSubscribedAgentStateValue;
    /** The publisher's kind is LiveKit's AGENT, as the server issued it (never a name, an attribute or metadata). Absent or unread: not an Agent. */
    readonly fromAgent?: boolean;
    readonly playback: PlaybackHandle | undefined;
    subscribe(enabled: boolean): void;
}
export type RuntimeDataFrame = {
    payload: Uint8Array<ArrayBuffer>;
    userTimestamp?: bigint;
};
export interface LocalDataTrackHandle {
    push(frame: RuntimeDataFrame): Promise<void>;
    flush(): Promise<void>;
    unpublish(): Promise<void>;
}
export interface DataPublicationHandle {
    readonly bindingName: string;
    readonly peerId?: RTCPeerId;
    subscribe(signal: AbortSignal, bufferSize: number): AsyncIterator<RuntimeDataFrame>;
}
/** Private identity by object equality, never an upstream object or authority. */
export interface PacketParticipantHandle {
    readonly packetParticipant: true;
}
export interface RuntimePacket {
    readonly payload: Uint8Array;
    readonly sender: PacketParticipantHandle;
    readonly peerId?: RTCPeerId;
    readonly topic: string | undefined;
    readonly reliable: boolean;
}
export type RuntimeStreamOptions = {
    topic: string;
    identities?: string[];
    totalBytes?: number;
    mimeType?: string;
    name?: string;
};
export type RuntimeStreamWriter<T> = {
    write(content: T): Promise<void>;
    close(): Promise<void>;
};
export type RuntimeStreamReader<T> = {
    readonly sender: PacketParticipantHandle;
    readonly peerId?: RTCPeerId;
    readonly info: {
        id: string;
        topic: string;
        mimeType: string;
        totalBytes?: number;
        name?: string;
    };
    iterate(signal: AbortSignal): AsyncIterator<T>;
};
/**
 * A participant change the native Room reported. The identity is private to the runtime and the presence projection and never leaves
 * the SDK; "changed" is any other event of the observed set, for the counts. A "left" event carries its public class and whether its
 * reason is final (CLIENT_INITIATED, ROOM_DELETED, USER_REJECTED); any other leave may be followed by the same identity again.
 */
export type RuntimePresenceEvent = {
    kind: "joined";
    identity: string;
} | {
    kind: "left";
    identity: string;
    reason: "left" | "removed" | "room_closed" | "other";
    final: boolean;
} | {
    kind: "moved";
} | {
    kind: "changed";
};
export type RuntimePresence = {
    participants: number;
    publishingAudio: number;
    localJoinOrder: number | null;
};
export type RuntimeRPCRequest = {
    readonly sender: PacketParticipantHandle;
    readonly peerId?: RTCPeerId;
    readonly payload: string;
    readonly timeoutMs: number;
};
export interface RTCRuntime {
    readonly connectionQuality: RTCConnectionQuality;
    onConnectionQualityChanged(listener: () => void): () => void;
    connect(url: string, token: string): Promise<void>;
    disconnect(): Promise<void>;
    /** Selected-mode only: the Room was constructed with issued-key encryption. */
    enableMediaEncryption(): Promise<void>;
    /** Server-origin reliable rotation notice on reserved topic "onesay.e2ee.rotate" (participant === undefined, <= 512 bytes). */
    onMediaKeyRotationNotice?(listener: (payload: Uint8Array) => void): () => void;
    /** Upstream LiveKit E2EE encryption/decryption error signal for bounded self-healing refresh. */
    onEncryptionError?(listener: (participantIdentity: string | undefined) => void): () => void;
    /** Upstream LiveKit TrackSubscribed signal carrying the remote publisher's native identity (for unknown-peer self-healing). */
    onTrackSubscribed?(listener: (publisherIdentity: string) => void): () => void;
    on(event: RuntimeEvent, listener: () => void): void;
    off(event: RuntimeEvent, listener: () => void): void;
    /** Rejects with `{ failure }`, the reason livekit-client's MediaDeviceFailure.getFailure gives (PermissionDenied, NotFound,
     * DeviceInUse, Other); no native message or object. */
    captureMicrophone(deviceId?: string): Promise<MicrophoneHandle>;
    audioPublications(publisherIdentity: string): readonly AudioPublicationHandle[];
    /** Every remote participant's audio publications: what a join token with canSubscribe plays. */
    remoteAudioPublications(): readonly AudioPublicationHandle[];
    /** Opaque session-scoped handles for currently connected remote peers. */
    listPeers?(): readonly RTCPeerId[];
    onPeersChanged?(listener: () => void): () => void;
    /** Resolves a live opaque peer handle to its private room identity inside the runtime boundary. */
    resolvePeerIdentity?(peer: RTCPeerId): string | undefined;
    peerAudioPublications?(peer: RTCPeerId): readonly AudioPublicationHandle[];
    setTrackSubscriptionPermissions?(allParticipantsAllowed: boolean, allowedPeers?: readonly RTCPeerId[]): boolean;
    onAgentStateChanged(listener: () => void): () => void;
    presence(): RuntimePresence;
    /** True while the native Room is in its own full reconnect. */
    reconnecting(): boolean;
    presentIdentity(identity: string): boolean;
    onPresenceEvent(listener: (event: RuntimePresenceEvent) => void): () => void;
    publishDataTrack(bindingName: string): Promise<LocalDataTrackHandle>;
    dataPublications(publisherIdentity: string): readonly DataPublicationHandle[];
    remoteDataPublications?(): readonly DataPublicationHandle[];
    startAudio(): Promise<void>;
    readonly canPlaybackAudio: boolean;
    packetIdentity(): string;
    packetParticipant(identity: string): PacketParticipantHandle | undefined;
    sendPacket(payload: Uint8Array<ArrayBuffer>, topic: string, identities: string[], reliable: boolean): Promise<void>;
    sendRoomPacket?(payload: Uint8Array<ArrayBuffer>, topic: string, reliable: boolean, identities?: string[]): Promise<void>;
    onPacket(listener: (packet: RuntimePacket) => void): () => void;
    sendText(text: string, options: RuntimeStreamOptions): Promise<void>;
    sendBytes(bytes: Uint8Array<ArrayBuffer>, options: RuntimeStreamOptions): Promise<void>;
    streamText(options: RuntimeStreamOptions): Promise<RuntimeStreamWriter<string>>;
    streamBytes(options: RuntimeStreamOptions): Promise<RuntimeStreamWriter<Uint8Array>>;
    onTextStream(topic: string, listener: (reader: RuntimeStreamReader<string>) => void): () => void;
    onByteStream(topic: string, listener: (reader: RuntimeStreamReader<Uint8Array>) => void): () => void;
    callRPC(method: string, identity: string, payload: string, timeoutMs: number): Promise<string>;
    registerRPC(method: string, handler: (request: RuntimeRPCRequest) => Promise<string>): () => void;
}
