/** Native AgentSession's reported state, not OneSay execution/permission state. */
export type RTCSubscribedAgentStateValue = "initializing" | "idle" | "listening" | "thinking" | "speaking" | "unknown";
export type RTCSubscribedAgentState = Readonly<{
    publicationId: string;
    generation: number;
    sourceId: string;
    state: RTCSubscribedAgentStateValue;
}>;
export declare function projectSubscribedAgentState(value: unknown): RTCSubscribedAgentStateValue;
export declare function createSubscribedAgentStateObserver(context: {
    closed(): boolean;
    read(): readonly RTCSubscribedAgentState[];
    observe(listener: () => void): () => void;
}): {
    readonly current: readonly Readonly<{
        publicationId: string;
        generation: number;
        sourceId: string;
        state: RTCSubscribedAgentStateValue;
    }>[];
    changed: () => void;
    subscribe(listener: (states: readonly RTCSubscribedAgentState[]) => void): () => void;
    dispose(): void;
};
