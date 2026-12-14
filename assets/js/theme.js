// Theme switch for the design tokens. No dependencies.
//
//   fr3Theme.set("fc2")  sets <html data-theme="fc2">
//   fr3Theme.set("fc1")  switches back to the default
//
// Colours and font names change with the attribute (assets/css/tokens.css already has both themes).
// This file only adds the self-hosted font stylesheet a theme needs (assets/css/fonts*.css), the first time it is used.
// No page reload. Until the font files arrive, text shows in the fallback font for a moment.
// Where the browser supports view transitions the whole page cross-fades to the new theme;
// with reduced motion (or no support) the swap is instant.
// Font lists come from assets/js/theme-fonts.js (generated from tokens/).
(function () {
  const sources = window.FR3_THEME_FONTS || {};
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");

  function loadFonts(theme) {
    const hrefs = sources[theme] || [];
    const loaded = [...document.querySelectorAll('link[rel="stylesheet"]')].map((l) => l.getAttribute("href").split("?")[0]); // ignore the deploy's ?v= stamp
    return Promise.all(
      hrefs
        .filter((href) => !loaded.includes(href))
        .map((href) => new Promise((resolve) => {
          const link = document.createElement("link");
          link.rel = "stylesheet";
          link.href = href;
          link.onload = resolve;
          link.onerror = resolve; // a failed font request should not block the theme switch
          document.head.appendChild(link);
        })),
    );
  }

  window.fr3Theme = {
    themes: Object.keys(sources),
    set(theme) {
      if (!sources[theme]) {
        throw new Error(`Unknown theme "${theme}". Known: ${Object.keys(sources).join(", ")}`);
      }
      const apply = () => { document.documentElement.dataset.theme = theme; };
      if (document.startViewTransition && !reduce.matches) document.startViewTransition(apply);
      else apply();
      return loadFonts(theme);
    },
  };

  // Footer dropdown: <select data-theme-select> with one <option> per theme.
  function bindSwitch() {
    const select = document.querySelector("[data-theme-select]");
    if (!select) return;
    select.value = document.documentElement.dataset.theme || "fc1";
    select.addEventListener("change", () => window.fr3Theme.set(select.value));
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", bindSwitch);
  else bindSwitch();
})();
