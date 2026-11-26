import test from 'node:test';
import assert from 'node:assert/strict';
import { verifyTurnstile } from '../src/lib/turnstile.ts';
const result = (body, status = 200) => async () => new Response(JSON.stringify(body), {status});
const good = {success:true,hostname:'alianzava.com',action:'event_registration'};
test('requires configured secret and valid token without contacting Cloudflare', async () => {
 const noFetch = () => { throw new Error('Must not call'); };
 assert.equal(await verifyTurnstile('token',undefined,'alianzava.com',noFetch),'unavailable');
 for(const token of [undefined,'',123,'a'.repeat(2049)]) assert.equal(await verifyTurnstile(token,'secret','alianzava.com',noFetch),'invalid');
});
test('accepts only verified tokens for the correct hostname and action', async () => {
 assert.equal(await verifyTurnstile('token','secret','alianzava.com',result(good)),'valid');
 for(const body of [{...good,hostname:'other.com'},{...good,action:'login'},{...good,success:false},{success:true},{success:false,'error-codes':['timeout-or-duplicate']}]) {
  assert.equal(await verifyTurnstile('token','secret','alianzava.com',result(body)),'invalid');
 }
});
test('fails closed for outages, invalid secrets and malformed responses', async () => {
 for(const request of [result({},503),result({'error-codes':['invalid-input-secret']}),async()=>{throw new Error('timeout')},async()=>new Response('invalid json')]) {
  assert.equal(await verifyTurnstile('token','secret','alianzava.com',request),'unavailable');
 }
});
test('posts token and secret to Cloudflare Siteverify', async () => {
 await verifyTurnstile('token','secret','alianzava.com',async(url,options)=>{
  assert.equal(url,'https://challenges.cloudflare.com/turnstile/v0/siteverify');
  assert.equal(options.method,'POST');
  assert.deepEqual(JSON.parse(options.body),{secret:'secret',response:'token'});
  assert.ok(options.signal);
  return new Response(JSON.stringify(good));
 });
});
