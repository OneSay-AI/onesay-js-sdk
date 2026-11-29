import assert from 'node:assert/strict';
import test from 'node:test';
import {resolve}from'node:path';
import {pathToFileURL}from'node:url';

const sdk=await import('../dist/index.js');
sdk.setCustomEndpoints({controlApi:'https://custom.invalid/v1',realtime:'wss://custom.invalid/v1'});
const {createAudioSession,validatePublicationAdmission}=await import('../dist/rtc/publication.js');
const id=(p,last='0')=>`${p}_${'0'.repeat(25)}${last}`;
const connection=()=>({connectionId:id('conn'),roomId:id('room'),appSessionId:id('appsess'),participantId:id('part'),generation:1,state:'prepared',expiresAt:new Date(Date.now()+50000).toISOString(),revokedAt:null});
const body=()=>({publication_id:id('pub'),signal_id:id('sig'),room_id:id('room'),participant_id:id('part'),source_id:id('src'),connection_id:id('conn'),connection_generation:1,publication_generation:1,profile:'audio.rtc.v1',media_direction:'input',desired_state:'active',state:'prepared',authority_expires_at:new Date(Date.now()+30000).toISOString(),requested_end_at:null,started_at:null,ended_at:null});
const admission=()=>{const data=body();return {data:{...data,binding_material:{type:'rtc.publication.v1',bind_handle:'a'.repeat(64),expires_at:data.authority_expires_at}}}};
const context=prepare=>({room:{captureMicrophone:async()=>{throw Error('unexpected capture')}},connection,closed:()=>false,prepare,end:async()=>{throw Error('unexpected')}});

test('microphone publication carries its exact operation delegation and never inherits identity',async()=>{
 const seen=[],delegationId=id('dlg');
 const session=createAudioSession(context(async input=>{seen.push(input);throw Error('denied by fixture');}));
 await assert.rejects(session.api.publishMicrophone({sourceId:id('src'),delegationId,idempotencyKey:'original-publish'}));
 assert.equal(seen.length,1);assert.equal(seen[0].delegationId,delegationId);assert.equal(seen[0].idempotencyKey,'original-publish');
 await assert.rejects(session.api.publishMicrophone({sourceId:id('src','1'),delegationId}),{code:'message_invalid'});
 assert.equal(seen.length,1);session.dispose();
 const calls=[],client=new sdk.OneSayClient({environment:'custom',tokenProvider:async()=>'synthetic-user-token',fetch:async(url,options)=>{calls.push(options);return new Response('{}',{status:403});}});
 await assert.rejects(client.rtc.endPublication(id('room'),id('pub'),{delegationId,idempotencyKey:'original-end'}));
 assert.equal(calls[0].headers['OneSay-Delegation-Id'],delegationId);assert.equal(calls[0].headers['idempotency-key'],'original-end');
});

test('publication end uses canonical HTTP and preserves desired versus observed state',async()=>{
 const seen=[];const data={...body(),desired_state:'ended',requested_end_at:new Date().toISOString()};
 const client=new sdk.OneSayClient({environment:'custom',tokenProvider:async()=>'synthetic-user-token',fetch:async(url,options)=>{seen.push({url,options});return new Response(JSON.stringify({data}),{status:200});}});
 const result=await client.rtc.endPublication(id('room'),id('pub'),{idempotencyKey:'unit-end'});
 assert.equal(result.state,'prepared');assert.equal(result.desiredState,'ended');assert.equal(result.endedAt,null);assert(Object.isFrozen(result));assert(!JSON.stringify(result).includes('bind_handle'));
 assert.equal(seen[0].url,`https://custom.invalid/v1/rooms/${id('room')}/rtc/publications/${id('pub')}/end`);assert.equal(seen[0].options.body,'{}');assert.equal(seen[0].options.headers['idempotency-key'],'unit-end');assert.equal(seen[0].options.cache,'no-store');
 for(const [room,pub]of [[id('room')+'\n',id('pub')],[id('room'),id('sig')]])await assert.rejects(client.rtc.endPublication(room,pub),e=>e.code==='message_invalid');
 assert.equal(seen.length,1);
});
test('invalid or native-bearing end responses never become OneSay resources',async()=>{
 for(const mutate of [p=>{p.room_id=id('room','1')},p=>{p.publication_id=id('pub','1')},p=>{p.desired_state='active';p.requested_end_at=null},p=>{p.bind_handle='a'.repeat(64)}]){
  const data={...body(),desired_state:'ended',requested_end_at:new Date().toISOString()};mutate(data);
  const client=new sdk.OneSayClient({environment:'custom',tokenProvider:async()=>'synthetic-user-token',fetch:async()=>new Response(JSON.stringify({data}),{status:200})});
  await assert.rejects(client.rtc.endPublication(id('room'),id('pub')),e=>e.code==='message_invalid');
 }
});
test('microphone preparation sends exact connection and Source without client permissions',async()=>{
 let input;const audio=createAudioSession(context(async(value)=>{input=value;throw new sdk.OneSayError('consent_required','Confirmation required.',{status:409,retryable:false,cause:{secret:'do-not-project'}})}));
 await assert.rejects(audio.api.publishMicrophone({sourceId:id('src'),idempotencyKey:'unit-create'}),e=>e.code==='consent_required'&&e.status===409&&e.cause===undefined);
 assert.deepEqual(input,{operationId:'createRTCPublication',idempotencyKey:'unit-create',path:{room_id:id('room')},body:{room_id:id('room'),app_session_id:id('appsess'),connection_id:id('conn'),connection_generation:1,source_id:id('src'),profile:'audio.rtc.v1',media_direction:'input'}});
 audio.dispose();
});
test('invalid microphone selections fail before requesting authority or capture',async()=>{
 let calls=0;const audio=createAudioSession(context(async()=>{calls++;throw Error('unexpected')}));
 for(const options of [{sourceId:id('src')+'\n'},{sourceId:id('src'),deviceId:''},{sourceId:id('src'),idempotencyKey:'bad key'},{sourceId:id('src'),timeoutMs:0}])await assert.rejects(audio.api.publishMicrophone(options),e=>e.code==='message_invalid');
 assert.equal(calls,0);audio.dispose();await assert.rejects(audio.api.publishMicrophone({sourceId:id('src')}),e=>e.code==='message_invalid');
});
test('caller mutation cannot retarget pending publication or retain its queue entry',async()=>{
 let input;const audio=createAudioSession(context(async(value)=>{input=value;throw new sdk.OneSayError('consent_required','Confirmation required.',{retryable:false})}));
 const settings={sourceId:id('src'),idempotencyKey:'immutable-key'};
 const pending=audio.api.publishMicrophone(settings);settings.sourceId=id('src','1');settings.idempotencyKey='mutated-key';
 await assert.rejects(pending,e=>e.code==='consent_required');assert.equal(input.body.source_id,id('src'));assert.equal(input.idempotencyKey,'immutable-key');
 await assert.rejects(audio.api.publishMicrophone({sourceId:id('src'),idempotencyKey:'new-attempt-key'}),e=>e.code==='consent_required');audio.dispose();
});
for(const [name,mutate]of [
 ['Source',x=>x.data.source_id=id('src','1')],['Room',x=>x.data.room_id=id('room','1')],['connection',x=>x.data.connection_id=id('conn','1')],
 ['generation',x=>x.data.connection_generation=2],['Participant',x=>x.data.participant_id=id('part','1')],['direction',x=>x.data.media_direction='output'],
 ['state',x=>x.data.state='published'],['desired state',x=>x.data.desired_state='ended'],['expiry',x=>x.data.binding_material.expires_at='2020-01-01T00:00:00Z'],
 ['lifetime',x=>{x.data.authority_expires_at=new Date(Date.now()+90000).toISOString();x.data.binding_material.expires_at=x.data.authority_expires_at}],
])test(`reject changed ${name} before native capture`,async()=>{
 const value=admission();mutate(value);const audio=createAudioSession(context(async()=>value));
 await assert.rejects(audio.api.publishMicrophone({sourceId:id('src')}),e=>e.code==='message_invalid'&&e.cause===undefined&&!JSON.stringify(e).includes('a'.repeat(64)));audio.dispose();
});
test('pending capture preparation is bounded, coalesced and cancelled on session disposal',async()=>{
 let calls=0;const audio=createAudioSession(context(async(_,scope)=>{calls++;return scope.race(new Promise(()=>{}))}));
 const one=audio.api.publishMicrophone({sourceId:id('src'),idempotencyKey:'pending-key',timeoutMs:5000});
 const two=audio.api.publishMicrophone({sourceId:id('src'),idempotencyKey:'pending-key'});assert.equal(one,two);
 await assert.rejects(audio.api.publishMicrophone({sourceId:id('src'),idempotencyKey:'different'}),e=>e.code==='resource_state_invalid');
 const pending=[one];for(let i=1;i<8;i++)pending.push(audio.api.publishMicrophone({sourceId:id('src',String(i)),timeoutMs:5000}));
 const completed=Promise.allSettled(pending);
 await assert.rejects(audio.api.publishMicrophone({sourceId:id('src','8')}),e=>e.code==='quota_exceeded');
 await Promise.resolve();audio.dispose();const outcomes=await completed;assert(outcomes.every(r=>r.status==='rejected'&&r.reason.type==='sdk.rtc_cancelled'));assert.equal(calls,8);
});
test('cancellation after prepared response never starts native capture',async()=>{
 const cancelled=new AbortController();const audio=createAudioSession(context(async()=>{cancelled.abort();return admission()}));
 await assert.rejects(audio.api.publishMicrophone({sourceId:id('src'),signal:cancelled.signal}),e=>e.type==='sdk.rtc_cancelled');audio.dispose();
});

test('Human audio retains separate first-use and business-hard deadlines',()=>{
 const c={...connection(),expiresAt:new Date(Date.now()+240000).toISOString()};
 const value=admission();value.data.authority_expires_at=new Date(Date.now()+180000).toISOString();
 const got=validatePublicationAdmission(value.data,c,id('src'),'audio.rtc.v1');
 assert(got.expires<Date.parse(got.snapshot.authorityExpiresAt));
 for(const bad of [()=>{value.data.binding_material.expires_at=new Date(Date.now()+70000).toISOString()},()=>{value.data.binding_material.expires_at=new Date(Date.now()+1000).toISOString();value.data.authority_expires_at=new Date(Date.now()+500).toISOString()},()=>{value.data.authority_expires_at=new Date(Date.now()+300000).toISOString()}]){bad();assert.throws(()=>validatePublicationAdmission(value.data,c,id('src'),'audio.rtc.v1'));}
 const data=admission();data.data.profile='data.rtc.v1';data.data.authority_expires_at=new Date(Date.now()+45000).toISOString();
 const dataAdmission=validatePublicationAdmission(data.data,c,id('src'),'data.rtc.v1');
 assert(dataAdmission.expires<Date.parse(dataAdmission.snapshot.authorityExpiresAt));
});

// no local timer ends the published microphone; only the caller or LiveKit does.
test('consumed first-use audio material does not become the local business lifetime',async()=>{
 const timers=[],originalTimeout=globalThis.setTimeout;
 const c={...connection(),expiresAt:new Date(Date.now()+240000).toISOString()};
 const value=admission();value.data.authority_expires_at=new Date(Date.now()+180000).toISOString();
 let stops=0,publishes=0;
 const track={publish:async()=>{publishes++},unpublish:async()=>{},stop(){stops++},mute:async()=>{},unmute:async()=>{}};
 const audio=createAudioSession({...context(async()=>value),connection:()=>c,room:{captureMicrophone:async()=>track}});
 globalThis.setTimeout=(fn,delay,...args)=>{timers.push(delay);return originalTimeout(fn,delay,...args)};
 try{
  const result=await audio.api.publishMicrophone({sourceId:id('src')});
  assert.equal(result.state,'publishing');assert.equal(publishes,1);assert.equal(stops,0);
  assert(!timers.some(delay=>delay>170000&&delay<=180000),'no local timer at the publication authority end');
  assert.equal(value.data.binding_material.bind_handle,'');
 }finally{audio.dispose();globalThis.setTimeout=originalTimeout;}
 assert.equal(stops,1);
});

test('the publication authority end does not stop a published microphone',async t=>{
 const now=Date.now();t.mock.timers.enable({apis:['Date','setTimeout'],now});
 const c={...connection(),expiresAt:new Date(now+240000).toISOString()};
 const value=admission();value.data.authority_expires_at=new Date(now+30000).toISOString();value.data.binding_material.expires_at=value.data.authority_expires_at;
 let stops=0;const track={publish:async()=>{},unpublish:async()=>{},stop(){stops++},mute:async()=>{},unmute:async()=>{}};
 const audio=createAudioSession({...context(async()=>value),connection:()=>c,room:{captureMicrophone:async()=>track}});
 try{
  const result=await audio.api.publishMicrophone({sourceId:id('src')});
  t.mock.timers.tick(30001);assert.equal(stops,0);assert.equal(result.state,'publishing');
  t.mock.timers.tick(3600000);assert.equal(stops,0);assert.equal(result.state,'publishing');
 }finally{audio.dispose();}
 assert.equal(stops,1);
});
test('long business authority cannot rescue material that expires during capture',async()=>{
 const start=Date.now(),originalNow=Date.now;
 const c={...connection(),expiresAt:new Date(start+240000).toISOString()};
 const value=admission();value.data.authority_expires_at=new Date(start+180000).toISOString();value.data.binding_material.expires_at=new Date(start+1000).toISOString();
 let stops=0,publishes=0;
 const track={publish:async()=>{publishes++},unpublish:async()=>{},stop(){stops++},mute:async()=>{},unmute:async()=>{}};
 const audio=createAudioSession({...context(async()=>value),connection:()=>c,room:{captureMicrophone:async()=>{Date.now=()=>start+1001;return track}}});
 try{await assert.rejects(audio.api.publishMicrophone({sourceId:id('src')}),e=>e.code==='message_invalid');assert.equal(publishes,0);assert.equal(stops,1);}
 finally{audio.dispose();Date.now=originalNow;}
});

// The runtime rejects with upstream MediaDeviceFailure.getFailure's reason ({ failure }); a denied permission
// and a missing microphone (not retryable) have tests of their own.
test('a microphone held by another capture is explicit resource_busy, other failures stay capture failures',async()=>{
 const c={...connection(),expiresAt:new Date(Date.now()+240000).toISOString()};
 const busy=Object.assign(new Error('device in use'),{failure:'DeviceInUse'});
 const cases=[
  [async()=>{throw busy},'resource_busy'],
  [()=>{throw Object.assign(new Error('legacy'),{failure:'DeviceInUse'})},'resource_busy'],
  [async()=>{throw Object.assign(new Error('unclassified'),{failure:'Other'})},'client_audio_capture_failed'],
  [()=>{throw Error('opaque')},'client_audio_capture_failed'],
 ];
 for(const [captureMicrophone,code] of cases){
  const audio=createAudioSession({...context(async()=>admission()),connection:()=>c,room:{captureMicrophone}});
  try{await assert.rejects(audio.api.publishMicrophone({sourceId:id('src')}),e=>e.code===code&&e.retryable===true&&e.resourceId===id('pub')&&!/device in use|legacy|unclassified|opaque/.test(e.message));}
  finally{audio.dispose();}
 }
});
