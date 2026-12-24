/// <reference types="npm:@types/react@18.3.12" />

import * as React from 'npm:react@18.3.1'

import { ActionButton, Layout, Paragraph, TextLink } from './layout.tsx'

interface SignupEmailProps {
  siteName: string
  siteUrl: string
  recipient: string
  confirmationUrl: string
}

export const SignupEmail = ({
  siteName,
  siteUrl,
  recipient,
  confirmationUrl,
}: SignupEmailProps) => (
  <Layout
    preview={`Confirm your email for ${siteName}`}
    title="Confirm your email"
    note="If you didn't create an account, you can safely ignore this email."
  >
    <Paragraph>
      Thanks for signing up for{' '}
      <TextLink href={siteUrl}>
        <strong>{siteName}</strong>
      </TextLink>
      !
    </Paragraph>
    <Paragraph>
      Please confirm your email address (
      <TextLink href={`mailto:${recipient}`}>
        {recipient}
      </TextLink>
      ) by clicking the button below:
    </Paragraph>
    <ActionButton href={confirmationUrl}>
      Verify Email
    </ActionButton>
  </Layout>
)

export default SignupEmail
