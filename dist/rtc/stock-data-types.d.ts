import type { RTCOperationOptions } from "./client.ts";
/** Opaque session-scoped remote peer handle. Never exposes native participant objects or identities. */
export type RTCPeerId = string;
export type RTCStreamWriter<T extends string | Uint8Array> = Readonly<{
    /** One write at a time; upstream owns chunking and backpressure. */
    write(content: T): Promise<void>;
    close(): Promise<void>;
    /** Local cancellation only. It cannot retract submitted bytes or send a native abort. */
    abort(): void;
}>;
export type RTCDataSendOptions = RTCOperationOptions & {
    topic: string;
    payload: Uint8Array;
    /** Defaults to false (lossy), matching the underlying transport default. */
    reliable?: boolean;
    /** Target remote peers; omit to broadcast to the whole Room. */
    peers?: readonly RTCPeerId[];
};
export type RTCDataMessage = Readonly<{
    peer: RTCPeerId;
    topic: string;
    reliable: boolean;
    payload: Uint8Array;
}>;
export type RTCStockStreamOptions = RTCOperationOptions & {
    topic: string;
    /** Target remote peers; omit to broadcast to the whole Room. */
    peers?: readonly RTCPeerId[];
};
export type RTCStockByteStreamOptions = RTCStockStreamOptions & {
    mimeType?: string;
    name?: string;
};
export type RTCStockReceivedStream<T extends string | Uint8Array> = AsyncIterable<T> & Readonly<{
    peer: RTCPeerId;
    topic: string;
    mimeType: string;
    totalBytes?: number;
    name?: string;
    /** Cancels local consumption; already received content is not retracted. */
    cancel(): void;
}>;
export interface RTCStockStreams {
    /** Sends one UTF-8 text stream directly under the join token's data-publish grant. */
    sendText(options: RTCStockStreamOptions & {
        text: string;
    }): Promise<void>;
    /** Sends one byte stream directly under the join token's data-publish grant. */
    sendBytes(options: RTCStockByteStreamOptions & {
        bytes: Uint8Array;
    }): Promise<void>;
    /** Opens a streaming UTF-8 text writer directly under the join token's data-publish grant. */
    streamText(options: RTCStockStreamOptions & {
        totalBytes?: number;
    }): Promise<RTCStreamWriter<string>>;
    /** Opens a streaming byte writer directly under the join token's data-publish grant. */
    streamBytes(options: RTCStockByteStreamOptions & {
        totalBytes?: number;
    }): Promise<RTCStreamWriter<Uint8Array>>;
    /** Receives incoming text streams on the topic; the receiver validates peer, topic and content. */
    onTextStream(topic: string, listener: (stream: RTCStockReceivedStream<string>) => void): () => void;
    /** Receives incoming byte streams on the topic; the receiver validates peer, topic and content. */
    onByteStream(topic: string, listener: (stream: RTCStockReceivedStream<Uint8Array>) => void): () => void;
}
export type RTCStockRPCCallOptions = RTCOperationOptions & {
    method: string;
    peer: RTCPeerId;
    payload: string;
};
export type RTCStockRPCRequest = Readonly<{
    peer: RTCPeerId;
    payload: string;
}>;
export type RTCStockRPCHandler = (request: RTCStockRPCRequest) => string | Promise<string>;
export interface RTCStockRPC {
    /** Invokes a remote RPC method directly under the join token's data-publish grant. */
    call(options: RTCStockRPCCallOptions): Promise<string>;
    /** Registers a local RPC handler for incoming peer calls; the handler validates peer and payload. */
    register(method: string, handler: RTCStockRPCHandler): () => void;
}
export interface RTCSessionData {
    readonly streams: RTCStockStreams;
    readonly rpc: RTCStockRPC;
    /** Sends a data packet directly under the join token's data-publish grant (broadcast when peers is omitted). */
    send(options: RTCDataSendOptions): Promise<void>;
    /** Receives incoming Room data packets; the receiver validates peer, topic and payload. */
    onMessage(listener: (message: RTCDataMessage) => void): () => void;
}
