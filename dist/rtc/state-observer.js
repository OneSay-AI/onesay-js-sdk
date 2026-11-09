import { invalid } from "./operation.js";
// Observe the existing facade state only. One pending microtask lets native
// packet/subscription invalidation finish before application callbacks run;
// there is no poll, state machine, event backlog or reconnect operation here.
export function createSessionStateObserver(current) {
    let disposed = false, closing = false, pending = false, revision = 0;
    let previous = current(), sourceState = previous;
    const listeners = new Set();
    const changed = () => {
        if (disposed)
            return;
        const observed = current();
        if (observed !== sourceState) {
            sourceState = observed;
            revision++;
        }
        if (pending)
            return;
        pending = true;
        queueMicrotask(() => {
            pending = false;
            if (disposed)
                return;
            const value = current();
            if (value !== previous) {
                previous = value;
                const observedRevision = revision;
                for (const listener of [...listeners]) {
                    if (disposed || revision !== observedRevision || current() !== value)
                        break;
                    if (!listeners.has(listener))
                        continue;
                    try {
                        listener(value);
                    }
                    catch { /* Application observers have no lifecycle authority. */ }
                }
            }
            if (closing && value === "closed") {
                disposed = true;
                revision++;
                listeners.clear();
            }
        });
    };
    return {
        changed,
        subscribe(listener) {
            if (disposed || closing || current() === "closed" || typeof listener !== "function" || listeners.has(listener) || listeners.size >= 32) {
                throw invalid("RTC state listener is unavailable or exceeds the session limit.");
            }
            if (listeners.size === 0)
                previous = current();
            listeners.add(listener);
            let active = true;
            return () => { if (active) {
                active = false;
                listeners.delete(listener);
            } };
        },
        close() { if (!disposed) {
            closing = true;
            changed();
        } },
    };
}
