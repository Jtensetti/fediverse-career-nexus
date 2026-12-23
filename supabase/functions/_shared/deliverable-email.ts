// Shared by every worker that emails members: the same rule for what counts as a real mailbox.
const SYNTHETIC = /(\.federated\.local|\.local|\.localhost|\.invalid|\.test|\.example|\.internal)$|^(example\.(com|org|net)|localhost)$/i;

/** Only a syntactically ordinary, real-looking Auth address is deliverable. */
export function deliverableEmail(email: string | null | undefined): boolean {
  if (typeof email !== "string" || email.length > 254) return false;
  const match = /^[^\s@]+@([a-z0-9-]+(\.[a-z0-9-]+)+)$/i.exec(email);
  return !!match && !SYNTHETIC.test(match[1]);
}
