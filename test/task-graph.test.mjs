import assert from "node:assert/strict";
import test from "node:test";
import { taskGraph } from "../public/js/context/graph.js";
import { issueIndex } from "../public/js/context/tasks.js";

const task = (n, status, blockedBy = []) => ({ n, title: `Task ${n}`, path: `${n}.md`, status, blockedBy });

test("Context task states and graph share numeric blocker identity and completion rules", () => {
  const issue = { tasks: [
    task(1, "done"), task(2, "dropped"), task(3, "pending", ["01"]),
    task(4, "pending", ["02", "09"]), task(null, "pending"),
  ] };
  const { states, dependents } = issueIndex(issue);
  assert.equal(states.get("3").kind, "ready");
  assert.equal(states.get("4").kind, "waiting");
  assert.equal(states.get("4").open[1].missing, true);
  assert.deepEqual(dependents.get("2"), [issue.tasks[3]]);

  const { nodes, presentation } = taskGraph(issue);
  assert.deepEqual(nodes.map(({ id }) => id), ["1", "2", "3", "4"]);
  assert.deepEqual(nodes[2].dependencies, [{ id: "1", satisfied: true }]);
  assert.deepEqual(nodes[3].dependencies, [{ id: "2", satisfied: false }, { id: "9", satisfied: false }]);
  assert.equal(presentation.get("4").label, "Waiting");
});
