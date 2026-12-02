import test from 'node:test';
import assert from 'node:assert/strict';
import { IncomingMessage } from 'node:http';
import { Socket } from 'node:net';
import { NodeApp } from 'astro/app/node';
import config from '../astro.config.mjs';
function request(host,forwardedHost,origin){
 const req=new IncomingMessage(new Socket());req.url='/api/admin/login';req.method='POST';
 req.headers={host,'x-forwarded-host':forwardedHost,'x-forwarded-proto':'https',origin,'content-type':'application/x-www-form-urlencoded'};
 return NodeApp.createRequest(req,{skipBody:true,allowedDomains:config.security.allowedDomains});
}
test('Vercel requests retain the trusted public origin and HTTPS',()=>{
 assert.equal(config.security.checkOrigin,true);
 for(const host of ['alianzava.com','www.alianzava.com']){
  const r=request('internal.vercel.app',host,`https://${host}`);
  assert.equal(new URL(r.url).origin,r.headers.get('origin'));
  assert.equal(new URL(r.url).protocol,'https:');
 }
 const direct=request('alianzava.com',undefined,'https://alianzava.com');
 assert.equal(new URL(direct.url).origin,'https://alianzava.com');
});
test('foreign origins and injected forwarded hosts do not become trusted AVA requests',()=>{
 const foreign=request('internal.vercel.app','alianzava.com','https://attacker.example');
 assert.notEqual(new URL(foreign.url).origin,foreign.headers.get('origin'));
 for(const host of ['attacker.example','alianzava.com.attacker.example','alianzava.com/attacker']){
  const spoof=request('alianzava.com',host,'https://attacker.example');
  assert.equal(new URL(spoof.url).hostname,'alianzava.com');
  assert.notEqual(new URL(spoof.url).origin,spoof.headers.get('origin'));
 }
});
