/**
 * The visitor's address, passed on so the API can limit each visitor instead of this server.
 * Our web server adds the address it saw at the end; anything before that is the visitor's own claim.
 */
export function visitorHeaders(headers: Headers): Record<string, string> {
  const ip = headers.get('x-forwarded-for')?.split(',').at(-1)?.trim();
  return ip ? { 'X-Forwarded-For': ip } : {};
}
