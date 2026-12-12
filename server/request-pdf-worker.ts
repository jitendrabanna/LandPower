import {REQUEST_IMAGE_PIXELS,REQUEST_PDF_PAGES} from '../src/domain/requestWorkspace.ts';
import {parentPort,workerData} from 'node:worker_threads';
import {getDocument} from 'pdfjs-dist/legacy/build/pdf.mjs';
// Parsing is isolated, bounded and never publishes source text or diagnostics.
try{
 const task=getDocument({data:new Uint8Array(workerData),stopAtErrors:true,useSystemFonts:false,useWorkerFetch:false,disableFontFace:true,maxImageSize:REQUEST_IMAGE_PIXELS,verbosity:0});
 const pdf=await task.promise;
 if(pdf.numPages<1||pdf.numPages>REQUEST_PDF_PAGES||pdf.isPureXfa||(await pdf.getPermissions())!==null||await pdf.hasJSActions()||await pdf.getAttachments()||await pdf.getFieldObjects()||await pdf.getOpenAction())throw Error('unsupported');
 for(let n=1;n<=pdf.numPages;n++){const p=await pdf.getPage(n),v=p.getViewport({scale:1});if(v.width<=0||v.height<=0||v.width*v.height>REQUEST_IMAGE_PIXELS||(await p.getAnnotations({intent:'any'})).length)throw Error('unsupported');await p.getOperatorList();p.cleanup();}
 parentPort!.postMessage({ok:true,pages:pdf.numPages});await task.destroy();
}catch{parentPort!.postMessage({ok:false});}
