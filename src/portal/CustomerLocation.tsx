import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from './api.ts';
export function CustomerLocation({value,onChange,disabled=false,allowCurrentLocation=false,required=true}:{value:{location:string};onChange:(v:{location:string})=>void;disabled?:boolean;allowCurrentLocation?:boolean;required?:boolean}){
  const [available,setAvailable]=useState(false),[suggestions,setSuggestions]=useState<string[]>([]),[message,setMessage]=useState(''),[locating,setLocating]=useState(false);
  const sequence=useRef(0),currentValue=useRef(value),currentChange=useRef(onChange),selectedLocation=useRef('');
  const invalidate=useCallback(()=>{sequence.current++;},[]);
  useEffect(()=>{currentValue.current=value;currentChange.current=onChange;},[value,onChange]);
  useEffect(()=>{let active=true;void api<{locationAvailable:boolean}>('/registration-options').then(r=>{if(active){setAvailable(r.locationAvailable);if(!r.locationAvailable)setMessage('City lookup is not configured yet. Enter your city, state and country manually.');}}).catch(()=>{if(active)setMessage('City lookup is unavailable. You can enter your location manually.');});return()=>{active=false;invalidate();};},[invalidate]);
  useEffect(()=>{
    const n=++sequence.current;
    if(!available||disabled||value.location.trim().length<3||value.location===selectedLocation.current)return;
    const timer=setTimeout(()=>{void api<{locations:string[]}>('/location/search',{query:value.location.slice(0,100)}).then(r=>{if(n===sequence.current){setSuggestions(r.locations);setMessage(r.locations.length?'Choose a city below, or keep your entered location.':'No matching city found. You can enter the location manually.');}}).catch((e:Error)=>{if(n===sequence.current){setSuggestions([]);setMessage(e.message);}});},400);
    return()=>{clearTimeout(timer);invalidate();};
  },[available,disabled,value.location,invalidate]);
  const locate=()=>{
    if(!available||disabled||locating)return;
    const n=++sequence.current;setLocating(true);setSuggestions([]);
    if(!navigator.geolocation){setMessage('Your browser cannot provide a location. Enter it manually.');setLocating(false);return;}
    navigator.geolocation.getCurrentPosition(position=>{
      if(n!==sequence.current)return;
      void api<{locations:string[]}>('/location/current',{latitude:position.coords.latitude,longitude:position.coords.longitude}).then(r=>{
        if(n!==sequence.current)return;
        if(r.locations[0]){selectedLocation.current=r.locations[0];currentChange.current({...currentValue.current,location:r.locations[0]});setMessage('Location filled. Review it: your current city may differ from your home city.');}
        else setMessage('A city could not be found. Enter your location manually.');
      }).catch((e:Error)=>{if(n===sequence.current)setMessage(e.message);}).finally(()=>{if(n===sequence.current)setLocating(false);});
    },()=>{if(n===sequence.current){setLocating(false);setMessage('Location permission was declined or location is unavailable. Enter your location manually.');}},{enableHighAccuracy:false,timeout:10000,maximumAge:60000});
  };
  return <div className="portal-location"><label>Location (city, state, country){required?' *':' (optional)'}<input required={required} autoComplete="address-level2" maxLength={240} value={value.location} disabled={disabled||locating} placeholder="Visakhapatnam, Andhra Pradesh, India" onChange={e=>{sequence.current++;selectedLocation.current='';setSuggestions([]);onChange({...value,location:e.target.value});}}/></label>
      {available&&<small>City suggestions by Geoapify. The city text you type is sent for lookup.</small>}
      {allowCurrentLocation&&<><button type="button" className="button secondary" onClick={locate} disabled={disabled||locating||!available}>{locating?'Finding city…':'Use my current location'}</button><small>Optional. Your browser asks permission. Approximate coordinates are sent to Geoapify to find the city; coordinates are not saved.</small></>}
      {!!suggestions.length&&<ul className="portal-location-results" aria-label="City suggestions">{suggestions.map(s=><li key={s}><button type="button" disabled={disabled} onClick={()=>{sequence.current++;selectedLocation.current=s;setSuggestions([]);setMessage('Location selected. You can edit it if needed.');onChange({...value,location:s});}}>{s}</button></li>)}</ul>}
      {message&&<small role="status">{message}</small>}
    </div>;
}
