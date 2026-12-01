import type { RTCRuntime } from "./runtime.ts";
import type { ControlRequestInput } from "../control/request-plan.ts";
import type { RTCPublicationAdmissionResponse, RTCPublicationResource } from "../generated/rtc-connections.ts";
import type { RTCConnection, RTCMutationOptions } from "./client.ts";
import { operation } from "./operation.ts";
import type { RTCAudioSession, RTCPublication } from "./publication-types.ts";
export declare function projectPublication(p: RTCPublicationResource): RTCPublication;
/** Shared original publication binding validation; profile remains exact. */
export declare function validatePublicationAdmission(data: RTCPublicationAdmissionResponse["data"], connection: RTCConnection, sourceId: string, profile: RTCPublication["profile"]): {
    snapshot: Readonly<{
        publicationId: string;
        signalId: string;
        roomId: string;
        participantId: string;
        sourceId: string;
        connectionId: string;
        connectionGeneration: number;
        generation: number;
        profile: "audio.rtc.v1" | "data.rtc.v1";
        mediaDirection: "input" | "output";
        desiredState: "active" | "ended";
        state: "prepared" | "published" | "ended" | "failed";
        authorityExpiresAt: string;
        requestedEndAt: string | null;
        startedAt: string | null;
        endedAt: string | null;
    }>;
    expires: number;
};
type Context = {
    room: RTCRuntime;
    connection(): RTCConnection;
    closed(): boolean;
    publicationSlots?: Set<string>;
    prepare(input: Omit<ControlRequestInput, "environment">, scope: ReturnType<typeof operation>): Promise<unknown>;
    end(id: string, options: RTCMutationOptions): Promise<RTCPublication>;
    /** Selected mode: install the issued sender key before native publish. */
    beforePublish?(scope: ReturnType<typeof operation>): Promise<void>;
};
/** Internal SDK composition; native objects never appear on the public surface. */
export declare function createAudioSession(context: Context): {
    api: Pick<RTCAudioSession, "publishLocalMicrophone" | "publishMicrophone">;
    dispose(): void;
};
export {};
