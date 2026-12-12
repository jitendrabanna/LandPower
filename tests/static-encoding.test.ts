import {test} from 'node:test';
import assert from 'node:assert/strict';
import {gunzipSync} from 'node:zlib';
import {encodeStatic} from '../server/static-encoding.ts';
test('compressed public text is byte-equivalent and smaller; clients may opt out',async()=>{
 const original=Buffer.from('const translatedText="తెలుగు हिन्दी ଓଡ଼ିଆ";\n'.repeat(200));
 const result=await encodeStatic(original,'.mjs','br, gzip');assert.equal(result.encoding,'gzip');assert.deepEqual(gunzipSync(result.bytes),original);assert.ok(result.bytes.length<original.length);
 for(const accept of ['','br','gzip;q=0','gzip; q=0.0'])assert.equal((await encodeStatic(original,'.js',accept)).bytes,original);
});
test('images and unknown content do not enter the text encoder',async()=>{
 const bytes=Buffer.alloc(2048,3);
 for(const extension of ['.webp','.woff2','.json','.png'])assert.equal((await encodeStatic(bytes,extension,'gzip')).bytes,bytes);
});
