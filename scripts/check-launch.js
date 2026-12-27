"use strict";

const fs = require("node:fs");
const assert = require("node:assert/strict");

const app = fs.readFileSync("js/real-app.js", "utf8");
const css = fs.readFileSync("css/real.css", "utf8");
const workflow = fs.readFileSync(".github/workflows/web-checks.yml", "utf8");
const pollMigration = fs.readFileSync("supabase/migrations/0003_notifications_poll_results.sql", "utf8");
const realtimeMigration = fs.readFileSync("supabase/migrations/0005_enable_app_realtime.sql", "utf8");
const statusMigration = fs.readFileSync("supabase/migrations/0006_add_set_event_status_rpc.sql", "utf8");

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
assert.match(css, /--purple:#7655e8/);
assert.match(css, /\.sidebar\{background:rgba\(255,255,255,\.92\)/);
assert.match(css, /\.sidebar>\.brand img\{width:112px;height:112px/);
assert.match(css, /\.event-grid\{grid-template-columns:1fr\}/);

// Regression: visible EventVote branding and operable event management controls.
const shell = section(app, "function shell(", "function empty(");
assert.ok(shell.includes('<aside class="sidebar">\'+brand()'));
assert.match(shell, /navMark\(ico\)/);
assert.match(app, /function navMark\(name\)\{return .*icon\(name\).*\}/);
assert.doesNotMatch(app, /marks=\{home:/);
assert.doesNotMatch(app, /<strong>event<span>vote/);
assert.match(app, /function brand\(\)\{return .*alt="EventVote".*\}/);
assert.match(app, /data-manage-event=/);
assert.match(app, /ev\.stopPropagation\(\);manageEvent/);
assert.match(app, /\.delete\(\)\.eq\("id",e\.id\)\.select\("id"\)\.maybeSingle\(\)/);
assert.match(app, /if\(!data\)throw new Error\("Мероприятие не удалено/);

// Password recovery must render real reset forms and initialize Supabase before routing.
const authView = section(app, "function authView(", "function eyeIcon(");
assert.match(authView, /mode==="reset"/);
assert.match(authView, /data-mode="reset"/);
assert.match(authView, /data-mode="new-password"/);
assert.match(authView, /name="confirm_password"/);

const boot = section(app, "async function boot(){", "function startApp()");
assert.ok(
  boot.indexOf("await window.EV_SUPABASE_READY") < boot.indexOf("if(recoveryMode)"),
  "Supabase must initialize before the recovery route is rendered"
);
assert.match(app, /resetPasswordForEmail\(email,\{redirectTo:location\.origin\+location\.pathname\}\)/);
assert.match(app, /recoveryMode=new URLSearchParams\(location\.search\)\.has\("recovery"\)\|\|location\.hash\.includes\("type=recovery"\)/);
assert.doesNotMatch(app, /location\.hash\.startsWith\("#access_token="/);
assert.match(app, /d\.get\("confirm_password"\)/);

// The PR's own branch must run the same checks on pushes.
assert.match(workflow, /fix\/dashboard-event-visibility-redesign/);

// Backend contract: every RPC called by the web client must have a checked-in migration.
assert.match(app, /rpc\\(["']get_poll_results["']/);
assert.match(app, /rpc\\(["']close_event_poll["']/);
assert.match(app, /rpc\\(["']set_event_status["']/);
assert.match(pollMigration, /create or replace function public\\.get_poll_results\\(p_poll_id uuid\\)/i);
assert.match(pollMigration, /create or replace function public\\.close_event_poll\\(p_poll_id uuid\\)/i);
assert.match(pollMigration, /auth\\.uid\\(\\)/i);
assert.match(pollMigration, /public\\.is_event_member\\(v_poll\\.event_id\\)/i);
assert.match(pollMigration, /public\\.is_event_organizer\\(v_poll\\.event_id\\)/i);
assert.match(pollMigration, /revoke all on function public\\.get_poll_results\\(uuid\\) from public/i);
assert.match(pollMigration, /revoke all on function public\\.close_event_poll\\(uuid\\) from public/i);

// The client subscribes to these tables, so the migration must publish them.
for (const table of ["events", "event_members", "event_plans", "polls", "poll_options", "poll_votes", "notifications"]) {
  assert.match(realtimeMigration, new RegExp("'" + table + "'"));
  assert.match(app, new RegExp('table:\\s*"' + table + '"'));
}

// Status changes must be organizer-authorized in SQL, not merely hidden in the UI.
assert.match(statusMigration, /security invoker/i);
assert.match(statusMigration, /public\\.is_event_organizer\\(p_event_id\\)/i);
assert.match(statusMigration, /auth\\.uid\\(\\)/i);

console.log("EventVote regression checks passed.");
