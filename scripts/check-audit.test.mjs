import assert from 'node:assert/strict';
import test from 'node:test';
import { unexplained } from './check-audit.mjs';

const via = (name, id, severity = 'high') => ({ name, severity, range: '<1', title: 'x', url: `https://github.com/advisories/${id}` });
const report = (...items) => ({ vulnerabilities: Object.fromEntries(items.map((item, index) => [index, { via: ['transitive', item] }])) });
const exceptions = { 'GHSA-a': { package: 'known', until: '2027-01-31' } };

test('only the named advisory in the named package is accepted, and only until its date', () => {
  assert.deepEqual(unexplained(report(via('known', 'GHSA-a')), '2027-01-31', exceptions), []);
  assert.equal(unexplained(report(via('known', 'GHSA-a')), '2027-02-01', exceptions).length, 1);
  assert.equal(unexplained(report(via('other', 'GHSA-a')), '2027-01-01', exceptions).length, 1);
  assert.equal(unexplained(report(via('known', 'GHSA-a'), via('known', 'GHSA-b', 'critical')), '2027-01-01', exceptions).length, 1);
  assert.deepEqual(unexplained(report(via('low', 'GHSA-c', 'moderate')), '2027-01-01', exceptions), []);
});

test('a failed audit is not a clean audit', () => {
  assert.throws(() => unexplained({ error: { code: 'ENOAUDIT' } }, '2027-01-01'));
});
