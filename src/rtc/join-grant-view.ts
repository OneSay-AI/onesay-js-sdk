// Whether this connection's LiveKit join token carries canSubscribe true, read from the token's own claims. The platform signs it for a
// voice room member and for an Agent conversation's caller, as LiveKit's own conference example signs every member; LiveKit then
// subscribes the session to every track at each publish and at the join.
//
// It is a client-side view only: it selects LiveKit's own connect defaults and tells the caller no setSubscriptions is needed. It never
// grants anything; the server verifies the token and admits the subscriptions by it. A token that cannot be read is false.
export function joinTokenSubscribes(token: string): boolean {
  const parts = typeof token === "string" ? token.split(".") : [];
  if (parts.length !== 3 || parts[1] === undefined || parts[1].length === 0 || parts[1].length > 8192) return false;
  try {
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const claims: unknown = JSON.parse(atob(base64 + "=".repeat((4 - (base64.length % 4)) % 4)));
    if (claims === null || typeof claims !== "object") return false;
    const video = (claims as { video?: unknown }).video;
    return video !== null && typeof video === "object" && (video as { canSubscribe?: unknown }).canSubscribe === true;
  } catch {
    return false;
  }
}
