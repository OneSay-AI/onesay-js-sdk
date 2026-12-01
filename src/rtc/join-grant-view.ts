// Client-side capability views read from the LiveKit join token's claims.
// These flags guide local connect and UI behavior only and never grant permission;
// the media service verifies the token and enforces every grant independently.
export type JoinTokenGrants = Readonly<{
  autoSubscribe: boolean;
  canPublishMicrophone: boolean;
  canPublishData: boolean;
}>;

const EMPTY_GRANTS: JoinTokenGrants = Object.freeze({
  autoSubscribe: false,
  canPublishMicrophone: false,
  canPublishData: false,
});

function hasMicrophoneSource(sources: unknown): boolean {
  if (sources === undefined) return true;
  if (!Array.isArray(sources)) return false;
  if (sources.length === 0) return true;
  return sources.some(value => value === "microphone" || value === 2);
}

/** Reads client-side UX views of the join token's video grants (never authority). */
export function joinTokenGrants(token: string): JoinTokenGrants {
  const parts = typeof token === "string" ? token.split(".") : [];
  if (parts.length !== 3 || parts[1] === undefined || parts[1].length === 0 || parts[1].length > 8192) return EMPTY_GRANTS;
  try {
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const claims: unknown = JSON.parse(atob(base64 + "=".repeat((4 - (base64.length % 4)) % 4)));
    if (claims === null || typeof claims !== "object") return EMPTY_GRANTS;
    const video = (claims as { video?: unknown }).video;
    if (video === null || typeof video !== "object") return EMPTY_GRANTS;
    const grant = video as { canSubscribe?: unknown; canPublish?: unknown; canPublishSources?: unknown; canPublishData?: unknown };
    return Object.freeze({
      autoSubscribe: grant.canSubscribe === true,
      canPublishMicrophone: grant.canPublish === true && hasMicrophoneSource(grant.canPublishSources),
      canPublishData: grant.canPublishData === true,
    });
  } catch {
    return EMPTY_GRANTS;
  }
}

/** Whether this connection's LiveKit join token carries canSubscribe true. */
export function joinTokenSubscribes(token: string): boolean {
  return joinTokenGrants(token).autoSubscribe;
}
