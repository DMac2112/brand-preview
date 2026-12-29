// node tests/whir-worker.mjs : who is sent from whir.pl to whir.uk
import assert from 'node:assert/strict';
import worker, { english } from '../whir-worker.js';
const ask = (path, over = {}, method = 'GET') => new Request('https://whir.pl' + path, { method, headers: { 'sec-fetch-dest': 'document', 'sec-fetch-site': 'none', 'accept-language': 'en-GB,en;q=0.9', 'user-agent': 'Mozilla/5.0 Safari', ...over } });
const go = [
  ['/', 'GB', {}, 'https://whir.uk/'],
  ['/?utm_source=x', 'GB', {}, 'https://whir.uk/'],
  ['/strony-internetowe', 'GB', {}, 'https://whir.uk/websites'],
  ['/realizacje/rubicall', 'GB', { 'sec-fetch-site': 'cross-site' }, 'https://whir.uk/work/rubicall'],
  ['/realizacje/najem-krotkoterminowy', 'IE', { 'accept-language': 'en' }, 'https://whir.uk/work/short-lets'],
  ['/realizacje/arsmedica', 'JE', { 'accept-language': 'en-US,en;q=0.9,fr;q=0.5' }, 'https://whir.uk/work/arsmedica'],
  ['/polityka-prywatnosci', 'GB', {}, 'https://whir.uk/privacy'],
];
const stay = [
  ['a visitor in Poland', '/', 'PL', {}],
  ['a visitor in the US', '/', 'US', {}],
  ['a Pole in the UK', '/', 'GB', { 'accept-language': 'pl-PL,pl;q=0.9,en;q=0.8' }],
  ['English first, Polish second', '/', 'GB', { 'accept-language': 'en-GB,en;q=0.9,pl;q=0.8' }],
  ['a German in the UK', '/', 'GB', { 'accept-language': 'de-DE,de;q=0.9,en;q=0.8' }],
  ['no language given', '/', 'GB', { 'accept-language': '' }],
  ['asked for Polish', '/?pl', 'GB', {}],
  ['already on whir.pl', '/realizacje/rubicall', 'GB', { 'sec-fetch-site': 'same-origin' }],
  ['a picture', '/img/rubicall-960.webp', 'GB', { 'sec-fetch-dest': 'image' }],
  ['shown inside a frame', '/', 'GB', { 'sec-fetch-dest': 'iframe' }],
  ['Googlebot', '/', 'GB', { 'user-agent': 'Mozilla/5.0 (compatible; Googlebot/2.1)' }],
  ['an unknown page', '/nie-ma', 'GB', {}],
  ['no country known', '/', undefined, {}],
];
for (const [path, country, over, to] of go) assert.equal(english(ask(path, over), country), to, path);
for (const [name, path, country, over] of stay) assert.equal(english(ask(path, over), country), undefined, name);
assert.equal(english(ask('/', {}, 'HEAD'), 'GB'), undefined);
const env = { ASSETS: { fetch: () => new Response('polska strona') } };
const sent = await worker.fetch(Object.assign(ask('/'), { cf: { country: 'GB' } }), env);
assert.deepEqual([sent.status, sent.headers.get('location'), sent.headers.get('cache-control')], [302, 'https://whir.uk/', 'no-store']);
assert.equal(await (await worker.fetch(Object.assign(ask('/'), { cf: { country: 'PL' } }), env)).text(), 'polska strona');
console.log(go.length + stay.length + 3 + ' passed');
