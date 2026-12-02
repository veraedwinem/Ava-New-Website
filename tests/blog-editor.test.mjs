import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import sharp from 'sharp';
import YAML from 'yaml';
import { createMarkdownProcessor } from '@astrojs/markdown-remark';
import { validateBlogDocument, markdownFor, slugify, safeLink } from '../src/lib/blogEditor.ts';
import { GithubBlog, githubConfig } from '../src/lib/blogGithub.ts';
import { prepareBlogImage } from '../src/lib/blogImages.ts';
const sample=()=>validateBlogDocument({title:'Una enseñanza para la comunidad',slug:'una-ensenanza',description:'Una descripción que invita a seguir creciendo en comunidad.',author:'Alianza Vida Abundante',pubDate:'2026-11-30',tags:['Pastoral'],draft:true,cover:{source:'/uploads/blog/portada.webp',alt:'Pastores en comunidad'},blocks:[{type:'h2',runs:[{text:'Un llamado compartido'}]},{type:'paragraph',runs:[{text:'Un artículo para acompañar a pastores e iglesias en su camino.',bold:true}]}]});
const op='aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa';
function mockGithub(){
 const blobs=new Map(),trees=new Map(),commits=new Map(),calls=[];let head='initial',failAfterPatch=false,conflictOnce=false;
 const hash=value=>createHash('sha1').update(value).digest('hex');
 const initial=new Map([['README.md','original']]);trees.set('tree-initial',initial);commits.set(head,{tree:{sha:'tree-initial'}});
 const addFile=(path,content)=>{const sha=hash(content);blobs.set(sha,Buffer.from(content));trees.get(commits.get(head).tree.sha).set(path,sha);return sha;};
 async function request(url,options={}){
  const route=new URL(url).pathname.split('/repos/test/site/')[1],body=options.body?JSON.parse(options.body):undefined,method=options.method??'GET';calls.push({route,method,body,authorization:options.headers?.Authorization});
  const response=(data,status=200)=>new Response(JSON.stringify(data),{status});
  if(route.startsWith('contents/')){const ref=new URL(url).searchParams.get('ref');const sha=trees.get(commits.get(ref==='main'?head:ref)?.tree.sha)?.get(decodeURIComponent(route.slice(9)));if(!sha)return response({},404);return response({type:'file',encoding:'base64',sha,content:blobs.get(sha).toString('base64')});}
  if(route==='git/ref/heads/main')return response({object:{sha:head}});
  if(route.startsWith('git/commits/')&&method==='GET')return response(commits.get(route.split('/').at(-1)));
  if(route.startsWith('git/trees/')&&method==='GET')return response({truncated:false,tree:[...trees.get(route.split('/').at(-1))].map(([path,sha])=>({path,sha}))});
  if(route==='git/blobs'){const data=Buffer.from(body.content,body.encoding==='base64'?'base64':'utf8'),sha=hash(data);blobs.set(sha,data);return response({sha},201);}
  if(route==='git/trees'){const tree=new Map(trees.get(body.base_tree));body.tree.forEach(f=>f.sha===null?tree.delete(f.path):tree.set(f.path,f.sha));const sha=hash(JSON.stringify([...tree]));trees.set(sha,tree);return response({sha},201);}
  if(route==='git/commits'){const sha=hash(JSON.stringify(body));commits.set(sha,{...body,tree:{sha:body.tree}});return response({sha},201);}
  if(route==='git/refs/heads/main'){
   if(conflictOnce){conflictOnce=false;const old=trees.get(commits.get(head).tree.sha),newTree=new Map(old);trees.set('concurrent-tree',newTree);commits.set('concurrent',{tree:{sha:'concurrent-tree'}});head='concurrent';addFile('other-file.txt','preserve concurrent work');addFile('src/data/blog-editor/index.json',JSON.stringify([{slug:'otro-articulo',title:'Otro artículo',draft:true,pubDate:'2026-11-30',updatedAt:'2026-11-30T00:00:00Z'}]));return response({},409);}
   if(commits.get(body.sha).parents[0]!==head)return response({},409);
   assert.equal(body.force,false);head=body.sha;if(failAfterPatch){failAfterPatch=false;throw Error('connection lost');}return response({object:{sha:head}});
  }
  throw Error('Unhandled request '+method+' '+route);
 }
 return {request,calls,addFile,read:path=>{const sha=trees.get(commits.get(head).tree.sha).get(path);return blobs.get(sha)?.toString();},setTimeout:()=>{failAfterPatch=true;},setConflict:()=>{conflictOnce=true;}};
}
const config={token:'test-secret',owner:'test',repo:'site',branch:'main'};
test('editor creates schema-compatible Markdown and treats scripts/frontmatter injection as text',async()=>{
 const doc=sample();doc.title='Título: "test"\n---\ndraft: false';doc.blocks.push({type:'paragraph',runs:[{text:'<script>alert(1)</script>\n# H1\n[mal](javascript:alert(1))'}]});
 const markdown=markdownFor(validateBlogDocument(doc));const front=YAML.parse(markdown.split('---\n')[1]);assert.equal(front.title,doc.title);assert.equal(front.draft,true);assert.equal(front.image.url,doc.cover.source);assert.equal(front.pubDate,'2026-11-30');
 const renderer=await createMarkdownProcessor();const {code}=await renderer.render(markdown.split('---\n').slice(2).join('---\n'));assert.doesNotMatch(code,/<script|<h1|href="javascript:/);assert.match(code,/(?:&lt;|&#x3C;)script(?:&gt;|>)/);assert.match(code,/<strong>/);
 assert.equal(slugify('Ánimo y comunión: ¡crezcamos!'),'animo-y-comunion-crezcamos');
});
test('editor rejects traversal, unsafe links, malformed dates, missing images and oversized content',()=>{
 for(const slug of ['../home','hola/otro','mayuscula-A'])assert.throws(()=>validateBlogDocument({...sample(),slug}));
 for(const url of ['javascript:alert(1)','data:text/html,test','https://user:pass@example.com'])assert.throws(()=>safeLink(url));
 assert.throws(()=>validateBlogDocument({...sample(),pubDate:'2026-02-30'}));assert.throws(()=>validateBlogDocument({...sample(),cover:{source:'https://example.com/test.svg',alt:'Portada'}}));assert.throws(()=>validateBlogDocument({...sample(),blocks:[]}));
});
test('images are decoded and converted to immutable WebP; SVG and invalid bytes are rejected',async()=>{
 const original=await sharp({create:{width:1800,height:900,channels:3,background:'#162f61'}}).png().toBuffer();const image=await prepareBlogImage(original,'una-ensenanza');const meta=await sharp(image.bytes).metadata();assert.equal(meta.format,'webp');assert.equal(meta.width,1600);assert.match(image.path,/^public\/uploads\/blog\/una-ensenanza-[a-f0-9]{20}\.webp$/);
 await assert.rejects(()=>prepareBlogImage(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"></svg>'),'test'));await assert.rejects(()=>prepareBlogImage(Buffer.from('not an image'),'test'));
});
test('publishing writes images, Markdown, editor source and index in one non-forced branch update',async()=>{
 const mock=mockGithub(),api=new GithubBlog(config,mock.request);const result=await api.save(sample(),[{path:'public/uploads/blog/portada.webp',bytes:Buffer.from('image')}],null,op,'hash');
 assert.equal(mock.calls.filter(c=>c.method==='PATCH').length,1);assert.match(mock.read('src/content/blog/una-ensenanza.md'),/draft: true/);assert.equal(JSON.parse(mock.read('src/data/blog-editor/index.json'))[0].slug,'una-ensenanza');assert.equal((await api.load('una-ensenanza')).revision,result.revision);assert.equal(mock.calls[0].authorization,'Bearer test-secret');
 const retry=await api.save(sample(),[],null,op,'hash');assert.equal(retry.alreadySaved,true);assert.equal(mock.calls.filter(c=>c.method==='PATCH').length,1);
});
test('drafts reopen and publish; stale editors and legacy filename collisions cannot overwrite',async()=>{
 const mock=mockGithub(),api=new GithubBlog(config,mock.request);const first=await api.save(sample(),[],null,op,'first');const doc={...sample(),draft:false};const next=await api.save(doc,[],first.revision,'second','second');assert.match(mock.read('src/content/blog/una-ensenanza.md'),/draft: false/);
 await assert.rejects(()=>api.save(doc,[],first.revision,'third','third'),/otra sesión/);await assert.rejects(()=>api.save(sample(),[],next.revision,'fourth','fourth'),/ya está publicado/);
 const legacy=mockGithub();legacy.addFile('src/content/blog/una-ensenanza.md','legacy content');await assert.rejects(()=>new GithubBlog(config,legacy.request).save(sample(),[],null,op,'hash'),/Ya existe/);
});
test('concurrent unrelated commits are preserved and a lost success response is idempotent',async()=>{
 const mock=mockGithub(),api=new GithubBlog(config,mock.request);mock.setConflict();await api.save(sample(),[],null,op,'hash');assert.equal(mock.read('other-file.txt'),'preserve concurrent work');assert.equal(JSON.parse(mock.read('src/data/blog-editor/index.json')).length,2);
 const lost=mockGithub();lost.setTimeout();const result=await new GithubBlog(config,lost.request).save(sample(),[],null,op,'hash');assert.equal(result.alreadySaved,true);assert.equal(lost.calls.filter(c=>c.method==='PATCH').length,1);
});
test('missing publishing configuration never invents a credential',()=>{assert.equal(githubConfig({}),null);assert.equal(githubConfig({BLOG_GITHUB_TOKEN:'test'}).branch,'main');});

test('manual Markdown changes outside the editor are never overwritten',async()=>{
 const mock=mockGithub(),api=new GithubBlog(config,mock.request);const first=await api.save(sample(),[],null,op,'first');
 mock.addFile('src/content/blog/una-ensenanza.md','Contenido modificado directamente en GitHub');
 await assert.rejects(()=>api.save({...sample(),draft:false},[],first.revision,'second','second'),/fuera del editor/);
 assert.equal(mock.read('src/content/blog/una-ensenanza.md'),'Contenido modificado directamente en GitHub');
});

test('deletion requires the exact title and current revision, archives content and preserves images',async()=>{
 const mock=mockGithub(),api=new GithubBlog(config,mock.request),doc=sample();
 const saved=await api.save(doc,[{path:'public/uploads/blog/portada.webp',bytes:Buffer.from('image')}],null,op,'first');
 await assert.rejects(()=>api.remove(doc.slug,saved.revision,'incorrect title'),/título completo/);
 await assert.rejects(()=>api.remove(doc.slug,'0'.repeat(40),doc.title),/cambió/);
 await api.remove(doc.slug,saved.revision,doc.title);
 assert.equal(mock.read('src/content/blog/una-ensenanza.md'),undefined);
 assert.equal(await api.load(doc.slug),null);
 assert.equal(mock.read('public/uploads/blog/portada.webp'),'image');
 assert.equal(JSON.parse(mock.read(`src/data/blog-editor/deleted/${doc.slug}-${saved.revision}.json`)).document.title,doc.title);
 assert.equal((await api.list())[0].deleted,true);
 const patches=mock.calls.filter(c=>c.method==='PATCH').length;
 await api.remove(doc.slug,saved.revision,doc.title);
 assert.equal(mock.calls.filter(c=>c.method==='PATCH').length,patches);
 await assert.rejects(()=>api.save(doc,[],null,'new','new'),/eliminado/);
});
test('deletion handles a lost response and concurrent unrelated changes without deleting them',async()=>{
 for(const mode of ['timeout','conflict']){
  const mock=mockGithub(),api=new GithubBlog(config,mock.request),doc=sample();const saved=await api.save(doc,[],null,op,'first');
  if(mode==='timeout')mock.setTimeout();else mock.setConflict();
  await api.remove(doc.slug,saved.revision,doc.title);
  assert.equal(mock.read('src/content/blog/una-ensenanza.md'),undefined);
  if(mode==='conflict')assert.equal(mock.read('other-file.txt'),'preserve concurrent work');
 }
});
