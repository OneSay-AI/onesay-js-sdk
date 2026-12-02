import type { ConnectGuestAgentCallOptions, GrantVisitorContentConsentOptions, GuestAgentCallSession, VisitorContentConsentResult, WithdrawVisitorContentConsentOptions } from "./guest-agent-call-types.ts";
interface AttachedMediaElementLike {
    muted?: boolean;
    volume?: number;
    srcObject?: unknown;
    pause?(): void;
    remove?(): void;
    addEventListener?(type: string, listener: () => void): void;
    removeEventListener?(type: string, listener: () => void): void;
}
interface RemoteAudioLike {
    readonly kind?: string;
    readonly attachedElements?: readonly AttachedMediaElementLike[];
    setVolume?(volume: number): void;
    attach?(): AttachedMediaElementLike;
    detach?(element: AttachedMediaElementLike): unknown;
}
interface RemotePublicationLike {
    readonly audioTrack?: RemoteAudioLike;
    readonly track?: RemoteAudioLike;
}
interface LocalPublicationLike {
    readonly isMuted?: boolean;
    mute?(): Promise<unknown>;
    unmute?(): Promise<unknown>;
}
interface ParticipantLike {
    readonly identity?: string;
    readonly attributes?: Readonly<Record<string, string>>;
    readonly audioTrackPublications?: ReadonlyMap<string, RemotePublicationLike>;
}
interface LocalParticipantLike {
    readonly identity?: string;
    readonly attributes?: Readonly<Record<string, string>>;
    readonly audioTrackPublications?: ReadonlyMap<string, LocalPublicationLike>;
    setMicrophoneEnabled(enabled: boolean, options?: Readonly<{
        deviceId?: Readonly<{
            exact: string;
        }>;
    }>, publishOptions?: Readonly<{
        red?: boolean;
    }>): Promise<LocalPublicationLike | undefined>;
}
interface GuestRoomLike {
    readonly canPlaybackAudio?: boolean;
    readonly localParticipant: LocalParticipantLike;
    readonly remoteParticipants: ReadonlyMap<string, ParticipantLike>;
    connect(url: string, token: string): Promise<void>;
    disconnect(): Promise<void>;
    startAudio(): Promise<void>;
    on(event: string, listener: (...args: unknown[]) => void): unknown;
    off(event: string, listener: (...args: unknown[]) => void): unknown;
}
interface GuestSdkSurface {
    readonly RoomEvent: Readonly<{
        Reconnecting: string;
        Reconnected: string;
        Disconnected: string;
        TrackSubscribed: string;
        TrackUnsubscribed: string;
        TrackUnmuted?: string;
        ParticipantDisconnected: string;
        ParticipantAttributesChanged: string;
    }>;
    readonly DisconnectReason: Readonly<{
        CLIENT_INITIATED: number;
        DUPLICATE_IDENTITY?: number;
        ROOM_DELETED: number;
        USER_REJECTED: number;
        ROOM_CLOSED?: number;
        JOIN_FAILURE?: number;
        PARTICIPANT_REMOVED?: number;
    }>;
    readonly ConnectionError?: unknown;
    readonly ConnectionErrorReason?: unknown;
}
export type GuestRoomRuntimeFactory = () => Promise<{
    room: GuestRoomLike;
    sdk: GuestSdkSurface;
}>;
/**
 * Grant visitor conversation content delivery consent directly from the guest seat
 * using the link's joinSecret and in-memory rejoinSecret (zero API keys, zero Authorization header).
 */
export declare function grantVisitorContentConsent(options: GrantVisitorContentConsentOptions): Promise<VisitorContentConsentResult>;
/**
 * Immediately withdraw visitor conversation content delivery consent directly from the guest seat
 * using the link's joinSecret and in-memory rejoinSecret (zero API keys, zero Authorization header).
 */
export declare function withdrawVisitorContentConsent(options: WithdrawVisitorContentConsentOptions): Promise<VisitorContentConsentResult>;
/** Internal entry point allowing deterministic runtime injection in unit tests. */
export declare function connectGuestAgentCallWithRuntime(options: ConnectGuestAgentCallOptions, runtimeFactory?: GuestRoomRuntimeFactory): Promise<GuestAgentCallSession>;
/**
 * Connect a guest browser directly to an AI Agent call with zero account login and zero API keys in the browser.
 * Supports customer-backend TokenSource providers (recommended) and direct call-link joining.
 */
export declare function connectGuestAgentCall(options: ConnectGuestAgentCallOptions): Promise<GuestAgentCallSession>;
export {};
