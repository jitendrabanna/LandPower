/** Plain synthetic documents, never identity or payment evidence. */
export function requestPdf(lines=['SITE VISIT NOTE','Please contact me to arrange a convenient site visit.'],pages=1,active=false){
 const objects:string[]=['<< /Type /Catalog /Pages 2 0 R'+(active?' /OpenAction << /S /JavaScript /JS (alert) >>':'')+' >>','','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
 const kids:string[]=[];
 for(let n=0;n<pages;n++){
  const page=objects.length+1,content=page+1;kids.push(page+' 0 R');
  objects.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents '+content+' 0 R >>');
  const stream='BT /F1 16 Tf 60 760 Td '+lines.map((line,i)=>(i?'0 -28 Td ':'')+'('+line.replace(/[()\\]/g,' ')+') Tj').join(' ')+' ET';
  objects.push('<< /Length '+Buffer.byteLength(stream)+' >>\nstream\n'+stream+'\nendstream');
 }
 objects[1]='<< /Type /Pages /Kids ['+kids.join(' ')+'] /Count '+pages+' >>';
 let result='%PDF-1.4\n';const offsets=[0];objects.forEach((o,i)=>{offsets.push(Buffer.byteLength(result));result+=(i+1)+' 0 obj\n'+o+'\nendobj\n';});
 const xref=Buffer.byteLength(result);result+='xref\n0 '+offsets.length+'\n0000000000 65535 f \n'+offsets.slice(1).map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF';
 return Buffer.from(result);
}
