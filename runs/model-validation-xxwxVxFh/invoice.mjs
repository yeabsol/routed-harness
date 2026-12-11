export function totalCents(lines) {
  if (!Array.isArray(lines) || lines.length === 0) return 0;
  let total = 0;
  for (const line of lines) {
    const { unitCents, quantity } = line;
    if (!Number.isInteger(unitCents) || unitCents < 0) {
      throw new Error('unitCents must be a non-negative integer');
    }
    if (!Number.isInteger(quantity) || quantity < 0) {
      throw new Error('quantity must be a non-negative integer');
    }
    total += unitCents * quantity;
  }
  return total;
}
