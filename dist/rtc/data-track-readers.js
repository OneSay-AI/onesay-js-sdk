import { RTC_DATA_TRACK_LIMITS } from "../generated/rtc-connections.js";
import { copyDataFrame, dataTrackError } from "./data-track.js";
import { invalid, requireID } from "./operation.js";
/** Reads only original server-selected data bindings. Audio and data never share
 * native handles. The official stream owns buffering, drops and cancellation. */
export function createDataTrackReaders(context) {
    const readers = new Map();
    const locate = (publicationId) => {
        const binding = context.bindings().find(value => value.publication_id === publicationId);
        if (!context.live() || !binding)
            return undefined;
        const matches = context.room.dataPublications(binding.publisher_identity).filter(value => value.bindingName === binding.bind_handle);
        return matches.length === 1 ? matches[0] : undefined;
    };
    return {
        frames(publicationId, options = {}) {
            requireID("pub", publicationId);
            const bufferSize = options.bufferSize ?? 1, signal = options.signal;
            if (!Number.isSafeInteger(bufferSize) || bufferSize < 1 || bufferSize > RTC_DATA_TRACK_LIMITS.frame_burst)
                throw invalid("Invalid RTC data frame buffer size.", publicationId);
            if (readers.has(publicationId) || readers.size >= 8)
                throw invalid("RTC data reader capacity is full.", publicationId);
            const track = locate(publicationId);
            if (!track || !context.canStart() || signal?.aborted)
                throw invalid("RTC data publication is unavailable for initial use.", publicationId);
            const controller = new AbortController();
            let ended = false, pending = false, native;
            let rejectStopped = () => { };
            const stopped = new Promise((_, reject) => { rejectStopped = reject; });
            void stopped.catch(() => { });
            const stop = () => {
                if (ended)
                    return;
                ended = true;
                readers.delete(publicationId);
                signal?.removeEventListener("abort", stop);
                controller.abort();
                rejectStopped(invalid("RTC data reader closed or its original binding changed.", publicationId));
                try {
                    if (native?.return)
                        void Promise.resolve(native.return()).catch(() => { });
                }
                catch { /* continue bounded local cleanup */ }
            };
            signal?.addEventListener("abort", stop, { once: true });
            try {
                native = track.subscribe(controller.signal, bufferSize);
            }
            catch (error) {
                stop();
                throw dataTrackError(error, publicationId);
            }
            readers.set(publicationId, { track, stop });
            const iterator = Object.freeze({
                [Symbol.asyncIterator]() { return iterator; },
                async next() {
                    if (ended)
                        return { done: true, value: undefined };
                    if (pending)
                        throw invalid("An RTC data frame read is already in progress.", publicationId);
                    if (locate(publicationId) !== track) {
                        stop();
                        throw invalid("RTC data publication binding changed.", publicationId);
                    }
                    pending = true;
                    try {
                        const result = await Promise.race([native.next(), stopped]);
                        if (ended || locate(publicationId) !== track)
                            throw invalid("RTC data publication binding changed.", publicationId);
                        if (result.done) {
                            stop();
                            return { done: true, value: undefined };
                        }
                        return { done: false, value: Object.freeze(copyDataFrame(result.value)) };
                    }
                    catch (error) {
                        stop();
                        throw dataTrackError(error, publicationId);
                    }
                    finally {
                        pending = false;
                    }
                },
                async return() { stop(); return { done: true, value: undefined }; },
            });
            return iterator;
        },
        reconcile() { for (const [id, reader] of [...readers])
            if (locate(id) !== reader.track)
                reader.stop(); },
        clear() { for (const reader of [...readers.values()])
            reader.stop(); },
    };
}
