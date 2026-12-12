import type { Room } from "livekit-client";
import type { RTCRuntime } from "./runtime.ts";
import { OneSayError } from "../errors/onesay-error.ts";
export declare const MEDIA_KEY_ROTATION_TOPIC: "onesay.e2ee.rotate";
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
/**
 * A server's refusal of the join, read from livekit-client 2.22.3's own ConnectionError (src/room/errors.ts:39-48, 132-160), or
 * undefined for every other failure, which client.ts reports as client_network_unavailable, retryable.
 *
 * Refusals are reasons upstream's own join and resume never retry (src/room/RTCEngine.ts:421-439, src/api/SignalClient.ts:114-126,
 * src/room/Room.ts:909-913): NotAllowed, the validate answer 401 or 403 (SignalClient.ts:1296-1301) or 404 "requested room does not
 * exist" (1289-1292), and a LeaveRequest
 * whose protocol DisconnectReason (ConnectionError.leaveRequest's context, errors.ts:147) refuses this join: JOIN_FAILURE (the answer
 * of a join the server cannot accept, as OneSay's native policy refuses a denied join), PARTICIPANT_REMOVED, USER_REJECTED
 * (upstream's own DisconnectReason for NotAllowed, src/room/utils.ts:782-783), ROOM_DELETED and ROOM_CLOSED. Every other leave
 * reason (SERVER_SHUTDOWN, SIGNAL_CLOSE, MIGRATION, ...), ServerUnreachable, Timeout, WebSocket, InternalError, ServiceNotFound and
 * Cancelled stay retryable: a later attempt can pass. The upstream message is not passed on (it may carry the server URL).
 */
export declare function joinRefusal(error: unknown, sdk: Pick<typeof import("livekit-client"), "ConnectionError" | "ConnectionErrorReason" | "DisconnectReason">): OneSayError | undefined;
export declare function adaptNativeRoom(room: Room, sdk: typeof import("livekit-client")): RTCRuntime;
export declare function preloadRTCRuntime(): void;
export declare function createRTCRuntime(encryption?: NativeMediaKeys["options"]): Promise<RTCRuntime>;
