import {usePublicText} from '../components/usePublicText.ts';
import {FIELD_LABELS,valuesFor} from '../domain/plotInventory.ts';
import type {Difference,Field,InventoryPlot} from '../domain/plotInventory.ts';
import '../inventory-approvals.css';

export function PlotContext({venture,plot}:{venture:string;plot:InventoryPlot}){
 const t=usePublicText();
 return <dl className="ia-summary"><div><dt>{t('Venture')}</dt><dd>{venture}</dd></div>
  <div><dt>{t('Plot number')}</dt><dd>{plot.number}</dd></div>
  <div><dt>{t('Availability')}</dt><dd>{t(plot.initialStatus)}</dd></div></dl>;
}

export function CurrentDetails({plot,changes}:{plot:InventoryPlot;changes?:Difference[]}){
 const t=usePublicText(),live=valuesFor(plot);
 const fields=changes?changes.map(c=>c.field):Object.keys(live) as Field[];
 return <section className="ia-current"><b>{t('Current plot details')}</b>
  <dl>{fields.map(field=>{
   const label=FIELD_LABELS[field];
   return <div key={field}><dt>{t(label)}</dt><dd>{live[field]?['facing','corner','initialStatus','plotType'].includes(field)?t(live[field]):live[field]:t('Not recorded')}</dd></div>;
  })}</dl>
 </section>;
}

export function Comparison({changes,live,approved=false}:{changes:Difference[];live?:InventoryPlot;approved?:boolean}){
 const t=usePublicText(),current=live&&valuesFor(live);
 const headings=live?['Field','At submission','Live now','Proposed']:['Field',approved?'Previous value':'Approved value',approved?'Approved value':'Proposed value'];
 return <table className="ia-compare">
  <thead><tr>{headings.map(h=><th scope="col" key={h}>{t(h)}</th>)}</tr></thead>
  <tbody>{changes.map(({field,before,after})=>{
   const label=FIELD_LABELS[field],unit=label.match(/\((.+)\)$/)?.[1];
   const format=(value:string)=>!value?t('Not recorded'):unit?value+' '+t(unit):['facing','corner','initialStatus','plotType'].includes(field)?t(value):value;
   const changed=!!current&&current[field]!==before;
   return <tr key={field} data-different={changed}>
    <th scope="row">{t(label).replace(/\s*\(.+\)$/,'')}</th>
    <td data-label={t(headings[1])}>{format(before)}</td>
    {current&&<td data-label={t('Live now')}><strong>{format(current[field])}</strong>{changed&&<small>{t('Changed')}</small>}</td>}
    <td data-label={t(headings.at(-1)!)}><strong>{format(after)}</strong></td>
   </tr>;
  })}</tbody>
 </table>;
}
