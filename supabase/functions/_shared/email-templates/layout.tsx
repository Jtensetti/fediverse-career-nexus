/// <reference types="npm:@types/react@18.3.12" />

import * as React from 'npm:react@18.3.1'

// Rendered as a text child, which React may HTML-escape: keep this CSS free of >, &, and quotes.
const darkModeCss = `
  @media (prefers-color-scheme: dark) {
    .dm-btn { background-color: #ffffff !important; color: #000000 !important; }
  }
  [data-ogsc] .dm-btn { background-color: #ffffff !important; color: #000000 !important; }
  [data-ogsb] .dm-btn { background-color: #ffffff !important; color: #000000 !important; }
`
const heading = { fontSize: '22px', fontWeight: 'bold', color: 'hsl(222.2, 84%, 4.9%)', margin: '0 0 20px' }
const muted = 'hsl(215, 18%, 40%)'

/** The frame of every account email: inbox preview, name, heading, content and a closing note. */
export const Layout = ({ preview, title, note, children }: {
  preview: string
  title: string
  note: React.ReactNode
  children: React.ReactNode
}) => (
  <html lang="en" dir="ltr">
    <head>
      <meta httpEquiv="Content-Type" content="text/html; charset=UTF-8" />
      <meta name="x-apple-disable-message-reformatting" />
      <style>{darkModeCss}</style>
    </head>
    <body style={{ backgroundColor: '#ffffff', fontFamily: 'Inter, Arial, sans-serif' }}>
      <div data-skip-in-text="true" style={{ display: 'none', overflow: 'hidden', lineHeight: '1px', opacity: 0, maxHeight: 0, maxWidth: 0 }}>
        {/* The invisible filler keeps mail programs from showing the start of the letter after the preview. */}
        {preview + '\u00a0\u200c'.repeat(100)}
      </div>
      <table align="center" width="100%" border={0} cellPadding={0} cellSpacing={0} role="presentation" style={{ maxWidth: '37.5em', padding: '20px 25px' }}>
        <tbody>
          <tr>
            <td>
              <p style={{ ...heading, fontSize: '18px', lineHeight: '24px' }}>Nolto</p>
              <h1 style={heading}>{title}</h1>
              {children}
              <p style={{ fontSize: '12px', lineHeight: '24px', color: muted, margin: '30px 0 0' }}>{note}</p>
            </td>
          </tr>
        </tbody>
      </table>
    </body>
  </html>
)

export const Paragraph = ({ children }: { children: React.ReactNode }) => (
  <p style={{ fontSize: '14px', color: muted, lineHeight: '1.5', margin: '0 0 25px' }}>{children}</p>
)

export const TextLink = ({ href, children }: { href: string; children: React.ReactNode }) => (
  <a href={href} target="_blank" style={{ color: 'inherit', textDecoration: 'underline' }}>{children}</a>
)

export const ActionButton = ({ href, children }: { href: string; children: React.ReactNode }) => (
  <a
    className="dm-btn"
    href={href}
    target="_blank"
    style={{
      display: 'inline-block',
      backgroundColor: 'hsl(197, 33%, 24%)',
      color: 'hsl(210, 40%, 98%)',
      fontSize: '14px',
      lineHeight: '120%',
      border: '1px solid hsl(197, 33%, 24%)',
      borderRadius: '8px',
      padding: '12px 20px',
      textDecoration: 'none',
    }}
  >
    {children}
  </a>
)

export const Code = ({ children }: { children: string }) => (
  <p style={{ fontFamily: 'Courier, monospace', fontSize: '22px', lineHeight: '24px', fontWeight: 'bold', color: 'hsl(222.2, 84%, 4.9%)', margin: '0 0 30px' }}>{children}</p>
)
