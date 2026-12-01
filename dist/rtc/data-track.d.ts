import { OneSayError } from "../errors/onesay-error.ts";
import type { RTCDataTrackFrame } from "./data-track-types.ts";
import type { RuntimeDataFrame } from "./runtime.ts";
/** Validates and copies an application data-track frame before native handoff. */
export declare function copyDataFrame(frame: RTCDataTrackFrame): RuntimeDataFrame;
export declare const dataTrackError: (error: unknown, resourceId?: string) => OneSayError;
