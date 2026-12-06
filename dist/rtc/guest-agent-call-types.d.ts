import type { FetchTransport } from "../control/client.ts";
import type { RTCSubscribedAgentStateValue } from "./subscribed-agent-state.ts";
/** Visitor conversation content delivery consent states. */
export type VisitorContentConsentState = "denied" | "granted" | "withdrawn";
/** Decision passed when joining a call with an explicit content consent choice. */
export type VisitorContentConsentDecision = "granted" | "denied";
export interface VisitorContentConsentDecisionInput {
    readonly decision: VisitorContentConsentDecision;
    readonly noticeVersion?: string;
}
/** Monotonic live observation of the guest seat's content delivery consent state. */
export type GuestVisitorContentConsent = Readonly<{
    state: VisitorContentConsentState;
    epoch: number;
}>;
/** Result returned by direct-seat visitor content consent grant or withdraw calls. */
export type VisitorContentConsentResult = Readonly<{
    visitorContentConsentId: string;
    roomId: string;
    agentCallLinkId: string | null;
    purpose: "conversation.content_delivery";
    state: VisitorContentConsentState;
    consentEpoch: number;
    noticeVersion: string | null;
    grantedAt: string | null;
    withdrawnAt: string | null;
    updatedAt: string;
}>;
/**
 * Token material returned by a customer backend or a TokenSource-compatible provider.
 * Supports camelCase (TokenSourceResponseObject) and snake_case field shapes.
 */
export interface GuestAgentCallToken {
    readonly serverUrl?: string;
    readonly server_url?: string;
    readonly livekitUrl?: string;
    readonly livekit_url?: string;
    readonly participantToken?: string;
    readonly participant_token?: string;
    readonly accessToken?: string;
    readonly access_token?: string;
    readonly roomId?: string;
    readonly room_id?: string;
    readonly connectionId?: string;
    readonly connection_id?: string;
    readonly participantId?: string;
    readonly participant_id?: string;
    readonly agentCallLinkId?: string;
    readonly agent_call_link_id?: string;
    readonly expiresAt?: string;
    readonly expires_at?: string;
    readonly contentConsentState?: VisitorContentConsentState;
    readonly content_consent_state?: VisitorContentConsentState;
    readonly contentConsentEpoch?: number;
    readonly content_consent_epoch?: number;
}
export type GuestAgentCallTokenContext = Readonly<{
    attempt: number;
    rejoin: boolean;
    signal: AbortSignal;
}>;
export type GuestAgentCallTokenFunction = (context: GuestAgentCallTokenContext) => GuestAgentCallToken | Promise<GuestAgentCallToken>;
/** Structural TokenSource shape compatible with livekit-client TokenSource.custom / endpoint / literal. */
export interface GuestAgentCallTokenSourceLike {
    fetch(options?: Record<string, unknown>, force?: boolean): Promise<GuestAgentCallToken>;
}
export type GuestAgentCallTokenSource = GuestAgentCallTokenFunction | GuestAgentCallTokenSourceLike;
export type GuestAgentCallState = "connected" | "reconnecting" | "disconnected";
export type GuestAgentCallDisconnectReason = "client_initiated" | "room_deleted" | "room_closed" | "user_rejected" | "participant_removed" | "duplicate_identity" | "reconnect_exhausted" | "reconnect_refused" | "network_lost";
export interface GuestAgentCallReconnectOptions {
    /** Enable automatic full reconnect on non-intentional disconnect. Default: true. */
    readonly enabled?: boolean;
    /** Maximum number of full-reconnect attempts before stopping. Default: 12. */
    readonly maxAttempts?: number;
    /** Total elapsed window in milliseconds across full-reconnect attempts. Default: 90000. */
    readonly maxWindowMs?: number;
    /** Initial exponential-backoff delay in milliseconds. Default: 500. */
    readonly initialDelayMs?: number;
    /** Maximum exponential-backoff delay in milliseconds. Default: 5000. */
    readonly maxDelayMs?: number;
}
export type GuestAgentCallReconnectInfo = Readonly<{
    attempt: number;
    fullReconnect: boolean;
}>;
export interface GuestAgentCallCommonOptions {
    /** Optional provider invoked on full reconnects after non-intentional disconnects. */
    readonly rejoinTokenProvider?: GuestAgentCallTokenSource;
    /** Bounded exponential-backoff settings for automatic full reconnects. */
    readonly reconnect?: GuestAgentCallReconnectOptions;
    /** Capture and publish the browser microphone on connect (and re-enable after full reconnect). Default: false. */
    readonly publishMicrophone?: boolean;
    /** Optional explicit microphone deviceId when publishing the browser microphone. */
    readonly microphoneDeviceId?: string;
    /** Initial local mute state for subscribed remote Agent audio playback. Default: false. */
    readonly initialAgentAudioMuted?: boolean;
    /** Optional AbortSignal to cancel initial connection or an in-flight reconnect loop. */
    readonly signal?: AbortSignal;
    /** Optional timeout in milliseconds for HTTP join and token requests. Default: 15000. */
    readonly timeoutMs?: number;
    /** Optional options object forwarded to a TokenSource-like object's fetch method. */
    readonly tokenSourceOptions?: Readonly<Record<string, unknown>>;
    /** Optional Fetch transport override. */
    readonly fetch?: FetchTransport;
    /** Lifecycle callbacks (listener errors are isolated). */
    readonly onStateChanged?: (state: GuestAgentCallState) => void;
    readonly onReconnecting?: (info: GuestAgentCallReconnectInfo) => void;
    readonly onReconnected?: (info: GuestAgentCallReconnectInfo) => void;
    readonly onDisconnected?: (reason: GuestAgentCallDisconnectReason) => void;
    readonly onContentConsentChanged?: (consent: GuestVisitorContentConsent) => void;
}
export interface GuestAgentCallTokenSourceModeOptions extends GuestAgentCallCommonOptions {
    /** Customer-backend token provider (recommended: keeps API credentials off the browser). */
    readonly tokenSource: GuestAgentCallTokenSource;
    readonly baseUrl?: never;
    readonly joinSecret?: never;
    readonly displayName?: never;
    readonly rejoinSecret?: never;
    readonly visitorContentConsent?: never;
    readonly protocolDigest?: never;
    readonly idempotencyKey?: never;
}
export interface GuestAgentCallDirectModeOptions extends GuestAgentCallCommonOptions {
    readonly tokenSource?: never;
    /** Regional API base URL supplied by runtime configuration (for example https://api.onesay.com/v1). */
    readonly baseUrl: string;
    /** 43-character base64url call link secret (kept strictly in memory). */
    readonly joinSecret: string;
    /** Display-only guest name (1 to 64 characters; never used as participant identity). */
    readonly displayName: string;
    /** Optional 43-character base64url rejoin secret from an earlier first join (kept strictly in memory). */
    readonly rejoinSecret?: string;
    /** Optional initial visitor content delivery consent decision. */
    readonly visitorContentConsent?: VisitorContentConsentDecisionInput;
    /** Optional 64-hex contract protocol digest sent in OneSay-Registry-Digest when declaring a protocol view. */
    readonly protocolDigest?: string;
    /** Optional idempotency key for the initial join request. */
    readonly idempotencyKey?: string;
}
export type ConnectGuestAgentCallOptions = GuestAgentCallTokenSourceModeOptions | GuestAgentCallDirectModeOptions;
export interface VisitorContentConsentRequestOptions {
    readonly baseUrl: string;
    readonly joinSecret: string;
    readonly rejoinSecret: string;
    readonly protocolDigest?: string | undefined;
    readonly idempotencyKey?: string | undefined;
    readonly timeoutMs?: number | undefined;
    readonly signal?: AbortSignal | undefined;
    readonly fetch?: FetchTransport | undefined;
}
export interface GrantVisitorContentConsentOptions extends VisitorContentConsentRequestOptions {
    readonly noticeVersion?: string | undefined;
}
export type WithdrawVisitorContentConsentOptions = VisitorContentConsentRequestOptions;
export interface SessionConsentMutationOptions {
    readonly idempotencyKey?: string;
    readonly protocolDigest?: string;
    readonly timeoutMs?: number;
    readonly signal?: AbortSignal;
}
export interface SessionGrantConsentOptions extends SessionConsentMutationOptions {
    readonly noticeVersion?: string;
}
export interface GuestAgentCallSession {
    readonly state: GuestAgentCallState;
    readonly roomId: string | null;
    readonly connectionId: string | null;
    readonly participantId: string | null;
    readonly agentCallLinkId: string | null;
    readonly canPlaybackAudio: boolean;
    readonly microphoneEnabled: boolean;
    readonly microphoneMuted: boolean;
    readonly contentConsent: GuestVisitorContentConsent;
    readonly agentState: RTCSubscribedAgentStateValue;
    isAgentAudioMuted(): boolean;
    setAgentAudioMuted(muted: boolean): void;
    enableAudioPlayback(): Promise<void>;
    setMicrophoneEnabled(enabled: boolean, options?: Readonly<{
        deviceId?: string;
    }>): Promise<void>;
    setMicrophoneMuted(muted: boolean): Promise<void>;
    onStateChanged(listener: (state: GuestAgentCallState) => void): () => void;
    onContentConsentChanged(listener: (consent: GuestVisitorContentConsent) => void): () => void;
    onAgentStateChanged(listener: (state: RTCSubscribedAgentStateValue) => void): () => void;
    grantContentConsent(options?: SessionGrantConsentOptions): Promise<VisitorContentConsentResult>;
    withdrawContentConsent(options?: SessionConsentMutationOptions): Promise<VisitorContentConsentResult>;
    close(): Promise<void>;
}
