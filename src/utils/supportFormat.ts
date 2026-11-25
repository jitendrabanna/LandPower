import { calendarDate } from '../domain/supportState.ts';
/** Calendar dates are never interpreted in the browser's local timezone. */
export function supportTargetDate(value:string){if(!value)return 'No target date';if(!calendarDate(value))return 'Date unavailable';return new Intl.DateTimeFormat('en-IN',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(value+'T12:00:00Z'));}
