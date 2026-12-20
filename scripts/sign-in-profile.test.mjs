import test from 'node:test';
import assert from 'node:assert/strict';
import { wantsSignInPicture } from '../src/lib/signInProfile.ts';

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
