import {gzip} from 'node:zlib';
import {promisify} from 'node:util';
const compress=promisify(gzip);
/** Static public files only. Never used for authenticated or public business DTOs. */
export async function encodeStatic(bytes:Buffer,extension:string,accept='') {
  const gzipPreference=accept.toLowerCase().split(',').map(v=>v.trim()).find(v=>/^gzip(?:;|$)/.test(v));
  const quality=gzipPreference?.match(/;\s*q\s*=\s*([\d.]+)/)?.[1];
  const allowed=!!gzipPreference&&(quality===undefined||Number(quality)>0);
  if(!allowed||bytes.length<1024||!['.js','.mjs','.css','.html','.svg'].includes(extension))return {bytes,encoding:undefined};
  return {bytes:await compress(bytes),encoding:'gzip'};
}
