/** Server-owned action names; never accept a caller's expected hostname or action. */
export const BOT_ROUTES:Readonly<Record<string,string>>={
 '/enquiries':'enquiry','/site-visits':'site_visit','/booking-request':'booking_request','/public/booking-request':'booking_request',
 '/signin':'signin','/signup':'signup_send','/signup/verify':'signup_verify','/signup/complete':'signup_complete',
 '/activation/email':'activation_email','/activation/phone':'activation_phone',
 '/activation/verify-email':'activation_verify_email','/activation/verify-phone':'activation_verify_phone','/activate':'activation_complete'
};
export type BotPolicy={revision:number;required:boolean;siteKey:string|null;action:string;available:boolean};
export type BotComponent={state:string;detail:string};
export type BotStatus={requested:boolean;revision:number;operationId:string|null;outcome:string;
 changedBy:string|null;changedAt:string|null;checkedAt:string|null;scope:string;
 components:{forms:BotComponent;limits:BotComponent;edge:BotComponent};
 history:{id:string;event:string;revision:number;at:string;actor:string|null;details:Record<string,unknown>}[]};
