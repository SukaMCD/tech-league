export interface WeightCalcSkuInput {
  weightG: number;
  lengthCm: number;
  widthCm: number;
  heightCm: number;
  packagingG: number;
}

export interface WeightCalcCourierInput {
  courier: string;
  pricePerKg: number;
  minKg: number;
}

export interface FeeRuleCalcInput {
  channel: string;
  category: string;
  component: string;
  rate: number;
  maxAmount: number | null;
}

export function calculateExpectedWeightAndShipping(
  sku: WeightCalcSkuInput,
  qty: number,
  courier: WeightCalcCourierInput,
) {
  const actualWeightG = sku.weightG * qty + sku.packagingG;
  const actualWeightKg = actualWeightG / 1000;
  const volumetricTotalKg =
    ((sku.lengthCm * sku.widthCm * sku.heightCm) / 6000) * qty;
  const billedKg = Math.max(
    courier.minKg,
    Math.ceil(Math.max(actualWeightKg, volumetricTotalKg)),
  );
  const expectedShippingFee = billedKg * courier.pricePerKg;
  return {
    actualWeightG,
    volumetricTotalKg: Number(volumetricTotalKg.toFixed(3)),
    billedKg,
    billedWeightG: billedKg * 1000,
    expectedShippingFee,
  };
}

export function calculateExpectedOrderFees(
  channel: string,
  category: string,
  itemTotal: number,
  rules: FeeRuleCalcInput[],
) {
  const calc = (component: string) => {
    const rule = rules.find(
      (r) =>
        r.channel === channel &&
        r.category === category &&
        r.component === component,
    );
    if (!rule) return 0;
    const raw = Math.round(itemTotal * rule.rate);
    return rule.maxAmount !== null ? Math.min(raw, rule.maxAmount) : raw;
  };
  const adminFee = calc("admin");
  const serviceFee = calc("service");
  const paymentFee = calc("payment");
  return {
    adminFee,
    serviceFee,
    paymentFee,
    totalFees: adminFee + serviceFee + paymentFee,
  };
}
