import type { RTCRuntime } from "./runtime.ts";
/**
 * Preview. Who is in this session's Room, as the native session observes it: counts and the local join order only. It is a local UI
 * observation, never permission, presence proof or authority, and it names no participant, identity or native id. Its shape may change
 * before it is stable.
 */
export type RTCRoomPresence = Readonly<{
    /** Participants in the Room, this one included; 0 while closed. */
    participants: number;
    /** Participants (this one included) with a published microphone track. */
    publishingAudio: number;
    /** This participant's 0-based place by join time (ties by an order the native session keeps stable); null before it is known. */
    localJoinOrder: number | null;
}>;
/** Preview. Why another participant left, in four classes; "other" also covers a leave without a reason that did not come back. */
export type RTCParticipantLeftReason = "left" | "removed" | "room_closed" | "other";
/**
 * Preview. The time a participant whose leave is not final has to come back with the same identity before it counts as gone: every
 * leave but CLIENT_INITIATED, ROOM_DELETED and USER_REJECTED, and a participant this session's own full reconnect unwound and did not
 * find again. A browser whose resume failed joins again with its identity, and a server restart reconnects everyone.
 */
export declare const RTC_PRESENCE_REJOIN_GRACE_MS = 5000;
/**
 * The session's room presence. The native runtime forwards the Room's participant and track events; this file keeps no participant
 * list of its own and reads counts from the runtime each time. Departure rule, as livekit-agents 1.8.11 RoomIO
 * (voice/room_io/room_io.py:457-478, types.py:17-21) treats its linked participant: a leave with a final reason (CLIENT_INITIATED,
 * ROOM_DELETED, USER_REJECTED) is a departure at once. Any other leave, with or without a reason, waits for the same identity and is
 * reported by its class only if that identity is still missing when the rejoin grace ends. After the native call that emitted it
 * (livekit-client 2.22.3 unwinds every remote participant without a reason in one call for its own full reconnect, src/room/Room.ts
 * lines 1784-1795, and for a room move, lines 672-688), it is no departure when the identity is in the Room again, when the session
 * is moving, or when it is reconnecting (then the identity is checked after Reconnected). Otherwise the identity has the rejoin
 * grace to come back. Native listeners are attached at the first listener and detached when the last one is removed.
 */
export declare function createRoomPresence(context: {
    runtime: RTCRuntime;
    closed(): boolean;
    timers?: {
        setTimeout(callback: () => void, ms: number): unknown;
        clearTimeout(handle: unknown): void;
    };
}): {
    readonly current: Readonly<{
        /** Participants in the Room, this one included; 0 while closed. */
        participants: number;
        /** Participants (this one included) with a published microphone track. */
        publishingAudio: number;
        /** This participant's 0-based place by join time (ties by an order the native session keeps stable); null before it is known. */
        localJoinOrder: number | null;
    }>;
    onPresenceChanged: (listener: (presence: RTCRoomPresence) => void) => () => void;
    onParticipantLeft: (listener: (reason: RTCParticipantLeftReason) => void) => () => void;
    dispose(): void;
};
