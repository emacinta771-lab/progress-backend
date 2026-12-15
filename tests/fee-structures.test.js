const test = require('node:test');
const assert = require('node:assert/strict');
const { normalizeFeeStructure } = require('../utils/feeStructures');

test('normalizeFeeStructure validates fields and calculates total fees', () => {
  const result = normalizeFeeStructure({
    standard: '3',
    term: 'Term 2',
    academic_year: '2026/2027',
    tuition_fee: '100000',
    development_fee: '5000',
    activity_fee: '1500'
  });

  assert.equal(result.error, undefined);
  assert.deepEqual(result.data, {
    standard: 3,
    term: 'Term 2',
    academic_year: '2026/2027',
    tuition_fee: 100000,
    development_fee: 5000,
    activity_fee: 1500,
    uniform_fee: 0,
    textbook_fee: 0,
    other_fees: 0,
    total_fees: 106500
  });
});

test('normalizeFeeStructure rejects invalid standards, terms, and negative fees', () => {
  const base = {
    standard: 1,
    term: 'Term 1',
    academic_year: '2026',
    tuition_fee: 100
  };

  assert.match(normalizeFeeStructure({ ...base, standard: 9 }).error, /Standard/);
  assert.match(normalizeFeeStructure({ ...base, term: 'Term 4' }).error, /Term/);
  assert.match(normalizeFeeStructure({ ...base, tuition_fee: -1 }).error, /tuition_fee/);
});
