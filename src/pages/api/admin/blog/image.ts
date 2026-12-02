import type { APIRoute } from 'astro';
import { isAdmin } from '../../../../lib/adminAuth';
import { GithubBlog, githubConfig } from '../../../../lib/blogGithub';
export const GET:APIRoute=async({cookies,url})=>{
  const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex, nofollow'};
  if(!await isAdmin(cookies))return new Response(null,{status:401,headers});
  const path=url.searchParams.get('path')??'';
  if(!/^\/uploads\/blog\/[a-zA-Z0-9_-]+\.(webp|png|jpe?g)$/.test(path))return new Response(null,{status:400,headers});
  try{const config=githubConfig(import.meta.env);if(!config)return new Response(null,{status:503,headers});const file=await new GithubBlog(config).file(`public${path}`);if(!file)return new Response(null,{status:404,headers});const type=path.endsWith('.webp')?'image/webp':path.endsWith('.png')?'image/png':'image/jpeg';return new Response(new Uint8Array(file.content),{headers:{...headers,'Content-Type':type}});}
  catch{return new Response(null,{status:502,headers});}
};
