import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { I18nextProvider, useTranslation } from "react-i18next";
import i18n, { initI18n } from "./i18n";
import type { ComponentType } from "react";
import "./index.css";
import "./lib/zodLocale";

// Subscribes to language changes and re-renders the tree in place, so tx()/dateLocale()
// values resolved during render update while component, form, query and router state persist.
function LocalizedApp({ Page }: { Page: ComponentType }) {
  useTranslation();
  return <Page />;
}

const render = (Page: ComponentType) => createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <I18nextProvider i18n={i18n}>
      <LocalizedApp Page={Page} />
    </I18nextProvider>
  </StrictMode>
);

// Do not start background session recovery or app queries ahead of the Google return.
const entry = window.location.pathname === "/auth/social/callback"
  ? import("./pages/auth/SocialCallback")
  : import("./App");
Promise.all([entry, initI18n().catch(() => undefined)]).then(([page]) => render(page.default));
