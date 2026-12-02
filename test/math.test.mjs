import assert from "node:assert/strict";
import test from "node:test";
import { extractMath } from "../public/js/article/math.js";

const formulas = (md) => extractMath(md).items.map((i) => [i.tex, i.display]);

test("inline and display formulas are pulled out, and their text is replaced by placeholders", () => {
  const { text, items } = extractMath("before $a+b$ and $$c^2$$ after \\(x\\) and \\[y\\]");
  assert.equal(items.length, 4);
  assert.deepEqual(formulas("$a+b$ $$c^2$$ \\(x\\) \\[y\\]"), [["a+b", false], ["c^2", true], ["x", false], ["y", true]]);
  assert.doesNotMatch(text, /\$|\\\(|\\\[/);
  assert.match(text, /before .* and .* after/);
});

test("multiline display formulas keep their structure", () => {
  const md = "$$\n\\begin{aligned}\na&=b\\\\\nc&=d\n\\end{aligned}\n$$";
  const [[tex, display]] = formulas(md);
  assert.equal(display, true);
  assert.match(tex, /\\begin\{aligned\}/);
  assert.match(tex, /c&=d/);
});

test("LaTeX environments are treated as display math even without dollar signs", () => {
  const [[tex, display]] = formulas("\\begin{equation}E=mc^2\\end{equation}");
  assert.equal(display, true);
  assert.equal(tex, "\\begin{equation}E=mc^2\\end{equation}");
});

test("code spans and fenced blocks keep their dollar signs literally", () => {
  assert.deepEqual(formulas("code `$x$` and math $y$"), [["y", false]]);
  const fenced = extractMath("```md\n$x$\n```\n");
  assert.equal(fenced.items.length, 0);
  assert.match(fenced.text, /\$x\$/);
});

test("prices and currency amounts are not mistaken for math", () => {
  assert.deepEqual(formulas("It costs $5 and $10 today."), []);
  assert.deepEqual(formulas("Plain markdown with no math at all."), []);
});

test("a formula that is never closed is left as text", () => {
  const { items, text } = extractMath("an open $x and no end");
  assert.equal(items.length, 0);
  assert.equal(text, "an open $x and no end");
});
