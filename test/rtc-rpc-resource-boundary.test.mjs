// Installed upstream reader/RPC resource-boundary integration only. Protocol
// packets are injected locally and outbound packets are captured; no sockets,
// OneSay server authorization, RPC network or hardware is exercised.
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { createHash, randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { resolve, dirname, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { deflateRawSync, inflateRawSync } from 'node:zlib';

const requireSDK = createRequire(resolve('package.json'));
const nativeRoot = dirname(dirname(requireSDK.resolve('livekit-client')));
const installed = JSON.parse(await readFile(resolve(nativeRoot, 'package.json'), 'utf8'));
assert.equal(installed.version, '2.22.3');
const nativeEntry = resolve(nativeRoot, 'dist/livekit-client.esm.mjs');
const { Room, RemoteParticipant, setLogLevel } = await import(pathToFileURL(nativeEntry).href);
const requireNative = createRequire(resolve(nativeRoot, 'package.json'));
const protocolEntry = requireNative.resolve('@livekit/protocol');
const { DataPacket, ClientInfo_Capability } = requireNative('@livekit/protocol');
setLogLevel('silent');

const cap = 1024;
const payload = 'x'.repeat(cap + 4096);
const attrs = (id, request) => ({
  'lk.rpc_request_id': id,
  ...(request ? { 'lk.rpc_request_method': 'app.echo', 'lk.rpc_request_response_timeout_ms': '2000', 'lk.rpc_request_version': '2' } : {}),
});

async function fixture(t, direction) {
  const room = new Room({ adaptiveStream: false, dynacast: true, dataStream: { maxPayloadByteLength: cap } });
  // Test-only access to installed runtime ingress. The OneSay SDK never exposes
  // these objects or calls these private members as a product interface.
  assert.equal(typeof room.handleDataPacket, 'function');
  room.incomingDataStreamManager.setConnected(true);
  const sent = [], calls = [], readErrors = [];
  // Observe the original managers' bounded error projection; never replace
  // their payload reader or catch/rejection behavior.
  const log = { warn: (...args) => readErrors.push(args.map(String).join(' ')), error: () => {} };
  room.rpcServerManager.log = log; room.rpcClientManager.log = log;
  room.engine.sendDataPacket = async packet => { sent.push(packet); };
  let settle;
  const answer = new Promise(resolve => { settle = resolve; });
  let id = randomUUID();
  if (direction === 'request') {
    room.localParticipant.registerRpcMethod('app.echo', async data => { calls.push(data); return 'accepted'; });
    room.rpcServerManager.on('sendDataPacket', ({ packet }) => {
      if (packet.value.case === 'rpcResponse') settle(packet.value.value.value);
    });
  } else {
    // Create pending response state through the real public API, never by
    // manufacturing a pendingResponses entry. Only its transport is captured.
    const completion = room.localParticipant.performRpc({ destinationIdentity: 'peer', method: 'app.echo', payload: 'request', responseTimeout: 2000 });
    completion.then(value => settle({ case: 'payload', value }), error => settle({ case: 'error', value: error }));
    await Promise.resolve();
    const request = sent.find(packet => packet.value.case === 'rpcRequest');
    assert(request, 'actual upstream caller emitted its request');
    id = request.value.value.id;
    room.handleDataPacket(new DataPacket({ participantIdentity: 'peer', value: { case: 'rpcAck', value: { requestId: id } } }), 0);
  }
  t.after(async () => {
    room.rpcClientManager.handleParticipantDisconnected('peer');
    room.incomingDataStreamManager.setConnected(false);
    room.localParticipant.unregisterRpcMethod('app.echo');
    await room.engine.close();
    room.removeAllListeners();
  });
  return {
    calls, answer, readErrors,
    send(text, declaredLength, form, compressed = true) {
      const content = compressed ? new Uint8Array(deflateRawSync(Buffer.from(text))) : new TextEncoder().encode(text);
      const streamId = randomUUID();
      const deliver = value => {
        const packet = new DataPacket({ participantIdentity: 'peer', destinationIdentities: ['local'], kind: 0, value });
        // Preserve protobuf optional presence and execute the installed Room's
        // real reserved-topic handler, reader and decompressor.
        room.handleDataPacket(DataPacket.fromBinary(packet.toBinary()), 0);
      };
      deliver({ case: 'streamHeader', value: {
        streamId, topic: direction === 'request' ? 'lk.rpc_request' : 'lk.rpc_response',
        mimeType: 'text/plain', timestamp: 0n, attributes: attrs(id, direction === 'request'),
        contentHeader: { case: 'textHeader', value: {} }, compression: compressed ? 1 : 0,
        ...(declaredLength === undefined ? {} : { totalLength: BigInt(declaredLength) }),
        ...(form === 'inline' ? { inlineContent: content } : {}),
      } });
      if (form === 'chunked') {
        const split = Math.max(1, Math.floor(content.length / 2));
        deliver({ case: 'streamChunk', value: { streamId, chunkIndex: 0n, content: content.slice(0, split) } });
        deliver({ case: 'streamChunk', value: { streamId, chunkIndex: 1n, content: content.slice(split) } });
        deliver({ case: 'streamTrailer', value: { streamId, reason: '' } });
      }
    },
  };
}

test('installed upstream version and dist bytes are recorded for the resource boundary proof', async t => {
  for (const file of [nativeEntry, protocolEntry]) t.diagnostic(JSON.stringify({ path: file, sha256: createHash('sha256').update(await readFile(file)).digest('hex') }));
  const adapter = await readFile('src/rtc/native-room.ts', 'utf8');
  assert.match(adapter, /dataStream:\s*\{\s*maxPayloadByteLength:\s*64\s*\*\s*1024\s*\}/);
});

for (const direction of ['request', 'response']) {
  for (const form of ['inline', 'chunked']) {
    for (const declared of [undefined, 0, 1]) test(`${direction} ${form} compressed false length ${declared ?? 'absent'} cannot inflate beyond the room cap`, { timeout: 5000 }, async t => {
      const f = await fixture(t, direction);
      f.send(payload, declared, form);
      const result = await f.answer;
      assert.equal(result.case, 'error');
      assert.equal(result.value.code, 1500);
      assert.match(result.value.data, /Error reading RPC (request|response) payload/);
      assert.equal(f.calls.length, 0);
      assert(f.readErrors.some(message => (declared === 1 ? /maximum payload size|Extra chunk/ : /maximum payload size/).test(message)), 'actual upstream read failed at the decompression cap (or earlier truthful-length guard)');
    });
    test(`${direction} ${form} valid compressed content reaches the real RPC reader`, { timeout: 5000 }, async t => {
      const f = await fixture(t, direction), text = 'bounded text 😀';
      f.send(text, Buffer.byteLength(text), form);
      const result = await f.answer;
      assert.equal(result.case, 'payload');
      assert.equal(result.value, direction === 'request' ? 'accepted' : text);
      if (direction === 'request') assert.equal(f.calls[0].payload, text);
    });
  }
  test(`${direction} uncompressed absent length is checked by the server, not by the upstream decompression option`, { timeout: 5000 }, async t => {
    const f = await fixture(t, direction);
    f.send(payload, undefined, 'chunked', false);
    const result = await f.answer;
    assert.equal(result.case, 'payload');
    assert.equal(direction === 'request' ? f.calls[0].payload : result.value, payload);
  });
}

// Exercise the installed producer as well as its reader: never manufacture the
// RPC attributes or replace sendText. Only the socket boundary is captured and
// locally delivered, with the sender identity that a real server would attach.
for (const compressed of [false, true]) for (const form of ['inline', 'chunked']) {
  test(`official RPC v2 ${form} ${compressed ? 'compressed' : 'uncompressed'} request and response emission`, { timeout: 5000 }, async t => {
    const caller = new Room({ dataStream: { maxPayloadByteLength: 64 * 1024 } });
    const server = new Room({ dataStream: { maxPayloadByteLength: 64 * 1024 } });
    const capabilities = compressed ? [ClientInfo_Capability.CAP_COMPRESSION_DEFLATE_RAW] : [];
    for (const [room, remote] of [[caller, 'server'], [server, 'caller']]) {
      room.incomingDataStreamManager.setConnected(true);
      room.remoteParticipants.set(remote, new RemoteParticipant(
        room.engine.client, `PA_${remote}`, remote, undefined, undefined, undefined,
        undefined, undefined, [], 2, capabilities,
      ));
    }
    t.after(async () => {
      caller.rpcClientManager.handleParticipantDisconnected('server');
      server.localParticipant.unregisterRpcMethod('app.echo');
      for (const room of [caller, server]) {
        room.incomingDataStreamManager.setConnected(false);
        await room.engine.close();
        room.removeAllListeners();
      }
    });
    const packets = { request: [], response: [] };
    for (const [room, recipient, sender, direction] of [[caller, server, 'caller', 'request'], [server, caller, 'server', 'response']]) {
      room.engine.sendDataPacket = async (packet, kind) => {
        assert.equal(kind, 0);
        const actual = DataPacket.fromBinary(packet.toBinary());
        packets[direction].push(actual);
        const delivered = actual.clone();
        assert.equal(delivered.participantIdentity, '', 'SDK egress does not invent the server-normalized sender identity');
        delivered.participantIdentity = sender;
        recipient.handleDataPacket(delivered, 0);
      };
    }
    // Deterministic, incompressible-enough text forces the official chunked
    // path even when deflate is supported; the SDK still chooses the framing.
    const large = Array.from({ length: 500 }, (_, i) => createHash('sha256').update(`rpc-vector-${i}`).digest('hex')).join('');
    const text = form === 'chunked' ? large : compressed ? 'bounded-compressible-text '.repeat(80) : 'bounded text';
    const response = `reply:${text}`, calls = [];
    server.localParticipant.registerRpcMethod('app.echo', async data => { calls.push(data); return response; });
    assert.equal(await caller.localParticipant.performRpc({ destinationIdentity: 'server', method: 'app.echo', payload: text, responseTimeout: 12000 }), response);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].payload, text);
    assert.equal(calls[0].callerIdentity, 'caller');
    const requestHeader = packets.request.find(p => p.value.case === 'streamHeader').value.value;
    const requestId = requestHeader.attributes['lk.rpc_request_id'];
    assert.match(requestId, /^[0-9a-f-]{36}$/);
    const vector = { form, compression: compressed ? 'DEFLATE_RAW' : 'NONE', vectors: {} };
    for (const [direction, body, destination] of [['request', text, 'server'], ['response', response, 'caller']]) {
      const stream = packets[direction].filter(p => p.value.case.startsWith('stream'));
      assert(stream.length > 0);
      assert(packets[direction].every(p => p.value.case.startsWith('stream') || (direction === 'response' && p.value.case === 'rpcAck')), 'no legacy request/response encoder is used');
      const header = stream[0].value.value;
      assert.equal(stream[0].value.case, 'streamHeader');
      assert.deepEqual(header.attributes, direction === 'request' ? {
        'lk.rpc_request_id': requestId, 'lk.rpc_request_method': 'app.echo',
        'lk.rpc_request_response_timeout_ms': '12000', 'lk.rpc_request_version': '2',
      } : { 'lk.rpc_request_id': requestId });
      assert.equal(header.topic, `lk.rpc_${direction}`);
      assert.equal(header.mimeType, 'text/plain');
      assert.equal(header.totalLength, BigInt(Buffer.byteLength(body)), 'declared length is the uncompressed UTF-8 size');
      assert.equal(header.compression, compressed ? 1 : 0);
      assert.equal(header.contentHeader.case, 'textHeader');
      assert.equal(header.contentHeader.value.operationType, 0);
      assert.equal(header.contentHeader.value.version, 0);
      assert.equal(header.contentHeader.value.replyToStreamId, '');
      assert.deepEqual(header.contentHeader.value.attachedStreamIds, []);
      for (const packet of stream) {
        assert.equal(packet.kind, 0);
        assert.deepEqual(packet.destinationIdentities, [destination]);
        assert.equal(packet.value.value.streamId, header.streamId);
      }
      let content;
      if (form === 'inline') {
        assert.equal(stream.length, 1);
        assert(header.inlineContent instanceof Uint8Array);
        content = header.inlineContent;
      } else {
        assert.equal(header.inlineContent, undefined);
        assert.equal(stream.at(-1).value.case, 'streamTrailer');
        assert.equal(stream.at(-1).value.value.reason, '');
        const chunks = stream.slice(1, -1);
        assert(chunks.length >= 2);
        chunks.forEach((p, i) => { assert.equal(p.value.case, 'streamChunk'); assert.equal(p.value.value.chunkIndex, BigInt(i)); });
        content = Buffer.concat(chunks.map(p => p.value.value.content));
      }
      assert.equal(Buffer.from(compressed ? inflateRawSync(content) : content).toString('utf8'), body);
      // Original wire bytes remain available. A second
      // vector changes only generated UUIDs/timestamp for deterministic replay,
      // using the actual protobuf codec rather than a hand-written encoder.
      const normalized = stream.map(packet => {
        const value = packet.clone();
        value.value.value.streamId = direction === 'request' ? '11111111-1111-4111-8111-111111111111' : '22222222-2222-4222-8222-222222222222';
        if (value.value.case === 'streamHeader') {
          value.value.value.timestamp = 1n;
          value.value.value.attributes['lk.rpc_request_id'] = '33333333-3333-4333-8333-333333333333';
        }
        return value;
      });
      vector.vectors[direction] = {
        header: normalized[0].value.value.toJson({ emitDefaultValues: true }),
        raw_packet_protobuf_base64: stream.map(p => Buffer.from(p.toBinary()).toString('base64')),
        normalized_packet_protobuf_base64: normalized.map(p => Buffer.from(p.toBinary()).toString('base64')),
      };
      t.diagnostic(JSON.stringify({ direction, form, compressed, attributes: Object.keys(header.attributes).sort(), totalLength: String(header.totalLength), frameKinds: stream.map(p => p.value.case), payload_sha256: createHash('sha256').update(body).digest('hex') }));
    }
  });
}
