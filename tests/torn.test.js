// Run with: node --test tests/*.test.js — uses a made-up company, never the real API.
const test = require('node:test');
const assert = require('node:assert/strict');
const T = require('../js/torn.js');
const C = require('../js/calc.js');

const ts = (iso) => Date.parse(iso + 'T12:00:00Z') / 1000;
function company(overrides) {
  return {
    company: { ID: 1, name: 'Test Co', director: 99, employees_hired: 3, employees_capacity: 9, daily_income: 0, weekly_income: 0, days_old: 0 },
    company_detailed: { company_funds: 1000, trains_available: 2, advertising_budget: 0, popularity: 0, efficiency: 0, environment: 0 },
    company_employees: {
      111: { name: 'Alpha', position: 'Cleaner', days_in_company: 3, wage: 5000, manual_labor: 10, intelligence: 20, endurance: 30 },
      222: { name: 'Bravo', position: 'Musician', days_in_company: 0, wage: 0, manual_labor: 1, intelligence: 2, endurance: 3 },
    },
    news: {
      a: { news: '<a href="#">Boss</a> started the Music Store company.', timestamp: ts('2026-10-01') },
      b: { news: 'Boss has made a deposit of $10,000 to the company funds', timestamp: ts('2026-10-01') },
      c: { news: 'Boss has upgraded the Staff Room to a Small staff room', timestamp: ts('2026-10-01') },
      d: { news: 'Boss has withdrawn $500 from the company funds', timestamp: ts('2026-10-02') },
    },
    ...overrides,
  };
}
const existing = (employees, extra) => ({ employees, currentSalary: (e) => C.currentSalary(e, '2026-10-06'), positions: ['Cleaner'], setupImported: false, ...extra });
const emp = (tornId, extra) => ({ id: 'e' + tornId, tornId, name: 'X', position: 'Cleaner', status: 'active', startDate: '2026-10-01', workingStats: '', salaryHistory: [{ effectiveFrom: '2026-10-01', salaryPerDay: 5000 }], ...extra });

test('new employees get start date from days in company, wage and stats', () => {
  const plan = T.buildPlan(company(), existing([]), { today: '2026-10-06' });
  assert.equal(plan.newEmployees.length, 2);
  const a = plan.newEmployees.find((n) => n.tornId === '111');
  assert.equal(a.startDate, '2026-10-03');
  assert.equal(a.wage, 5000);
  assert.equal(a.workingStats, 'MAN 10 / INT 20 / END 30');
  assert.deepEqual(plan.positions, ['Musician']);
});

test('existing employees are matched by Torn ID and only real changes are listed', () => {
  const plan = T.buildPlan(company(), existing([emp('111', { workingStats: 'MAN 10 / INT 20 / END 30' }), emp('222', { position: 'Cleaner' })]), { today: '2026-10-06' });
  assert.equal(plan.newEmployees.length, 0);
  assert.equal(plan.updates.length, 1);
  const u = plan.updates[0];
  assert.equal(u.tornId, '222');
  assert.deepEqual(u.changes.position, { from: 'Cleaner', to: 'Musician' });
  assert.deepEqual(u.changes.wage, { from: 5000, to: 0 });
});

test('staff missing from Torn are offered as "gone" (but never demo records)', () => {
  const plan = T.buildPlan(company(), existing([emp('333'), emp('9000001', { isDemo: true }), emp('444', { status: 'left' })]), { today: '2026-10-06' });
  assert.deepEqual(plan.gone.map((g) => g.tornId), ['333']);
});

test('setup spend = deposits - withdrawals - funds left, dated the founding day', () => {
  const s = T.buildPlan(company(), existing([])).setup;
  assert.equal(s.amount, 10000 - 500 - 1000);
  assert.equal(s.date, '2026-10-01');
  assert.deepEqual(s.kinds, ['Staff Room']);
});

test('setup spend is not offered when the maths would be unreliable or already imported', () => {
  assert.equal(T.buildPlan(company({ company: { ...company().company, weekly_income: 5 } }), existing([])).setup, null);
  const noFounding = company();
  delete noFounding.news.a;
  assert.equal(T.buildPlan(noFounding, existing([])).setup, null);
  assert.equal(T.buildPlan(company(), existing([], { setupImported: true })).setup, null);
});

test('snapshot keeps each employee\'s last action time, skipping missing or bad ones', () => {
  const data = company();
  data.company_employees[111].last_action = { status: 'Idle', timestamp: 1759700000, relative: '9 minutes ago' };
  data.company_employees[222].last_action = { status: 'Offline', timestamp: 'soon' };
  const snap = T.companySnapshot(data, '2026-10-06T12:00:00Z');
  assert.deepEqual(snap.lastActive, { 111: { at: 1759700000000, status: 'Idle' } });
});

test('snapshot keeps effectiveness and addiction, treating a missing addiction as no penalty', () => {
  const data = company();
  data.company_employees[111].effectiveness = { working_stats: 72, merits: 5, addiction: -5, total: 100 };
  data.company_employees[222].effectiveness = { working_stats: 91, total: 115 };
  const snap = T.companySnapshot(data, '2026-10-06T12:00:00Z');
  assert.deepEqual(snap.effectiveness, { 111: { total: 100, addiction: -5 }, 222: { total: 115, addiction: 0 } });
  assert.deepEqual(T.effectivenessMap({ 1: { effectiveness: { total: 'n/a' } }, 2: {}, 3: null }), {});
});

test('effectiveness log date follows the 18:11 TCT tick and skips the window around it', () => {
  const at = (iso) => Date.parse(iso);
  assert.equal(T.effectivenessLogDate(at('2026-10-17T18:11:00Z')), '2026-10-17');
  assert.equal(T.effectivenessLogDate(at('2026-10-17T23:59:00Z')), '2026-10-17');
  assert.equal(T.effectivenessLogDate(at('2026-10-18T02:00:00Z')), '2026-10-17');
  assert.equal(T.effectivenessLogDate(at('2026-10-18T17:59:59Z')), '2026-10-17');
  assert.equal(T.effectivenessLogDate(at('2026-10-18T18:00:00Z')), null);
  assert.equal(T.effectivenessLogDate(at('2026-10-18T18:10:59Z')), null);
  assert.equal(T.effectivenessLogDate(at('2026-10-01T09:00:00Z')), '2026-09-30');
});

test('effectiveness log entry is keyed by Torn day and compares without takenAt', () => {
  const snap = { dailyIncome: 120000, effectiveness: { 111: { total: 100, addiction: -5 } } };
  const a = T.effectivenessLogEntry(snap, Date.parse('2026-10-17T18:11:30Z'));
  assert.deepEqual(a, { id: '2026-10-17', date: '2026-10-17', takenAt: '2026-10-17T18:11:30.000Z', dailyIncome: 120000, dailyCustomers: null, employees: snap.effectiveness });
  const withCustomers = T.effectivenessLogEntry({ ...snap, dailyCustomers: 42 }, Date.parse('2026-10-17T19:00:00Z'));
  assert.equal(withCustomers.dailyCustomers, 42);
  assert.ok(!T.sameLogEntry(a, withCustomers), 'a new customer count is a change');
  const { dailyCustomers, ...oldRow } = a;
  assert.ok(T.sameLogEntry(oldRow, a), 'an old row without customers equals a reading with none');
  const b = T.effectivenessLogEntry(snap, Date.parse('2026-10-17T21:00:00Z'));
  assert.equal(b.id, a.id);
  assert.ok(T.sameLogEntry(a, b));
  assert.ok(!T.sameLogEntry(a, { ...b, employees: { 111: { total: 98, addiction: -7 } } }));
  assert.ok(!T.sameLogEntry(null, b));
  assert.equal(T.effectivenessLogEntry(snap, Date.parse('2026-10-17T18:05:00Z')), null);
  assert.equal(T.effectivenessLogEntry({ ...snap, effectiveness: {} }, Date.parse('2026-10-17T20:00:00Z')), null);
  assert.equal(T.effectivenessLogEntry({ effectiveness: snap.effectiveness }, Date.parse('2026-10-17T20:00:00Z')).dailyIncome, null);
});

test('fetchEvents explains a Cloudflare 429 instead of failing to parse HTML', async () => {
  const realFetch = global.fetch;
  global.fetch = async () => ({ status: 429, ok: false, json: async () => { throw new SyntaxError('Unexpected token <'); } });
  try {
    await assert.rejects(T.fetchEvents('A'.repeat(16)), /Too many requests/);
  } finally {
    global.fetch = realFetch;
  }
});

// ---------- Company type: which job table applies ----------

const J = require('../js/jobs.js');
const TYPES = require('./fixtures/torn-company-types.json').companies;
const table = (id, fetchedAt = '2026-11-17T00:00:00Z') => ({ ...J.fromTorn(String(id), TYPES[id]), fetchedAt });
const NOW = Date.parse('2026-11-17T12:00:00Z');

test('snapshot records the company type, or null when Torn leaves it out', () => {
  assert.equal(T.companySnapshot(company({ company: { ...company().company, company_type: 10 } }), 'x').typeId, 10);
  assert.equal(T.companySnapshot(company(), 'x').typeId, null);
});

test('needsTypeRefresh: missing, different or month-old tables are re-read; others are not', () => {
  assert.equal(T.needsTypeRefresh(null, 10, NOW), true, 'no table yet');
  assert.equal(T.needsTypeRefresh(table(23), 10, NOW), true, 'sold the Music Store, now Adult Novelties');
  assert.equal(T.needsTypeRefresh(table(10), 10, NOW), false, 'fresh and the same type');
  assert.equal(T.needsTypeRefresh(table(10, '2026-10-01T00:00:00Z'), 10, NOW), true, 'older than 30 days');
  assert.equal(T.needsTypeRefresh(table(10, 'garbage'), 10, NOW), true, 'unreadable date');
  assert.equal(T.needsTypeRefresh(null, null, NOW), false, 'Torn gave no type: nothing to fetch for');
});

test('companyTypeUpdate: a new type swaps positions, resets limits and clears chosen jobs that no longer exist', () => {
  const staff = [
    emp('1', { position: 'Sexpert', chosenJob: 'HR Officer' }),   // valid in the new company: kept
    emp('2', { position: 'Musician', chosenJob: 'Trainer' }),     // old company's jobs: cleared
    emp('3', { position: 'Musician', status: 'left' }),
  ];
  const u = T.companyTypeUpdate(table(10), { companyType: table(23) }, staff);
  assert.equal(u.typeChanged, true);
  assert.deepEqual(u.positions, ['Cleaner', 'Sales Assistant', 'Receptionist', 'Marketing Manager', 'Store Manager', 'Sexpert', 'HR Officer', 'Musician']);
  assert.deepEqual(u.jobLimits, { Cleaner: 1, Receptionist: 1, 'Marketing Manager': 1, 'Store Manager': 1, 'HR Officer': 1 });
  assert.deepEqual(u.clearChosen, ['e2']);
});

test('companyTypeUpdate: first table ever counts as a type change (settings still hold old defaults)', () => {
  assert.equal(T.companyTypeUpdate(table(10), { companyType: null }, []).typeChanged, true);
});

test('companyTypeUpdate: same type only refreshes the table, leaving your limits and positions alone', () => {
  const u = T.companyTypeUpdate(table(10), { companyType: table(10, '2026-09-01T00:00:00Z') }, [emp('1', { chosenJob: 'Ghost' })]);
  assert.deepEqual({ typeChanged: u.typeChanged, positions: u.positions, jobLimits: u.jobLimits, clearChosen: u.clearChosen },
    { typeChanged: false, positions: null, jobLimits: null, clearChosen: [] });
});

test('snapshot keeps who is in the company on Torn now, with stats in the app\'s format', () => {
  const snap = T.companySnapshot(company(), '2026-10-06T12:00:00Z');
  assert.deepEqual(snap.roster, {
    111: { name: 'Alpha', position: 'Cleaner', workingStats: 'MAN 10 / INT 20 / END 30' },
    222: { name: 'Bravo', position: 'Musician', workingStats: 'MAN 1 / INT 2 / END 3' },
  });
  assert.deepEqual(T.companySnapshot(company({ company_employees: {} }), 'x').roster, {}, 'an empty company is an empty list, not "unknown"');
});
