export interface RealtimeEvent<T = Record<string, unknown>> {
    v: "1";
    type: string;
    id: string;
    sent_at: string;
    trace_id?: string;
    event_sequence?: number;
    data: T;
}
export declare function isRealtimeServerEnvelope(value: Record<string, unknown>): boolean;
export declare function isRealtimeClientEnvelope(value: Record<string, unknown>): boolean;
