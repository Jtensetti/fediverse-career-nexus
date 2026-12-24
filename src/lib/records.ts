// Public database views can describe identifiers as nullable. Do not construct
// links or issue follow-up queries for a row without an identifier.
export function hasRecordId<T extends { id: string | null }>(record: T): record is T & { id: string } {
  return typeof record.id === 'string' && record.id.length > 0;
}

export const isRecordId = (value: unknown): value is string =>
  typeof value === 'string' && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);
