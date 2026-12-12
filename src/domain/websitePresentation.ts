/** Presentation policy only: original commercial records and authored history are never edited. */
const digits='[\\p{Nd}][\\p{Nd},.]*';
const currency='(?:INR|USD|Rs\\.?|rupees?|paise|रुपये|रुपया|रु\\.?|రూపాయలు|రూపాయల|రూపాయ|ଟଙ୍କା|ପଇସା)';
export const monetaryText=new RegExp('(?:\\p{Sc}\\s*'+digits+'|'+currency+'\\s*'+digits+'|'+digits+'\\s*'+currency+'|'+digits+'\\s*(?:lakhs?|crores?|లక్షలు|లక్షల|కోట్లు|लाख|करोड़|ଲକ୍ଷ|କୋଟି)(?!\\s*(?:sq|square|చదరపు|वर्ग))|(?:price|amount|deposit|collected|overdue|balance|save)\\s*[:=]?\\s*'+digits+'(?![\\p{Nd}.]|\\s*%))','iu');
export const COMMERCIAL_CONTACT='Our Sales team will explain the booking formalities.';
export function websiteText(value:string|null|undefined,fallback=COMMERCIAL_CONTACT):string {
  return value&&monetaryText.test(value)?fallback:value??'';
}
