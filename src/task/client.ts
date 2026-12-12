import type { SdkEnvironment } from "../generated/sdk-contract.ts";
import type { BrowserControlClient } from "../control/client.ts";
import { resolveSdkRegion, type SdkRegion } from "../control/region.ts";
import type { ControlRequestInput } from "../control/request-plan.ts";

export type TaskInput =
  | Readonly<{ id: string; kind: "signal_stream"; role: "primary"; signal_stream_id: string }>
  | Readonly<{ id: string; kind: "context_snapshot"; role: "context"; context_snapshot_id: string }>
  | Readonly<{ id: string; kind: "artifact"; role: string; artifact_id: string }>;
export type TaskConfig = Readonly<{
  language?: string;
  formatting?: "natural";
  punctuation?: "auto";
}>;
export type TaskResource = Readonly<Record<string, unknown>> & { id: string };
export type TaskResponse = { data: TaskResource };
export type TaskPageResponse = { data: readonly TaskResource[]; next_cursor: string | null; has_more: boolean };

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

function requireTaskID(taskID: string): string {
  if (typeof taskID !== "string" || !/^task_[0-7][0-9A-HJKMNP-TV-Z]{25}$/.test(taskID)) {
    throw new TypeError("taskID must be a canonical task identifier.");
  }
  return taskID;
}

/**
 * Task facade over the existing Control API. Authorization remains server-side;
 * this class only assembles canonical operation requests and projects responses.
 */
export class TaskClient {
  constructor(
    private readonly control: BrowserControlClient,
    private readonly environment: SdkEnvironment,
    private readonly region?: SdkRegion | undefined,
  ) {
    if (region !== undefined) resolveSdkRegion(environment, region);
  }

  async create(input: CreateTaskInput, idempotencyKey: string): Promise<TaskResponse> {
    const request: ControlRequestInput = {
      operationId: "createTask",
      environment: this.environment,
      ...(this.region === undefined ? {} : { region: this.region }),
      body: input,
      idempotencyKey,
    };
    return await this.control.request(request) as TaskResponse;
  }

  async list(input: ListTasksInput): Promise<TaskPageResponse> {
    const request: ControlRequestInput = {
      operationId: "listTasks",
      environment: this.environment,
      ...(this.region === undefined ? {} : { region: this.region }),
      query: { project_id: input.project_id, environment_id: input.environment_id, cursor: input.cursor, limit: input.limit },
    };
    return await this.control.request(request) as TaskPageResponse;
  }

  async get(taskID: string): Promise<TaskResponse> {
    return await this.control.request({
      operationId: "getTask",
      environment: this.environment,
      ...(this.region === undefined ? {} : { region: this.region }),
      path: { task_id: requireTaskID(taskID) },
    }) as TaskResponse;
  }

  async cancel(taskID: string, idempotencyKey: string): Promise<TaskResponse> {
    return await this.control.request({
      operationId: "cancelTask",
      environment: this.environment,
      ...(this.region === undefined ? {} : { region: this.region }),
      path: { task_id: requireTaskID(taskID) },
      body: {},
      idempotencyKey,
    }) as TaskResponse;
  }
}
