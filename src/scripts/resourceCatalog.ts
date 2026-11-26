import { matchesResource, compareResources, type CatalogFilters, type CatalogItem } from '../lib/resourceCatalog';
function initCatalog() {
 const root=document.querySelector<HTMLElement>('[data-catalog]'); if(!root || root.dataset.bound) return; root.dataset.bound='true';
 const form=root.querySelector<HTMLFormElement>('form')!;
 const grid=root.querySelector<HTMLElement>('[data-results]')!;
 const cards=Array.from(root.querySelectorAll<HTMLElement>('[data-resource]')).map(element=>({element,item:{title:element.dataset.title!,description:element.dataset.description!,author:element.dataset.author!,date:element.dataset.date!,tags:JSON.parse(element.dataset.tags!)} as CatalogItem}));
 const count=root.querySelector<HTMLElement>('[data-count]')!, empty=root.querySelector<HTMLElement>('[data-empty]')!,more=root.querySelector<HTMLButtonElement>('[data-more]')!,error=root.querySelector<HTMLElement>('[data-filter-error]')!;
 const keys=['q','topic','author','from','to','sort'] as const;
 const field=(name:string)=>form.elements.namedItem(name) as HTMLInputElement | HTMLSelectElement;
 let limit=9;
 function restore(){const params=new URLSearchParams(location.search);keys.forEach(key=>{field(key).value=params.get(key) || (key==='sort'?'newest':'');}); if(field('from').value || field('to').value) form.querySelector('details')!.open=true;}
 function render(updateUrl=true){
  const filters=Object.fromEntries(keys.map(key=>[key,field(key).value])) as CatalogFilters;
  const invalid=!!filters.from && !!filters.to && filters.from>filters.to;
  error.hidden=!invalid;error.textContent=invalid?'La fecha “Desde” debe ser anterior o igual a “Hasta”.':'';
  field('to').setCustomValidity(invalid?'Revisa el rango de fechas.':'');
  const matches=invalid?[]:cards.filter(card=>matchesResource(card.item,filters)).sort((a,b)=>compareResources(a.item,b.item,filters.sort));
  cards.forEach(card=>{card.element.hidden=true;});
  matches.forEach((card,i)=>{grid.append(card.element);card.element.hidden=i>=limit;});
  count.textContent=`${matches.length} ${matches.length===1?'recurso encontrado':'recursos encontrados'}${matches.length>limit?` · Mostrando ${limit}`:''}`;
  empty.hidden=matches.length>0 || invalid;more.hidden=matches.length<=limit;
  if(updateUrl){const params=new URLSearchParams(location.search);keys.forEach(key=>{const value=filters[key];if(value && !(key==='sort' && value==='newest'))params.set(key,value);else params.delete(key);});const query=params.toString();history.replaceState(null,'',`${location.pathname}${query?'?'+query:''}${location.hash}`);}
 }
 let timer:ReturnType<typeof setTimeout>;
 form.addEventListener('submit',event=>{event.preventDefault();clearTimeout(timer);limit=9;render();});
 form.addEventListener('input',event=>{if((event.target as HTMLInputElement).name==='q'){clearTimeout(timer);timer=setTimeout(()=>{if(root.isConnected){limit=9;render();}},180);}});
 form.addEventListener('change',()=>{clearTimeout(timer);limit=9;render();});
 root.querySelectorAll('[data-reset]').forEach(button=>button.addEventListener('click',()=>{clearTimeout(timer);form.reset();limit=9;render();field('q').focus();}));
 more.addEventListener('click',()=>{const old=limit;limit+=9;render(false);grid.querySelectorAll<HTMLElement>('[data-resource]:not([hidden])')[old]?.querySelector('a')?.focus();});
 window.addEventListener('popstate',()=>{if(root.isConnected){restore();limit=9;render(false);}});
 restore();render(false);
}
initCatalog();document.addEventListener('astro:page-load',initCatalog);
