/** Shared, restricted document format: the editor never accepts executable HTML or MDX. */
export type Run = { text: string; bold?: boolean; italic?: boolean; url?: string };
export type Block = { type: 'paragraph' | 'h2' | 'h3' | 'quote'; runs: Run[] } | { type: 'ul' | 'ol'; items: Run[][] } | { type: 'image'; source: string; alt: string };
export type BlogDocument = { title: string; slug: string; description: string; author: string; pubDate: string; tags: string[]; draft: boolean; cover: { source: string; alt: string }; blocks: Block[] };
export class BlogError extends Error {
  status: number;
  constructor(message: string, status = 400) { super(message); this.name='BlogError'; this.status=status; }
}
export const MAX_BODY_BYTES = 4_000_000;
export function slugify(title: string) {
  return title.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,80).replace(/-$/,'');
}
function text(value: unknown, label: string, min: number, max: number): string {
  if (typeof value !== 'string' || value.trim().length < min || value.trim().length > max || /[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(value)) throw new BlogError(`${label}: usa entre ${min} y ${max} caracteres.`);
  return value.trim();
}
export function safeLink(value: unknown): string {
  const input=text(value,'Enlace',1,2000);
  let url: URL;
  try { url=new URL(input); } catch { throw new BlogError('Los enlaces deben empezar con https:// o http://.'); }
  if (!['https:','http:'].includes(url.protocol) || url.username || url.password) throw new BlogError('Usa enlaces públicos que empiecen con https:// o http://.');
  return url.href;
}
function source(value: unknown): string {
  if (typeof value !== 'string' || !/^(?:upload:[a-z0-9-]{1,64}|\/uploads\/blog\/[a-zA-Z0-9_-]+\.(?:webp|png|jpe?g))$/.test(value)) throw new BlogError('Selecciona una imagen válida.');
  return value;
}
function runs(value: unknown): Run[] {
  if (!Array.isArray(value) || value.length > 500) throw new BlogError('El contenido tiene demasiados formatos. Simplifica el texto.');
  return value.map(r=>{
    if (!r || typeof r.text !== 'string' || r.text.length>20000 || /[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(r.text)) throw new BlogError('Hay un bloque de texto no válido.');
    return {text:r.text,...(r.bold===true?{bold:true}:{}),...(r.italic===true?{italic:true}:{}),...(r.url?{url:safeLink(r.url)}:{})};
  });
}
export function validateBlogDocument(input: unknown): BlogDocument {
  if (!input || typeof input !== 'object') throw new BlogError('Completa el artículo.');
  const v=input as Record<string,any>;
  const slug=text(v.slug,'Dirección del artículo',3,80);
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) throw new BlogError('La dirección solo admite letras minúsculas, números y guiones.');
  const pubDate=text(v.pubDate,'Fecha',10,10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(pubDate) || !Number.isFinite(Date.parse(pubDate)) || new Date(pubDate).toISOString().slice(0,10)!==pubDate) throw new BlogError('Selecciona una fecha válida.');
  if (typeof v.draft !== 'boolean') throw new BlogError('Selecciona borrador o publicación.');
  if (!Array.isArray(v.tags) || v.tags.length<1 || v.tags.length>8) throw new BlogError('Agrega entre 1 y 8 temas.');
  if (!v.cover || typeof v.cover!=='object') throw new BlogError('Agrega una imagen de portada.');
  if (!Array.isArray(v.blocks) || !v.blocks.length || v.blocks.length>150) throw new BlogError('Agrega contenido al artículo (máximo 150 bloques).');
  const blocks: Block[]=v.blocks.map((b:any)=>{
    if (!b || typeof b!=='object') throw new BlogError('Revisa el contenido del artículo.');
    if (['paragraph','h2','h3','quote'].includes(b.type)) return {type:b.type,runs:runs(b.runs)};
    if (['ul','ol'].includes(b.type)) {
      if (!Array.isArray(b.items) || !b.items.length || b.items.length>100) throw new BlogError('Revisa las listas del artículo.');
      return {type:b.type,items:b.items.map(runs)};
    }
    if (b.type==='image') return {type:'image',source:source(b.source),alt:text(b.alt,'Descripción de la imagen',3,240)};
    throw new BlogError('Este tipo de contenido no está permitido.');
  });
  const bodyText=blocks.map(b=>b.type==='image'?'':('items' in b?b.items.flat():b.runs).map(r=>r.text).join('')).join(' ');
  if (bodyText.trim().length<30 || bodyText.length>60000) throw new BlogError('El contenido necesita entre 30 y 60,000 caracteres de texto.');
  if (blocks.filter(b=>b.type==='image').length>3) throw new BlogError('Puedes añadir hasta 3 imágenes dentro del artículo.');
  return {title:text(v.title,'Título',5,150),slug,description:text(v.description,'Resumen',20,320),author:text(v.author,'Autor',2,100),pubDate,tags:[...new Set(v.tags.map((t:unknown)=>text(t,'Tema',2,40)))],draft:v.draft,cover:{source:source(v.cover.source),alt:text(v.cover.alt,'Descripción de la portada',3,240)},blocks};
}
export function imageSources(doc: BlogDocument) {
  return [...new Set([doc.cover.source,...doc.blocks.filter((b):b is Extract<Block,{type:'image'}>=>b.type==='image').map(b=>b.source)])];
}
export function replaceSources(doc: BlogDocument, sources: Map<string,string>): BlogDocument {
  return {...doc,cover:{...doc.cover,source:sources.get(doc.cover.source)??doc.cover.source},blocks:doc.blocks.map(b=>b.type==='image'?{...b,source:sources.get(b.source)??b.source}:b)};
}
// Escape all Markdown syntax and HTML supplied as text. Formatting is generated only from validated runs.
function escapeText(value: string) { return value.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/([\\`*_{}\[\]()#+.!|~>-])/g,'\\$1'); }
function inline(runs:Run[]) { return runs.map(r=>{
  let value=escapeText(r.text).replace(/\r?\n/g,'  \n');
  if (!value.trim()) return value;
  // Delimiters cannot border whitespace in CommonMark.
  const lead=value.match(/^\s*/)?.[0]??'', tail=value.match(/\s*$/)?.[0]??'';
  value=value.trim();
  if(r.bold)value=`**${value}**`;if(r.italic)value=`*${value}*`;
  if(r.url)value=`[${value}](<${r.url.replace(/[<>\s\\]/g,c=>encodeURIComponent(c))}>)`;
  return lead+value+tail;
}).join(''); }
export function markdownFor(doc:BlogDocument):string {
  const q=JSON.stringify;
  const front=['---',`title: ${q(doc.title)}`,`slug: ${q(doc.slug)}`,`pubDate: ${doc.pubDate}`,`description: ${q(doc.description)}`,`author: ${q(doc.author)}`,'image:',`  url: ${q(doc.cover.source)}`,`  alt: ${q(doc.cover.alt)}`,`tags: ${q(doc.tags)}`,`draft: ${doc.draft}`,'---',''];
  const body=doc.blocks.map(b=>{
    if(b.type==='image')return `![${escapeText(b.alt)}](${b.source})`;
    if('items' in b)return b.items.map((item,i)=>`${b.type==='ol'?`${i+1}.`:'-'} ${inline(item).replace(/\n/g,'\n  ')}`).join('\n');
    const content=inline(b.runs);
    if(b.type==='h2'||b.type==='h3')return `${b.type==='h2'?'##':'###'} ${content.replace(/\n/g,' ')}`;
    if(b.type==='quote')return content.split('\n').map(line=>`> ${line}`).join('\n');
    return content;
  }).join('\n\n');
  return front.join('\n')+body+'\n';
}
