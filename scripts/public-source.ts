/** Redact browser delivery only. The original records remain untouched for server/staff use. */
export function publicSourceModule(source:string):string {
  return source.replace(/"(customer|documentNo|registrationDate)"\s*:\s*"(?:[^"\\]|\\.)*"/g,(_match,key:string)=>`"${key}": ""`);
}
