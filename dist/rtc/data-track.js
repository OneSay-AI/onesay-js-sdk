import { OneSayError } from "../errors/onesay-error.js";
import { RTC_DATA_TRACK_LIMITS } from "../generated/rtc-connections.js";
import { invalid } from "./operation.js";
/** Validates and copies an application data-track frame before native handoff. */
export function copyDataFrame(frame) {
    if (!frame || !(frame.payload instanceof Uint8Array) || frame.payload.byteLength < RTC_DATA_TRACK_LIMITS.min_frame_bytes ||
        frame.payload.byteLength > RTC_DATA_TRACK_LIMITS.max_frame_bytes ||
        (frame.userTimestamp !== undefined && (typeof frame.userTimestamp !== "bigint" || frame.userTimestamp <= 0n || frame.userTimestamp > 0xffffffffffffffffn)))
        throw invalid("Invalid RTC data frame.");
    return { payload: new Uint8Array(frame.payload), ...(frame.userTimestamp === undefined ? {} : { userTimestamp: frame.userTimestamp }) };
}
export const dataTrackError = (error, resourceId) => error instanceof OneSayError
    ? new OneSayError(error.code, error.message, { retryable: error.retryable, type: error.type, status: error.status, requestId: error.requestId, resourceId: resourceId ?? error.resourceId })
    : new OneSayError("client_network_unavailable", "RTC data track operation failed.", { retryable: false, type: "sdk.rtc_data_track", resourceId });
