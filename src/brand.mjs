/* The product name lives here and nowhere else. The CLI, state directory,
 * environment variables, and page title all derive from it; `package.json`
 * carries the matching `name` and `bin`. */
export const BRAND = Object.freeze({
  name: "folio",
  tagline: "A live, read-only lens over folders of Markdown and plans.",
  env: Object.freeze({ state: "FOLIO_STATE_DIR" }),
});
