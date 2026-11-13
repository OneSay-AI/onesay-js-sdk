import type { Room } from "livekit-client";
import type { RTCRuntime } from "./runtime.ts";
export declare function createNativeRoom(encryption?: NativeMediaKeys["options"]): Promise<Room>;
export type NativeMediaKeys = Readonly<{
    options: Readonly<{
        keyProvider: import("livekit-client").BaseKeyProvider;
        worker: Worker;
    }>;
    install(identity: string, keyIndex: number, material: Uint8Array<ArrayBuffer>): Promise<void>;
    dispose(): void;
}>;
export declare function prepareNativeMediaKeys(signal?: AbortSignal): Promise<NativeMediaKeys>;
export declare function adaptNativeRoom(room: Room, sdk: typeof import("livekit-client")): RTCRuntime;
export declare function preloadRTCRuntime(): void;
export declare function createRTCRuntime(encryption?: NativeMediaKeys["options"]): Promise<RTCRuntime>;
