import {pageNumbers,PAGE_SIZES} from '../domain/pagination.ts';
import {usePublicText} from '../components/usePublicText.ts';
export function Pager({page,total,size,move,resize,noun='plots'}:{noun?:string;page:number;total:number;size:number;move:(page:number)=>void;resize:(n:number)=>void}){
 const t=usePublicText(),last=Math.ceil(total/size);
 const pages=pageNumbers(page,last);
 return <div className="iv-footer">
  <span>{t('Showing')} {(page-1)*size+1}–{Math.min(total,page*size)} {t('of')} {total} {t(noun)}</span>
  <label>{t('Rows per page')}<select value={size} onChange={e=>resize(Number(e.target.value))}>{PAGE_SIZES.map(n=><option key={n}>{n}</option>)}</select></label>
  <nav aria-label={t('Pagination')}>
   <button disabled={page===1} aria-label={t('Previous page')} onClick={()=>move(page-1)}>‹</button>
   {pages.map((n,i)=><span key={n}>{n-pages[i-1]>1&&' … '}<button aria-current={n===page?'page':undefined} onClick={()=>move(n)}>{n}</button></span>)}
   <button disabled={page===last} aria-label={t('Next page')} onClick={()=>move(page+1)}>›</button>
  </nav>
 </div>;
}
