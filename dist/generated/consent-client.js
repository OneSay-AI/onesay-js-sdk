import { buildBrowserControlRequest } from "../control/request-plan.js";
import { executeControlRequest } from "../control/client.js";
import { OneSayError } from "../errors/onesay-error.js";
import { CONSENT_LIMITS, consentActionDigest, encodeConsentJSON, parseConsentRequestResponseJSON } from "./consent-confirmation.js";
function consentRequestPath(id) {
    if (typeof id !== 'string' || !new RegExp("^consreq_[0-7][0-9A-HJKMNP-TV-Z]{25}(?![\\s\\S])").test(id))
        throw new OneSayError('message_invalid', 'Consent request ID is invalid.', { retryable: false });
    return { consent_request_id: id };
}
async function executeConsentClient(input, auth, options) {
    const limit = options.maxResponseBytes ?? CONSENT_LIMITS.max_response_bytes;
    if (!Number.isSafeInteger(limit) || limit < 1)
        throw new OneSayError('message_invalid', 'Response limit must be a positive safe integer.', { retryable: false });
    const plan = await buildBrowserControlRequest(input, auth);
    const response = await executeControlRequest(plan, { ...options, maxResponseBytes: Math.min(limit, CONSENT_LIMITS.max_response_bytes), decodeSuccessBody: parseConsentRequestResponseJSON });
    const value = response.data;
    const mismatch = () => { throw new OneSayError('message_invalid', 'Consent response does not match the requested interaction.', { retryable: false, type: 'sdk.response_invalid' }); };
    if (input.path?.consent_request_id !== undefined && value.id !== input.path.consent_request_id)
        mismatch();
    if (input.operationId === 'createConsentRequest') {
        const request = input.body;
        if (value.actor_principal_id !== request.actor_principal_id || value.delegation_id !== request.delegation_id || value.registry_digest !== request.registry_digest || value.action_id !== request.action.action_id || value.scope.kind !== request.scope.kind || value.scope.project_id !== request.scope.project_id)
            mismatch();
        if (value.scope.kind === 'project_environment' && request.scope.kind === 'project_environment' && value.scope.environment_id !== request.scope.environment_id)
            mismatch();
        if (value.execution_binding?.operation_id !== request.execution_binding?.operation_id || value.execution_binding?.idempotency_key_digest !== request.execution_binding?.idempotency_key_digest)
            mismatch();
        const expected = await consentActionDigest({ version: '1', actor_principal_id: value.actor_principal_id, confirmer_principal_id: value.confirmer_principal_id, delegation_id: value.delegation_id, delegation_chain: value.delegation_chain, scope: value.scope, resource: value.resource, registry_digest: value.registry_digest, action: request.action, ...(request.execution_binding === undefined ? {} : { execution_binding: request.execution_binding }), ...(value.presentation?.server_bound === undefined ? {} : { server_bound: value.presentation.server_bound }) });
        if (value.request_digest !== expected)
            mismatch();
    }
    if (input.operationId === 'decideConsentRequest') {
        const request = input.body;
        if (value.state !== (request.decision === 'allow' ? 'allowed' : 'denied') || value.receipt?.decision !== request.decision || value.request_digest !== request.request_digest || value.wording_version !== request.wording_version)
            mismatch();
    }
    return response;
}
export async function createConsentRequest(body, context, auth, options = {}) {
    const validatedBody = JSON.parse(await encodeConsentJSON("CreateConsentRequest", body));
    return executeConsentClient({ operationId: "createConsentRequest", environment: context.environment, region: context.region, idempotencyKey: context.idempotencyKey, body: validatedBody }, auth, options);
}
export async function getConsentRequest(id, context, auth, options = {}) {
    return executeConsentClient({ operationId: "getConsentRequest", environment: context.environment, region: context.region, path: consentRequestPath(id) }, auth, options);
}
export async function decideConsentRequest(id, body, context, auth, options = {}) {
    const validatedBody = JSON.parse(await encodeConsentJSON("DecideConsentRequest", body));
    return executeConsentClient({ operationId: "decideConsentRequest", environment: context.environment, region: context.region, path: consentRequestPath(id), idempotencyKey: context.idempotencyKey, body: validatedBody }, auth, options);
}
