import type { RTCRuntime } from "./runtime.ts";
import type { RTCPublicationResource } from "../generated/rtc-connections.ts";
import { operation } from "./operation.ts";
import type { RTCAudioSession, RTCPublication } from "./publication-types.ts";
export declare function projectPublication(p: RTCPublicationResource): RTCPublication;
type Context = {
    room: RTCRuntime;
    closed(): boolean;
    publicationSlots?: Set<string>;
    /** Selected mode: install the issued sender key before native publish. */
    beforePublish?: ((scope: ReturnType<typeof operation>) => Promise<void>) | undefined;
};
/** Internal SDK composition; native objects never appear on the public surface. */
export declare function createAudioSession(context: Context): {
    api: Pick<RTCAudioSession, "publishLocalMicrophone">;
    dispose(): void;
};
export {};
