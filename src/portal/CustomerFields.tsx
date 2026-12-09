import { CustomerLocation } from './CustomerLocation.tsx';
export const blankCustomer={name:'',email:'',mobile:'',aadhaar:'',pan:'',location:''};
export type CustomerValues=typeof blankCustomer;
export function CustomerFields({value,onChange,disabled=false,allowCurrentLocation=false}:{value:CustomerValues;onChange:(v:CustomerValues)=>void;disabled?:boolean;allowCurrentLocation?:boolean}){
  return <div className="portal-fields">{(['name','email','mobile','aadhaar','pan'] as const).map(key=><label key={key}>{({name:'Full name',email:'Email',mobile:'Mobile (with country code)',aadhaar:'Aadhaar No.',pan:'PAN No. (optional)'})[key]}{key!=='pan'&&<span aria-hidden="true"> *</span>}<input required={key!=='pan'} type={key==='email'?'email':key==='aadhaar'||key==='pan'?'password':key==='mobile'?'tel':'text'} autoComplete={key==='aadhaar'||key==='pan'?'off':key==='name'?'name':key==='mobile'?'tel':'email'} inputMode={key==='aadhaar'?'numeric':undefined} maxLength={key==='name'?100:key==='email'?254:key==='mobile'?24:key==='aadhaar'?16:10} placeholder={key==='mobile'?'+91 … or +974 …':undefined} value={value[key]} disabled={disabled} onChange={e=>onChange({...value,[key]:e.target.value})}/></label>)}
    <CustomerLocation value={value} onChange={v=>onChange({...value,location:v.location})} disabled={disabled} allowCurrentLocation={allowCurrentLocation}/>
    <p className="portal-hint">Aadhaar is required by this booking form. PAN is optional. Only masked identifiers are returned after saving. Email and phone codes verify contact access, not Aadhaar/PAN identity.</p>
  </div>;
}
