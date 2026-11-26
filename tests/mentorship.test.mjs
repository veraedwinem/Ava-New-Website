import test from 'node:test';
import assert from 'node:assert/strict';
import {validateMentorship,mentoringGoals} from '../src/lib/mentorship.ts';
import {verifyTurnstile} from '../src/lib/turnstile.ts';
const valid={name:'Prueba local',email:'TEST@example.com',phone:'+52 443 123 4567',birthDate:'1980-05-25',consent:true};
test('mentorship accepts required fields and retains optional context',()=>{
 const data=validateMentorship({...valid,goals:[mentoringGoals[0],mentoringGoals[2]],attendance:'125',modality:'Virtual'});
 assert.equal(data.email,'test@example.com'); assert.equal(data.phone,'+524431234567');assert.equal(data.details.attendance,125);assert.equal(data.details.goals.length,2);
});
test('mentorship rejects invalid dates, consent, ratings and injected goals',()=>{
 for(const change of [{birthDate:'1980-02-31'},{birthDate:'2099-01-01'},{consent:false},{teamHealth:'6'},{goals:['unknown']},{attendance:'-1'},{phone:'4431234567'},{modality:'unknown'}]) assert.throws(()=>validateMentorship({...valid,...change}));
});
test('event tokens cannot be reused for mentorship',async()=>{
 const response=async()=>new Response(JSON.stringify({success:true,hostname:'alianzava.com',action:'event_registration'}));
 assert.equal(await verifyTurnstile('token','secret','alianzava.com',response,'mentorship_request'),'invalid');
});
