import { OneSayError } from "../errors/onesay-error.js";
import { invalid, operation, requireID } from "./operation.js";
const methodPattern = /^app\.[A-Za-z0-9][A-Za-z0-9_-]*(?:\.[A-Za-z0-9][A-Za-z0-9_-]*)*(?![\s\S])/;
const callKeys = new Set(["method", "participantId", "payload", "timeoutMs", "signal"]);
const encoder = new TextEncoder();
const validMethod = (value) => typeof value === "string" && value.length <= 64 && methodPattern.test(value);
const validPayload = (value, max) => typeof value === "string" && value.length <= max && encoder.encode(value).byteLength <= max;
const failed = () => new OneSayError("client_network_unavailable", "RTC RPC operation failed.", { retryable: false, type: "sdk.rtc_rpc" });
/** Local UX bounds only. The server enforces the original sender/receiver
 * policy. Native RPC owns IDs, routing, framing, correlation and transport.
 * There is no Action execution authority in a client handler or payload. */
export function createSessionRPC(context) {
    const registrations = new Map(), scopes = new Set();
    let disposed = false, pending = 0, issued = 0;
    const profile = () => {
        const p = context.policy()?.rpc;
        if (disposed || !p)
            throw invalid("RPC requires an explicit current session policy.");
        return p;
    };
    // Counts are shared by both directions for this original Room. A timeout,
    // unsubscribe or policy replay cannot release an unsettled upstream/user
    // promise or reset the bounded number of issued invocations.
    async function invoke(p, timeoutMs, signal, start, check, registration) {
        if (profile() !== p || pending >= p.maxConcurrentRequests || issued >= p.maxRequestIds)
            throw invalid("RTC RPC resources are exhausted.");
        const remaining = Math.floor(Math.min(timeoutMs, context.expires() - Date.now(), p.maxDurationMs));
        if (remaining < 1)
            throw invalid("RTC RPC policy expired.");
        const scope = operation({ signal, timeoutMs: remaining });
        try {
            scope.check();
            check();
        }
        catch (error) {
            scope.dispose();
            throw error;
        }
        scopes.add(scope);
        registration?.scopes.add(scope);
        pending++;
        issued++;
        const work = Promise.resolve().then(() => { scope.check(); check(); return start(); });
        const observed = work.finally(() => { pending--; scopes.delete(scope); registration?.scopes.delete(scope); });
        try {
            const result = await scope.race(observed);
            scope.check();
            check();
            if (profile() !== p || !validPayload(result, p.maxPayloadBytes))
                throw failed();
            return result;
        }
        catch {
            // Neither native RpcError fields nor application-thrown OneSayError
            // messages/causes/IDs are safe public error projections.
            scope.check();
            throw failed();
        }
        finally {
            scope.dispose();
        }
    }
    const api = Object.freeze({
        async call(options) {
            if (!options || typeof options !== "object" || Array.isArray(options) || Object.keys(options).some(key => !callKeys.has(key)) ||
                !validMethod(options.method))
                throw invalid("Invalid RTC RPC call options.");
            requireID("part", options.participantId);
            const p = profile(), { method, participantId, payload } = options;
            if (!p.sendMethods.includes(method) || !p.sendToParticipantIds.includes(participantId) || !validPayload(payload, p.maxPayloadBytes)) {
                throw invalid("RPC method, destination or payload is outside the current policy.");
            }
            const identity = context.sendIdentity(participantId), peer = identity && context.room.packetParticipant(identity);
            if (!identity || !peer)
                throw invalid("RTC RPC peer mapping is unavailable.");
            if (options.timeoutMs !== undefined && (!Number.isSafeInteger(options.timeoutMs) || options.timeoutMs < 8000 || options.timeoutMs > 60000)) {
                throw invalid("The official RTC RPC timeout must be between 8000 and 60000 ms.");
            }
            const timeout = Math.floor(Math.min(options.timeoutMs ?? 15000, p.maxDurationMs, context.expires() - Date.now()));
            // Pinned 2.22.3 clamps the native wire timeout to at least 8000 ms. Do
            // not silently emit a longer request than the original policy hard ceiling.
            if (timeout < 8000)
                throw invalid("RTC RPC has insufficient remaining time for the official client.");
            const check = () => {
                if (profile() !== p || context.room.packetParticipant(identity) !== peer)
                    throw invalid("RTC RPC original peer is no longer current.");
            };
            return invoke(p, timeout, options.signal, () => context.room.callRPC(method, identity, payload, timeout), check);
        },
        register(method, handler) {
            const p = profile();
            if (!validMethod(method) || typeof handler !== "function" || !p.receiveMethods.includes(method) ||
                registrations.has(method) || registrations.size >= 32)
                throw invalid("RTC RPC handler is unavailable or not selected.");
            const registration = { detach: () => { }, scopes: new Set() };
            try {
                registration.detach = context.room.registerRPC(method, async (request) => {
                    const participantId = context.sourceParticipant(request.sender);
                    if (profile() !== p || registrations.get(method) !== registration || !participantId || !p.receiveFromParticipantIds.includes(participantId) ||
                        !validPayload(request.payload, p.maxPayloadBytes) || !Number.isSafeInteger(request.timeoutMs) ||
                        request.timeoutMs < 1 || request.timeoutMs > p.maxDurationMs)
                        throw failed();
                    const check = () => {
                        if (profile() !== p || registrations.get(method) !== registration || context.sourceParticipant(request.sender) !== participantId)
                            throw failed();
                    };
                    const payload = request.payload;
                    return invoke(p, request.timeoutMs, undefined, () => handler(Object.freeze({ participantId, payload })), check, registration);
                });
            }
            catch {
                throw failed();
            }
            registrations.set(method, registration);
            return () => {
                if (registrations.get(method) !== registration)
                    return;
                registrations.delete(method);
                for (const scope of registration.scopes)
                    scope.cancel();
                try {
                    registration.detach();
                }
                catch { /* No native diagnostics escape cleanup. */ }
            };
        },
    });
    const clear = () => {
        for (const scope of scopes)
            scope.cancel();
        for (const registration of registrations.values()) {
            try {
                registration.detach();
            }
            catch { /* Cleanup is bounded and best effort. */ }
        }
        registrations.clear();
    };
    return { api, clear, dispose() { disposed = true; clear(); } };
}
