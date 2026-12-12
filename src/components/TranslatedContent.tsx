import {websiteText} from '../domain/websitePresentation.ts';
import {useHeaderLocale} from './useHeaderLocale.ts';
import {publicText,publicTextLanguage} from '../domain/publicLocale.ts';
import type {PublicTranslations} from '../domain/contentTranslations.ts';
export function useTranslatedContent(){
 const [locale]=useHeaderLocale();
 return (source:string,field:string,translations?:PublicTranslations)=>{
  const translated=locale==='en'?undefined:translations?.[locale]?.[field];
  return {text:translated?publicText(locale,websiteText(translated)):publicText(locale,source),lang:translated?locale:publicTextLanguage(locale,source)};
 };
}
export function TranslatedContent({source,field,translations}:{source:string;field:string;translations?:PublicTranslations}){
 const read=useTranslatedContent(),value=read(source,field,translations);
 return <span lang={value.lang}>{value.text}</span>;
}
