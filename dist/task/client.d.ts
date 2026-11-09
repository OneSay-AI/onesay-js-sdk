import type { SdkEnvironment } from "../generated/sdk-contract.ts";
import type { BrowserControlClient } from "../control/client.ts";
export type TaskInput = Readonly<{
    id: string;
    kind: "signal_stream";
    role: "primary";
    signal_stream_id: string;
}> | Readonly<{
    id: string;
    kind: "context_snapshot";
    role: "context";
    context_snapshot_id: string;
}> | Readonly<{
    id: string;
    kind: "artifact";
    role: string;
    artifact_id: string;
}>;
export type TaskConfig = Readonly<{
    language?: string;
    formatting?: "natural";
    punctuation?: "auto";
}>;
export type TaskResource = Readonly<Record<string, unknown>> & {
    id: string;
};
export type TaskResponse = {
    data: TaskResource;
};
export type TaskPageResponse = {
    data: readonly TaskResource[];
    next_cursor: string | null;
    has_more: boolean;
};
export interface CreateTaskInput {
    project_id: string;
    environment_id: string;
    room_id: string;
    profile: "dictation.v1";
    inputs: readonly TaskInput[];
    config?: TaskConfig;
}
export interface ListTasksInput {
    project_id: string;
    environment_id: string;
    cursor?: string;
    limit?: number;
}
/**
 * Task facade over the existing Control API. Authorization remains server-side;
 * this class only assembles canonical operation requests and projects responses.
 */
export declare class TaskClient {
    private readonly control;
    private readonly environment;
    constructor(control: BrowserControlClient, environment: SdkEnvironment);
    create(input: CreateTaskInput, idempotencyKey: string): Promise<TaskResponse>;
    list(input: ListTasksInput): Promise<TaskPageResponse>;
    get(taskID: string): Promise<TaskResponse>;
    cancel(taskID: string, idempotencyKey: string): Promise<TaskResponse>;
}
