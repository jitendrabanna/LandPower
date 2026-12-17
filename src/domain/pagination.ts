export const PAGE_SIZES=[10,25,50,100] as const;

// First and last, the current page and its neighbours. Keep three at either edge.
export function pageNumbers(page:number,last:number){
 const center=Math.max(2,Math.min(page,last-1));
 return [...new Set([1,center-1,center,center+1,last])].filter(n=>n>=1&&n<=last);
}
