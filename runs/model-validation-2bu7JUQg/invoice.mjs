export function totalCents(lines) {
  if (!Array.isArray(lines)) {
    throw new TypeError('lines must be an array');
  }
  return lines.reduce((n, r) => {
    const { unitCents, quantity } = r;
    if (!Number.isInteger(unitCents) || unitCents < 0) {
      throw new Error('unitCents must be a non-negative integer');
    }
    if (!Number.isInteger(quantity) || quantity < 0) {
      throw new Error('quantity must be a non-negative integer');
    }
    return n + unitCents * quantity;
  }, 0);
}