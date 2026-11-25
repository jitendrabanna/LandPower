import type { RiverSourceRecord } from '../domain/types.ts';
import { areaUnits } from '../domain/measurements.ts';

export function readSourceRecord(value:unknown):RiverSourceRecord {
  const error=()=>{throw new Error('Saved source plot measurements could not be read. Existing data has been retained.');};
  if(!value||typeof value!=='object'||Array.isArray(value))return error();
  const v=value as Record<string,unknown>;
  if(!Number.isInteger(v.number)||Number(v.number)<1||Number(v.number)>141||!['Available','Booked','Registered'].includes(String(v.status)))return error();
  for(const k of ['sudaArea','groundArea','squareArea']){if(typeof v[k]!=='number')return error();try{areaUnits(v[k] as number);}catch{return error();}}
  for(const k of ['north','south','east','west','customer','documentNo','registrationDate'])if(typeof v[k]!=='string'||(v[k] as string).length>200)return error();
  if(v.shape!==null&&(!Array.isArray(v.shape)||v.shape.length<3||v.shape.length>30||v.shape.some(p=>!Array.isArray(p)||p.length!==2||p.some(n=>typeof n!=='number'||!Number.isFinite(n)||n<0||n>1.001))))return error();
  return {number:Number(v.number),status:v.status as RiverSourceRecord['status'],sudaArea:Number(v.sudaArea),groundArea:Number(v.groundArea),squareArea:Number(v.squareArea),north:String(v.north),south:String(v.south),east:String(v.east),west:String(v.west),shape:v.shape as RiverSourceRecord['shape'],customer:String(v.customer),documentNo:String(v.documentNo),registrationDate:String(v.registrationDate)};
}
