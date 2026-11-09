import { invalid } from "./operation.js";
export function projectSubscribedAgentState(value) {
    return value === "initializing" || value === "idle" || value === "listening" || value === "thinking" || value === "speaking" ? value : "unknown";
}
// Existing subscription authority supplies at most eight public bindings.
// This observer neither creates bindings nor alters native/service authority.
// No dictionary, native identity, metadata, transport, poll or event backlog is
// exposed. One microtask defers UI callbacks until native invalidation finishes.
export function createSubscribedAgentStateObserver(context) {
    const listeners = new Map();
    let disposed = false, pending = false, detach, revision = 0;
    const current = () => Object.freeze((disposed || context.closed() ? [] : context.read()).map(value => Object.freeze({
        publicationId: value.publicationId, generation: value.generation, sourceId: value.sourceId, state: projectSubscribedAgentState(value.state),
    })));
    const signature = (value) => JSON.stringify(value);
    let previous = signature(current()), observed = previous;
    const changed = () => {
        if (disposed || !listeners.size)
            return;
        const next = signature(current());
        if (next !== observed) {
            observed = next;
            revision++;
        }
        if (pending)
            return;
        pending = true;
        queueMicrotask(() => {
            pending = false;
            if (disposed || context.closed() || !listeners.size)
                return;
            const values = current(), selected = signature(values), round = revision;
            if (selected === previous)
                return;
            previous = selected;
            for (const [listener, entry] of [...listeners]) {
                if (disposed || context.closed() || round !== revision || signature(current()) !== selected)
                    break;
                if (listeners.get(listener) !== entry)
                    continue;
                try {
                    listener(values);
                }
                catch { /* UI callbacks cannot change authority or native cleanup. */ }
            }
        });
    };
    return {
        get current() { return current(); }, changed,
        subscribe(listener) {
            if (disposed || context.closed() || typeof listener !== "function" || listeners.has(listener) || listeners.size >= 32) {
                throw invalid("RTC Agent state observer is unavailable or exceeds the session limit.");
            }
            if (!listeners.size) {
                previous = observed = signature(current());
                detach = context.observe(changed);
            }
            const entry = {};
            listeners.set(listener, entry);
            return () => {
                if (listeners.get(listener) !== entry)
                    return;
                listeners.delete(listener);
                if (!listeners.size) {
                    detach?.();
                    detach = undefined;
                }
            };
        },
        dispose() { if (!disposed) {
            disposed = true;
            revision++;
            listeners.clear();
            detach?.();
            detach = undefined;
        } },
    };
}
