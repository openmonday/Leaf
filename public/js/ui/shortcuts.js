/* Global keyboard shortcuts and the palette entry point. */
import { close, openPalette, paletteOpen } from "./palette.js";

const typing = (t) => t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));

export const mountPalette = {
  open: openPalette,
  bind({ toggleRail, closeDetail }) {
    window.addEventListener("keydown", (ev) => {
      const mod = ev.metaKey || ev.ctrlKey;
      if (mod && ev.key.toLowerCase() === "k") {
        ev.preventDefault();
        if (paletteOpen()) close(); else openPalette();
        return;
      }
      if (paletteOpen() || typing(ev.target) || mod || ev.altKey) return;
      if (ev.key === "/") { ev.preventDefault(); openPalette(); }
      else if (ev.key === "b") toggleRail();
      else if (ev.key === "Escape") closeDetail();
    });
  },
};
