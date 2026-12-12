import {HEADER_LABELS} from './headerLocale.ts';
import type {HeaderLocale} from './headerLocale.ts';

const english={enquiry:'Send an Enquiry',name:'Full name',mobile:'Mobile number',email:'Email',optional:'optional',date:'Preferred date',time:'Preferred time',travel:'How will you travel?',self:"I'll come to the site",pickup:'Request pickup',address:'Pickup address or landmark',maps:'Google Maps link',share:'Share current location',requirements:'Your requirements',question:'Your enquiry',submit:'Submit Your Request',send:'Send Enquiry'};
type RequestLabels=typeof english;
// Existing form labels share the I2-01 preference; supporting messages use publicLocale.
const labels:Record<HeaderLocale,RequestLabels>={
  en:english,
  te:{enquiry:'విచారణ పంపండి',name:'పూర్తి పేరు',mobile:'మొబైల్ నంబర్',email:'ఇమెయిల్',optional:'ఐచ్ఛికం',date:'కోరుకున్న తేదీ',time:'కోరుకున్న సమయం',travel:'మీరు ఎలా వస్తారు?',self:'నేనే సైట్‌కు వస్తాను',pickup:'పికప్ కోరండి',address:'పికప్ చిరునామా లేదా గుర్తించదగిన ప్రదేశం',maps:'Google Maps లింక్',share:'ప్రస్తుత స్థానాన్ని పంచుకోండి',requirements:'మీ అవసరాలు',question:'మీ విచారణ',submit:'మీ అభ్యర్థనను పంపండి',send:'విచారణ పంపండి'},
  hi:{enquiry:'पूछताछ भेजें',name:'पूरा नाम',mobile:'मोबाइल नंबर',email:'ईमेल',optional:'वैकल्पिक',date:'पसंदीदा तारीख',time:'पसंदीदा समय',travel:'आप कैसे आएँगे?',self:'मैं स्वयं साइट पर आऊँगा',pickup:'पिकअप का अनुरोध',address:'पिकअप का पता या पहचान स्थल',maps:'Google Maps लिंक',share:'वर्तमान स्थान साझा करें',requirements:'आपकी आवश्यकताएँ',question:'आपकी पूछताछ',submit:'अपना अनुरोध भेजें',send:'पूछताछ भेजें'},
  or:{enquiry:'ପଚରାଉଚରା ପଠାନ୍ତୁ',name:'ପୂରା ନାମ',mobile:'ମୋବାଇଲ୍ ନମ୍ବର',email:'ଇମେଲ୍',optional:'ଇଚ୍ଛାଧୀନ',date:'ପସନ୍ଦର ତାରିଖ',time:'ପସନ୍ଦର ସମୟ',travel:'ଆପଣ କିପରି ଆସିବେ?',self:'ମୁଁ ନିଜେ ସାଇଟ୍‌କୁ ଆସିବି',pickup:'ପିକଅପ୍ ଅନୁରୋଧ',address:'ପିକଅପ୍ ଠିକଣା କିମ୍ବା ଚିହ୍ନିବା ସ୍ଥାନ',maps:'Google Maps ଲିଙ୍କ୍',share:'ବର୍ତ୍ତମାନର ସ୍ଥାନ ସେୟାର କରନ୍ତୁ',requirements:'ଆପଣଙ୍କ ଆବଶ୍ୟକତା',question:'ଆପଣଙ୍କ ପ୍ରଶ୍ନ',submit:'ଆପଣଙ୍କ ଅନୁରୋଧ ପଠାନ୍ତୁ',send:'ପଚରାଉଚରା ପଠାନ୍ତୁ'},
};
export const requestLabels=(language:HeaderLocale)=>({...labels[language],visit:HEADER_LABELS[language].bookVisit});
