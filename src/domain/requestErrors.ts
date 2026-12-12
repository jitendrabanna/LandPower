/** Stable transport/editor codes. Source copy may evolve without changing a saved request. */
export const REQUEST_ERRORS = {
  pickupRequired:'Enter a pickup address, a Maps link, or share your location.',
  pickupFields:'Unsupported pickup details.',
  pickupAddress:'Use plain text for the pickup address, up to 400 characters.',
  pickupSpecific:'Add a specific street, building or landmark (at least 10 characters and a number or three words); country/state alone is not a pickup point.',
  mapsType:'Paste a secure Google Maps location or share link.',
  mapsUrl:'Use an https Google Maps location or share link, or clear this field.',
  position:'The shared location is invalid. Remove it and share again, or enter an address.',
  version:'Unsupported request version. Reload the form.',
  identity:'Review your current sign-in state.',
  name:'Enter your full name as plain text (up to 80 characters).',
  callingCode:'Enter a calling code, for example +91 or +974.',
  mobile:'Enter a mobile number with 8–15 digits including its calling code.',
  email:'Enter a valid email address, or leave it blank.',
  venture:'Choose a venture.',
  visitVenture:'Choose the venture you would like to visit.',
  remarks:'Use plain text, up to 1,000 characters.',
  language:'The selected language is unavailable. Reload the form.',
  topic:'Review the enquiry topic and request type.',
  question:'Choose one of the displayed messages.',
  contactChoice:'Choose one of the displayed messages.',
  questionRule:'Invalid question requirement.',
  date:'Choose today or a later calendar date (IST).',
  time:'Choose a displayed time preference.',
  travel:'Choose how you will travel.',
  selfPickup:'Self-arrival must not include pickup details.',
  offer:'This offer is no longer available. Continue without the offer or review its current details.',
  session:'Your sign-in state changed. Close this enquiry and review your account before starting another.',
  conflict:'The context or saved attempt changed. Review the current venture and offer, or check the original request with Sales before retrying.',
  limit:'Too many requests were made. Please wait before trying again.',
  rejected:'The request could not be accepted. Review your details and try again.',
  uncertain:'We could not confirm the save. Your original details are retained. Recover the same request before creating another.',
} as const;
export type RequestErrorCode=keyof typeof REQUEST_ERRORS;
export function isRequestErrorCode(value:unknown):value is RequestErrorCode{return typeof value==='string'&&Object.hasOwn(REQUEST_ERRORS,value);}
export function requestHttpError(error:{status?:number;code?:string}):RequestErrorCode {
  if(isRequestErrorCode(error.code))return error.code;
  if(!error.status||error.status>=500)return 'uncertain';
  if(error.status===401||error.status===499)return 'session';
  if(error.status===409)return 'conflict';
  if(error.status===429)return 'limit';
  return 'rejected';
}
