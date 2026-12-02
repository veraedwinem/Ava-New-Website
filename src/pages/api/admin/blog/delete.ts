import type { APIRoute } from 'astro';
import { isAdmin } from '../../../../lib/adminAuth';
import { BlogError } from '../../../../lib/blogEditor';
import { GithubBlog, githubConfig } from '../../../../lib/blogGithub';
export const POST:APIRoute=async({request,cookies,url})=>{
  const headers={'Cache-Control':'private, no-store','X-Robots-Tag':'noindex, nofollow'};
  const redirect=(location:string)=>new Response(null,{status:303,headers:{...headers,Location:location}});
  if(request.headers.get('origin')!==url.origin)return new Response('Solicitud no permitida.',{status:403,headers});
  if(!await isAdmin(cookies))return redirect('/admin');
  let slug='';
  try{
    if(!request.headers.get('content-type')?.startsWith('application/x-www-form-urlencoded'))throw new BlogError('Formato no permitido.');
    const reader=request.body?.getReader();if(!reader)throw new BlogError('Faltan los datos.');
    const chunks:Uint8Array[]=[];let length=0;
    while(true){const {value,done}=await reader.read();if(done)break;length+=value.length;if(length>4096){await reader.cancel();throw new BlogError('Solicitud demasiado grande.');}chunks.push(value);}
    const form=new URLSearchParams(Buffer.concat(chunks).toString());
    slug=form.get('slug')??'';const revision=form.get('revision')??'',confirmation=form.get('confirmation')??'';
    if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)||slug.length>80||!/^[a-f0-9]{40}$/.test(revision)||confirmation.length>150)throw new BlogError('Revisa los datos de confirmación.');
    const config=githubConfig(import.meta.env);if(!config)throw new BlogError('Falta conectar GitHub.');
    await new GithubBlog(config).remove(slug,revision,confirmation);
    return redirect('/admin/blog?eliminado=1');
  }catch(error){const message=error instanceof BlogError?error.message:'No pudimos confirmar la eliminación. Revisa el listado antes de volver a intentar.';return redirect(`/admin/blog/eliminar?${new URLSearchParams({slug,error:message})}`);}
};
