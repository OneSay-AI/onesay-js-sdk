import type { RTCConnection } from "./client.ts";
import type { RTCSessionPackets } from "./packet-types.ts";
import { type PacketPolicyUpdate } from "./packets.ts";
import type { RTCRuntime } from "./runtime.ts";
/** Product packet composition. Local checks and signed mapping aid UX only;
 * actual original-instance authority, rate accounting and replay stay server-side. */
export declare function createSessionPackets(context: {
    room: RTCRuntime;
    connection: () => RTCConnection;
    closed: () => boolean;
    update: PacketPolicyUpdate;
}): {
    api: RTCSessionPackets;
    dispose(): void;
};
