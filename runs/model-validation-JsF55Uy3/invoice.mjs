export function totalCents(lines) {
  if (!Array.isArray(lines)) {
    throw new TypeError('lines must be an array');
  }
  let total = 0;
  for (const line of lines) {
    const { unitCents, quantity } = line ?? {};
    if (!Number.isInteger(unitCents) || unitCents < 0) {
      throw new RangeError('unitCents must be a non-negative integer');
    }
    if (!Number.isInteger(quantity) || quantity < 0) {
      throw new RangeError('quantity must be a non-negative integer');
    }
    total += unitCents * quantity;
  }
  return total;
}
