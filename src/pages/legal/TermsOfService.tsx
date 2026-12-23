import LegalDocument from "@/components/legal/LegalDocument";
import Policy, { effective } from "@/components/legal/Policy";
export default function TermsOfService() {
  return Date.now() >= effective ? <Policy /> : <LegalDocument kind="terms" />;
}
