export const normalizeSearch = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('es').trim();
export type CatalogItem = { title:string; description:string; author:string; tags:string[]; date:string };
export type CatalogFilters = { q:string; topic:string; author:string; from:string; to:string; sort:string };
export function matchesResource(item:CatalogItem,filters:CatalogFilters) {
 const haystack=normalizeSearch([item.title,item.description,item.author,...item.tags].join(' '));
 return normalizeSearch(filters.q).split(/\s+/).every(word=>haystack.includes(word))
  && (!filters.topic || item.tags.some(tag=>normalizeSearch(tag)===normalizeSearch(filters.topic)))
  && (!filters.author || normalizeSearch(item.author)===normalizeSearch(filters.author))
  && (!filters.from || item.date>=filters.from) && (!filters.to || item.date<=filters.to);
}
export function compareResources(a:CatalogItem,b:CatalogItem,sort:string) {
 return sort==='title' ? a.title.localeCompare(b.title,'es') : sort==='oldest' ? a.date.localeCompare(b.date) : b.date.localeCompare(a.date);
}
