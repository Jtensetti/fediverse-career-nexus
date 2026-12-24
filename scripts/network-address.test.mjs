import test from 'node:test';
import assert from 'node:assert/strict';
import { networkAddress } from '../src/lib/federation.ts';

test('search recognizes addresses on other networks without guessing from ordinary words', () => {
  for (const address of ['anna@mastodon.social', '@anna@mastodon.social', ' https://mastodon.social/@anna/1 ', 'anna.bsky.social']) {
    assert.deepEqual(networkAddress(address), { address: address.trim(), certain: true }, address);
  }
  assert.deepEqual(networkAddress('@anna.example.com'), { address: 'anna.example.com', certain: false });
  assert.deepEqual(networkAddress('node.js'), { address: 'node.js', certain: false });
  for (const words of ['', 'anna', '@anna', 'project manager', 'anna@localhost', 'http://mastodon.social/@anna', 'https://a b']) assert.equal(networkAddress(words), null, words);
});
