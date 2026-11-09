import type { ControlRequestInput } from "../control/request-plan.ts";
import type { RTCPacketPolicyResponse } from "../generated/rtc-connections.ts";
import type { RTCPacketPolicy, RTCPackets } from "./packet-types.ts";
import { operation } from "./operation.ts";
export type PacketPolicyUpdate = (input: Omit<ControlRequestInput, "environment">, scope: ReturnType<typeof operation>) => Promise<unknown>;
/** The optional private consumer does not change the public policy projection.
 * Material never becomes a public result, error cause or an authority cache. */
export declare function createPackets(update: PacketPolicyUpdate, accepted?: (response: RTCPacketPolicyResponse, policy: RTCPacketPolicy) => void): RTCPackets;
