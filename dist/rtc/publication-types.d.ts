import type { RTCAudioSubscriptions } from "./subscription-types.ts";
import type { RTCOperationOptions } from "./client.ts";
/** Durable server observation returned by out-of-band RTC publication control (for example endPublication). */
export type RTCPublication = Readonly<{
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
export type RTCMicrophoneOptions = RTCOperationOptions & {
    /** Optional exact browser audio input deviceId (never falls back silently). */
    deviceId?: string;
};
export interface RTCLocalMicrophone {
    readonly state: "publishing" | "muted" | "stopped";
    mute(options?: RTCOperationOptions): Promise<void>;
    unmute(options?: RTCOperationOptions): Promise<void>;
    /** Stops local capture and unpublishes directly on the media runtime with zero Control calls. */
    stop(options?: RTCOperationOptions): Promise<void>;
}
export interface RTCAudioSession extends RTCAudioSubscriptions {
    /** Publishes the browser microphone directly under the join token's grant with zero Control calls. */
    publishLocalMicrophone(options?: RTCMicrophoneOptions): Promise<RTCLocalMicrophone>;
}
