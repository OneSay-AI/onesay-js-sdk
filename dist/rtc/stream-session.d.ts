import type { RTCPacketPolicy, RTCSessionStreams } from "./packet-types.ts";
import type { PacketParticipantHandle, RTCRuntime } from "./runtime.ts";
/** This component owns only bounded local UX and cancellation. The existing
 * packet owner supplies the original policy/material mapping and invalidation.
 * LiveKit owns all stream framing, ordering, buffering and retransmission. */
export declare function createSessionStreams(context: {
    room: RTCRuntime;
    policy: () => RTCPacketPolicy | null;
    expires: () => number;
    sendIdentity: (participantId: string) => string | undefined;
    sourceParticipant: (sender: PacketParticipantHandle) => string | undefined;
}): {
    api: Readonly<RTCSessionStreams>;
    clear: () => void;
    dispose(): void;
};
