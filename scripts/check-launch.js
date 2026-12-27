"use strict";

const fs = require("node:fs");
const assert = require("node:assert/strict");

const app = fs.readFileSync("js/real-app.js", "utf8");
const css = fs.readFileSync("css/real.css", "utf8");
const workflow = fs.readFileSync(".github/workflows/web-checks.yml", "utf8");

function section(source, start, end) {
  const from = source.indexOf(start);
  assert.notEqual(from, -1, `Missing source marker: ${start}`);
  const to = source.indexOf(end, from + start.length);
  assert.notEqual(to, -1, `Missing end marker: ${end}`);
  return source.slice(from, to);
}

// Regression: the dashboard must not require a joined membership row to
// fetch events. RLS is responsible for restricting which event rows are visible.
const loadEvents = section(app, "async function loadEvents(){", "async function loadProfile(){");
assert.match(loadEvents, /from\(["']events["']\)/);
assert.match(loadEvents, /creator_id/);
assert.match(loadEvents, /event_members\(user_id,status,role,archived_at\)/);
assert.doesNotMatch(loadEvents, /event_members!inner/);
assert.doesNotMatch(loadEvents, /\.eq\(["']event_members\.(user_id|status)["']/);
assert.match(loadEvents, /events=data\|\|\[\]/);

// Regression: the redesign must retain a compact mobile layout.
assert.match(css, /@media\s*\(max-width:\s*620px\)/);
assert.match(css, /\.sidebar\{background:#172b24/);
assert.match(css, /\.event-grid\{grid-template-columns:1fr\}/);

// The PR's own branch must run the same checks on pushes.
assert.match(workflow, /fix\/dashboard-event-visibility-redesign/);

console.log("EventVote regression checks passed.");
