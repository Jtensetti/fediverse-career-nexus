/// <reference types="npm:@types/react@18.3.12" />

import * as React from 'npm:react@18.3.1'

import { Code, Layout, Paragraph } from './layout.tsx'

interface ReauthenticationEmailProps {
  token: string
}

export const ReauthenticationEmail = ({ token }: ReauthenticationEmailProps) => (
  <Layout
    preview="Your verification code"
    title="Confirm reauthentication"
    note="This code will expire shortly. If you didn't request this, you can safely ignore this email."
  >
    <Paragraph>Use the code below to confirm your identity:</Paragraph>
    <Code>{token}</Code>
  </Layout>
)

export default ReauthenticationEmail
