import "@fontsource-variable/geist";
import "@fontsource-variable/geist-mono";
import "./components/glaze/styles.css";

import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { initTheme } from "./lib/theme";
import { GlazePortalProvider } from "./lib/glaze/portal";

initTheme();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <GlazePortalProvider>
      <App />
    </GlazePortalProvider>
  </StrictMode>
);
