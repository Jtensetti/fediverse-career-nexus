import { strict as assert } from 'node:assert';
import { pageDetails } from '../functions/_shared/link-preview.ts';

Deno.test('preview details are read in any attribute order and quoting', () => {
  assert.deepEqual(pageDetails(`<title>Fallback</title><meta content="Noah's &quot;ark&quot; &amp;amp; more" property="og:title">
    <META name='description' content='It "works"'><meta property=og:image content=/a.png>
    <meta property="og:site_name" content="Site &#228;&#x2F;&bogus;">`), {
    title: `Noah's "ark" &amp; more`, description: 'It "works"', image: '/a.png', siteName: 'Site ä/&bogus;' });
  assert.deepEqual(pageDetails('<title lang="sv"> Hej </title><link rel="apple-touch-icon" href="i.png"><img class="hero x" src="h.png">'), {
    title: 'Hej', description: undefined, image: 'i.png', siteName: undefined });
  assert.equal(pageDetails('<link rel="icon" sizes="16x16" href="small.png"><img class="hero" src="h.png">').image, 'h.png');
  assert.equal(pageDetails('<meta property="og:title" content="">').title, undefined);
});

Deno.test('a hostile page cannot keep the server busy', () => {
  for (const part of ['<meta ', '<meta property="og:title" ', '<link rel="icon" sizes="', '<img class="', '<title>', 'a =', '&#', '<meta a = ', "<meta '"]) {
    const page = part.repeat(Math.ceil(512 * 1024 / part.length)), started = performance.now();
    pageDetails(page); pageDetails(`<meta ${page.replace(/[<>]/g, '')}>`);
    assert.ok(performance.now() - started < 1500, `${part} took ${performance.now() - started} ms`);
  }
});
