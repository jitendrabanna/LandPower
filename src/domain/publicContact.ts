import {REQUEST_MESSAGE_TEMPLATES} from './requestWorkspace.ts';
export const PUBLIC_CONTACT_IDS=['public-plot-details','public-documents','customer-callback'] as const;
export const publicContactTemplate=(value:unknown)=>PUBLIC_CONTACT_IDS.find(id=>REQUEST_MESSAGE_TEMPLATES[id].text===value);
export const publicContactChoices=PUBLIC_CONTACT_IDS.map(id=>({id,text:REQUEST_MESSAGE_TEMPLATES[id].text}));
