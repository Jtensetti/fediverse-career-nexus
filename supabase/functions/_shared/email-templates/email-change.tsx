/// <reference types="npm:@types/react@18.3.12" />

import * as React from 'npm:react@18.3.1'

import { ActionButton, Layout, Paragraph, TextLink } from './layout.tsx'

interface EmailChangeEmailProps {
  siteName: string
  // oldEmail is the user's current address (HookData.OldEmail). For the
  // NEW-recipient half of a secure email_change fanout, `email` equals the
  // recipient (NEW), so the "from" line must render oldEmail to read
  // "from OLD to NEW" instead of "from NEW to NEW".
  oldEmail: string
  email: string
  newEmail: string
  confirmationUrl: string
}

export const EmailChangeEmail = ({
  siteName,
  oldEmail,
  newEmail,
  confirmationUrl,
}: EmailChangeEmailProps) => (
  <Layout
    preview={`Confirm your email change for ${siteName}`}
    title="Confirm your email change"
    note="If you didn't request this change, please secure your account immediately."
  >
    <Paragraph>
      You requested to change your email address for {siteName} from{' '}
      <TextLink href={`mailto:${oldEmail}`}>
        {oldEmail}
      </TextLink>{' '}
      to{' '}
      <TextLink href={`mailto:${newEmail}`}>
        {newEmail}
      </TextLink>
      .
    </Paragraph>
    <Paragraph>
      Click the button below to confirm this change:
    </Paragraph>
    <ActionButton href={confirmationUrl}>
      Confirm Email Change
    </ActionButton>
  </Layout>
)

export default EmailChangeEmail
