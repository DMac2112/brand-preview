// whir.pl: visitors in the UK or Ireland whose browser prefers English and does not list Polish get the same page on whir.uk.
// Uses only what arrives with every request (the country Cloudflare derives from the connection, and the browser's languages).
// Nothing is stored. https://whir.pl/?pl always opens the Polish page.
const TWIN = {
  '/': '/',
  '/strony-internetowe': '/websites',
  '/realizacje/rubicall': '/work/rubicall',
  '/realizacje/najem-krotkoterminowy': '/work/short-lets',
  '/realizacje/arsmedica': '/work/arsmedica',
  '/polityka-prywatnosci': '/privacy',
};
const HOME = new Set(['GB', 'IE', 'GG', 'JE', 'IM']);

export function english(request, country) {
  const url = new URL(request.url), h = request.headers, to = TWIN[url.pathname];
  if (!to || request.method !== 'GET' || url.searchParams.has('pl') || !HOME.has(country)) return;
  // Only a person opening the page: no link previews, no scripts, no search engines.
  if (h.get('sec-fetch-dest') !== 'document' || /bot|crawl|spider|preview|lighthouse/i.test(h.get('user-agent') || '')) return;
  // Already reading whir.pl, or shown inside another site: stay.
  if (h.get('sec-fetch-site') === 'same-origin') return;
  const languages = (h.get('accept-language') || '').toLowerCase().split(',').map((l) => l.trim());
  if (!/^en\b/.test(languages[0]) || languages.some((l) => /^pl\b/.test(l))) return;
  return 'https://whir.uk' + to;
}

export default {
  fetch(request, env) {
    const to = english(request, request.cf?.country);
    if (!to) return env.ASSETS.fetch(request);
    return new Response(null, { status: 302, headers: { location: to, 'cache-control': 'no-store', vary: 'accept-language' } });
  },
};
