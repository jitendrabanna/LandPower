import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { managementCharts, managementTrend } from '../domain/managementCharts.ts';
import { reportCell } from '../domain/managementCsv.ts';
import type { ManagementSnapshot, ReportQuery, ReportKey } from '../domain/managementTypes.ts';
import './management-charts.css';

const green='#215b43',gold='#a97a25';
const cash=(n:number|null)=>n===null?'Unavailable':reportCell({key:'amount',label:'INR',kind:'money'},n);
const compactCash=(n:number|null)=>n===null?'Unavailable':n>=10000000?'₹'+(n/10000000).toLocaleString('en-IN',{maximumFractionDigits:2,minimumFractionDigits:2})+'L':cash(n);
type Open=(patch:Partial<ReportQuery>)=>void;
function ChartTable({children}:{children:React.ReactNode}){return <details className="mg-chart-data"><summary>Exact values & report links</summary><div className="mg-data-scroll" tabIndex={0} role="region" aria-label="Chart data table">{children}</div></details>;}
function ScopeButton({open,report,venture,children,predicate='',status=''}:{open:Open;report:ReportKey;venture:string;children:React.ReactNode;predicate?:string;status?:string}){return <button className="text-button" onClick={()=>open({report,venture,predicate,status,search:'',sort:'',page:1})}>{children}</button>;}
export default function ManagementCharts({snapshot,query,open,period=false}:{snapshot:ManagementSnapshot;query:ReportQuery;open:Open;period?:boolean}){
  if(period)return <ActivityTrend snapshot={snapshot} query={query} open={open}/>;
  const d=managementCharts(snapshot,query.venture),r=d.collection;
  const parts=[{name:'Verified collected',value:r.collected.sum??0,fill:green},{name:'Outstanding balance',value:r.outstanding.sum??0,fill:'#efd59a'}];
  return <div className="mg-chart-grid">
    <section className="mg-chart"><h2>Available plots by venture</h2><p>{d.bookable} available to book in this scope</p>
      {d.availability.length?<div className="mg-availability">{d.availability.map((v,i)=><button key={v.venture} className="mg-bar-row" onClick={()=>open({report:'inventory',venture:v.venture,predicate:'bookable',status:'',search:'',sort:'',page:1})}><span>{v.name}</span><span className="mg-bar-track"><span style={{width:(Math.max(...d.availability.map(a=>a.count))?100*v.count/Math.max(...d.availability.map(a=>a.count)):0)+'%',background:i%2?'#a9bd95':gold}}/></span><strong>{v.count}</strong></button>)}</div>:<p>No ventures in this scope.</p>}
      <ChartTable><table><caption>Available-to-book counts at capture</caption><thead><tr><th>Venture</th><th>Plots</th></tr></thead><tbody>{d.availability.map(v=><tr key={v.venture}><th><ScopeButton open={open} report="inventory" venture={v.venture} predicate="bookable">{v.name}</ScopeButton></th><td>{v.count}</td></tr>)}</tbody></table></ChartTable>
    </section>
    <section className="mg-chart"><h2>Collection position</h2><p>{d.covered} of {d.purchases} purchases with complete financial evidence</p>
      {d.ring?<div className="mg-collection"><div className="mg-ring" role="img" aria-label={'Accepted sale value '+cash(r.sale.sum)+'; collected '+cash(r.collected.sum)+'; outstanding '+cash(r.outstanding.sum)}><ResponsiveContainer width="100%" height={190}><PieChart><Pie data={parts} dataKey="value" innerRadius={63} outerRadius={87} startAngle={90} endAngle={-270} isAnimationActive={false}>{parts.map(p=><Cell key={p.name} fill={p.fill}/>)}</Pie></PieChart></ResponsiveContainer><div className="mg-ring-label"><strong>{compactCash(r.sale.sum)}</strong><small>Accepted sale value</small></div></div><ul className="mg-ring-legend">{parts.map(p=><li key={p.name}><i style={{background:p.fill}}/><span>{p.name}<strong>{cash(p.value)}</strong></span><span>{Math.round(p.value/r.sale.sum!*100)}%</span></li>)}</ul></div>:<p className="notice">{!d.purchases?'No confirmed purchases in this scope.':!d.covered?'Financial evidence is unavailable.':r.sale.sum===0?'No positive sale value to chart.':'A reconciled collection chart is unavailable; review the exact financial evidence.'}</p>}
      <ChartTable><table><caption>Same covered purchase cohort · exact INR</caption><thead><tr><th>Accepted sale value</th><th>Verified collected</th><th>Outstanding</th><th>Coverage</th></tr></thead><tbody><tr><td>{d.covered?cash(r.sale.sum):d.purchases?'Unavailable':cash(0)}</td><td>{d.covered?cash(r.collected.sum):d.purchases?'Unavailable':cash(0)}</td><td>{d.covered?cash(r.outstanding.sum):d.purchases?'Unavailable':cash(0)}</td><td>{d.covered}/{d.purchases}</td></tr></tbody></table><ScopeButton open={open} report="purchases" venture={query.venture} predicate="financial-covered">View covered purchases</ScopeButton></ChartTable>
    </section>
  </div>;
}

function ActivityTrend({snapshot,query,open}:{snapshot:ManagementSnapshot;query:ReportQuery;open:Open}){
  const d=managementTrend(snapshot,query),money=query.report==='collections',requests=query.report==='requestActivity';
  const points=d.points.map(p=>({...p,value:money?p.amount.sum:p.count}));
  return <section className="mg-chart mg-trend"><h2>{money?'Verified collection':requests?'Enquiry & request':'Confirmed purchase'} activity</h2><p>{query.start} to {query.end} · {d.monthly?'monthly':'daily'} buckets in IST · {d.report.count} {d.report.definition.unit}</p><p className="fineprint">Actual events validated against the currently captured dataset, not historical balances. Only dates with recorded events are plotted. A collection can relate to an older booking.</p>
    {!points.length?<p className="notice">{d.incomplete?'No known matching events; date or financial coverage is incomplete.':'No matching events with complete date coverage.'}</p>:<div className="mg-chart-canvas" role="img" aria-label="Event trend for applied filters; exact values below"><ResponsiveContainer width="100%" height={260}><BarChart data={points} margin={{left:0,right:20,bottom:18}}><CartesianGrid vertical={false} stroke="#e2ded5"/><XAxis dataKey="date" minTickGap={30}/><YAxis allowDecimals={false} width={55} tickFormatter={v=>money?String(Number(v)/10000000):String(v)}/><Tooltip formatter={v=>money?cash(typeof v==='number'?v:null):String(v)}/><Bar dataKey="value" name={money?'Verified collected (INR)':requests?'Request events':'Confirmed purchases'} fill={green} isAnimationActive={false}/></BarChart></ResponsiveContainer></div>}
    <p>{money?'Vertical axis: INR lakh.':requests?'Vertical axis: recorded request events.':'Vertical axis: distinct purchase IDs.'} Undated: {d.report.undated}; unsupported future events: {d.report.future}; excluded purchases: {d.report.excludedPurchases}.</p>
    <ChartTable><table><caption>All matching events, independent of table pagination</caption><thead><tr><th>IST {d.monthly?'month':'date'}</th><th>{d.report.definition.unit}</th>{!requests&&<><th>{money?'Collected':'Accepted sale'} (INR)</th><th>Value coverage</th></>}<th>Report</th></tr></thead><tbody>{points.map(p=><tr key={p.date}><th>{p.date}</th><td>{p.count}</td>{!requests&&<><td>{cash(p.amount.sum)}</td><td>{p.amount.state} · {p.amount.covered}/{p.amount.eligible}</td></>}<td><button className="text-button" onClick={()=>open({start:p.start<query.start?query.start:p.start,end:p.end>query.end?query.end:p.end,page:1})}>View {p.date}</button></td></tr>)}</tbody></table></ChartTable>
  </section>;
}
