import { OneSayError } from "../errors/onesay-error.ts";
import type { RTCMediaKeyEpoch, RTCMediaKeysResource } from "../generated/rtc-connections.ts";

// Selected-mode media keys. The
// server re-runs current authority on every read and issues at most the current
// and next 30-second epoch per sender. This schedule only installs what it was
// issued: it never derives, caches beyond one response, ratchets or renews.
export const MEDIA_KEY_EPOCH_MS = 30_000;
export const MEDIA_KEY_RING_SIZE = 16;
const POLL_MS = MEDIA_KEY_EPOCH_MS / 2;

/** Installs one 32-byte key for a native participant identity and ring slot; owns and clears the bytes. */
export interface MediaKeyInstaller { install(identity: string, keyIndex: number, material: Uint8Array<ArrayBuffer>): Promise<void> }
export type MediaKeyScheduleOptions = {
  connectionId: string; generation: number;
  read(): Promise<RTCMediaKeysResource>;
  installer: MediaKeyInstaller;
  /** Called once on a denial or when issued coverage lapses; installed keys stay and the session stays open. */
  failed(error: OneSayError): void;
  now?: () => number;
};
export interface MediaKeySchedule { refresh(): Promise<void>; start(): void; dispose(): void; readonly coveredUntil: number }

const unavailable = (message: string, resourceId: string) => new OneSayError("resource_state_invalid", message, { retryable: false, type: "sdk.rtc_encryption", resourceId });
const identityPattern = /^[a-f0-9]{32}$/;

function decodeKey(value: string): Uint8Array<ArrayBuffer> | undefined {
  if (typeof value !== "string" || value.length !== 44) return undefined;
  let binary: string;
  try { binary = atob(value); } catch { return undefined; }
  if (binary.length !== 32) return undefined;
  const bytes = new Uint8Array(new ArrayBuffer(32));
  for (let index = 0; index < 32; index++) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

type Planned = { identity: string; epoch: number; keyIndex: number; startsAt: number; material: Uint8Array<ArrayBuffer> };

function plan(identity: string, keys: readonly RTCMediaKeyEpoch[], issuedAt: number, expiresAt: number, connectionId: string): Planned[] {
  if (!identityPattern.test(identity) || !Array.isArray(keys) || keys.length < 1 || keys.length > 2) throw unavailable("RTC media key response is invalid.", connectionId);
  const current = Math.floor(issuedAt / MEDIA_KEY_EPOCH_MS);
  return keys.map((key, position) => {
    const startsAt = Date.parse(key.starts_at), endsAt = Date.parse(key.ends_at), material = decodeKey(key.key);
    if (!Number.isSafeInteger(key.epoch) || key.epoch !== current + position || key.key_index !== key.epoch % MEDIA_KEY_RING_SIZE ||
        startsAt !== key.epoch * MEDIA_KEY_EPOCH_MS || endsAt !== startsAt + MEDIA_KEY_EPOCH_MS || startsAt >= expiresAt || !material) {
      material?.fill(0);
      throw unavailable("RTC media key response is invalid.", connectionId);
    }
    return { identity, epoch: key.epoch, keyIndex: key.key_index, startsAt, material };
  });
}

export function createMediaKeySchedule(options: MediaKeyScheduleOptions): MediaKeySchedule {
  const now = options.now ?? Date.now;
  const installed = new Map<string, Set<number>>();
  let senderTimer: ReturnType<typeof setTimeout> | undefined, pendingSender: Planned | undefined;
  let poll: ReturnType<typeof setInterval> | undefined;
  let inflight: Promise<void> | undefined, disposed = false, reported = false, coveredUntil = 0;
  const fail = (error: unknown) => {
    if (reported || disposed) return;
    reported = true;
    options.failed(error instanceof OneSayError ? error : unavailable("RTC media keys could not be refreshed.", options.connectionId));
  };
  const clearPending = () => {
    if (senderTimer !== undefined) clearTimeout(senderTimer);
    senderTimer = undefined; pendingSender?.material.fill(0); pendingSender = undefined;
  };
  const install = async (key: Planned) => {
    let epochs = installed.get(key.identity);
    if (epochs?.has(key.epoch)) { key.material.fill(0); return; }
    await options.installer.install(key.identity, key.keyIndex, key.material);
    epochs ??= new Set(); epochs.add(key.epoch); installed.set(key.identity, epochs);
    // Bounded bookkeeping: only the current and next epoch can still be issued.
    const oldest = Math.floor(now() / MEDIA_KEY_EPOCH_MS) - 1;
    for (const epoch of epochs) if (epoch < oldest) epochs.delete(epoch);
  };
  const refreshOnce = async () => {
    const value = await options.read();
    if (disposed) return;
    const issuedAt = Date.parse(value?.issued_at), expiresAt = Date.parse(value?.expires_at);
    if (!value || value.connection_id !== options.connectionId || value.connection_generation !== options.generation || value.media_encryption !== "e2ee" ||
        !Number.isFinite(issuedAt) || !Number.isFinite(expiresAt) || expiresAt <= issuedAt || expiresAt - issuedAt > 2 * MEDIA_KEY_EPOCH_MS ||
        !Array.isArray(value.receivers) || value.receivers.length > 64) throw unavailable("RTC media key response is invalid.", options.connectionId);
    const planned: Planned[] = [];
    let receivers: Planned[], sender: Planned[];
    try {
      receivers = value.receivers.flatMap(receiver => { const keys = plan(receiver.publisher_identity, receiver.keys, issuedAt, expiresAt, options.connectionId); planned.push(...keys); return keys; });
      sender = value.sender === null ? [] : plan(value.sender.publisher_identity, value.sender.keys, issuedAt, expiresAt, options.connectionId);
    } catch (error) { for (const key of planned) key.material.fill(0); throw error; }
    // Receivers may hold the next epoch early: decryption selects the slot carried by each frame.
    for (const key of receivers) await install(key);
    // The local sender encrypts with its latest installed slot, so the next
    // epoch is installed only when that epoch starts.
    const time = now();
    for (const key of sender) {
      if (key.startsAt <= time) await install(key);
      else if (!installed.get(key.identity)?.has(key.epoch) && pendingSender?.epoch !== key.epoch) {
        clearPending();
        pendingSender = key;
        senderTimer = setTimeout(() => {
          const next = pendingSender; senderTimer = undefined; pendingSender = undefined;
          if (next && !disposed) void install(next).catch(fail);
        }, Math.max(0, key.startsAt - now()));
      } else key.material.fill(0);
    }
    coveredUntil = Math.max(coveredUntil, expiresAt);
  };
  const refresh = (): Promise<void> => {
    if (disposed) return Promise.reject(unavailable("RTC media keys are closed.", options.connectionId));
    inflight ??= refreshOnce().finally(() => { inflight = undefined; });
    return inflight;
  };
  return {
    get coveredUntil() { return coveredUntil; },
    refresh,
    start() {
      if (disposed || poll !== undefined) return;
      poll = setInterval(() => {
        refresh().catch(error => {
          // A denial, or a transient failure once the issued keys no longer cover the next poll, is reported once through failed;
          // polling goes on and the installed keys stay (the session never closes on it).
          if ((error instanceof OneSayError && !error.retryable) || now() + POLL_MS >= coveredUntil) fail(error);
        });
      }, POLL_MS);
    },
    dispose() {
      disposed = true;
      if (poll !== undefined) clearInterval(poll);
      poll = undefined; clearPending(); installed.clear();
    },
  };
}
