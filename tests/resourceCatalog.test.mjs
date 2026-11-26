import test from 'node:test';
import assert from 'node:assert/strict';
import {matchesResource,compareResources} from '../src/lib/resourceCatalog.ts';
const item={title:'Formación de líderes',description:'Cuidado pastoral para la iglesia',author:'Juan Spyker',tags:['Liderazgo','Formación'],date:'2026-11-25'};
const filters={q:'',topic:'',author:'',from:'',to:'',sort:'newest'};
test('search matches accents, words, author and topics',()=>{
 assert.equal(matchesResource(item,{...filters,q:'formacion LIDERES'}),true);
 assert.equal(matchesResource(item,{...filters,q:'spyker liderazgo'}),true);
 assert.equal(matchesResource(item,{...filters,q:'formacion inexistente'}),false);
 assert.equal(matchesResource(item,{...filters,topic:'formacion',author:'Juan Spyker'}),true);
 assert.equal(matchesResource(item,{...filters,topic:'familia'}),false);
});
test('date filters are inclusive',()=>{
 assert.equal(matchesResource(item,{...filters,from:'2026-11-25',to:'2026-11-25'}),true);
 assert.equal(matchesResource(item,{...filters,to:'2026-11-24'}),false);
});
test('catalog sorts dates and Spanish titles',()=>{
 const older={...item,date:'2025-01-01',title:'Acompañamiento'};
 assert.ok(compareResources(item,older,'newest')<0);
 assert.ok(compareResources(item,older,'oldest')>0);
 assert.ok(compareResources(item,older,'title')>0);
});
