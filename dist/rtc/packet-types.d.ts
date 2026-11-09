import type { RTCMutationOptions, RTCOperationOptions } from "./client.ts";
/** Explicit stream intent. Packet topics and grants do not enable streams. */
export type RTCStreamPolicy = Readonly<{
    sendTopics: readonly string[];
    receiveTopics: readonly string[];
    sendToParticipantIds: readonly string[];
    receiveFromParticipantIds: readonly string[];
    maxStreamBytes: number;
    maxDurationMs: number;
    maxConcurrentStreams: number;
    maxStreamIds: number;
    maxFramesPerStream: number;
    maxWireBytes: number;
}>;
/** Explicit RPC intent, independent of packet topics and stream permissions. */
export type RTCRPCPolicy = Readonly<{
    sendMethods: readonly string[];
    receiveMethods: readonly string[];
    sendToParticipantIds: readonly string[];
    receiveFromParticipantIds: readonly string[];
    maxPayloadBytes: number;
    maxDurationMs: number;
    maxConcurrentRequests: number;
    maxRequestIds: number;
    maxFramesPerRequest: number;
    maxWireBytes: number;
}>;
/** Whole connection policy. Topics and peer IDs select intent, never authority. */
export type RTCUpdatePacketPolicyOptions = RTCMutationOptions & {
    roomId: string;
    appSessionId: string;
    connectionId: string;
    connectionGeneration: number;
    /** Zero creates the first policy; later updates use the accepted version. */
    expectedPolicyVersion: number;
    sendTopics: readonly string[];
    receiveTopics: readonly string[];
    sendToParticipantIds: readonly string[];
    receiveFromParticipantIds: readonly string[];
    /** Complete protobuf envelope ceilings, not payload sizes. Zero disables a mode. */
    reliableMaxWireBytes: number;
    lossyMaxWireBytes: number;
    packetsPerSecond: number;
    packetBurst: number;
    bytesPerSecond: number;
    byteBurst: number;
    /** Omission disables streams in this complete policy update. */
    streams?: RTCStreamPolicy;
    /** Omission disables RPC in this complete policy update. */
    rpc?: RTCRPCPolicy;
};
/** Server projection only. Accepted intent is not proof of native installation
 * or delivery, and an older/null effectiveVersion is preserved unchanged. */
export type RTCPacketPolicy = Readonly<{
    roomId: string;
    connectionId: string;
    connectionGeneration: number;
    policyVersion: number;
    effectiveVersion: number | null;
    effectiveAt: string | null;
    authorityExpiresAt: string;
    sendTopics: readonly string[];
    receiveTopics: readonly string[];
    sendToParticipantIds: readonly string[];
    receiveFromParticipantIds: readonly string[];
    reliableMaxWireBytes: number;
    lossyMaxWireBytes: number;
    packetsPerSecond: number;
    packetBurst: number;
    bytesPerSecond: number;
    byteBurst: number;
    streams?: RTCStreamPolicy;
    rpc?: RTCRPCPolicy;
}>;
export interface RTCPackets {
    /** Replaces the whole server policy; empty directions accept deny-all intent.
     * Supply and retain an idempotencyKey to retry an indeterminate response.
     * Cancellation does not roll back a committed server operation. */
    updatePolicy(options: RTCUpdatePacketPolicyOptions): Promise<RTCPacketPolicy>;
}
export type RTCSessionPacketPolicyOptions = Omit<RTCUpdatePacketPolicyOptions, "roomId" | "appSessionId" | "connectionId" | "connectionGeneration">;
export type RTCSendPacketOptions = RTCOperationOptions & {
    payload: Uint8Array;
    topic: string;
    participantIds: readonly string[];
    /** Defaults to false (lossy), following upstream publishData. */
    reliable?: boolean;
};
export type RTCReceivedPacket = Readonly<{
    participantId: string;
    topic: string;
    reliable: boolean;
    payload: Uint8Array;
}>;
export interface RTCSessionPackets {
    /** Last locally usable projection; null after expiry, peer departure or reconnect.
     * This value and all local checks are UX, never server authorization. */
    readonly policy: RTCPacketPolicy | null;
    readonly streams: RTCSessionStreams;
    readonly rpc: RTCSessionRPC;
    updatePolicy(options: RTCSessionPacketPolicyOptions): Promise<RTCPacketPolicy>;
    /** Resolves when handed to LiveKit, not on delivery. Cancellation or timeout
     * cannot retract a packet already handed to upstream. No SDK retry or queue.
     * At most 8 unsettled sends; full protobuf wire limits are enforced server-side. */
    send(options: RTCSendPacketOptions): Promise<void>;
    /** At most 32 listeners. Each receives its own payload copy; unsubscribe or
     * session close releases it. No packet payload or native material is retained. */
    onPacket(listener: (packet: RTCReceivedPacket) => void): () => void;
}
export type RTCRPCCallOptions = RTCOperationOptions & {
    method: string;
    participantId: string;
    payload: string;
};
export type RTCRPCRequest = Readonly<{
    participantId: string;
    payload: string;
}>;
export type RTCRPCHandler = (request: RTCRPCRequest) => string | Promise<string>;
export interface RTCSessionRPC {
    /** Uses official RPC correlation, routing and timeout; no automatic retry.
     * A string response is not proof that a privileged Action committed.
     * Cancellation stops local waiting, never recalls remote execution. */
    call(options: RTCRPCCallOptions): Promise<string>;
    /** One handler per allowed method, at most 32. Original peer mapping supplies
     * participantId; payload never supplies identity or authorization. Lifecycle
     * changes remove registrations and reject late results, not application side
     * effects. Privileged effects require server Action/Consent/idempotency. */
    register(method: string, handler: RTCRPCHandler): () => void;
}
export type RTCStreamOptions = RTCOperationOptions & {
    topic: string;
    participantIds: readonly string[];
};
export type RTCByteStreamOptions = RTCStreamOptions & {
    mimeType?: string;
    name?: string;
};
export type RTCStreamWriter<T extends string | Uint8Array> = Readonly<{
    /** One write at a time; upstream owns chunking and backpressure. */
    write(content: T): Promise<void>;
    close(): Promise<void>;
    /** Local cancellation only. It cannot retract submitted bytes or send a native abort. */
    abort(): void;
}>;
export type RTCReceivedStream<T extends string | Uint8Array> = AsyncIterable<T> & Readonly<{
    participantId: string;
    topic: string;
    mimeType: string;
    totalBytes?: number;
    name?: string;
    /** Cancels local consumption; already received native content is not retracted. */
    cancel(): void;
}>;
export interface RTCSessionStreams {
    /** Completion means native handoff, never peer delivery. No SDK retry or queue. */
    sendText(options: RTCStreamOptions & {
        text: string;
    }): Promise<void>;
    sendBytes(options: RTCByteStreamOptions & {
        bytes: Uint8Array;
    }): Promise<void>;
    streamText(options: RTCStreamOptions & {
        totalBytes?: number;
    }): Promise<RTCStreamWriter<string>>;
    streamBytes(options: RTCByteStreamOptions & {
        totalBytes?: number;
    }): Promise<RTCStreamWriter<Uint8Array>>;
    /** One handler per type/topic; registrations end on policy replacement,
     * expiry, peer departure, reconnect or session close. Readers have one consumer. */
    onTextStream(topic: string, listener: (stream: RTCReceivedStream<string>) => void): () => void;
    onByteStream(topic: string, listener: (stream: RTCReceivedStream<Uint8Array>) => void): () => void;
}
