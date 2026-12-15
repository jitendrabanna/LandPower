export interface CustomerAccessSetting {customerLoginEnabled:boolean;revision:number}
export function validCustomerAccess(value:unknown):value is CustomerAccessSetting {
 const s=value as CustomerAccessSetting;
 return !!s&&typeof s.customerLoginEnabled==='boolean'&&Number.isSafeInteger(s.revision)&&s.revision>=0;
}
