import { BlogError, imageSources, safeLink, slugify, validateBlogDocument, type Block, type BlogDocument, type Run } from '../lib/blogEditor';

const form=document.querySelector<HTMLFormElement>('#blog-editor-form');
if(form)setup(form);
function setup(form:HTMLFormElement){
  const initial=JSON.parse(document.querySelector('#blog-initial')!.textContent!) as {document:BlogDocument|null;revision:string|null};
  const editor=form.querySelector<HTMLDivElement>('#article-content')!;
  const status=form.querySelector<HTMLElement>('[data-editor-status]')!;
  const preview=form.querySelector<HTMLDialogElement>('[data-preview-dialog]')!;
  const coverPreview=form.querySelector<HTMLImageElement>('[data-cover-preview]')!;
  const coverEmpty=form.querySelector<HTMLElement>('[data-cover-empty]')!;
  const files=new Map<string,File>(),urls=new Map<string,string>();
  const configured=form.dataset.configured==='true';
  let revision=initial.revision,coverSource=initial.document?.cover.source??'',published=initial.document?!initial.document.draft:false;
  let dirty=false,saving=false,processing=0,slugManual=!!initial.document;
  let operation:{signature:string;id:string}|null=null;
  const field=(name:string)=>form.elements.namedItem(name) as HTMLInputElement|HTMLTextAreaElement;
  const message=(value:string,error=false)=>{status.textContent=value;status.classList.toggle('text-red-800',error);status.classList.toggle('text-slate-600',!error);};
  const disable=()=>{form.querySelectorAll<HTMLButtonElement>('button[type=submit]').forEach(b=>b.disabled=!configured||saving||processing>0);form.querySelectorAll<HTMLInputElement>('input[type=file]').forEach(input=>input.disabled=saving||processing>0);};
  const imageUrl=(source:string)=>source.startsWith('upload:')?urls.get(source)??'':`/api/admin/blog/image?path=${encodeURIComponent(source)}`;
  function showCover(){coverPreview.hidden=!coverSource;coverEmpty.hidden=!!coverSource;if(coverSource)coverPreview.src=imageUrl(coverSource);}
  function appendRuns(parent:HTMLElement,runs:Run[]){
    for(const run of runs){let node:Node=document.createTextNode(run.text);if(run.bold){const el=document.createElement('strong');el.append(node);node=el;}if(run.italic){const el=document.createElement('em');el.append(node);node=el;}if(run.url){const el=document.createElement('a');el.href=run.url;el.append(node);node=el;}parent.append(node);}
  }
  function blockElement(block:Block,editable=false){
    if(block.type==='image'){
      const figure=document.createElement('figure');figure.dataset.source=block.source;figure.dataset.alt=block.alt;
      if(editable)figure.contentEditable='false';
      const image=document.createElement('img');image.src=imageUrl(block.source);image.alt=block.alt;figure.append(image);
      if(editable){const caption=document.createElement('figcaption');caption.textContent=block.alt;const remove=document.createElement('button');remove.type='button';remove.dataset.removeImage='true';remove.className='my-2 min-h-11 px-3 text-sm text-blue-900 underline';remove.textContent='Quitar imagen';figure.append(caption,remove);}
      return figure;
    }
    const tag=block.type==='paragraph'?'p':block.type==='quote'?'blockquote':block.type;
    const el=document.createElement(tag);
    if('items' in block){for(const runs of block.items){const li=document.createElement('li');appendRuns(li,runs);el.append(li);}}
    else appendRuns(el,block.runs);
    return el;
  }
  function renderEditor(doc:BlogDocument){editor.replaceChildren(...doc.blocks.map(b=>blockElement(b,true)));}
  function collectRuns(node:Node,marks:Omit<Run,'text'>={}):Run[]{
    if(node.nodeType===Node.TEXT_NODE)return [{text:node.textContent??'',...marks}];
    if(!(node instanceof HTMLElement))return [];
    if(node.tagName==='BR')return [{text:'\n',...marks}];
    const next={...marks};if(['STRONG','B'].includes(node.tagName))next.bold=true;if(['EM','I'].includes(node.tagName))next.italic=true;
    if(node.tagName==='A')next.url=safeLink(node.getAttribute('href')??'');
    return [...node.childNodes].flatMap(child=>collectRuns(child,next));
  }
  function blocks():Block[]{
    const result:Block[]=[];
    function visit(node:Node){
      if(node instanceof HTMLElement){
        if(node.tagName==='FIGURE'&&node.dataset.source){result.push({type:'image',source:node.dataset.source,alt:node.dataset.alt??''});return;}
        if(['UL','OL'].includes(node.tagName)){const items=[...node.children].filter(n=>n.tagName==='LI').map(n=>collectRuns(n));if(items.length)result.push({type:node.tagName==='UL'?'ul':'ol',items});return;}
        if(node.tagName==='DIV'&&[...node.children].some(c=>['P','DIV','H2','H3','UL','OL','FIGURE','BLOCKQUOTE'].includes(c.tagName))){node.childNodes.forEach(visit);return;}
      }
      const runs=collectRuns(node);if(!runs.some(r=>r.text.trim()))return;
      const tag=node instanceof HTMLElement?node.tagName:'';
      result.push({type:tag==='H2'?'h2':tag==='H3'?'h3':tag==='BLOCKQUOTE'?'quote':'paragraph',runs});
    }
    editor.childNodes.forEach(visit);return result;
  }
  function readDocument(draft:boolean):BlogDocument{return validateBlogDocument({title:field('title').value,description:field('description').value,author:field('author').value,pubDate:field('pubDate').value,slug:field('slug').value,tags:field('tags').value.split(',').map(s=>s.trim()).filter(Boolean),draft,cover:{source:coverSource,alt:field('coverAlt').value},blocks:blocks()});}
  function updateCount(){const words=editor.innerText.trim().split(/\s+/).filter(Boolean).length;form.querySelector('[data-word-count]')!.textContent=`${words} palabras`;}
  form.addEventListener('input',()=>{dirty=true;});
  field('title').addEventListener('input',()=>{if(!slugManual&&!revision)field('slug').value=slugify(field('title').value);});
  field('slug').addEventListener('input',()=>{slugManual=true;});
  editor.addEventListener('input',updateCount);
  editor.addEventListener('paste',event=>{
    event.preventDefault();const value=event.clipboardData?.getData('text/plain')??'';
    if(value.length>60000){message('Pega menos de 60,000 caracteres a la vez.',true);return;}
    document.execCommand('insertText',false,value);dirty=true;updateCount();
  });
  editor.addEventListener('drop',event=>{event.preventDefault();message('Usa “Añadir imagen al contenido” para insertar fotografías.');});
  editor.addEventListener('click',event=>{const target=event.target as HTMLElement;if(target.closest('[data-remove-image]')){target.closest('figure')?.remove();dirty=true;updateCount();}});
  // Native editing commands retain browser undo/redo and selection without introducing HTML parsing on the server.
  form.querySelectorAll<HTMLButtonElement>('[data-command]').forEach(button=>{
    button.addEventListener('mousedown',event=>event.preventDefault());
    button.addEventListener('click',()=>{editor.focus();document.execCommand(button.dataset.command!);dirty=true;updateCount();});
  });
  let savedRange:Range|null=null;
  function rememberSelection(){const selection=window.getSelection();if(selection?.rangeCount&&editor.contains(selection.anchorNode))savedRange=selection.getRangeAt(0).cloneRange();}
  function restoreSelection(){editor.focus();if(savedRange&&editor.contains(savedRange.startContainer)){const selection=window.getSelection();selection?.removeAllRanges();selection?.addRange(savedRange);}}
  const format=form.querySelector<HTMLSelectElement>('#block-format')!;
  format.addEventListener('mousedown',rememberSelection);format.addEventListener('focus',rememberSelection);
  format.addEventListener('change',()=>{restoreSelection();document.execCommand('formatBlock',false,format.value);dirty=true;});
  const panel=form.querySelector<HTMLElement>('[data-link-panel]')!,urlInput=form.querySelector<HTMLInputElement>('[data-link-url]')!;
  form.querySelector('[data-link-toggle]')!.addEventListener('mousedown',rememberSelection);
  form.querySelector('[data-link-toggle]')!.addEventListener('click',()=>{panel.hidden=false;urlInput.focus();});
  form.querySelector('[data-link-cancel]')!.addEventListener('click',()=>{panel.hidden=true;restoreSelection();});
  form.querySelector('[data-link-apply]')!.addEventListener('click',()=>{
    try{const href=safeLink(urlInput.value);restoreSelection();if(window.getSelection()?.isCollapsed){document.execCommand('insertText',false,href);}else document.execCommand('createLink',false,href);panel.hidden=true;urlInput.value='';dirty=true;}
    catch(e){message((e as Error).message,true);urlInput.focus();}
  });
  async function optimize(file:File):Promise<File>{
    if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>12_000_000)throw new BlogError('Selecciona una imagen JPG, PNG o WebP de hasta 12 MB.');
    const bitmap=await createImageBitmap(file);
    try{
      if(bitmap.width*bitmap.height>25_000_000)throw new BlogError('La imagen es demasiado grande. Usa una versión de hasta 25 megapíxeles.');
      const scale=Math.min(1,1600/Math.max(bitmap.width,bitmap.height));const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));const ctx=canvas.getContext('2d');if(!ctx)throw new Error('No se pudo preparar la imagen.');ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
      const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(new Error('No se pudo preparar la imagen.')),'image/webp',.82));
      if(blob.size>950000)throw new BlogError('La imagen sigue siendo muy pesada. Selecciona una versión más pequeña.');
      return new File([blob],'imagen.webp',{type:'image/webp'});
    }finally{bitmap.close();}
  }
  async function addFile(file:File){const optimized=await optimize(file),source=`upload:${crypto.randomUUID()}`;files.set(source,optimized);urls.set(source,URL.createObjectURL(optimized));return source;}
  field('coverFile').addEventListener('change',async()=>{
    const file=(field('coverFile') as HTMLInputElement).files?.[0];if(!file)return;processing++;disable();message('Preparando portada…');
    try{coverSource=await addFile(file);showCover();dirty=true;message('Portada lista. Se guardará junto con el artículo.');}
    catch(e){message((e as Error).message||'No se pudo abrir la imagen.',true);}
    finally{processing--;disable();}
  });
  form.querySelector<HTMLInputElement>('[data-inline-file]')!.addEventListener('change',async event=>{
    const input=event.target as HTMLInputElement,file=input.files?.[0];if(!file)return;
    const altInput=form.querySelector<HTMLInputElement>('[data-inline-alt]')!,alt=altInput.value.trim();
    if(alt.length<3){message('Describe la imagen antes de añadirla.',true);altInput.focus();input.value='';return;}
    if(editor.querySelectorAll('figure').length>=3){message('Puedes añadir hasta 3 imágenes dentro del artículo.',true);input.value='';return;}
    processing++;disable();message('Preparando imagen…');
    try{const source=await addFile(file);editor.append(blockElement({type:'image',source,alt},true));const p=document.createElement('p');p.append(document.createElement('br'));editor.append(p);altInput.value='';dirty=true;message('Imagen añadida al final del contenido.');}
    catch(e){message((e as Error).message||'No se pudo abrir la imagen.',true);}
    finally{processing--;disable();input.value='';}
  });
  form.querySelector('[data-preview]')!.addEventListener('click',()=>{
    try{if(!form.reportValidity())return;const doc=readDocument(!published),container=form.querySelector<HTMLElement>('[data-preview-content]')!;const title=document.createElement('h2');title.textContent=doc.title;const meta=document.createElement('p');meta.textContent=`${doc.author} · ${doc.pubDate} · ${doc.tags.join(' / ')}`;const description=document.createElement('p');description.textContent=doc.description;const image=document.createElement('img');image.src=imageUrl(doc.cover.source);image.alt=doc.cover.alt;container.replaceChildren(title,meta,description,image,...doc.blocks.map(b=>blockElement(b)));preview.showModal();}
    catch(e){message((e as Error).message,true);status.focus();}
  });
  form.querySelector('[data-close-preview]')!.addEventListener('click',()=>preview.close());
  form.addEventListener('submit',async event=>{
    event.preventDefault();if(saving||processing)return;if(!configured){message('Falta conectar GitHub para guardar el contenido.',true);return;}
    const draft=(event.submitter as HTMLElement|null)?.dataset.mode==='draft';
    try{
      const doc=readDocument(draft);const payload=new FormData();payload.set('document',JSON.stringify(doc));if(revision)payload.set('revision',revision);
      for(const source of imageSources(doc).filter(s=>s.startsWith('upload:'))){const file=files.get(source);if(!file)throw new BlogError('Selecciona de nuevo las imágenes pendientes.');payload.set(source,file);}
      const signature=JSON.stringify(doc)+revision;if(operation?.signature!==signature)operation={signature,id:crypto.randomUUID()};payload.set('operationId',operation.id);
      saving=true;disable();form.setAttribute('aria-busy','true');message(draft?'Guardando borrador e imágenes…':'Enviando artículo e imágenes a publicación…');
      // Lock the editable controls while saving so late edits are never lost when applying the response.
      const controls=Array.from(form.querySelectorAll<HTMLInputElement|HTMLSelectElement|HTMLTextAreaElement|HTMLButtonElement>('input,textarea,select,button'));controls.forEach(c=>c.disabled=true);editor.contentEditable='false';
      try{
        const response=await fetch('/api/admin/blog/save',{method:'POST',body:payload,signal:AbortSignal.timeout(120000)});
        const result=await response.json().catch(()=>({error:'No recibimos una respuesta válida. Conserva esta página y vuelve a intentar.'}));
        if(!response.ok)throw new BlogError(result.error||'No se pudo guardar el artículo.');
        revision=result.revision;const saved=result.document as BlogDocument;published=!saved.draft;coverSource=saved.cover.source;renderEditor(saved);showCover();
        urls.forEach(url=>URL.revokeObjectURL(url));urls.clear();files.clear();field('slug').readOnly=true;dirty=false;operation=null;
        form.querySelector<HTMLElement>('[data-draft-button]')!.hidden=published;form.querySelector<HTMLElement>('[data-publish-button]')!.textContent=published?'Publicar cambios':'Publicar artículo';
        const link=form.querySelector<HTMLAnchorElement>('[data-result-link]')!;link.hidden=!published;link.href=result.url;
        history.replaceState(null,'',`/admin/blog/nuevo?slug=${encodeURIComponent(saved.slug)}`);message(result.message);status.focus();
      }finally{controls.forEach(c=>c.disabled=false);editor.contentEditable='true';}
    }catch(e){message(e instanceof BlogError?e.message:'No se pudo confirmar el guardado. Tu contenido sigue aquí; vuelve a intentar para comprobarlo.',true);status.focus();}
    finally{saving=false;form.removeAttribute('aria-busy');disable();}
  });
  window.addEventListener('beforeunload',event=>{if(dirty||saving){event.preventDefault();event.returnValue='';}});
  if(initial.document)renderEditor(initial.document);
  document.execCommand('defaultParagraphSeparator',false,'p');
  showCover();updateCount();disable();
}
