export function totalCents(lines) {
  if (lines.length === 0) return 0;
  return lines.reduce((total, line) => {
    const { unitCents, quantity } = line;
    if (!Number.isInteger(unitCents) || unitCents < 0) throw new Error("Invalid unitCents");
    if (!Number.isInteger(quantity) || quantity < 0) throw new Error("Invalid quantity");
    return total + (unitCents * quantity);
  }, 0);
}
