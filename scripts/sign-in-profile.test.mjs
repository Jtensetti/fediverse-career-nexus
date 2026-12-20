import test from 'node:test';
import assert from 'node:assert/strict';
import { createPictureImportTask, wantsSignInPicture } from '../src/lib/signInProfile.ts';

test('a Bluesky account asks for its public picture once', () => {
  assert.equal(wantsSignInPicture({ app_metadata: { login_provider: 'atproto' }, user_metadata: { onboarding_completed_at: '2026-12-20' } }), true);
  assert.equal(wantsSignInPicture({ app_metadata: { login_provider: 'atproto', sign_in_picture_checked: true } }), false);
});

test('a Google picture is offered to a new account only', () => {
  const google = { providers: ['email', 'google'] };
  assert.equal(wantsSignInPicture({ app_metadata: google, user_metadata: { picture: 'https://lh3.googleusercontent.com/a/x' } }), true);
  assert.equal(wantsSignInPicture({ app_metadata: google, user_metadata: { picture: 'https://lh3.googleusercontent.com/a/x', onboarding_completed_at: '2026-01-20' } }), false);
  assert.equal(wantsSignInPicture({ app_metadata: google, user_metadata: {} }), false);
});

test('email-only and signed-out visitors never ask', () => {
  assert.equal(wantsSignInPicture({ app_metadata: { providers: ['email'] }, user_metadata: { picture: 'https://example.com/a' } }), false);
  assert.equal(wantsSignInPicture(null), false);
});

test('a remount gets the ongoing result immediately without a second download', async () => {
  const importPicture = createPictureImportTask();
  let finish;
  let calls = 0;
  const invoke = () => { calls++; return new Promise(resolve => { finish = resolve; }); };
  const first = importPicture('member', invoke);
  await Promise.resolve();
  const remounted = importPicture('member', invoke);
  assert.equal(remounted, first);
  finish(true);
  assert.equal(await remounted, true);
  assert.equal(await importPicture('member', invoke), true);
  assert.equal(calls, 1);
});

test('an unsuccessful import can retry rather than being blocked for the session', async () => {
  const importPicture = createPictureImportTask();
  assert.equal(await importPicture('member', async () => false), false);
  await assert.rejects(importPicture('member', async () => { throw new Error('Temporary outage'); }));
  assert.equal(await importPicture('member', async () => true), true);
});

test('each account has its own picture import', async () => {
  const importPicture = createPictureImportTask();
  assert.equal(await importPicture('first', async () => true), true);
  assert.equal(await importPicture('second', async () => false), false);
});
