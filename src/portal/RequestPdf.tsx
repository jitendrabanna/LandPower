import {useEffect,useRef,useState} from 'react';
import {getDocument,GlobalWorkerOptions} from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {usePublicText} from '../components/usePublicText.ts';
GlobalWorkerOptions.workerSrc=workerUrl;
export function RequestPdf({blob,page,zoom,privatePreview=false}:{blob:Blob;page:number;zoom:number;privatePreview?:boolean}){
 const canvas=useRef<HTMLCanvasElement>(null),container=useRef<HTMLDivElement>(null),[error,setError]=useState(false),[loading,setLoading]=useState(true),[reload,setReload]=useState(0),t=usePublicText();
 useEffect(()=>{let active=true;let task:ReturnType<typeof getDocument>|undefined;
   setLoading(true);setError(false);
   void blob.arrayBuffer().then(async data=>{if(!active)return;task=getDocument({data:new Uint8Array(data),useWorkerFetch:false,enableXfa:false,verbosity:0});const pdf=await task.promise;const p=await pdf.getPage(page);if(!active||!canvas.current)return;const natural=p.getViewport({scale:1}),width=container.current?.clientWidth??700,height=(container.current?.closest('.rw-preview-stage')?.clientHeight??600)-32,scale=Math.min((width-4)/natural.width,height/natural.height,1.25)*zoom,view=p.getViewport({scale});canvas.current.width=view.width;canvas.current.height=view.height;await p.render({canvas:canvas.current,canvasContext:canvas.current.getContext('2d')!,viewport:view}).promise;if(active)setLoading(false);}).catch(()=>{if(active){setError(true);setLoading(false);}});
   return()=>{active=false;void task?.destroy();};
 },[blob,page,zoom,reload]);
 return <div className="rw-pdf" ref={container}>{loading&&<p role="status">{t('Loading preview…')}</p>}{error?<p role="alert">{t('Preview could not load. Please retry.')} <button onClick={()=>setReload(n=>n+1)}>{t('Retry')}</button></p>:<canvas ref={canvas} aria-label={privatePreview?t('Page {page}',{page}):t('Approved preview page {page}',{page})}/> }</div>;
}
