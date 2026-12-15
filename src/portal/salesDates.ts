import type {HeaderLocale} from '../domain/headerLocale.ts';
import {publicDate,publicTime} from '../domain/publicLocale.ts';

const calendar=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'});
export const istDay=(value:string|Date)=>calendar.format(new Date(value));
export const salesTimestamp=(value:string,locale:HeaderLocale)=>publicDate(locale,istDay(value))+' · '+publicTime(locale,value)+' IST';
