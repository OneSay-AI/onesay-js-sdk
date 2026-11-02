import { float32ToPcm16Le, createBrowserAuth } from "../src/index.js";

const auth = createBrowserAuth({ tokenProvider: async () => "short-lived-browser-token" });
const pcm16le = float32ToPcm16Le(new Float32Array([-1, 0, 1]));

void auth;
void pcm16le;
