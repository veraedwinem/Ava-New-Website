import { BlogError, markdownFor, validateBlogDocument, type BlogDocument } from './blogEditor.ts';
export type GithubConfig = { token:string; owner:string; repo:string; branch:string };
export type Entry = { slug:string; title:string; draft:boolean; pubDate:string; updatedAt:string; deleted?:boolean; deletedRevision?:string };
export type SavedDocument = { version:1; document:BlogDocument; operationId:string; requestHash:string; updatedAt:string };
const INDEX='src/data/blog-editor/index.json';
const docPath=(slug:string)=>`src/data/blog-editor/articles/${slug}.json`;
function checkSlug(slug:string) { if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)||slug.length>80)throw new BlogError('Dirección de artículo no válida.'); }
export function githubConfig(env:Record<string,string|undefined>):GithubConfig|null {
  if(!env.BLOG_GITHUB_TOKEN)return null;
  const owner=env.BLOG_GITHUB_OWNER||'veraedwinem',repo=env.BLOG_GITHUB_REPO||'Ava-New-Website',branch=env.BLOG_GITHUB_BRANCH||'main';
  if(!/^[a-zA-Z0-9_-]+$/.test(owner)||!/^[a-zA-Z0-9_.-]+$/.test(repo)||!branch||branch.includes('..')||/[\s~^:?*\[\\]/.test(branch))throw new BlogError('Revisa la configuración de publicación.',503);
  return {token:env.BLOG_GITHUB_TOKEN,owner,repo,branch};
}
export class GithubBlog {
  config:GithubConfig; request:typeof fetch;
  constructor(config:GithubConfig,request:typeof fetch=fetch){this.config=config;this.request=request;}
  async api(path:string,method='GET',body?:unknown):Promise<any>{
    let response:Response;
    try {response=await this.request(`https://api.github.com/repos/${this.config.owner}/${this.config.repo}/${path}`,{method,headers:{Authorization:`Bearer ${this.config.token}`,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28','Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(12000)});}
    catch{throw new BlogError('No pudimos confirmar la conexión con el repositorio. Tu contenido sigue en el editor; vuelve a intentar.',502);}
    if(!response.ok){
      if(response.status===404)throw new BlogError('No se encontró el artículo o el repositorio configurado.',404);
      if(response.status===401||response.status===403)throw new BlogError('No se pudo acceder al repositorio. Revisa la credencial, sus permisos o el límite de GitHub.',503);
      if(response.status===409||response.status===422)throw new BlogError('El repositorio cambió o no permite esta publicación. Vuelve a intentar; si continúa, revisa las reglas de la rama.',409);
      throw new BlogError('El servicio de publicación no está disponible. Conserva el editor abierto y vuelve a intentar.',502);
    }
    return response.json();
  }
  async file(path:string,ref=this.config.branch):Promise<{sha:string;content:Buffer}|null>{
    try{
      const value=await this.api(`contents/${path.split('/').map(encodeURIComponent).join('/')}?ref=${encodeURIComponent(ref)}`);
      if(value.type!=='file'||value.encoding!=='base64'||typeof value.content!=='string')throw new BlogError('No se pudo leer el contenido guardado.',502);
      return {sha:value.sha,content:Buffer.from(value.content,'base64')};
    }catch(error){if(error instanceof BlogError&&error.status===404)return null;throw error;}
  }
  async list(ref=this.config.branch):Promise<Entry[]>{
    const file=await this.file(INDEX,ref);if(!file)return [];
    let entries:Entry[];
    try{entries=JSON.parse(file.content.toString());if(!Array.isArray(entries))throw Error();entries.forEach(e=>{checkSlug(e.slug);if(typeof e.title!=='string'||typeof e.draft!=='boolean'||typeof e.updatedAt!=='string')throw Error();});}
    catch{throw new BlogError('El índice del blog necesita revisión. No se sobrescribió ningún archivo.',409);}
    return entries.sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt));
  }
  async load(slug:string,ref=this.config.branch):Promise<{saved:SavedDocument;revision:string}|null>{
    checkSlug(slug);const file=await this.file(docPath(slug),ref);if(!file)return null;
    try{const saved=JSON.parse(file.content.toString()) as SavedDocument;if(saved.version!==1||saved.document.slug!==slug)throw Error();saved.document=validateBlogDocument(saved.document);return {saved,revision:file.sha};}
    catch{throw new BlogError('Este artículo no tiene un formato editable válido. No se modificó.',409);}
  }
  async remove(slug:string,expectedRevision:string,confirmation:string){
    checkSlug(slug);
    const branch=this.config.branch.split('/').map(encodeURIComponent).join('/');
    for(let attempt=0;attempt<3;attempt++){
      const head=await this.api(`git/ref/heads/${branch}`);
      const base=await this.api(`git/commits/${head.object.sha}`);
      const entries=await this.list(head.object.sha);
      const tombstone=entries.find(e=>e.slug===slug&&e.deleted);
      if(tombstone?.deletedRevision===expectedRevision&&tombstone.title===confirmation.trim())return;
      const existing=await this.load(slug,head.object.sha);
      if(!existing)throw new BlogError('El artículo ya no está disponible.',404);
      if(existing.revision!==expectedRevision)throw new BlogError('El artículo cambió desde que abriste la confirmación. Vuelve a revisarlo antes de eliminarlo.',409);
      if(confirmation.trim()!==existing.saved.document.title)throw new BlogError('Escribe el título completo tal como aparece para confirmar.');
      const markdown=await this.file(`src/content/blog/${slug}.md`,head.object.sha);
      if(!markdown||markdown.content.toString()!==markdownFor(existing.saved.document))throw new BlogError('El artículo se modificó fuera del editor. Revisa esos cambios antes de eliminarlo.',409);
      const doc=existing.saved.document;
      const deleted:Entry={slug,title:doc.title,draft:doc.draft,pubDate:doc.pubDate,updatedAt:new Date().toISOString(),deleted:true,deletedRevision:existing.revision};
      const archive=await this.api('git/blobs','POST',{encoding:'utf-8',content:JSON.stringify({...existing.saved,deletedAt:deleted.updatedAt},null,2)+'\n'});
      const index=await this.api('git/blobs','POST',{encoding:'utf-8',content:JSON.stringify([...entries.filter(e=>e.slug!==slug),deleted],null,2)+'\n'});
      const tree=await this.api('git/trees','POST',{base_tree:base.tree.sha,tree:[
        {path:`src/content/blog/${slug}.md`,mode:'100644',type:'blob',sha:null},
        {path:docPath(slug),mode:'100644',type:'blob',sha:null},
        {path:`src/data/blog-editor/deleted/${slug}-${existing.revision}.json`,mode:'100644',type:'blob',sha:archive.sha},
        {path:INDEX,mode:'100644',type:'blob',sha:index.sha},
      ]});
      const commit=await this.api('git/commits','POST',{message:`Eliminar artículo: ${doc.title}`,tree:tree.sha,parents:[head.object.sha]});
      try{await this.api(`git/refs/heads/${branch}`,'PATCH',{sha:commit.sha,force:false});return;}
      catch(error){
        const confirmed=await this.list().catch(()=>[]);
        if(confirmed.some(e=>e.slug===slug&&e.deleted&&e.deletedRevision===expectedRevision))return;
        if(error instanceof BlogError&&error.status===409&&attempt<2)continue;
        throw error;
      }
    }
    throw new BlogError('No se pudo confirmar la eliminación. Vuelve a revisar el listado.',409);
  }
  async save(doc:BlogDocument,images:{path:string;bytes:Buffer}[],expectedRevision:string|null,operationId:string,requestHash:string){
    const branch=this.config.branch.split('/').map(encodeURIComponent).join('/');
    const saved:SavedDocument={version:1,document:doc,operationId,requestHash,updatedAt:new Date().toISOString()};
    const result=(revision:string,alreadySaved=false)=>({revision,document:doc,alreadySaved});
    // A fast-forward update publishes the Markdown, image assets, editor data and index atomically.
    for(let attempt=0;attempt<3;attempt++){
      const head=await this.api(`git/ref/heads/${branch}`);
      const base=await this.api(`git/commits/${head.object.sha}`);
      const existing=await this.load(doc.slug,head.object.sha);
      if(existing?.saved.operationId===operationId&&existing.saved.requestHash===requestHash)return result(existing.revision,true);
      if((existing?.revision??null)!==expectedRevision)throw new BlogError(existing?'Este artículo cambió en otra sesión. Abre la versión guardada en otra pestaña y compara antes de continuar.':'El borrador original ya no está disponible. Vuelve a abrir el administrador.',409);
      const tree=await this.api(`git/trees/${base.tree.sha}?recursive=1`);
      if(tree.truncated)throw new BlogError('El repositorio es demasiado grande para verificar esta publicación de forma segura.',503);
      const paths=new Set<string>(tree.tree.map((item:any)=>item.path));
      if(!existing && [...paths].some(p=>p.toLowerCase()===`src/content/blog/${doc.slug}.md`))throw new BlogError('Ya existe un artículo con esta dirección. Elige otra.',409);
      if(existing&&!existing.saved.document.draft&&doc.draft)throw new BlogError('Este artículo ya está publicado. Puedes actualizarlo, pero no retirarlo desde este formulario.',409);
      if(existing){
        const markdown=await this.file(`src/content/blog/${doc.slug}.md`,head.object.sha);
        if(!markdown||markdown.content.toString()!==markdownFor(existing.saved.document))throw new BlogError('El archivo del artículo se modificó fuera del editor. Revisa esos cambios antes de volver a guardar.',409);
      }
      const entries=await this.list(head.object.sha);
      if(entries.some(e=>e.slug===doc.slug&&e.deleted))throw new BlogError('Esta dirección pertenece a un artículo eliminado. Usa una dirección nueva.',409);
      const next:Entry={slug:doc.slug,title:doc.title,draft:doc.draft,pubDate:doc.pubDate,updatedAt:saved.updatedAt};
      const files=[...images.map(i=>({path:i.path,content:i.bytes.toString('base64'),encoding:'base64'})),{path:`src/content/blog/${doc.slug}.md`,content:markdownFor(doc),encoding:'utf-8'},{path:docPath(doc.slug),content:JSON.stringify(saved,null,2)+'\n',encoding:'utf-8'},{path:INDEX,content:JSON.stringify([...entries.filter(e=>e.slug!==doc.slug),next],null,2)+'\n',encoding:'utf-8'}];
      const blobs=await Promise.all(files.map(async f=>{const blob=await this.api('git/blobs','POST',{content:f.content,encoding:f.encoding});return {path:f.path,mode:'100644',type:'blob',sha:blob.sha};}));
      const updatedTree=await this.api('git/trees','POST',{base_tree:base.tree.sha,tree:blobs});
      const commit=await this.api('git/commits','POST',{message:`${doc.draft?'Guardar borrador':'Publicar artículo'}: ${doc.title}`,tree:updatedTree.sha,parents:[head.object.sha]});
      try{await this.api(`git/refs/heads/${branch}`,'PATCH',{sha:commit.sha,force:false});return result(blobs.find(f=>f.path===docPath(doc.slug))!.sha);}
      catch(error){
        // A timeout may happen after GitHub accepted the update. Verify before retrying.
        const confirmed=await this.load(doc.slug).catch(()=>null);
        if(confirmed?.saved.operationId===operationId&&confirmed.saved.requestHash===requestHash)return result(confirmed.revision,true);
        if(error instanceof BlogError&&error.status===409&&attempt<2)continue;
        throw error;
      }
    }
    throw new BlogError('Otra publicación está en curso. Espera unos segundos e intenta otra vez.',409);
  }
}
