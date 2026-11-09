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
    constructor(control, environment) {
        this.control = control;
        this.environment = environment;
    }
    async create(input, idempotencyKey) {
        const request = { operationId: "createTask", environment: this.environment, body: input, idempotencyKey };
        return await this.control.request(request);
    }
    async list(input) {
        const request = { operationId: "listTasks", environment: this.environment,
            query: { project_id: input.project_id, environment_id: input.environment_id, cursor: input.cursor, limit: input.limit } };
        return await this.control.request(request);
    }
    async get(taskID) {
        return await this.control.request({ operationId: "getTask", environment: this.environment,
            path: { task_id: requireTaskID(taskID) } });
    }
    async cancel(taskID, idempotencyKey) {
        return await this.control.request({ operationId: "cancelTask", environment: this.environment,
            path: { task_id: requireTaskID(taskID) }, body: {}, idempotencyKey });
    }
}
