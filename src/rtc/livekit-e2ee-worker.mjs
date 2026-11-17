// The module worker the RTC adapter starts for end-to-end encrypted media
// (new Worker(new URL("./livekit-e2ee-worker.mjs", import.meta.url), { type: "module" })) when an application's bundler builds this SDK
// from source. It loads LiveKit's own E2EE worker through livekit-client's "livekit-client/e2ee-worker" package entry (its
// dist/livekit-client.e2ee.worker.mjs), the specifier LiveKit's examples and encryption guide use; the bundler resolves it from this
// folder, where livekit-client is installed. The packaged SDK ships LiveKit's built worker under this file name, so a page that loads the
// SDK without a bundler starts it directly.
import "livekit-client/e2ee-worker";
