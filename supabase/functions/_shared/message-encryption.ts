import { decryptValue, encryptValue, encryptionSecret } from "./encryption.ts";
export const decryptMessage = (value: string) => decryptValue(value, encryptionSecret(), "message");
