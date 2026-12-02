import type { APIRoute } from 'astro';
import { createHash } from 'node:crypto';
import { getCollection } from 'astro:content';
import { isAdmin } from '../../../../lib/adminAuth';
import { BlogError, MAX_BODY_BYTES, imageSources, replaceSources, validateBlogDocument } from '../../../../lib/blogEditor';
import { GithubBlog, githubConfig } from '../../../../lib/blogGithub';
import { prepareBlogImage } from '../../../../lib/blogImages';
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json','Cache-Control':'private, no-store','X-Robots-Tag':'noindex, nofollow'}});
export const POST:APIRoute=async({request,cookies,url})=>{
  if(request.headers.get('origin')!==url.origin)return json({error:'Solicitud no permitida.'},403);
  if(!await isAdmin(cookies))return json({error:'Tu sesión terminó. Abre /admin en otra pestaña, inicia sesión y vuelve a intentar aquí.'},401);
  try{
    const config=githubConfig(import.meta.env);if(!config)throw new BlogError('La publicación aún no está configurada. El administrador del sitio debe conectar GitHub.',503);
    const contentType=request.headers.get('content-type')??'';
    if(!contentType.startsWith('multipart/form-data'))throw new BlogError('Formato de envío no válido.');
    if(Number(request.headers.get('content-length'))>MAX_BODY_BYTES)throw new BlogError('Las imágenes y el texto superan el límite de 4 MB.',413);
    const reader=request.body?.getReader();if(!reader)throw new BlogError('No recibimos el artículo.');
    const chunks:Uint8Array[]=[];let length=0;
    while(true){const {value,done}=await reader.read();if(done)break;length+=value.byteLength;if(length>MAX_BODY_BYTES){await reader.cancel();throw new BlogError('Las imágenes y el texto superan el límite de 4 MB.',413);}chunks.push(value);}
    const form=await new Response(Buffer.concat(chunks),{headers:{'Content-Type':contentType}}).formData();
    const raw=form.get('document');if(typeof raw!=='string'||raw.length>250000)throw new BlogError('El artículo es demasiado extenso.');
    let parsed:unknown;try{parsed=JSON.parse(raw);}catch{throw new BlogError('No pudimos leer el artículo.');}
    const doc=validateBlogDocument(parsed);
    const revision=form.get('revision')||null;
    if(revision!==null&&(typeof revision!=='string'||!/^[a-f0-9]{40}$/.test(revision)))throw new BlogError('La revisión del artículo no es válida.');
    const operationId=form.get('operationId');if(typeof operationId!=='string'||!/^[a-f0-9-]{36}$/.test(operationId))throw new BlogError('Vuelve a intentar el envío.');
    const github=new GithubBlog(config);
    if(!revision&&(await getCollection('blog')).some(p=>p.slug===doc.slug)&&!await github.load(doc.slug))throw new BlogError('Ya existe un artículo con esta dirección. Elige otra.',409);
    const sources=imageSources(doc),images:Awaited<ReturnType<typeof prepareBlogImage>>[]=[], replacements=new Map<string,string>();
    const fingerprint=createHash('sha256').update(JSON.stringify(doc));
    const expectedKeys=new Set(['document','revision','operationId',...sources.filter(s=>s.startsWith('upload:'))]);
    for(const key of form.keys())if(!expectedKeys.has(key)||form.getAll(key).length!==1)throw new BlogError('El envío contiene archivos o campos inesperados.');
    for(const source of sources){
      if(!source.startsWith('upload:'))continue;
      const file=form.get(source);if(!file||typeof file==='string')throw new BlogError('Falta una imagen. Vuelve a seleccionarla.');
      const bytes=Buffer.from(await file.arrayBuffer());fingerprint.update(source).update(bytes);
      const image=await prepareBlogImage(bytes,doc.slug);images.push(image);replacements.set(source,image.source);
    }
    // Existing references must point to real repository images, never an external URL.
    for(const source of sources.filter(s=>!s.startsWith('upload:'))){if(!await github.file(`public${source}`))throw new BlogError('Una imagen guardada ya no está disponible. Selecciónala de nuevo.');}
    const prepared=replaceSources(doc,replacements);
    const result=await github.save(prepared,images,revision,operationId,fingerprint.digest('hex'));
    return json({...result,message:doc.draft?'Borrador guardado. Puedes volver a abrirlo desde Blog.':'Artículo enviado a publicación. Aparecerá cuando termine la actualización del sitio; puede tardar unos minutos.',url:`/blog/${doc.slug}`});
  }catch(error){if(error instanceof BlogError)return json({error:error.message},error.status);console.error('Blog publication failed',error instanceof Error?error.name:'Unknown');return json({error:'No se pudo completar el envío. Conserva esta página abierta e intenta nuevamente.'},500);}
};
