import { resolveSdkRegion } from "../control/region.js";
function requireTaskID(taskID) {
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
    control;
    environment;
    region;
    constructor(control, environment, region) {
        this.control = control;
        this.environment = environment;
        this.region = region;
        if (region !== undefined)
            resolveSdkRegion(environment, region);
    }
    async create(input, idempotencyKey) {
        const request = {
            operationId: "createTask",
            environment: this.environment,
            ...(this.region === undefined ? {} : { region: this.region }),
            body: input,
            idempotencyKey,
        };
        return await this.control.request(request);
    }
    async list(input) {
        const request = {
            operationId: "listTasks",
            environment: this.environment,
            ...(this.region === undefined ? {} : { region: this.region }),
            query: { project_id: input.project_id, environment_id: input.environment_id, cursor: input.cursor, limit: input.limit },
        };
        return await this.control.request(request);
    }
    async get(taskID) {
        return await this.control.request({
            operationId: "getTask",
            environment: this.environment,
            ...(this.region === undefined ? {} : { region: this.region }),
            path: { task_id: requireTaskID(taskID) },
        });
    }
    async cancel(taskID, idempotencyKey) {
        return await this.control.request({
            operationId: "cancelTask",
            environment: this.environment,
            ...(this.region === undefined ? {} : { region: this.region }),
            path: { task_id: requireTaskID(taskID) },
            body: {},
            idempotencyKey,
        });
    }
}
