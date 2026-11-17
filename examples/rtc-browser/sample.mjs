// Only OneSay public objects enter this sample. It adds no authorization,
// retry, background poll, remote transport or native media implementation.
const copy = value => structuredClone(value);
const key = value => {
  if (typeof value !== 'string' || !value.length) throw new TypeError('Supply and retain an explicit mutation key.');
  return value;
};
const settings = (input, operation = {}) => ({ ...copy(input), ...operation });
const textBytes = value => { if (typeof value !== 'string') throw new TypeError('Example text must be a string.'); return new TextEncoder().encode(value); };

// The Room, app session and Consent steps follow the JavaScript quickstart's "JavaScript + Realtime RTC" section
// (docs/guides/JAVASCRIPT_QUICKSTART.md) and the Actions and inputs the console's voice call test confirms
// (apps/developer-portal/src/cloud/voice-trial-workflow.ts). `flow` carries the package's public Consent client, the SDK's
// registry digest, the client's environment and its token provider; the Human decides every request.
export function createRTCExample(client, observe = () => {}, observeState = () => {}, flow = null) {
  let session, microphone, dataPublication, pendingConsent, publishState = () => {};
  const listeners = new Set();
  const live = () => {
    if (!session || session.state !== 'connected') throw new Error('Connect the original RTC session first.');
    return session;
  };
  const listen = detach => { listeners.add(detach); return detach; };
  const steps = () => { if (!flow) throw new Error('This page has no Consent client.'); return flow; };
  // app.session.create binds the SDK's registry digest; the page fills it when the options omit it, in the Consent input and the
  // request alike, so both stay the same.
  const withDigest = (actionId, input) => actionId === 'app.session.create' && input && !('registry_digest' in input)
    ? { ...input, registry_digest: steps().registryDigest } : input;
  const control = async (operationId, input) => {
    key(input.idempotencyKey);
    const response = await client.control.request({ operationId, environment: steps().environment, idempotencyKey: input.idempotencyKey,
      body: withDigest(operationId === 'createAppSession' ? 'app.session.create' : '', copy(input.body)) });
    return response.data;
  };
  return Object.freeze({
    async currentUser() {
      const response = await client.control.request({ operationId: 'getCurrentUser', environment: steps().environment });
      return { id: response.data.id };
    },
    async prepareConsent(input) {
      const f = steps(), selected = copy(input); key(selected.idempotencyKey);
      const action = await f.consent.normalizeConsentAction({ action_id: selected.actionId, input: withDigest(selected.actionId, selected.input) });
      const response = await f.consent.createConsentRequest({ actor_principal_id: selected.actorId, delegation_id: null,
        scope: { kind: 'project_environment', project_id: selected.projectId, environment_id: selected.environmentId },
        registry_digest: f.registryDigest, action }, { environment: f.environment, idempotencyKey: selected.idempotencyKey }, f.auth);
      pendingConsent = response.data;
      // Show this to the Human; only their own choice goes to decideConsent.
      return { consentRequestId: pendingConsent.id, presentation: pendingConsent.presentation };
    },
    async decideConsent(input) {
      const f = steps();
      if (!pendingConsent) throw new Error('Prepare a Consent request first.');
      if (input.decision !== 'allow' && input.decision !== 'deny') throw new TypeError('decision is "allow" or "deny", chosen by the Human.');
      key(input.idempotencyKey);
      const request = pendingConsent;
      const response = await f.consent.decideConsentRequest(request.id, { decision: input.decision, request_digest: request.request_digest,
        wording_version: request.wording_version }, { environment: f.environment, idempotencyKey: input.idempotencyKey }, f.auth);
      pendingConsent = undefined;
      return { consentRequestId: request.id, state: response.data.state };
    },
    async createRoom(input) { return control('createRoom', input); },
    async createAppSession(input) {
      const created = await control('createAppSession', input);
      return { appSessionId: created.session?.id ?? created.id, created };
    },
    async connect(input, operation) {
      if (session && session.state !== 'closed') throw new Error('Close the existing RTC session before reconnecting.');
      for (const detach of listeners) detach(); listeners.clear();
      const selected = settings(input, operation); key(selected.idempotencyKey);
      // initialSubscriptions is the complete explicit desired set, including [].
      session = await client.rtc.connect(selected);
      const current = session;
      let listening = true, previous;
      publishState = () => {
        if (!listening || session !== current || !['connected', 'reconnecting', 'closed'].includes(current.state) || current.state === previous) return;
        previous = current.state;
        // Public local lifecycle is UI information, never permission or proof
        // of server revoke. Observer errors must not change session ownership.
        try { observeState(Object.freeze({ state: current.state, connectionId: current.connection.connectionId })); } catch { /* UI only */ }
      };
      const detachState = current.onStateChanged(publishState);
      listen(() => { listening = false; detachState(); });
      publishState();
      microphone = undefined; dataPublication = undefined;
      return session.connection;
    },
    async publishMicrophone(input, operation) {
      if (microphone && microphone.state !== 'stopped') throw new Error('End the existing microphone publication first.');
      const selected = settings(input, operation); key(selected.idempotencyKey);
      microphone = await live().audio.publishMicrophone(selected);
      return microphone.publication;
    },
    mute(_input, operation) { if (!microphone) throw new Error('No microphone publication.'); return microphone.mute(operation); },
    unmute(_input, operation) { if (!microphone) throw new Error('No microphone publication.'); return microphone.unmute(operation); },
    endMicrophone(input, operation) { if (!microphone) throw new Error('No microphone publication.'); key(input.idempotencyKey); return microphone.end(settings(input, operation)); },
    subscriptions(input, operation) { key(input.idempotencyKey); return live().audio.setSubscriptions(settings(input, operation)); },
    // Called synchronously by the page's click handler, before any other await.
    enablePlayback(_input, operation) { return live().audio.enablePlayback(operation); },
    packetPolicy(input, operation) { key(input.idempotencyKey); return live().packets.updatePolicy(settings(input, operation)); },
    sendPacket(input, operation) {
      const selected = settings(input, operation);
      selected.payload = textBytes(selected.text); delete selected.text;
      return live().packets.send(selected); // Native handoff, not delivery.
    },
    receivePackets() {
      return listen(live().packets.onPacket(packet => observe({ kind: 'packet', participantId: packet.participantId,
        topic: packet.topic, reliable: packet.reliable, bytes: packet.payload.byteLength })));
    },
    sendText(input, operation) { return live().packets.streams.sendText(settings(input, operation)); },
    sendBytes(input, operation) {
      const selected = settings(input, operation);
      selected.bytes = textBytes(selected.text); delete selected.text;
      return live().packets.streams.sendBytes(selected);
    },
    receiveStreams(input) {
      const streams = live().packets.streams;
      const consume = kind => async stream => {
        let bytes = 0;
        try {
          for await (const chunk of stream) bytes += kind === 'text' ? textBytes(chunk).byteLength : chunk.byteLength;
          observe({ kind: kind + '_stream', participantId: stream.participantId, topic: stream.topic, bytes });
        } catch { observe({ kind: kind + '_stream', status: 'incomplete_or_cancelled' }); }
      };
      const text = streams.onTextStream(input.topic, consume('text'));
      let bytes;
      try { bytes = streams.onByteStream(input.topic, consume('bytes')); }
      catch (error) { text(); throw error; }
      return listen(() => { text(); bytes(); });
    },
    registerRPC(input) {
      // Deliberately has no privileged side effect. Real Actions still need
      // server Grant/Consent/idempotency and cannot be inferred from this reply.
      return listen(live().packets.rpc.register(input.method, request => request.payload));
    },
    callRPC(input, operation) { return live().packets.rpc.call(settings(input, operation)); },
    async publishData(input, operation) {
      if (dataPublication && dataPublication.state !== 'stopped') throw new Error('End the existing data publication first.');
      key(input.idempotencyKey); dataPublication = await live().dataTracks.publish(settings(input, operation));
      return dataPublication.publication;
    },
    pushData(input, operation) {
      if (!dataPublication) throw new Error('No data publication.');
      return dataPublication.push({ payload: textBytes(input.text) }, operation);
    },
    endData(input, operation) { if (!dataPublication) throw new Error('No data publication.'); key(input.idempotencyKey); return dataPublication.end(settings(input, operation)); },
    async nextDataFrame(input, operation) {
      const frames = live().dataTracks.frames(input.publicationId, { signal: operation?.signal, bufferSize: 1 });
      try {
        const next = await frames.next();
        return next.done ? { kind: 'data_reader_closed' } : { kind: 'data_frame', bytes: next.value.payload.byteLength,
          userTimestamp: next.value.userTimestamp?.toString() ?? null };
      } finally { await frames.return(); }
    },
    createAgent(input, operation) { key(input.idempotencyKey); return client.rtc.agents.create(settings(input, operation)); },
    getAgent(input, operation) { return client.rtc.agents.get(input.roomId, input.agentExecutionId, operation); },
    stopAgent(input, operation) { key(input.idempotencyKey); return client.rtc.agents.stop(input.roomId, input.agentExecutionId,
      { ...operation, idempotencyKey: input.idempotencyKey }); },
    async close(input, operation) {
      if (!session) throw new Error('No RTC session.');
      key(input.idempotencyKey);
      try { return await session.close(settings(input, operation)); }
      finally { publishState(); for (const detach of listeners) detach(); listeners.clear(); }
      // SDK close stops local media first. A rejected/ambiguous revoke remains
      // visible; the original session and key remain available for reconciliation.
    },
  });
}

// Page text in English, 中文 and 日本語, in that order.
// The choice lives only in the
// URL (?lang=), so the page keeps no browser storage; without one, the first
// supported browser language wins. JSON receipts stay machine-readable English.
export const EXAMPLE_LOCALES = Object.freeze(['en', 'zh-CN', 'ja']);
export const EXAMPLE_LOCALE_LABELS = Object.freeze({ en: 'English', 'zh-CN': '中文', ja: '日本語' });
export const EXAMPLE_MESSAGES = Object.freeze({
  en: Object.freeze({
    title: 'OneSay RTC example',
    language: 'Language',
    intro: 'Uses the independently installed OneSay package and its public RTC API. This page creates no resources or permission by itself. Supply existing authorized resources and a short-lived Human/AppSession token. Never enter a Platform or Provider API key.',
    services: 'Task service: audio is submitted to an explicit Task and produces Task/Artifact results. RTC service: Room audio/data uses RTC publications; Agents require an explicit selected publication set. Creating a Room or connecting RTC does not create a Task or an Agent.',
    token: 'Short-lived token',
    useToken: 'Use token in memory',
    options: 'Enter one operation\'s public SDK options. Keep the original mutation key after a failure; do not replace it to retry. Examples and complete policy fields are in README.md. No operation starts on page load.',
    optionsLabel: 'Operation options',
    cancel: 'Cancel local waiting',
    state: 'Local connection state (not server authorization or effective revoke):',
    notConnected: 'Not connected.',
    resultInitial: 'Not connected. No media permission requested.',
  }),
  'zh-CN': Object.freeze({
    title: 'OneSay RTC 示例',
    language: '语言',
    intro: '使用单独安装的 OneSay 软件包及其公开 RTC API。本页面自身不会创建任何资源或权限。请提供已存在且已授权的资源，以及一个短期有效的 Human/AppSession 令牌。切勿输入 Platform 或 Provider API 密钥。',
    services: 'Task 服务：音频提交到明确指定的 Task，并产生 Task/Artifact 结果。RTC 服务：Room 音频/数据使用 RTC 发布；Agent 需要明确选定的发布集合。创建 Room 或连接 RTC 不会创建 Task 或 Agent。',
    token: '短期令牌',
    useToken: '仅在内存中使用令牌',
    options: '输入一个操作的公开 SDK 选项。失败后请保留原来的 mutation key，不要为了重试而更换它。示例和完整的策略字段见 README.md。页面加载时不会启动任何操作。',
    optionsLabel: '操作选项',
    cancel: '取消本地等待',
    state: '本地连接状态（并非服务端授权，也不代表撤销已生效）：',
    notConnected: '未连接。',
    resultInitial: '未连接。未请求媒体权限。',
  }),
  ja: Object.freeze({
    title: 'OneSay RTC サンプル',
    language: '言語',
    intro: '個別にインストールした OneSay パッケージとその公開 RTC API を使用します。このページ自体はリソースや権限を作成しません。既存の認可済みリソースと、有効期間の短い Human/AppSession トークンを指定してください。Platform または Provider の API キーは絶対に入力しないでください。',
    services: 'Task サービス：音声は明示的に指定した Task に送信され、Task/Artifact の結果を生成します。RTC サービス：Room の音声/データは RTC パブリケーションを使用し、Agent には明示的に選択したパブリケーションのセットが必要です。Room の作成や RTC への接続によって Task や Agent が作成されることはありません。',
    token: '短期トークン',
    useToken: 'トークンをメモリ内でのみ使用',
    options: '1 つの操作の公開 SDK オプションを入力してください。失敗した後も元の mutation key を保持し、再試行のために置き換えないでください。例と完全なポリシーフィールドは README.md にあります。ページの読み込み時に操作は開始されません。',
    optionsLabel: '操作オプション',
    cancel: 'ローカルの待機をキャンセル',
    state: 'ローカルの接続状態（サーバーの認可や有効な取り消しではありません）：',
    notConnected: '未接続です。',
    resultInitial: '未接続です。メディアの権限は要求していません。',
  }),
});

/** ?lang= when supported, else the first supported browser language, else English. */
export function exampleLocale(search = '', languages = []) {
  const requested = new URLSearchParams(search).get('lang');
  if (EXAMPLE_LOCALES.includes(requested)) return requested;
  for (const tag of languages) {
    const primary = String(tag).trim().toLowerCase().split('-', 1)[0];
    if (primary === 'en') return 'en';
    if (primary === 'zh') return 'zh-CN';
    if (primary === 'ja') return 'ja';
  }
  return 'en';
}
