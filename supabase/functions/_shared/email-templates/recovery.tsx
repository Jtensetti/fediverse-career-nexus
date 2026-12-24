/// <reference types="npm:@types/react@18.3.12" />

import * as React from 'npm:react@18.3.1'

import { ActionButton, Layout, Paragraph } from './layout.tsx'

interface RecoveryEmailProps {
  siteName: string
  confirmationUrl: string
}

export const RecoveryEmail = ({
  siteName,
  confirmationUrl,
}: RecoveryEmailProps) => (
  <Layout
    preview={`Reset your password for ${siteName}`}
    title="Reset your password"
    note="If you didn't request a password reset, you can safely ignore this email. Your password will not be changed."
  >
    <Paragraph>
      We received a request to reset your password for {siteName}. Click
      the button below to choose a new password.
    </Paragraph>
    <ActionButton href={confirmationUrl}>
      Reset Password
    </ActionButton>
  </Layout>
)

export default RecoveryEmail
