/* The lens registry. A lens reads the walked files and returns views
 * (graphs, cards, schedules), a document → view-node map, and diagnostics.
 *
 * Adding a layout means adding a lens here; nothing in the server core or the
 * browser mentions a folder name. */
import { issuesLens } from "./issues.mjs";
import { modulesLens } from "./modules.mjs";
import { plansLens } from "./plans.mjs";

export const LENSES = [plansLens, issuesLens, modulesLens];
