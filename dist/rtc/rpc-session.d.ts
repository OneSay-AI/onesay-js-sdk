import type { RTCPacketPolicy, RTCSessionRPC } from "./packet-types.ts";
import type { PacketParticipantHandle, RTCRuntime } from "./runtime.ts";
/** Local UX bounds only. The server enforces the original sender/receiver
 * policy. Native RPC owns IDs, routing, framing, correlation and transport.
 * There is no Action execution authority in a client handler or payload. */
export declare function createSessionRPC(context: {
    room: RTCRuntime;
    policy: () => RTCPacketPolicy | null;
    expires: () => number;
    sendIdentity: (participantId: string) => string | undefined;
    sourceParticipant: (sender: PacketParticipantHandle) => string | undefined;
}): {
    api: RTCSessionRPC;
    clear: () => void;
    dispose(): void;
};
