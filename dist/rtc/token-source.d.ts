import { type TokenProvider } from "../auth/token-provider.ts";
import { BrowserControlClient, type FetchTransport } from "../control/client.ts";
import { type SdkEnvironment } from "../generated/sdk-contract.ts";
import type { GuestVisitorContentConsent, VisitorContentConsentDecisionInput } from "./guest-agent-call-types.ts";
/** Stock LiveKit TokenSourceResponse-compatible payload returned by createOneSayTokenSource(). */
export type OneSayTokenSourceResponse = Readonly<{
    serverUrl: string;
    participantToken: string;
    participantName?: string;
    roomName?: string;
}>;
/** Structural LiveKit TokenSourceFetchOptions subset accepted by fetch(). */
export interface OneSayTokenSourceFetchOptions {
    readonly roomName?: string | undefined;
    readonly participantName?: string | undefined;
    readonly participantIdentity?: string | undefined;
    readonly participantMetadata?: string | undefined;
    readonly participantAttributes?: Readonly<Record<string, string>> | undefined;
    readonly agentName?: string | undefined;
    readonly agentMetadata?: string | undefined;
    readonly deployment?: string | undefined;
    readonly signal?: AbortSignal | undefined;
    readonly idempotencyKey?: string | undefined;
}
/** Non-secret metadata captured from the most recent OneSay pre-join admission. */
export type OneSayTokenSourceAdmission = Readonly<{
    mode: "guest" | "authenticated" | "device";
    roomId: string | null;
    connectionId: string | null;
    participantId: string | null;
    appSessionId: string | null;
    agentCallLinkId: string | null;
    publicationId: string | null;
    expiresAt: string | null;
    consent: GuestVisitorContentConsent | null;
    hasRejoinSecret: boolean;
}>;
export interface OneSayGuestTokenSourceOptions {
    readonly mode: "guest";
    readonly baseUrl: string;
    readonly joinSecret: string;
    readonly displayName: string;
    readonly rejoinSecret?: string | undefined;
    readonly visitorContentConsent?: VisitorContentConsentDecisionInput | undefined;
    readonly protocolDigest?: string | undefined;
    readonly idempotencyKey?: string | undefined;
    readonly timeoutMs?: number | undefined;
    readonly fetch?: FetchTransport | undefined;
}
export interface OneSayAuthenticatedTokenSourceOptions {
    readonly mode: "authenticated";
    readonly roomId: string;
    readonly appSessionId: string;
    readonly control?: BrowserControlClient | undefined;
    readonly environment?: SdkEnvironment | undefined;
    readonly baseUrl?: string | undefined;
    readonly token?: string | undefined;
    readonly tokenProvider?: TokenProvider | undefined;
    readonly microphoneSourceId?: string | undefined;
    readonly mediaEncryption?: "e2ee" | undefined;
    readonly delegationId?: string | undefined;
    readonly protocolDigest?: string | undefined;
    readonly idempotencyKey?: string | undefined;
    readonly timeoutMs?: number | undefined;
    readonly maxPrepareAttempts?: number | undefined;
    readonly fetch?: FetchTransport | undefined;
}
export interface OneSayDeviceTokenSourceOptions {
    readonly mode: "device";
    readonly baseUrl: string;
    readonly deviceId: string;
    readonly token?: string | undefined;
    readonly tokenProvider?: TokenProvider | undefined;
    readonly agentProfile?: string | undefined;
    readonly sourceId?: string | undefined;
    /** Device principals bind contract protocol via capability report and token exchange, never via header. */
    readonly protocolDigest?: never;
    readonly idempotencyKey?: string | undefined;
    readonly timeoutMs?: number | undefined;
    readonly maxPrepareAttempts?: number | undefined;
    readonly fetch?: FetchTransport | undefined;
}
export type OneSayTokenSourceOptions = OneSayGuestTokenSourceOptions | OneSayAuthenticatedTokenSourceOptions | OneSayDeviceTokenSourceOptions;
export interface OneSayTokenSource {
    fetch(requestOptions?: OneSayTokenSourceFetchOptions, force?: boolean): Promise<OneSayTokenSourceResponse>;
    clearSecrets(): void;
    getLastAdmission(): OneSayTokenSourceAdmission | null;
    getRejoinSecret(): string | null;
}
/** Creates a stock LiveKit-compatible TokenSource backed by OneSay pre-join admission. */
export declare function createOneSayTokenSource(options: OneSayTokenSourceOptions): OneSayTokenSource;
