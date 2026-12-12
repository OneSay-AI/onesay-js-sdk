import { OneSayError } from "../errors/onesay-error.ts";
import type { RTCMediaKeyEpoch } from "../generated/rtc-connections.ts";
export declare const MEDIA_KEY_RING_SIZE = 16;
export declare const MEDIA_KEY_ROTATION_TOPIC: "onesay.e2ee.rotate";
export declare const MEDIA_KEY_BACKOFF_MS: readonly number[];
export type RTCMediaKeyGenerationWire = Readonly<{
    key_generation: number;
    key_index: number;
    key: string;
}>;
export type RTCMediaKeySenderWire = Readonly<{
    publisher_identity: string;
    current_key?: RTCMediaKeyGenerationWire;
    keys?: readonly RTCMediaKeyEpoch[];
}>;
export type RTCMediaKeyReceiverWire = Readonly<{
    publication_id?: string;
    publisher_identity: string;
    current_key?: RTCMediaKeyGenerationWire;
    keys?: readonly RTCMediaKeyEpoch[];
}>;
export type RTCMediaKeysWireResource = Readonly<{
    connection_id: string;
    connection_generation: number;
    media_encryption: "e2ee";
    key_model?: "generation";
    root_version: string;
    issued_at: string;
    expires_at?: string;
    sender: RTCMediaKeySenderWire | null;
    receivers: readonly RTCMediaKeyReceiverWire[];
}>;
/** Installs one 32-byte key for a native participant identity and ring slot; owns and clears the bytes. */
export interface MediaKeyInstaller {
    install(identity: string, keyIndex: number, material: Uint8Array<ArrayBuffer>): Promise<void>;
}
export type MediaKeyControllerOptions = {
    connectionId: string;
    roomId: string;
    generation: number;
    /** Optional getter for this connection's private native identity (used only to ignore self-notices on subscribe-only connections). */
    localIdentity?: () => string;
    read(): Promise<RTCMediaKeysWireResource>;
    installer: MediaKeyInstaller;
    /** Called once on a non-retryable denial or backoff exhaustion; installed keys stay and the Room never disconnects. */
    failed?: (error: OneSayError) => void;
};
export interface MediaKeyController {
    refresh(): Promise<void>;
    onRotationNotice(payload: Uint8Array): void;
    onEncryptionError(participantIdentity?: string): void;
    onTrackSubscribed(publisherIdentity: string): void;
    onReconnected(): void;
    dispose(): void;
}
export declare function createMediaKeyController(options: MediaKeyControllerOptions): MediaKeyController;
