import test from 'node:test';
import assert from 'node:assert/strict';
import {notificationMessage,notifyMentorship} from '../src/lib/mentorshipNotification.ts';
const application={id:'test-id',name:'Ana <script>alert(1)</script>',email:'test@example.invalid',phone:'+12025550123',church:'Iglesia & comunidad'};
test('notification targets coordination, escapes HTML and links to protected admin',()=>{
 const message=notificationMessage(application);
 assert.deepEqual(message.to,['coordinacion@alianzava.com']);
 assert.equal(message.reply_to,application.email);
 assert.doesNotMatch(message.html,/<script>/);
 assert.match(message.html,/&lt;script&gt;/);
 assert.match(message.html,/Iglesia &amp; comunidad/);
 assert.match(message.text,/https:\/\/alianzava.com\/admin\/mentorias/);
});
test('missing API key never sends',async()=>{
 let calls=0;assert.equal(await notifyMentorship(application,{},async()=>{calls++;}),'unconfigured');assert.equal(calls,0);
});
test('successful notification passes private API key and fixed idempotency key',async()=>{
 const result=await notifyMentorship(application,{apiKey:'test-key',from:'AVA <avisos@example.com>'},async(url,options)=>{
  assert.equal(url,'https://api.resend.com/emails');assert.equal(options.headers.Authorization,'Bearer test-key');assert.equal(options.headers['Idempotency-Key'],'mentorship/test-id');
  assert.equal(JSON.parse(options.body).from,'AVA <avisos@example.com>');
  return Response.json({id:'email-id'});
 });assert.equal(result,'sent');
});
test('transient errors retry identical payload and key; permanent errors do not',async()=>{
 const calls=[];
 assert.equal(await notifyMentorship(application,{apiKey:'test-key'},async(url,options)=>{calls.push(options);return calls.length===1?Response.json({}, {status:503}):Response.json({id:'email-id'});}),'sent');
 assert.equal(calls.length,2);assert.equal(calls[0].body,calls[1].body);assert.equal(calls[0].headers['Idempotency-Key'],calls[1].headers['Idempotency-Key']);
 let count=0;assert.equal(await notifyMentorship(application,{apiKey:'test-key'},async()=>{count++;return Response.json({}, {status:403});}),'failed');assert.equal(count,1);
});
test('network failure is contained after two attempts',async()=>{
 let count=0;assert.equal(await notifyMentorship(application,{apiKey:'test-key'},async()=>{count++;throw new Error('network');}),'failed');assert.equal(count,2);
});
