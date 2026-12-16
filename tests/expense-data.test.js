const test = require('node:test');
const assert = require('node:assert/strict');
const { normalizeExpenseData } = require('../utils/expenseData');

test('normalizeExpenseData trims and validates an expense record', () => {
  const result = normalizeExpenseData({
    category: '  Utilities ',
    description: '  Water bill ',
    expense_date: '2026-12-16',
    amount: '1250.50',
    payment_method: 'Bank transfer',
    reference: '  INV-1001 '
  });

  assert.deepEqual(result, {
    data: {
      category: 'Utilities',
      description: 'Water bill',
      expense_date: '2026-12-16',
      amount: 1250.5,
      payment_method: 'Bank transfer',
      reference: 'INV-1001'
    }
  });
});

test('normalizeExpenseData rejects invalid date, amount, and required fields', () => {
  const validExpense = {
    category: 'Utilities',
    description: 'Water bill',
    expense_date: '2026-12-16',
    amount: '100'
  };

  assert.match(normalizeExpenseData({ ...validExpense, expense_date: '2026-02-30' }).error, /date/i);
  assert.match(normalizeExpenseData({ ...validExpense, amount: '0' }).error, /amount/i);
  assert.match(normalizeExpenseData({ ...validExpense, category: '' }).error, /category/i);
});
