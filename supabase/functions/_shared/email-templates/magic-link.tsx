/// <reference types="npm:@types/react@18.3.12" />

import * as React from 'npm:react@18.3.1'

import { ActionButton, Layout, Paragraph } from './layout.tsx'

interface MagicLinkEmailProps {
  siteName: string
  confirmationUrl: string
}

export const MagicLinkEmail = ({
  siteName,
  confirmationUrl,
}: MagicLinkEmailProps) => (
  <Layout
    preview={`Your login link for ${siteName}`}
    title="Your login link"
    note="If you didn't request this link, you can safely ignore this email."
  >
    <Paragraph>
      Click the button below to log in to {siteName}. This link will expire
      shortly.
    </Paragraph>
    <ActionButton href={confirmationUrl}>
      Log In
    </ActionButton>
  </Layout>
)

export default MagicLinkEmail
