// Shared format for independently numbered enquiry and booking streams.
export function requestReference(prefix:'ENQ'|'BKG'|'INV',sequence:number|string){
 return prefix+'-'+String(sequence).padStart(4,'0');
}
