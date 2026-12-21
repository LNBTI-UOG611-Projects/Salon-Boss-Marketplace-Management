import {
  baseRangeLabel,
  brandLetter,
  brandMonogram,
  discountPercent,
  formatLkr,
  lineTotal,
  quantityProblem,
  minimumQuantity,
  roundUpToStep,
  maxOrderable,
  stepQuantity,
  slugify,
  unitPriceFor,
} from '@bossone/shared';

const tiers = [{ minQty: 3, unitPrice: '228000.00', label: 'Salon Pro' }];

describe('volume tier pricing', () => {
  it('uses the base price below the first tier', () => {
    expect(unitPriceFor('242000.00', tiers, 1)).toBe(242000);
    expect(unitPriceFor('242000.00', tiers, 2)).toBe(242000);
  });

  it('switches to the tier price from its minimum quantity', () => {
    expect(unitPriceFor('242000.00', tiers, 3)).toBe(228000);
    expect(unitPriceFor('242000.00', tiers, 10)).toBe(228000);
  });

  it('picks the best of several tiers', () => {
    const many = [
      { minQty: 12, unitPrice: '5760.00', label: 'Box of 12' },
      { minQty: 6, unitPrice: '6100.00', label: null },
    ];
    expect(unitPriceFor('6400.00', many, 6)).toBe(6100);
    expect(unitPriceFor('6400.00', many, 12)).toBe(5760);
  });

  it('ignores a tier that is not cheaper than the base price', () => {
    expect(unitPriceFor('100', [{ minQty: 2, unitPrice: '120', label: null }], 5)).toBe(100);
  });

  it('calculates line totals', () => {
    expect(lineTotal('14200.00', [{ minQty: 5, unitPrice: '13490.00', label: null }], 5)).toBe(67450);
  });

  it('shows the discount as a whole percentage', () => {
    expect(discountPercent('14200', '13490')).toBe(5);
    expect(discountPercent('9800', '8620')).toBe(12);
  });
});

describe('labels', () => {
  it('formats LKR without decimals for whole amounts', () => {
    expect(formatLkr('242000.00')).toBe('LKR 242,000');
    expect(formatLkr('1250.50', 'Rs.')).toBe('Rs. 1,250.50');
  });

  it('describes the quantity range before the first tier', () => {
    expect(baseRangeLabel(1, tiers[0])).toBe('1–2 units');
    expect(baseRangeLabel(3, { minQty: 6, unitPrice: '1', label: null })).toBe('3–5 units');
    expect(baseRangeLabel(2, { minQty: 3, unitPrice: '1', label: null })).toBe('2 units');
  });

  it('makes brand monograms, letters and slugs', () => {
    expect(brandMonogram('Takara Belmont')).toBe('TB');
    expect(brandMonogram('Gamma+ Scientific')).toBe('G+');
    expect(brandMonogram('Goldwell')).toBe('GO');
    expect(brandLetter("L'Oréal Professionnel")).toBe('L');
    expect(slugify("L'Oréal Professionnel")).toBe('loreal-professionnel');
    expect(slugify('Hair Care & Color')).toBe('hair-care-and-color');
  });
});

describe('order quantity', () => {
  it('enforces MOQ and stock', () => {
    expect(quantityProblem(3, 3, 40)).toBeNull();
    expect(quantityProblem(2, 3, 40)).toBe('Minimum order is 3 units');
    expect(quantityProblem(41, 3, 40)).toBe('Only 40 available');
    expect(quantityProblem(1, 1, 0)).toBe('Out of stock');
  });

  it('treats MOQ 0 as no minimum, never as out of stock', () => {
    expect(quantityProblem(1, 0, 5)).toBeNull();
    expect(quantityProblem(6, 0, 5)).toBe('Only 5 available');
    expect(minimumQuantity(0)).toBe(1);
  });

  it('keeps quantities on the MOQ + order increment ladder', () => {
    expect(quantityProblem(10, 10, 100, 5)).toBeNull();
    expect(quantityProblem(15, 10, 100, 5)).toBeNull();
    expect(quantityProblem(12, 10, 100, 5)).toBe('Order 10, then steps of 5');
    expect(quantityProblem(6, 0, 100, 6)).toBeNull();
    expect(quantityProblem(7, 0, 100, 6)).toBe('Order in steps of 6');
    expect(roundUpToStep(12, 10, 5)).toBe(15);
    expect(roundUpToStep(1, 0, 6)).toBe(6);
    expect(maxOrderable(23, 10, 5)).toBe(20);
    expect(maxOrderable(9, 10, 5)).toBe(0);
    expect(stepQuantity(10, 1, 10, 5)).toBe(15);
    expect(stepQuantity(10, -1, 10, 5)).toBe(10);
    expect(stepQuantity(12, -1, 10, 5)).toBe(10);
    expect(stepQuantity(12, 1, 10, 5)).toBe(15);
    expect(quantityProblem(1.5, 1, 10)).toBe('Enter a whole number');
  });
});
