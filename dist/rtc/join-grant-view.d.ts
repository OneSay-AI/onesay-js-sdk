export type JoinTokenGrants = Readonly<{
    autoSubscribe: boolean;
    canPublishMicrophone: boolean;
    canPublishData: boolean;
}>;
/** Reads client-side UX views of the join token's video grants (never authority). */
export declare function joinTokenGrants(token: string): JoinTokenGrants;
/** Whether this connection's LiveKit join token carries canSubscribe true. */
export declare function joinTokenSubscribes(token: string): boolean;
