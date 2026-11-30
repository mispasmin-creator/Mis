import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { build, buildSync } from 'esbuild';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { getVisibleCategories, getDepartmentRankingEmployees } from '../src/utils/reportAccess.js';

const employee = (name, overrides = {}) => ({
  name, department: 'ACCOUNTANT', incentiveCategory: 'MIS Basis', firm: 'A',
  target: 100, actualWorkDone: 99, onTimePct: 98, allPendingTillDate: 2,
  ...overrides,
});
const user = { name: 'Self', role: 'user', department: 'ACCOUNTANT' };
const self = employee('Self');
const peers = [
  self,
  employee('Department Champion', { actualWorkDone: 100, onTimePct: 100, allPendingTillDate: 0 }),
  employee('Other Department', { department: 'SALES', actualWorkDone: 200 }),
  employee('Non MIS Peer', { incentiveCategory: 'Non-MIS Basis' }),
  employee('Other Firm', { firm: 'B' }),
];

test('user IDs see only assigned categories, including Non MIS and Other', () => {
  for (const key of ['MIS', 'NonMIS', 'Other']) {
    assert.deepEqual(getVisibleCategories(user, { [key]: 1 }).map(c => c.key), [key]);
  }
  assert.deepEqual(getVisibleCategories(user, {}), []);
  assert.deepEqual(getVisibleCategories(null, { MIS: 1 }), []);
});

test('admin and superadmin retain all category tabs, including empty categories', () => {
  for (const role of ['admin', 'superadmin']) {
    assert.deepEqual(getVisibleCategories({ role }, {}).map(c => c.key), ['MIS', 'NonMIS', 'Other']);
  }
});

test('HOD category choices follow their permitted reportees', () => {
  assert.deepEqual(getVisibleCategories({ role: 'hod' }, { MIS: 2, NonMIS: 1, Other: 0 }).map(c => c.key), ['MIS', 'NonMIS']);
});

test('a user ranks against all eligible department peers without expanding personal rows', () => {
  const personalRows = [self];
  const result = getDepartmentRankingEmployees(peers, personalRows, user, { category: 'MIS' });
  assert.deepEqual(result.map(e => e.name), ['Self', 'Department Champion', 'Other Firm']);
  assert.deepEqual(personalRows, [self]);
  assert.deepEqual(getDepartmentRankingEmployees(peers, personalRows, user, { category: 'NonMIS' }), []);
  assert.deepEqual(getDepartmentRankingEmployees(peers, personalRows, user, { department: 'SALES' }), []);
});

test('rankings respect department, firm, and incentive filters without falling back to other categories', () => {
  assert.deepEqual(getDepartmentRankingEmployees(peers, [self], user, {
    category: 'MIS', department: ' accountant ', firm: 'A', incentiveCategory: 'MIS Basis',
  }).map(e => e.name), ['Self', 'Department Champion']);
  assert.deepEqual(getDepartmentRankingEmployees(peers, [self], user, { firm: 'Missing' }), []);
});

test('admins can compare any selected department and HODs include peers of permitted reportees', () => {
  assert.deepEqual(getDepartmentRankingEmployees(peers, peers, { role: 'admin' }, {
    department: 'SALES', category: 'MIS',
  }).map(e => e.name), ['Other Department']);
  const reportee = peers.find(e => e.name === 'Other Department');
  assert.ok(getDepartmentRankingEmployees(peers, [self, reportee], { ...user, role: 'hod' }, {
    department: 'SALES',
  }).includes(reportee));
  assert.deepEqual(getDepartmentRankingEmployees(peers, peers, null), []);
});

// Render the real leaderboard so the regression covers its existing ranking rules.
const entry = new URL('../src/pages/admin/components/OverallTopPerformersReport.jsx', import.meta.url);
const compiled = buildSync({
  entryPoints: [fileURLToPath(entry)],
  bundle: true, packages: 'external', platform: 'node', format: 'cjs', write: false,
});
const loaded = { exports: {} };
vm.runInNewContext(compiled.outputFiles[0].text, {
  module: loaded, exports: loaded.exports, require: createRequire(entry),
});
const Leaderboard = loaded.exports.default;

const podiumName = (html, label) =>
  html.slice(html.indexOf(label)).match(/<h3[^>]*>([^<]+)<\/h3>/)?.[1];

test('department leaderboard gives first place to a better-performing peer, not the logged-in user', () => {
  const employees = getDepartmentRankingEmployees(peers, [self], user, { category: 'MIS', firm: 'A' });
  const html = renderToStaticMarkup(React.createElement(Leaderboard, { employees }));
  assert.equal(podiumName(html, '#1 CHAMPION'), 'Department Champion');
  assert.equal(podiumName(html, '#2 Silver'), 'Self');
  assert.ok(html.includes('Department Champion'));
  assert.ok(!html.includes('Other Department'));
  assert.ok(!html.includes('Non MIS Peer'));
});

test('leaderboard retains completion, on-time, and pending tie breakers', () => {
  const employees = [
    employee('More pending', { actualWorkDone: 100, onTimePct: 100, allPendingTillDate: 5 }),
    employee('Best', { actualWorkDone: 100, onTimePct: 100, allPendingTillDate: 0 }),
    employee('Late', { actualWorkDone: 100, onTimePct: 80, allPendingTillDate: 0 }),
    employee('Incomplete', { actualWorkDone: 99, onTimePct: 100, allPendingTillDate: 0 }),
  ];
  const html = renderToStaticMarkup(React.createElement(Leaderboard, { employees }));
  assert.equal(podiumName(html, '#1 CHAMPION'), 'Best');
  assert.equal(podiumName(html, '#2 Silver'), 'More pending');
  assert.equal(podiumName(html, '#3 Bronze'), 'Late');
  assert.ok(html.includes('>Incomplete<'));
});

const tabsEntry = new URL('../src/components/CategoryTabs.jsx', import.meta.url);
const authState = { user };
const tabsCompiled = await build({
  entryPoints: [fileURLToPath(tabsEntry)],
  bundle: true, packages: 'external', platform: 'node', format: 'cjs', write: false,
  plugins: [{
    name: 'test-auth',
    setup(builder) {
      builder.onResolve({ filter: /contexts\/AuthContext$/ }, () => ({ path: 'auth', namespace: 'test' }));
      builder.onLoad({ filter: /.*/, namespace: 'test' }, () => ({ contents: 'export const useAuth = () => __authState;' }));
    },
  }],
});
const tabsLoaded = { exports: {} };
vm.runInNewContext(tabsCompiled.outputFiles[0].text, {
  module: tabsLoaded, exports: tabsLoaded.exports, require: createRequire(tabsEntry), __authState: authState,
});
const CategoryTabs = tabsLoaded.exports.default;

test('category UI hides unassigned buttons and highlights the permitted Non MIS tab', () => {
  authState.user = user;
  const html = renderToStaticMarkup(React.createElement(CategoryTabs, {
    activeCategory: 'MIS', counts: { MIS: 0, NonMIS: 1, Other: 0 },
  }));
  assert.ok(html.includes('id="tab-category-nonmis"'));
  assert.ok(!html.includes('id="tab-category-mis"'));
  assert.ok(!html.includes('id="tab-category-other"'));
  assert.ok(html.includes('bg-indigo-600 text-white'));
});

test('admin category UI still renders all three buttons', () => {
  authState.user = { role: 'admin' };
  const html = renderToStaticMarkup(React.createElement(CategoryTabs, { counts: { MIS: 0, NonMIS: 0, Other: 0 } }));
  for (const key of ['mis', 'nonmis', 'other']) assert.ok(html.includes(`id="tab-category-${key}"`));
});
