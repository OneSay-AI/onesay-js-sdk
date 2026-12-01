import { OneSayError } from "../errors/onesay-error.ts";
import type { RTCMediaKeysResource } from "../generated/rtc-connections.ts";
export declare const MEDIA_KEY_EPOCH_MS = 30000;
export declare const MEDIA_KEY_RING_SIZE = 16;
/** Installs one 32-byte key for a native participant identity and ring slot; owns and clears the bytes. */
export interface MediaKeyInstaller {
    install(identity: string, keyIndex: number, material: Uint8Array<ArrayBuffer>): Promise<void>;
}
export type MediaKeyScheduleOptions = {
    connectionId: string;
    generation: number;
    read(): Promise<RTCMediaKeysResource>;
    installer: MediaKeyInstaller;
    /** Called once on a denial or when issued coverage lapses; installed keys stay and the session stays open. */
    failed(error: OneSayError): void;
    now?: () => number;
};
export interface MediaKeySchedule {
    refresh(): Promise<void>;
    start(): void;
    dispose(): void;
    readonly coveredUntil: number;
}
export declare function createMediaKeySchedule(options: MediaKeyScheduleOptions): MediaKeySchedule;
