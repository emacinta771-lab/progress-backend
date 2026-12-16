const normalizeExpenseData = (input = {}) => {
  const category = String(input.category || '').trim();
  const description = String(input.description || '').trim();
  const expenseDate = String(input.expense_date || '').trim();
  const amountText = String(input.amount ?? '').trim();
  const amount = Number(amountText);
  const paymentMethod = String(input.payment_method || 'Cash').trim();
  const reference = String(input.reference || '').trim();

  if (!category || category.length > 100) {
    return { error: 'Category is required and must be 100 characters or fewer.' };
  }
  if (!description || description.length > 1000) {
    return { error: 'Description is required and must be 1,000 characters or fewer.' };
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(expenseDate)) {
    return { error: 'A valid expense date is required.' };
  }

  const parsedDate = new Date(`${expenseDate}T00:00:00.000Z`);
  if (Number.isNaN(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== expenseDate) {
    return { error: 'A valid expense date is required.' };
  }

  if (!/^\d{1,10}(?:\.\d{1,2})?$/.test(amountText) || !Number.isFinite(amount) || amount <= 0) {
    return { error: 'Amount must be greater than zero and have no more than two decimal places.' };
  }
  if (!paymentMethod || paymentMethod.length > 50) {
    return { error: 'Payment method is required and must be 50 characters or fewer.' };
  }
  if (reference.length > 100) {
    return { error: 'Reference must be 100 characters or fewer.' };
  }

  return {
    data: {
      category,
      description,
      expense_date: expenseDate,
      amount,
      payment_method: paymentMethod,
      reference: reference || null
    }
  };
};

module.exports = { normalizeExpenseData };
