import { OneSayError } from "../errors/onesay-error.ts";
import { isPlainObject, parseStrictWireJSON } from "../control/strict-json.ts";
import type { RTCMediaKeyEpoch } from "../generated/rtc-connections.ts";

// Selected-mode media keys.
// Keys are fetched once at join and refreshed only on server-origin reliable
// rotation notices ("onesay.e2ee.rotate", participant === undefined), Room
// reconnect, or bounded self-healing (EncryptionError / unknown TrackSubscribed).
// Zero periodic timers, zero client-clock expiry refusals, and receivers are
// always installed before the local sender so BaseKeyProvider.latestManuallySetKeyIndex
// stays pinned to the local sender's active ring slot.
export const MEDIA_KEY_RING_SIZE = 16;
export const MEDIA_KEY_ROTATION_TOPIC = "onesay.e2ee.rotate" as const;
export const MEDIA_KEY_BACKOFF_MS: readonly number[] = Object.freeze([1_000, 2_000, 4_000, 8_000, 16_000, 30_000]);

const MEDIA_KEY_LEGACY_EPOCH_MS = 30_000;
const MAX_ROTATION_NOTICE_BYTES = 512;
const MAX_ROTATION_NOTICE_TOKENS = 32;
const MAX_BACKOFF_RETRIES = 5;
const MAX_RECEIVERS = 64;
const identityPattern = /^[a-f0-9]{32}$/;
const VALID_NOTICE_REASONS = new Set(["member_revoked", "permission_downgraded", "publisher_joined"]);

export type RTCMediaKeyGenerationWire = Readonly<{
  key_generation: number;
  key_index: number;
  key: string;
}>;

export type RTCMediaKeySenderWire = Readonly<{
  publisher_identity: string;
  current_key?: RTCMediaKeyGenerationWire;
  keys?: readonly RTCMediaKeyEpoch[];
}>;

export type RTCMediaKeyReceiverWire = Readonly<{
  publication_id?: string;
  publisher_identity: string;
  current_key?: RTCMediaKeyGenerationWire;
  keys?: readonly RTCMediaKeyEpoch[];
}>;

export type RTCMediaKeysWireResource = Readonly<{
  connection_id: string;
  connection_generation: number;
  media_encryption: "e2ee";
  key_model?: "generation";
  root_version: string;
  issued_at: string;
  expires_at?: string;
  sender: RTCMediaKeySenderWire | null;
  receivers: readonly RTCMediaKeyReceiverWire[];
}>;

/** Installs one 32-byte key for a native participant identity and ring slot; owns and clears the bytes. */
export interface MediaKeyInstaller {
  install(identity: string, keyIndex: number, material: Uint8Array<ArrayBuffer>): Promise<void>;
}

export type MediaKeyControllerOptions = {
  connectionId: string;
  roomId: string;
  generation: number;
  /** Optional getter for this connection's private native identity (used only to ignore self-notices on subscribe-only connections). */
  localIdentity?: () => string;
  read(): Promise<RTCMediaKeysWireResource>;
  installer: MediaKeyInstaller;
  /** Called once on a non-retryable denial or backoff exhaustion; installed keys stay and the Room never disconnects. */
  failed?: (error: OneSayError) => void;
};

export interface MediaKeyController {
  refresh(): Promise<void>;
  onRotationNotice(payload: Uint8Array): void;
  onEncryptionError(participantIdentity?: string): void;
  onTrackSubscribed(publisherIdentity: string): void;
  onReconnected(): void;
  dispose(): void;
}

const unavailable = (message: string, resourceId: string) =>
  new OneSayError("resource_state_invalid", message, { retryable: false, type: "sdk.rtc_encryption", resourceId });

function decodeKey(value: string): Uint8Array<ArrayBuffer> | undefined {
  if (typeof value !== "string" || value.length !== 44) return undefined;
  let binary: string;
  try { binary = atob(value); } catch { return undefined; }
  if (binary.length !== 32) return undefined;
  const bytes = new Uint8Array(new ArrayBuffer(32));
  for (let index = 0; index < 32; index++) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

type PlannedGenerationKey = {
  mode: "generation";
  identity: string;
  keyGeneration: number;
  keyIndex: number;
  material: Uint8Array<ArrayBuffer>;
};

type PlannedLegacyKey = {
  mode: "legacy";
  identity: string;
  epoch: number;
  keyIndex: number;
  material: Uint8Array<ArrayBuffer>;
};

type PlannedKey = PlannedGenerationKey | PlannedLegacyKey;

function planGeneration(identity: string, currentKey: RTCMediaKeyGenerationWire | undefined, connectionId: string): PlannedGenerationKey {
  if (!identityPattern.test(identity) || !currentKey || typeof currentKey !== "object") {
    throw unavailable("RTC media key response is invalid.", connectionId);
  }
  const { key_generation: keyGeneration, key_index: keyIndex, key } = currentKey;
  if (!Number.isSafeInteger(keyGeneration) || keyGeneration < 0 ||
      !Number.isSafeInteger(keyIndex) || keyIndex !== keyGeneration % MEDIA_KEY_RING_SIZE) {
    throw unavailable("RTC media key response is invalid.", connectionId);
  }
  const material = decodeKey(key);
  if (!material) throw unavailable("RTC media key response is invalid.", connectionId);
  return { mode: "generation", identity, keyGeneration, keyIndex, material };
}

function planLegacy(
  identity: string,
  keys: readonly RTCMediaKeyEpoch[] | undefined,
  issuedAt: number,
  expiresAt: number,
  connectionId: string,
): PlannedLegacyKey[] {
  if (!identityPattern.test(identity) || !Array.isArray(keys) || keys.length < 1 || keys.length > 2) {
    throw unavailable("RTC media key response is invalid.", connectionId);
  }
  const current = Math.floor(issuedAt / MEDIA_KEY_LEGACY_EPOCH_MS);
  const out: PlannedLegacyKey[] = [];
  for (let position = 0; position < keys.length; position++) {
    const key = keys[position];
    const startsAt = Date.parse(key.starts_at);
    const endsAt = Date.parse(key.ends_at);
    const material = decodeKey(key.key);
    if (!Number.isSafeInteger(key.epoch) || key.epoch !== current + position ||
        key.key_index !== key.epoch % MEDIA_KEY_RING_SIZE ||
        startsAt !== key.epoch * MEDIA_KEY_LEGACY_EPOCH_MS ||
        endsAt !== startsAt + MEDIA_KEY_LEGACY_EPOCH_MS ||
        startsAt >= expiresAt || !material) {
      material?.fill(0);
      for (const prev of out) prev.material.fill(0);
      throw unavailable("RTC media key response is invalid.", connectionId);
    }
    out.push({ mode: "legacy", identity, epoch: key.epoch, keyIndex: key.key_index, material });
  }
  return out;
}

type ParsedRotationNotice = Readonly<{
  roomId: string;
  publisherIdentity: string;
  keyGeneration: number;
  reason: string;
}>;

function parseRotationNotice(payload: Uint8Array, expectedRoomId: string): ParsedRotationNotice | undefined {
  if (!(payload instanceof Uint8Array) || payload.byteLength === 0 || payload.byteLength > MAX_ROTATION_NOTICE_BYTES) {
    return undefined;
  }
  let parsed: unknown;
  try {
    parsed = parseStrictWireJSON(payload, {
      maxBytes: MAX_ROTATION_NOTICE_BYTES,
      tokens: MAX_ROTATION_NOTICE_TOKENS,
      depth: 3,
    });
  } catch {
    return undefined;
  }
  if (!isPlainObject(parsed)) return undefined;
  const keys = Reflect.ownKeys(parsed);
  if (keys.length !== 5 ||
      !Object.hasOwn(parsed, "v") ||
      !Object.hasOwn(parsed, "room_id") ||
      !Object.hasOwn(parsed, "publisher_identity") ||
      !Object.hasOwn(parsed, "key_generation") ||
      !Object.hasOwn(parsed, "reason")) {
    return undefined;
  }
  const v = parsed.v;
  const roomId = parsed.room_id;
  const publisherIdentity = parsed.publisher_identity;
  const keyGeneration = parsed.key_generation;
  const reason = parsed.reason;
  if (v !== 1 ||
      typeof roomId !== "string" || roomId !== expectedRoomId ||
      typeof publisherIdentity !== "string" || !identityPattern.test(publisherIdentity) ||
      typeof keyGeneration !== "number" || !Number.isSafeInteger(keyGeneration) || keyGeneration < 0 ||
      typeof reason !== "string" || !VALID_NOTICE_REASONS.has(reason)) {
    return undefined;
  }
  return { roomId, publisherIdentity, keyGeneration, reason };
}

export function createMediaKeyController(options: MediaKeyControllerOptions): MediaKeyController {
  const installedGenerations = new Map<string, number>();
  const installedLegacyEpochs = new Map<string, Set<number>>();
  const knownPeers = new Set<string>();
  const pendingNoticeTargets = new Map<string, number>();
  let inflight: Promise<boolean> | undefined;
  let pendingGeneralRefresh = false;
  let observedResponse = false;
  let hasLocalSender = false;
  let disposed = false;
  let reported = false;
  let consecutiveFailures = 0;
  let noProgressRetries = 0;
  let retryTimer: ReturnType<typeof setTimeout> | undefined;

  const clearRetryTimer = () => {
    if (retryTimer !== undefined) {
      clearTimeout(retryTimer);
      retryTimer = undefined;
    }
  };

  const reportFailure = (error: unknown) => {
    if (reported || disposed) return;
    reported = true;
    options.failed?.(error instanceof OneSayError ? error : unavailable("RTC media keys could not be refreshed.", options.connectionId));
  };

  const isInstalled = (key: PlannedKey): boolean => {
    if (key.mode === "generation") {
      const current = installedGenerations.get(key.identity);
      return current !== undefined && current >= key.keyGeneration;
    }
    return installedLegacyEpochs.get(key.identity)?.has(key.epoch) ?? false;
  };

  const recordInstalled = (key: PlannedKey, isReceiver: boolean) => {
    if (key.mode === "generation") {
      const prev = installedGenerations.get(key.identity);
      if (prev === undefined || key.keyGeneration > prev) {
        installedGenerations.set(key.identity, key.keyGeneration);
      }
    } else {
      let epochs = installedLegacyEpochs.get(key.identity);
      epochs ??= new Set();
      epochs.add(key.epoch);
      installedLegacyEpochs.set(key.identity, epochs);
      // Bounded bookkeeping: retain at most the 16 ring slots of epochs per identity.
      if (epochs.size > MEDIA_KEY_RING_SIZE) {
        const sorted = [...epochs].sort((a, b) => a - b);
        for (const stale of sorted.slice(0, epochs.size - MEDIA_KEY_RING_SIZE)) epochs.delete(stale);
      }
    }
    if (isReceiver) knownPeers.add(key.identity);
  };

  const refreshOnce = async (): Promise<boolean> => {
    const value = await options.read();
    if (disposed) return false;
    const issuedAt = Date.parse(value?.issued_at);
    if (!value || value.connection_id !== options.connectionId || value.connection_generation !== options.generation ||
        value.media_encryption !== "e2ee" || !Number.isFinite(issuedAt) ||
        !Array.isArray(value.receivers) || value.receivers.length > MAX_RECEIVERS) {
      throw unavailable("RTC media key response is invalid.", options.connectionId);
    }

    const generationMode = value.key_model === "generation";
    if (!generationMode && value.key_model !== undefined) {
      throw unavailable("RTC media key response is invalid.", options.connectionId);
    }

    const allPlanned: PlannedKey[] = [];
    const receivers: PlannedKey[] = [];
    let sender: PlannedKey[] = [];
    try {
      const seenReceivers = new Set<string>();
      if (generationMode) {
        for (const receiver of value.receivers) {
          if (seenReceivers.has(receiver.publisher_identity)) {
            throw unavailable("RTC media key response contains duplicate receiver identities.", options.connectionId);
          }
          seenReceivers.add(receiver.publisher_identity);
          const planned = planGeneration(receiver.publisher_identity, receiver.current_key, options.connectionId);
          allPlanned.push(planned);
          receivers.push(planned);
        }
        if (value.sender !== null) {
          if (seenReceivers.has(value.sender.publisher_identity)) {
            throw unavailable("RTC media key response sender collides with receiver.", options.connectionId);
          }
          const planned = planGeneration(value.sender.publisher_identity, value.sender.current_key, options.connectionId);
          allPlanned.push(planned);
          sender = [planned];
        }
      } else {
        const expiresAt = typeof value.expires_at === "string" ? Date.parse(value.expires_at) : Number.NaN;
        if (!Number.isFinite(expiresAt) || expiresAt <= issuedAt || expiresAt - issuedAt > 2 * MEDIA_KEY_LEGACY_EPOCH_MS) {
          throw unavailable("RTC media key response is invalid.", options.connectionId);
        }
        for (const receiver of value.receivers) {
          if (seenReceivers.has(receiver.publisher_identity)) {
            throw unavailable("RTC media key response contains duplicate receiver identities.", options.connectionId);
          }
          seenReceivers.add(receiver.publisher_identity);
          const planned = planLegacy(receiver.publisher_identity, receiver.keys, issuedAt, expiresAt, options.connectionId);
          allPlanned.push(...planned);
          receivers.push(...planned);
        }
        if (value.sender !== null) {
          if (seenReceivers.has(value.sender.publisher_identity)) {
            throw unavailable("RTC media key response sender collides with receiver.", options.connectionId);
          }
          const planned = planLegacy(value.sender.publisher_identity, value.sender.keys, issuedAt, expiresAt, options.connectionId);
          allPlanned.push(...planned);
          // Reverse legacy sender epochs so the current epoch (index 0) is installed LAST,
          // pinning BaseKeyProvider.latestManuallySetKeyIndex to the active sender slot.
          sender = [...planned].reverse();
        }
      }
    } catch (error) {
      for (const key of allPlanned) key.material.fill(0);
      throw error;
    }

    let progressed = false;
    let installedReceivers = 0;
    try {
      // Install ALL receivers FIRST so BaseKeyProvider's global
      // latestManuallySetKeyIndex is never left pointing at a peer's slot.
      for (const key of receivers) {
        if (disposed) {
          key.material.fill(0);
          continue;
        }
        if (isInstalled(key)) {
          key.material.fill(0);
          knownPeers.add(key.identity);
          continue;
        }
        await options.installer.install(key.identity, key.keyIndex, key.material);
        recordInstalled(key, true);
        installedReceivers++;
        progressed = true;
      }

      // Install local sender LAST whenever any receiver or earlier sender entry was installed
      // during this refresh (re-pinning latestManuallySetKeyIndex to the active sender slot).
      observedResponse = true;
      hasLocalSender = sender.length > 0;
      let installedAny = installedReceivers > 0;
      for (const key of sender) {
        if (disposed) {
          key.material.fill(0);
          continue;
        }
        const fresh = !isInstalled(key);
        if (!fresh && !installedAny) {
          key.material.fill(0);
          continue;
        }
        await options.installer.install(key.identity, key.keyIndex, key.material);
        recordInstalled(key, false);
        installedAny = true;
        if (fresh) progressed = true;
      }
      return progressed;
    } finally {
      for (const key of allPlanned) key.material.fill(0);
    }
  };

  const runSingleFlight = (): Promise<boolean> => {
    if (disposed) return Promise.reject(unavailable("RTC media keys are closed.", options.connectionId));
    inflight ??= refreshOnce().finally(() => { inflight = undefined; });
    return inflight;
  };

  const scheduleBackoff = (trigger: "retry" | "self_heal", attemptIndex: number) => {
    if (disposed || retryTimer !== undefined) return;
    const delay = MEDIA_KEY_BACKOFF_MS[Math.min(Math.max(0, attemptIndex), MEDIA_KEY_BACKOFF_MS.length - 1)];
    retryTimer = setTimeout(() => {
      retryTimer = undefined;
      if (!disposed) triggerBackground(trigger);
    }, delay);
  };

  const pruneSatisfiedPendingNotices = () => {
    const localId = observedResponse && !hasLocalSender ? options.localIdentity?.() : undefined;
    for (const [identity, targetGen] of pendingNoticeTargets) {
      if (localId && identity === localId) {
        pendingNoticeTargets.delete(identity);
        continue;
      }
      const installed = installedGenerations.get(identity);
      if (installed !== undefined && installed >= targetGen) {
        pendingNoticeTargets.delete(identity);
      }
    }
  };

  const hasPendingWork = (): boolean => {
    pruneSatisfiedPendingNotices();
    return pendingGeneralRefresh || pendingNoticeTargets.size > 0;
  };

  const clearPendingWork = () => {
    pendingGeneralRefresh = false;
    pendingNoticeTargets.clear();
  };

  const triggerBackground = (trigger: "notice" | "reconnected" | "self_heal" | "retry", noticeTarget?: { identity: string; keyGeneration: number }) => {
    if (disposed) return;
    if (inflight) {
      if (noticeTarget) {
        const prev = pendingNoticeTargets.get(noticeTarget.identity);
        if (prev === undefined || noticeTarget.keyGeneration > prev) {
          pendingNoticeTargets.set(noticeTarget.identity, noticeTarget.keyGeneration);
        }
      } else {
        pendingGeneralRefresh = true;
      }
      return;
    }
    void runSingleFlight().then(progressed => {
      if (disposed) return;
      consecutiveFailures = 0;
      if (progressed) {
        noProgressRetries = 0;
        reported = false;
        clearRetryTimer();
      } else if (trigger === "self_heal") {
        noProgressRetries++;
      }
      if (hasPendingWork()) {
        clearPendingWork();
        if (progressed || noProgressRetries < MAX_BACKOFF_RETRIES) {
          triggerBackground("notice");
        }
      }
    }).catch((error: unknown) => {
      if (disposed) return;
      clearPendingWork();
      const nonRetryable = error instanceof OneSayError && !error.retryable;
      if (nonRetryable) {
        reportFailure(error);
        return;
      }
      consecutiveFailures++;
      if (consecutiveFailures <= MAX_BACKOFF_RETRIES) {
        scheduleBackoff("retry", consecutiveFailures - 1);
      } else {
        reportFailure(error);
      }
    });
  };

  const scheduleSelfHeal = () => {
    if (disposed) return;
    if (inflight) {
      if (noProgressRetries < MAX_BACKOFF_RETRIES && consecutiveFailures < MAX_BACKOFF_RETRIES) {
        pendingGeneralRefresh = true;
      }
      return;
    }
    if (retryTimer !== undefined) return;
    if (noProgressRetries >= MAX_BACKOFF_RETRIES || consecutiveFailures >= MAX_BACKOFF_RETRIES) return;
    if (noProgressRetries === 0 && consecutiveFailures === 0) {
      triggerBackground("self_heal");
    } else {
      scheduleBackoff("self_heal", Math.max(noProgressRetries, consecutiveFailures) - 1);
    }
  };

  return {
    async refresh(): Promise<void> {
      const progressed = await runSingleFlight();
      if (!disposed) {
        consecutiveFailures = 0;
        if (progressed) {
          noProgressRetries = 0;
          reported = false;
          clearRetryTimer();
        }
        if (hasPendingWork()) {
          clearPendingWork();
          triggerBackground("notice");
        }
      }
    },
    onRotationNotice(payload: Uint8Array) {
      if (disposed) return;
      const notice = parseRotationNotice(payload, options.roomId);
      if (!notice) return;
      if (observedResponse && !hasLocalSender && options.localIdentity?.() === notice.publisherIdentity) return;
      const installed = installedGenerations.get(notice.publisherIdentity);
      if (installed !== undefined && installed >= notice.keyGeneration) return;
      // Genuine server-origin rotation notice with a strictly newer generation resets self-heal/failure backoff.
      consecutiveFailures = 0;
      noProgressRetries = 0;
      reported = false;
      clearRetryTimer();
      triggerBackground("notice", { identity: notice.publisherIdentity, keyGeneration: notice.keyGeneration });
    },
    onEncryptionError(_participantIdentity?: string) {
      scheduleSelfHeal();
    },
    onTrackSubscribed(publisherIdentity: string) {
      if (disposed || typeof publisherIdentity !== "string" || !identityPattern.test(publisherIdentity)) return;
      if (knownPeers.has(publisherIdentity)) return;
      scheduleSelfHeal();
    },
    onReconnected() {
      if (disposed) return;
      consecutiveFailures = 0;
      noProgressRetries = 0;
      reported = false;
      clearRetryTimer();
      triggerBackground("reconnected");
    },
    dispose() {
      disposed = true;
      clearPendingWork();
      clearRetryTimer();
      installedGenerations.clear();
      installedLegacyEpochs.clear();
      knownPeers.clear();
    },
  };
}
