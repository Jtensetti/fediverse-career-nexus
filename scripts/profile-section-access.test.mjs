import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveSectionAccess, isSectionShown } from '../src/services/profile/sectionAccess.ts';

test('visitors see only sections the server allowed', () => {
  const access = resolveSectionAccess([
    { section: 'experience', allowed: false, failed: false },
    { section: 'education', allowed: true, failed: false },
  ]);
  assert.equal(isSectionShown(false, access, 'experience'), false);
  assert.equal(isSectionShown(false, access, 'education'), true);
});

test('a failed or missing answer hides the section instead of showing it', () => {
  const access = resolveSectionAccess([
    { section: 'skills', allowed: true, failed: true },
    { section: 'articles', allowed: null, failed: false },
  ]);
  assert.equal(isSectionShown(false, access, 'skills'), false);
  assert.equal(isSectionShown(false, access, 'articles'), false);
  assert.equal(isSectionShown(false, access, 'activity'), false);
  assert.equal(isSectionShown(false, undefined, 'experience'), false);
});

test('owners always see their own sections', () => {
  assert.equal(isSectionShown(true, undefined, 'experience'), true);
  assert.equal(isSectionShown(true, { experience: false }, 'experience'), true);
});
