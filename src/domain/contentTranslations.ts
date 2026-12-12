import type {HeaderLocale} from './headerLocale.ts';
export type NativeLocale=Exclude<HeaderLocale,'en'>;
export type PublicTranslations=Partial<Record<NativeLocale,Record<string,string>>>;
export type ContentTranslations=Partial<Record<NativeLocale,{source:string;text:Record<string,string>}>>;
/** Exact current source basis, not a global store/access revision. */
export function translationSource(source:Record<string,unknown>):string {
  return JSON.stringify(Object.fromEntries(Object.keys(source).sort().map(key=>[key,source[key]])));
}
export function readTranslations(value:unknown,limits:Record<string,number>):ContentTranslations {
  if(value===undefined||value===null)return {};
  if(!value||typeof value!=='object'||Array.isArray(value))throw Error('Invalid translations.');
  const result:ContentTranslations={};
  for(const [locale,item] of Object.entries(value)){
    if(!['te','hi','or'].includes(locale)||!item||typeof item!=='object'||Array.isArray(item))throw Error('Unsupported translation language.');
    const row=item as Record<string,unknown>;
    if(Object.keys(row).some(key=>!['source','text'].includes(key))||typeof row.source!=='string'||row.source.length>30000||!row.text||typeof row.text!=='object'||Array.isArray(row.text))throw Error('Invalid translation record.');
    const translated:Record<string,string>={};
    for(const [key,text] of Object.entries(row.text)){
      // Reject control bytes while retaining script marks and joiners.
      // eslint-disable-next-line no-control-regex
      if(!Object.hasOwn(limits,key)||typeof text!=='string'||text.length>limits[key]||/[<>\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(text))throw Error('Review translated text and its length.');
      translated[key]=text.trim();
    }
    result[locale as NativeLocale]={source:row.source,text:translated};
  }
  return result;
}
/** Never expose stale text or its previous source to a public reader. */
export function currentTranslations(value:ContentTranslations|undefined,source:string):PublicTranslations|undefined {
  const result:PublicTranslations={};
  for(const locale of ['te','hi','or'] as const){const row=value?.[locale];if(row?.source===source)result[locale]={...row.text};}
  return Object.keys(result).length?result:undefined;
}
export function galleryTranslationSource(value:{title:string;caption:string;alt:string;category:string}){
  return translationSource({title:value.title,caption:value.caption,alt:value.alt,category:value.category});
}
