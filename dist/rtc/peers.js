import { invalid } from "./operation.js";
const EMPTY = Object.freeze([]);
/** Observes session-scoped opaque remote peer handles without exposing native participant objects or identities. */
export function createPeerObserver(context) {
    const { runtime } = context;
    const listeners = new Map();
    let disposed = false, pending = false, previous = "";
    let detach;
    const current = () => {
        if (disposed || context.closed())
            return EMPTY;
        const list = runtime.listPeers?.() ?? EMPTY;
        return Object.freeze([...list]);
    };
    const signature = (peers) => peers.join(",");
    const changed = () => {
        if (disposed || pending)
            return;
        pending = true;
        queueMicrotask(() => {
            pending = false;
            if (disposed || context.closed())
                return;
            const value = current(), sig = signature(value);
            if (sig === previous)
                return;
            previous = sig;
            for (const [listener, entry] of [...listeners]) {
                if (disposed || context.closed())
                    break;
                if (listeners.get(listener) !== entry)
                    continue;
                try {
                    listener(value);
                }
                catch { /* UI callbacks cannot affect session ownership. */ }
            }
        });
    };
    const attach = () => {
        if (detach)
            return;
        detach = runtime.onPeersChanged?.(changed);
    };
    const release = () => {
        if (listeners.size || !detach)
            return;
        detach();
        detach = undefined;
    };
    return {
        get current() { return current(); },
        subscribe(listener) {
            if (disposed || context.closed() || typeof listener !== "function" || listeners.has(listener) || listeners.size >= 32) {
                throw invalid("RTC peer listener is unavailable or exceeds the session limit.");
            }
            if (!listeners.size)
                previous = signature(current());
            attach();
            const entry = {};
            listeners.set(listener, entry);
            return () => { if (listeners.get(listener) === entry) {
                listeners.delete(listener);
                release();
            } };
        },
        dispose() {
            if (disposed)
                return;
            disposed = true;
            listeners.clear();
            detach?.();
            detach = undefined;
        },
    };
}
