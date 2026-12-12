import assert from 'node:assert/strict';
import test from 'node:test';
import {resolve}from'node:path';
import {pathToFileURL}from'node:url';

const sdk=await import('../dist/index.js');
sdk.setCustomEndpoints({controlApi:'https://custom.invalid/v1',realtime:'wss://custom.invalid/v1'});
const id=prefix=>`${prefix}_${'0'.repeat(26)}`;
const roomId=id('room'),appSessionId=id('appsess'),connectionId=id('conn');
const resource=()=>({connection_id:connectionId,room_id:roomId,app_session_id:appSessionId,participant_id:id('part'),service_kind:'rtc',connection_generation:1,state:'prepared',expires_at:new Date(Date.now()+50000).toISOString(),revoked_at:null});
const admission=()=>({data:{...resource(),capabilities:{audio:false,data_packets:false,data_tracks:false,e2ee:false},connection_material:{type:'livekit.v1',server_url:'ws://127.0.0.1:9',access_token:'synthetic.payload.signature',expires_at:new Date(Date.now()+40000).toISOString()}}});
const setup=fetch=>new sdk.OneSayClient({environment:'custom',tokenProvider:async()=>'synthetic-user-token',fetch});
const connect=client=>client.rtc.connect({roomId,appSessionId,idempotencyKey:'fixture-create-key',timeoutMs:1000});

test('delegated connection mutations transport the original selector and key without granting access',async()=>{
 const seen=[],delegationId=id('dlg');
 const client=setup(async(url,options)=>{seen.push({url,options});return new Response('{}',{status:403});});
 for(const call of [()=>client.rtc.connect({roomId,appSessionId,delegationId,idempotencyKey:'delegated-connect'}),()=>client.rtc.revoke(connectionId,{delegationId,idempotencyKey:'delegated-revoke'})])await assert.rejects(call);
 assert.equal(seen.length,2);
 for(const request of seen)assert.equal(request.options.headers['OneSay-Delegation-Id'],delegationId);
 assert.deepEqual(seen.map(v=>v.options.headers['idempotency-key']),['delegated-connect','delegated-revoke']);
 for(const options of [{delegationId},{delegationId:'bad',idempotencyKey:'original'}])await assert.rejects(client.rtc.connect({roomId,appSessionId,...options}),{code:'message_invalid'});
 assert.equal(seen.length,2);
});

test('root SDK imports without browser globals and exports no native object or material parser',()=>{
 assert.equal(typeof sdk.OneSayClient,'function');
 for(const name of ['Room','Track','createNativeRoom','createRTCClient','parseRTCJSON','AccessToken'])assert.equal(name in sdk,false,name);
 assert.throws(()=>new sdk.OneSayClient({environment:'custom',tokenProvider:async()=>'',apiKey:'disallowed'}),e=>e.code==='authentication_required');
 assert.throws(()=>new sdk.OneSayClient({environment:'invented',tokenProvider:async()=>''}),e=>e.code==='message_invalid');
});
test('invalid resource IDs, idempotency keys and limits never contact Control',async()=>{
 let calls=0;const client=setup(async()=>{calls++;throw Error('unexpected')});
 for(const options of [{roomId:roomId+'\n',appSessionId},{roomId,appSessionId:id('usr')},{roomId,appSessionId,idempotencyKey:'bad key'},{roomId,appSessionId,timeoutMs:0}])await assert.rejects(client.rtc.connect(options),e=>e.code==='message_invalid');
 await assert.rejects(client.rtc.get(roomId),e=>e.code==='message_invalid');assert.equal(calls,0);
});
test('pending tokenProvider and pending body obey abort/deadline without leaking provider errors',async()=>{
 let calls=0;const client=new sdk.OneSayClient({environment:'custom',tokenProvider:()=>new Promise(()=>{}),fetch:async()=>{calls++;throw Error('unexpected')}});
 await assert.rejects(client.rtc.connect({roomId,appSessionId,timeoutMs:15}),e=>e.type==='sdk.rtc_cancelled');assert.equal(calls,0);
 const aborted=new AbortController();aborted.abort();
 await assert.rejects(client.rtc.get(connectionId,{signal:aborted.signal}),e=>e.type==='sdk.rtc_cancelled');assert.equal(calls,0);
 const failing=new sdk.OneSayClient({environment:'custom',tokenProvider:async()=>{throw Error('private-provider-value')},fetch:async()=>{calls++;}});
 await assert.rejects(failing.rtc.get(connectionId),e=>!JSON.stringify(e).includes('private-provider-value')&&e.cause===undefined);
 let cancelled=false;
 const hanging=setup(async()=>new Response(new ReadableStream({start(){},cancel(){cancelled=true;}}),{status:200}));
 await assert.rejects(hanging.rtc.get(connectionId,{timeoutMs:15}),e=>e.type==='sdk.rtc_cancelled');
 assert.equal(cancelled,true,'deadline cancels the response reader');
});
test('get/revoke reuse canonical requests and return frozen OneSay-only snapshots',async()=>{
 const seen=[],response=resource();
 const client=setup(async(url,init)=>{seen.push({url,init});return new Response(JSON.stringify({data:response}),{status:200});});
 const first=await client.rtc.get(connectionId);assert.equal(first.connectionId,connectionId);assert(Object.isFrozen(first));
 assert.equal('connection_material' in first,false);
 response.state='revoking';const revoked=await client.rtc.revoke(connectionId,{idempotencyKey:'fixture-revoke-key'});assert.equal(revoked.state,'revoking');
 assert.equal(seen[0].url,`https://custom.invalid/v1/rtc/connections/${connectionId}`);
 assert.equal(seen[1].init.body,'{}');assert.equal(seen[1].init.headers['idempotency-key'],'fixture-revoke-key');
 assert(seen.every(x=>x.init.headers.authorization==='Bearer synthetic-user-token'&&x.init.redirect==='error'&&x.init.cache==='no-store'&&x.init.credentials==='omit'));
});
test('Control failures preserve canonical Consent errors without pretending connection success',async()=>{
 const client=setup(async()=>new Response(JSON.stringify({error:{code:'consent_required',type:'fixture.consent',message:'Confirmation required.',request_id:id('req'),retryable:false,details:{}}}),{status:409}));
 await assert.rejects(connect(client),e=>e.code==='consent_required'&&e.status===409&&e.cause===undefined);
});
for(const [name,mutate]of [
 ['other Room',x=>{x.data.room_id=id('room').replace(/0$/,'1')}],
 ['other AppSession',x=>{x.data.app_session_id=id('appsess').replace(/0$/,'1')}],
 ['revoking admission',x=>{x.data.state='revoking'}],
 ['malformed material expiry',x=>{x.data.connection_material.expires_at='not-a-timestamp'}],
 ['impossible material expiry',x=>{x.data.connection_material.expires_at='2026-02-29T00:00:00Z'}],
 ['material outlives resource',x=>{x.data.expires_at=new Date(Date.now()+1000).toISOString()}],
 ['URL userinfo',x=>{x.data.connection_material.server_url='wss://secret@rtc.example.invalid'}],
 ['URL query',x=>{x.data.connection_material.server_url='wss://rtc.example.invalid?token=secret'}],
 ['unparseable URL',x=>{x.data.connection_material.server_url='wss://[invalid]/'}],
 ['platform secret',x=>{x.data.connection_material.api_secret='long-lived-secret'}],
 ['native injection',x=>{x.data.native_room={}}],
])test(`reject ${name} before importing native SDK`,async()=>{
 const body=admission();mutate(body);const client=setup(async()=>new Response(JSON.stringify(body),{status:201}));
 await assert.rejects(connect(client),e=>e.code==='message_invalid'&&!JSON.stringify(e).includes('synthetic.payload.signature'));
});
test('duplicate keys, oversized input and wrong query target cannot pass typed decoding',async()=>{
 for(const wire of ['{"data":{},"data":{}}',' '.repeat(32769),JSON.stringify({data:{...resource(),connection_id:id('conn').replace(/0$/,'1')}})]){
  await assert.rejects(setup(async()=>new Response(wire,{status:200})).rtc.get(connectionId),e=>e.code==='message_invalid');
 }
 await assert.rejects(setup(async()=>new Response(null,{status:204})).rtc.get(connectionId),e=>e.code==='message_invalid');
});
test('a 202 accepted Room preparation is waited out with a derived key; delegated requests return it',async()=>{
 const accepted=JSON.stringify({data:{room_id:roomId,state:'preparing',retry_after_ms:250}});
 const keys=[];
 const client=setup(async(url,init)=>{keys.push(init.headers['idempotency-key']);
  return keys.length===1?new Response(accepted,{status:202}):new Response(JSON.stringify(admission()),{status:201});});
 await assert.rejects(client.rtc.connect({roomId,appSessionId,idempotencyKey:'fixture-create-key',timeoutMs:3000}),e=>!(e.code==='resource_state_invalid'&&e.retryable===true));
 assert.deepEqual(keys,['fixture-create-key','fixture-create-key:ready-1']);
 const wrong=setup(async()=>new Response(JSON.stringify({data:{room_id:id('room').replace(/0$/,'1'),state:'preparing',retry_after_ms:250}}),{status:202}));
 await assert.rejects(connect(wrong),e=>e.code==='message_invalid');
 const delegated=[],delegationId=id('dlg');
 const selector=setup(async(url,init)=>{delegated.push(init.headers['idempotency-key']);return new Response(accepted,{status:202});});
 await assert.rejects(selector.rtc.connect({roomId,appSessionId,delegationId,idempotencyKey:'delegated-connect',timeoutMs:1000}),e=>e.code==='resource_state_invalid'&&e.retryable===true);
 assert.deepEqual(delegated,['delegated-connect']);
});
test('the accepted shape is valid only with status 202, and 202 only with the accepted shape',async()=>{
 const accepted=JSON.stringify({data:{room_id:roomId,state:'preparing',retry_after_ms:250}});
 for(const [body,status] of [[accepted,201],[accepted,200],[JSON.stringify(admission()),202]]){
  let calls=0;const client=setup(async()=>{calls++;return new Response(body,{status});});
  await assert.rejects(connect(client),e=>e.code==='message_invalid',`${status}`);
  assert.equal(calls,1,'a mismatched success is not retried');
 }
});
