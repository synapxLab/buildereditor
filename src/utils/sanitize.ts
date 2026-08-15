const FORBIDDEN_TAGS = /<(script|iframe|object|embed|form|input|button|select|textarea|link|style|meta|base|frame|frameset)[^>]*>[\s\S]*?<\/\1>/gi;
const FORBIDDEN_TAGS_SELF = /<(script|iframe|object|embed|form|link|meta|base)[^>]*\/?>/gi;
const FORBIDDEN_ATTRS = /\s(on\w+|javascript:|data:)[^>]*/gi;
const FORBIDDEN_HREF = /href\s*=\s*["']?\s*javascript:/gi;

export function sanitizeHtml(input: string): string {
  return input
    .replace(FORBIDDEN_TAGS, '')
    .replace(FORBIDDEN_TAGS_SELF, '')
    .replace(FORBIDDEN_ATTRS, '')
    .replace(FORBIDDEN_HREF, 'href="#"');
}

export function sanitizeText(input: string): string {
  const div = document.createElement('div');
  div.textContent = input;
  return div.innerHTML;
}
