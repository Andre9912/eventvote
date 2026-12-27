"use strict";

const fs = require("node:fs");
const assert = require("node:assert/strict");

const app = fs.readFileSync("js/real-app.js", "utf8");
const css = fs.readFileSync("css/real.css", "utf8");
const workflow = fs.readFileSync(".github/workflows/web-checks.yml", "utf8");
const inviteMigration = fs.readFileSync("supabase/migrations/0007_invite_acceptance_idempotency.sql", "utf8");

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

// Invitation redemption must be safe to repeat and must restore archived members.
assert.match(app, /rpc\(["']accept_event_invitation["']/);
assert.match(inviteMigration, /create or replace function public\.accept_event_invitation\(p_token_hash text\)/i);
assert.match(inviteMigration, /v_inv\.max_uses[\s\S]*?return v_inv\.event_id/i);
assert.match(inviteMigration, /status = 'joined'[\s\S]*?set archived_at = null/i);
assert.match(inviteMigration, /where public\.event_members\.status in \('left','invited'\)/i);
assert.match(inviteMigration, /get diagnostics v_changed = row_count/i);
assert.match(inviteMigration, /if v_changed > 0 then[\s\S]*?uses_count = uses_count \+ 1/i);
assert.match(inviteMigration, /revoke all on function public\.accept_event_invitation\(text\) from public/i);

console.log("EventVote regression checks passed.");
