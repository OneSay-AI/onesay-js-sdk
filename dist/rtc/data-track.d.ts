import type { ControlRequestInput } from "../control/request-plan.ts";
import { OneSayError } from "../errors/onesay-error.ts";
import type { RTCConnection, RTCMutationOptions } from "./client.ts";
import type { RTCDataTrackFrame, RTCDataTrackPublication, RTCPublishDataTrackOptions } from "./data-track-types.ts";
import { operation } from "./operation.ts";
import type { RTCPublication } from "./publication-types.ts";
import type { RTCRuntime, RuntimeDataFrame } from "./runtime.ts";
export declare function copyDataFrame(frame: RTCDataTrackFrame): RuntimeDataFrame;
export declare const dataTrackError: (error: unknown, resourceId?: string) => OneSayError;
type Context = {
    room: RTCRuntime;
    connection(): RTCConnection;
    closed(): boolean;
    publicationSlots: Set<string>;
    prepare(input: Omit<ControlRequestInput, "environment">, scope: ReturnType<typeof operation>): Promise<unknown>;
    end(id: string, options: RTCMutationOptions): Promise<RTCPublication>;
};
/** Thin publication lifecycle around the official data-track pipeline. */
export declare function createDataTracks(context: Context): {
    publish: (input: RTCPublishDataTrackOptions) => Promise<RTCDataTrackPublication>;
    dispose(): void;
};
export {};
