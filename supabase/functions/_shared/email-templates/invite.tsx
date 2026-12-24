/// <reference types="npm:@types/react@18.3.12" />

import * as React from 'npm:react@18.3.1'

import { ActionButton, Layout, Paragraph, TextLink } from './layout.tsx'

interface InviteEmailProps {
  siteName: string
  siteUrl: string
  confirmationUrl: string
}

export const InviteEmail = ({
  siteName,
  siteUrl,
  confirmationUrl,
}: InviteEmailProps) => (
  <Layout
    preview={`You've been invited to join ${siteName}`}
    title="You've been invited"
    note="If you weren't expecting this invitation, you can safely ignore this email."
  >
    <Paragraph>
      You've been invited to join{' '}
      <TextLink href={siteUrl}>
        <strong>{siteName}</strong>
      </TextLink>
      . Click the button below to accept the invitation and create your
      account.
    </Paragraph>
    <ActionButton href={confirmationUrl}>
      Accept Invitation
    </ActionButton>
  </Layout>
)

export default InviteEmail
