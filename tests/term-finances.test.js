const test = require('node:test');
const assert = require('node:assert/strict');
const { parseTermNumber, recordTermPayment } = require('../utils/termFinances');

test('parseTermNumber accepts the three term labels and numbers', () => {
  assert.equal(parseTermNumber('Term 1'), 1);
  assert.equal(parseTermNumber('term 2'), 2);
  assert.equal(parseTermNumber('3'), 3);
});

test('parseTermNumber rejects invalid and legacy payment periods', () => {
  assert.equal(parseTermNumber('Term 4'), null);
  assert.equal(parseTermNumber('General'), null);
  assert.equal(parseTermNumber(undefined), null);
});

test('recordTermPayment initializes a missing term and applies payment to that term only', async () => {
  const calls = [];
  const client = {
    query: async (sql, params) => {
      calls.push({ sql, params });
      return { rows: [{ total_fees: 100, amount_paid: 25, outstanding_balance: 75 }] };
    }
  };

  const result = await recordTermPayment(client, {
    studentId: 7,
    academicYear: '2026/2027',
    term: 2,
    totalFees: 100,
    amount: 25
  });

  assert.equal(calls.length, 2);
  assert.match(calls[0].sql, /ON CONFLICT \(student_id, academic_year, term\) DO NOTHING/);
  assert.deepEqual(calls[1].params, [25, 7, '2026/2027', 2]);
  assert.deepEqual(result, { total_fees: 100, amount_paid: 25, outstanding_balance: 75 });
});
