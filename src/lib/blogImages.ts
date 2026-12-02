import sharp from 'sharp';
import { createHash } from 'node:crypto';
import { BlogError } from './blogEditor.ts';
export async function prepareBlogImage(bytes:Buffer,slug:string){
  if(!bytes.length||bytes.length>1_000_000)throw new BlogError('Cada imagen optimizada debe ocupar menos de 1 MB.');
  try{
    const decoder=sharp(bytes,{limitInputPixels:25_000_000,failOn:'warning'});
    const meta=await decoder.metadata();
    if(!['jpeg','png','webp'].includes(meta.format??'')||(meta.pages??1)>1)throw Error();
    const output=await decoder.rotate().resize({width:1600,height:1600,fit:'inside',withoutEnlargement:true}).webp({quality:84}).toBuffer();
    if(output.length>1_000_000)throw new BlogError('La imagen optimizada sigue siendo demasiado pesada. Selecciona una versión más pequeña.');
    const hash=createHash('sha256').update(output).digest('hex').slice(0,20);
    return {path:`public/uploads/blog/${slug}-${hash}.webp`,source:`/uploads/blog/${slug}-${hash}.webp`,bytes:output};
  }catch(error){if(error instanceof BlogError)throw error;throw new BlogError('No pudimos procesar una imagen. Usa una fotografía JPG, PNG o WebP válida, sin animación.');}
}
