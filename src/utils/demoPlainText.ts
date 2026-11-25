/** New D09 form input is plain text, never an HTML/rich-text payload. Render saved text as text nodes. */
export function demoPlainText(value: unknown, limit: number, required = false): value is string {
  return typeof value === 'string' && value.length <= limit && (!required || !!value.trim()) && !/<(?:\/?[a-z][^>]*|!--[\s\S]*?--|!doctype[^>]*)>/i.test(value);
}
