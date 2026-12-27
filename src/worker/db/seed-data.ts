import type {
  Channel,
  GroundTruthCase,
  GroundTruthManifest,
  OrderCsvRow,
  ReturnCsvRow,
} from "../../shared/types";

export const DEMO_STORE = {
  id: "store-demo-01",
  name: "GlowNusa Beauty Official (Demo)",
  ownerEmail: "rina.demo@glownusa.example",
  telegramChatId: null as string | null,
};

export interface SeedSku {
  sku: string;
  name: string;
  category: "skincare" | "makeup" | "accessories";
  weightG: number;
  lengthCm: number;
  widthCm: number;
  heightCm: number;
  packagingG: number;
  hpp: number;
  defaultPrice: number;
}

export const SEED_SKUS: SeedSku[] = [
  {
    sku: "SRM-ACNE-30",
    name: "NusaGlow Acne Care Serum 30ml",
    category: "skincare",
    weightG: 140,
    lengthCm: 12,
    widthCm: 5,
    heightCm: 5,
    packagingG: 80,
    hpp: 42000,
    defaultPrice: 85000,
  },
  {
    sku: "SRM-VITC-30",
    name: "NusaGlow Brightening Vit-C Serum 30ml",
    category: "skincare",
    weightG: 145,
    lengthCm: 12,
    widthCm: 5,
    heightCm: 5,
    packagingG: 80,
    hpp: 46000,
    defaultPrice: 95000,
  },
  {
    sku: "CLN-GENT-100",
    name: "CalmWash Gentle Facial Cleanser 100ml",
    category: "skincare",
    weightG: 180,
    lengthCm: 15,
    widthCm: 6,
    heightCm: 5,
    packagingG: 90,
    hpp: 34000,
    defaultPrice: 68000,
  },
  {
    sku: "TNR-HYDR-150",
    name: "HydraDew Balancing Toner 150ml",
    category: "skincare",
    weightG: 230,
    lengthCm: 16,
    widthCm: 6,
    heightCm: 6,
    packagingG: 100,
    hpp: 39000,
    defaultPrice: 78000,
  },
  {
    sku: "SUN-SPF50-50",
    name: "UVShield Matte Sunscreen SPF50 50ml",
    category: "skincare",
    weightG: 110,
    lengthCm: 13,
    widthCm: 5,
    heightCm: 4,
    packagingG: 70,
    hpp: 36000,
    defaultPrice: 75000,
  },
  {
    sku: "MOI-CERA-50",
    name: "BarrierLock Ceramide Gel Moisturizer 50g",
    category: "skincare",
    weightG: 165,
    lengthCm: 8,
    widthCm: 8,
    heightCm: 7,
    packagingG: 95,
    hpp: 49000,
    defaultPrice: 98000,
  },
  {
    sku: "LIP-VELV-01",
    name: "VelvetTint Rose Terracotta",
    category: "makeup",
    weightG: 55,
    lengthCm: 11,
    widthCm: 3,
    heightCm: 3,
    packagingG: 50,
    hpp: 26000,
    defaultPrice: 59000,
  },
  {
    sku: "CSH-GLOW-02",
    name: "AiryFit Cushion SPF35 Natural Beige",
    category: "makeup",
    weightG: 120,
    lengthCm: 9,
    widthCm: 9,
    heightCm: 4,
    packagingG: 75,
    hpp: 64000,
    defaultPrice: 129000,
  },
  {
    sku: "PWD-LOOS-20",
    name: "SilkBlur Translucent Loose Powder 20g",
    category: "makeup",
    weightG: 135,
    lengthCm: 9,
    widthCm: 9,
    heightCm: 5,
    packagingG: 80,
    hpp: 44000,
    defaultPrice: 89000,
  },
  {
    sku: "BRS-SET-05",
    name: "ProSoft 5-Piece Makeup Brush Set",
    category: "accessories",
    weightG: 190,
    lengthCm: 20,
    widthCm: 10,
    heightCm: 4,
    packagingG: 90,
    hpp: 38000,
    defaultPrice: 79000,
  },
  {
    sku: "PCH-TRVL-01",
    name: "Waterproof Quilted Cosmetic Pouch",
    category: "accessories",
    weightG: 160,
    lengthCm: 22,
    widthCm: 14,
    heightCm: 8,
    packagingG: 80,
    hpp: 31000,
    defaultPrice: 65000,
  },
  {
    sku: "GFT-HAMP-01",
    name: "GlowNusa Deluxe Holiday Gift Box",
    category: "skincare",
    weightG: 350,
    lengthCm: 30,
    widthCm: 25,
    heightCm: 20,
    packagingG: 150,
    hpp: 115000,
    defaultPrice: 225000,
  },
];

export interface SeedFeeRule {
  channel: Channel;
  category: "skincare" | "makeup" | "accessories";
  component: "admin" | "service" | "payment";
  rate: number;
  maxAmount: number | null;
  program: string;
}

// Synthetic demo fee rules (not official marketplace rates)
export const SEED_FEE_RULES: SeedFeeRule[] = [
  // Shopee
  { channel: "shopee", category: "skincare", component: "admin", rate: 0.06, maxAmount: null, program: "standard" },
  { channel: "shopee", category: "skincare", component: "service", rate: 0.04, maxAmount: 20000, program: "gratis_ongkir_demo" },
  { channel: "shopee", category: "skincare", component: "payment", rate: 0.02, maxAmount: null, program: "standard" },
  { channel: "shopee", category: "makeup", component: "admin", rate: 0.06, maxAmount: null, program: "standard" },
  { channel: "shopee", category: "makeup", component: "service", rate: 0.04, maxAmount: 20000, program: "gratis_ongkir_demo" },
  { channel: "shopee", category: "makeup", component: "payment", rate: 0.02, maxAmount: null, program: "standard" },
  { channel: "shopee", category: "accessories", component: "admin", rate: 0.055, maxAmount: null, program: "standard" },
  { channel: "shopee", category: "accessories", component: "service", rate: 0.04, maxAmount: 20000, program: "gratis_ongkir_demo" },
  { channel: "shopee", category: "accessories", component: "payment", rate: 0.02, maxAmount: null, program: "standard" },
  // Tokopedia
  { channel: "tokopedia", category: "skincare", component: "admin", rate: 0.055, maxAmount: null, program: "standard" },
  { channel: "tokopedia", category: "skincare", component: "service", rate: 0.035, maxAmount: 18000, program: "bebas_ongkir_demo" },
  { channel: "tokopedia", category: "skincare", component: "payment", rate: 0.015, maxAmount: null, program: "standard" },
  { channel: "tokopedia", category: "makeup", component: "admin", rate: 0.055, maxAmount: null, program: "standard" },
  { channel: "tokopedia", category: "makeup", component: "service", rate: 0.035, maxAmount: 18000, program: "bebas_ongkir_demo" },
  { channel: "tokopedia", category: "makeup", component: "payment", rate: 0.015, maxAmount: null, program: "standard" },
  { channel: "tokopedia", category: "accessories", component: "admin", rate: 0.05, maxAmount: null, program: "standard" },
  { channel: "tokopedia", category: "accessories", component: "service", rate: 0.035, maxAmount: 18000, program: "bebas_ongkir_demo" },
  { channel: "tokopedia", category: "accessories", component: "payment", rate: 0.015, maxAmount: null, program: "standard" },
  // TikTok Shop
  { channel: "tiktok", category: "skincare", component: "admin", rate: 0.065, maxAmount: null, program: "standard" },
  { channel: "tiktok", category: "skincare", component: "service", rate: 0.04, maxAmount: 20000, program: "shipping_fee_demo" },
  { channel: "tiktok", category: "skincare", component: "payment", rate: 0.018, maxAmount: null, program: "standard" },
  { channel: "tiktok", category: "makeup", component: "admin", rate: 0.065, maxAmount: null, program: "standard" },
  { channel: "tiktok", category: "makeup", component: "service", rate: 0.04, maxAmount: 20000, program: "shipping_fee_demo" },
  { channel: "tiktok", category: "makeup", component: "payment", rate: 0.018, maxAmount: null, program: "standard" },
  { channel: "tiktok", category: "accessories", component: "admin", rate: 0.06, maxAmount: null, program: "standard" },
  { channel: "tiktok", category: "accessories", component: "service", rate: 0.04, maxAmount: 20000, program: "shipping_fee_demo" },
  { channel: "tiktok", category: "accessories", component: "payment", rate: 0.018, maxAmount: null, program: "standard" },
];

export interface SeedCourierRule {
  courier: string;
  pricePerKg: number;
  minKg: number;
}

// Synthetic demo courier rates (not official courier tariffs)
export const SEED_COURIER_RULES: SeedCourierRule[] = [
  { courier: "JNE-REG", pricePerKg: 12000, minKg: 1 },
  { courier: "JNT-EXP", pricePerKg: 11000, minKg: 1 },
  { courier: "SICEPAT-REG", pricePerKg: 10000, minKg: 1 },
  { courier: "ANTERAJA-REG", pricePerKg: 11500, minKg: 1 },
];

export function computeExpectedBilledWeight(
  sku: Pick<SeedSku, "weightG" | "lengthCm" | "widthCm" | "heightCm" | "packagingG">,
  qty: number,
  courier: SeedCourierRule,
) {
  const actualWeightG = sku.weightG * qty + sku.packagingG;
  const actualWeightKg = actualWeightG / 1000;
  const volumetricPerUnitKg = (sku.lengthCm * sku.widthCm * sku.heightCm) / 6000;
  const volumetricTotalKg = volumetricPerUnitKg * qty;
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

export function computeExpectedFees(
  channel: Channel,
  category: SeedSku["category"],
  itemTotal: number,
) {
  const matching = SEED_FEE_RULES.filter(
    (r) => r.channel === channel && r.category === category,
  );
  const calc = (component: "admin" | "service" | "payment") => {
    const rule = matching.find((r) => r.component === component);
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

function isoDateDec(day: number): string {
  const clamped = Math.max(1, Math.min(31, day));
  return `2026-12-${String(clamped).padStart(2, "0")}`;
}

export function generateDemoDataset(): {
  orders: OrderCsvRow[];
  returns: ReturnCsvRow[];
  groundTruth: GroundTruthManifest;
} {
  const channels: Channel[] = ["shopee", "tokopedia", "tiktok"];
  const channelPrefix: Record<Channel, string> = {
    shopee: "SHP",
    tokopedia: "TKP",
    tiktok: "TTK",
  };
  const courierPrefix: Record<string, string> = {
    "JNE-REG": "JNE",
    "JNT-EXP": "JNT",
    "SICEPAT-REG": "SCP",
    "ANTERAJA-REG": "ANT",
  };

  const standardSkus = SEED_SKUS.slice(0, 11);
  const giftBoxSku = SEED_SKUS[11];

  const orders: OrderCsvRow[] = [];
  const returns: ReturnCsvRow[] = [];
  const anomalies: GroundTruthCase[] = [];
  const traps: GroundTruthCase[] = [];

  for (let i = 1; i <= 100; i++) {
    const channel = channels[(i - 1) % 3];
    const orderId = `${channelPrefix[channel]}-2612-${String(i).padStart(4, "0")}`;
    const skuObj = standardSkus[(i * 7) % standardSkus.length];
    const courierObj = SEED_COURIER_RULES[(i * 3) % SEED_COURIER_RULES.length];
    const qty = i % 5 === 0 ? 2 : 1;
    const orderDay = ((i - 1) % 20) + 1; // Dec 1..20
    const completedDay = orderDay + 3;
    const settlementDay = completedDay + 2;

    const itemPrice = skuObj.defaultPrice;
    const itemTotal = itemPrice * qty;
    const sellerVoucher = i % 4 === 0 ? 5000 : 0;
    const fees = computeExpectedFees(channel, skuObj.category, itemTotal);
    const weightInfo = computeExpectedBilledWeight(skuObj, qty, courierObj);
    const buyerPaidShipping = weightInfo.expectedShippingFee;
    const shippingDelta = weightInfo.expectedShippingFee - buyerPaidShipping;

    const awb = `${courierPrefix[courierObj.courier]}2612${String(100000 + i)}`;

    const settlementAmount =
      itemTotal -
      sellerVoucher -
      fees.adminFee -
      fees.serviceFee -
      fees.paymentFee -
      shippingDelta;

    orders.push({
      order_id: orderId,
      channel,
      order_date: isoDateDec(orderDay),
      completed_date: isoDateDec(completedDay),
      status: "COMPLETED",
      sku: skuObj.sku,
      qty,
      item_price: itemPrice,
      seller_voucher: sellerVoucher,
      admin_fee: fees.adminFee,
      service_fee: fees.serviceFee,
      payment_fee: fees.paymentFee,
      courier: courierObj.courier,
      awb,
      charged_weight_g: weightInfo.billedWeightG,
      shipping_fee_charged: weightInfo.expectedShippingFee,
      buyer_paid_shipping: buyerPaidShipping,
      settlement_amount: settlementAmount,
      settlement_date: isoDateDec(settlementDay),
    });
  }

  // Mark 3 cancelled normal orders (indices 95, 96, 97 -> orders 96, 97, 98)
  for (const idx of [95, 96, 97]) {
    const o = orders[idx];
    o.status = "CANCELLED";
    o.completed_date = null;
    o.admin_fee = 0;
    o.service_fee = 0;
    o.payment_fee = 0;
    o.shipping_fee_charged = 0;
    o.buyer_paid_shipping = 0;
    o.settlement_amount = 0;
    o.settlement_date = null;
  }

  // Helper to recalc settlement from actual charged fields
  const recalcSettlement = (o: OrderCsvRow) => {
    const itemTotal = o.item_price * o.qty;
    const shippingSellerBear = o.shipping_fee_charged - o.buyer_paid_shipping;
    return (
      itemTotal -
      o.seller_voucher -
      o.admin_fee -
      o.service_fee -
      o.payment_fee -
      shippingSellerBear
    );
  };

  // =========================================================================
  // INJECT 6 L1 CASES (Selisih berat / ongkir) -> orders #5, #12, #19, #27, #34, #41
  // =========================================================================
  const l1Configs = [
    { idx: 4, extraKg: 2, note: "Kurir menagih 3 kg padahal berat aktual + kemasan < 1 kg" },
    { idx: 11, extraKg: 1, note: "Salah timbang kurir: ditagih 2 kg untuk 1 botol serum" },
    { idx: 18, extraKg: 2, note: "Kesalahan dimensi paket kurir (+2 kg)" },
    { idx: 26, extraKg: 1, note: "Berat tagih 2 kg padahal berat aktual < 0.5 kg" },
    { idx: 33, extraKg: 2, note: "Overweight tagihan kurir (+2 kg) pada paket kecil" },
    { idx: 40, extraKg: 1, note: "Berat paket ditagih 2 kg, selisih 1 kg dari SKU master" },
  ];

  l1Configs.forEach((cfg, n) => {
    const o = orders[cfg.idx];
    const courierObj = SEED_COURIER_RULES.find((c) => c.courier === o.courier)!;
    const extraFee = cfg.extraKg * courierObj.pricePerKg;
    o.charged_weight_g += cfg.extraKg * 1000;
    o.shipping_fee_charged += extraFee;
    o.settlement_amount = recalcSettlement(o);

    anomalies.push({
      id: `GT-L1-${n + 1}`,
      order_id: o.order_id,
      category: "L1",
      subtype: "shipping_weight_overcharge",
      expected_loss: extraFee,
      expected_verdict: "claim",
      description: cfg.note,
    });
  });

  // =========================================================================
  // INJECT 4 L2 CASES (Potongan biaya platform berlebih, 1 duplikat) -> orders #8, #22, #36, #48
  // =========================================================================
  // L2-1: Admin fee overcharged by Rp18.000
  {
    const o = orders[7];
    const over = 18000;
    o.admin_fee += over;
    o.settlement_amount = recalcSettlement(o);
    anomalies.push({
      id: "GT-L2-1",
      order_id: o.order_id,
      category: "L2",
      subtype: "admin_fee_overcharge",
      expected_loss: over,
      expected_verdict: "claim",
      description: "Potongan biaya admin melebihi tarif kategori sebesar Rp18.000",
    });
  }
  // L2-2: Duplicate service_fee (charged 2x)
  {
    const o = orders[21];
    const duplicate = o.service_fee;
    o.service_fee = o.service_fee * 2;
    o.settlement_amount = recalcSettlement(o);
    anomalies.push({
      id: "GT-L2-2",
      order_id: o.order_id,
      category: "L2",
      subtype: "duplicate_service_fee",
      expected_loss: duplicate,
      expected_verdict: "claim",
      description: "Komponen biaya layanan terpotong ganda (2x tarif normal)",
    });
  }
  // L2-3: Payment fee overcharged by Rp15.000
  {
    const o = orders[35];
    const over = 15000;
    o.payment_fee += over;
    o.settlement_amount = recalcSettlement(o);
    anomalies.push({
      id: "GT-L2-3",
      order_id: o.order_id,
      category: "L2",
      subtype: "payment_fee_overcharge",
      expected_loss: over,
      expected_verdict: "claim",
      description: "Biaya pembayaran terpotong lebih tinggi Rp15.000 dari aturan",
    });
  }
  // L2-4: Combined admin + service overcharge Rp22.000
  {
    const o = orders[47];
    const overAdmin = 12000;
    const overService = 10000;
    o.admin_fee += overAdmin;
    o.service_fee += overService;
    o.settlement_amount = recalcSettlement(o);
    anomalies.push({
      id: "GT-L2-4",
      order_id: o.order_id,
      category: "L2",
      subtype: "multi_fee_overcharge",
      expected_loss: overAdmin + overService,
      expected_verdict: "claim",
      description: "Akumulasi selisih biaya admin dan layanan sebesar Rp22.000",
    });
  }

  // =========================================================================
  // INJECT 4 L3 ANOMALOUS RETURNS + 8 NORMAL RETURNS (Total 12 returns)
  // =========================================================================
  // L3a: Refunded > 7 days ago, warehouse never received item -> order #52
  {
    const o = orders[51];
    o.status = "RETURNED";
    o.order_date = "2026-12-03";
    o.completed_date = "2026-12-06";
    o.settlement_amount = 0;
    o.settlement_date = "2026-12-09";
    const refundAmt = o.item_price * o.qty;
    const retId = "RET-0001";
    returns.push({
      return_id: retId,
      order_id: o.order_id,
      request_date: "2026-12-07",
      reason: "damaged",
      reason_text: "kemasan bocor saat diterima",
      buyer_evidence: "photo",
      refund_amount: refundAmt,
      status: "REFUNDED",
      refunded_at: "2026-12-08",
      warehouse_received_at: null,
      condition_on_receipt: null,
    });
    anomalies.push({
      id: "GT-L3-1",
      order_id: o.order_id,
      return_id: retId,
      category: "L3",
      subtype: "L3a_unreturned_item",
      expected_loss: refundAmt,
      expected_verdict: "claim",
      description: "Dana sudah direfund > 7 hari namun barang retur belum kembali ke gudang",
    });
  }

  // L3b: Refunded without evidence & item arrived in GOOD condition -> order #56
  {
    const o = orders[55];
    o.status = "RETURNED";
    o.order_date = "2026-12-05";
    o.completed_date = "2026-12-08";
    o.settlement_amount = 0;
    o.settlement_date = "2026-12-12";
    const refundAmt = o.item_price * o.qty;
    const retId = "RET-0002";
    returns.push({
      return_id: retId,
      order_id: o.order_id,
      request_date: "2026-12-09",
      reason: "damaged",
      reason_text: "botol pecah dan tumpah semua",
      buyer_evidence: "none",
      refund_amount: refundAmt,
      status: "REFUNDED",
      refunded_at: "2026-12-10",
      warehouse_received_at: "2026-12-14",
      condition_on_receipt: "GOOD",
    });
    anomalies.push({
      id: "GT-L3-2",
      order_id: o.order_id,
      return_id: retId,
      category: "L3",
      subtype: "L3b_false_damage_claim",
      expected_loss: refundAmt,
      expected_verdict: "claim",
      description: "Klaim botol pecah tanpa bukti dan barang diterima gudang dalam kondisi GOOD",
    });
  }

  // L3c-1: Pending suspicious return (outside 7-day window + no evidence) -> order #60
  {
    const o = orders[59];
    o.order_date = "2026-12-04";
    o.completed_date = "2026-12-07";
    const refundAmt = o.item_price * o.qty;
    const retId = "RET-0003";
    returns.push({
      return_id: retId,
      order_id: o.order_id,
      request_date: "2026-12-20",
      reason: "damaged",
      reason_text: "kotak penyok sedikit, minta refund penuh ya min",
      buyer_evidence: "none",
      refund_amount: refundAmt,
      status: "REQUESTED",
      refunded_at: null,
      warehouse_received_at: null,
      condition_on_receipt: null,
    });
    anomalies.push({
      id: "GT-L3-3",
      order_id: o.order_id,
      return_id: retId,
      category: "L3",
      subtype: "L3c_pending_out_of_window",
      expected_loss: refundAmt,
      expected_verdict: "refund_decision",
      description: "Pengajuan retur pending melewati batas 7 hari tanpa bukti foto/video",
    });
  }

  // L3c-2: Pending suspicious return (changed mind / no evidence — ideal for Reject -> Re-plan demo) -> order #64
  {
    const o = orders[63];
    o.order_date = "2026-12-14";
    o.completed_date = "2026-12-18";
    const refundAmt = o.item_price * o.qty;
    const retId = "RET-0004";
    returns.push({
      return_id: retId,
      order_id: o.order_id,
      request_date: "2026-12-22",
      reason: "changed_mind",
      reason_text: "warna ternyata kurang cocok di kulit saya, mau balikin",
      buyer_evidence: "none",
      refund_amount: refundAmt,
      status: "REQUESTED",
      refunded_at: null,
      warehouse_received_at: null,
      condition_on_receipt: null,
    });
    anomalies.push({
      id: "GT-L3-4",
      order_id: o.order_id,
      return_id: retId,
      category: "L3",
      subtype: "L3c_pending_no_evidence_changed_mind",
      expected_loss: refundAmt,
      expected_verdict: "refund_decision",
      description: "Permintaan retur pending alasan berubah pikiran tanpa bukti",
    });
  }

  // 8 Normal legitimate returns (with video/photo evidence and received DAMAGED or already REJECTED)
  const normalReturnIndices = [66, 68, 70, 72, 74, 76, 78, 80];
  normalReturnIndices.forEach((orderIdx, idx) => {
    const o = orders[orderIdx];
    const retNum = idx + 5;
    const retId = `RET-${String(retNum).padStart(4, "0")}`;
    const isRejected = idx >= 6;
    if (!isRejected) {
      o.status = "RETURNED";
      o.settlement_amount = 0;
    }
    returns.push({
      return_id: retId,
      order_id: o.order_id,
      request_date: o.completed_date ?? "2026-12-12",
      reason: idx % 2 === 0 ? "damaged" : "wrong_item",
      reason_text:
        idx % 2 === 0
          ? "segel produk rusak saat pengiriman, terlampir video unboxing"
          : "varian yang dikirim berbeda dari pesanan, terlampir video",
      buyer_evidence: "video",
      refund_amount: o.item_price * o.qty,
      status: isRejected ? "REJECTED" : "REFUNDED",
      refunded_at: isRejected ? null : "2026-12-14",
      warehouse_received_at: isRejected ? null : "2026-12-16",
      condition_on_receipt: isRejected ? null : "DAMAGED",
    });
  });

  // =========================================================================
  // INJECT 2 L4 CASES (Dana tidak cair) -> orders #84, #88
  // =========================================================================
  // L4-1: Completed > 5 days ago, missing settlement completely
  {
    const o = orders[83];
    o.order_date = "2026-12-04";
    o.completed_date = "2026-12-08";
    const expectedSettle = recalcSettlement(o);
    o.settlement_amount = null;
    o.settlement_date = null;
    anomalies.push({
      id: "GT-L4-1",
      order_id: o.order_id,
      category: "L4",
      subtype: "missing_settlement",
      expected_loss: expectedSettle,
      expected_verdict: "claim",
      description: "Pesanan selesai > 5 hari namun belum ada pencairan settlement",
    });
  }
  // L4-2: Under-settled by Rp42.000 without fee explanation
  {
    const o = orders[87];
    o.order_date = "2026-12-07";
    o.completed_date = "2026-12-11";
    const expectedSettle = recalcSettlement(o);
    const shortfall = 42000;
    o.settlement_amount = expectedSettle - shortfall;
    o.settlement_date = "2026-12-13";
    anomalies.push({
      id: "GT-L4-2",
      order_id: o.order_id,
      category: "L4",
      subtype: "settlement_shortfall",
      expected_loss: shortfall,
      expected_verdict: "claim",
      description: "Nominal pencairan settlement kurang Rp42.000 tanpa komponen potongan penjelas",
    });
  }

  // =========================================================================
  // INJECT 3 TRAP CASES (Terlihat aneh tapi sebenarnya normal — uji false positive)
  // =========================================================================
  // Trap 1: Gift box with 350g actual weight but 3kg volumetric weight -> order #91
  {
    const o = orders[90];
    const courierObj = SEED_COURIER_RULES.find((c) => c.courier === o.courier)!;
    o.sku = giftBoxSku.sku;
    o.qty = 1;
    o.item_price = giftBoxSku.defaultPrice;
    const fees = computeExpectedFees(o.channel, giftBoxSku.category, o.item_price);
    const weightInfo = computeExpectedBilledWeight(giftBoxSku, 1, courierObj);
    o.admin_fee = fees.adminFee;
    o.service_fee = fees.serviceFee;
    o.payment_fee = fees.paymentFee;
    o.charged_weight_g = weightInfo.billedWeightG; // 3000g (valid volumetric!)
    o.shipping_fee_charged = weightInfo.expectedShippingFee;
    o.buyer_paid_shipping = weightInfo.expectedShippingFee;
    o.settlement_amount = recalcSettlement(o);

    traps.push({
      id: "GT-TRAP-1",
      order_id: o.order_id,
      category: "TRAP_NORMAL",
      subtype: "legitimate_volumetric_weight",
      expected_loss: 0,
      expected_verdict: "normal",
      description: "Berat aktual 500g tapi dimensi box 30x25x20 cm -> volumetrik 2.5kg (tagih 3kg sah)",
    });
  }

  // Trap 2: Tiny fee variance Rp500 (below Rp1.000 L2 threshold & Rp2.000 claim threshold) -> order #92
  {
    const o = orders[91];
    o.admin_fee += 500;
    o.settlement_amount = recalcSettlement(o);
    traps.push({
      id: "GT-TRAP-2",
      order_id: o.order_id,
      category: "TRAP_NORMAL",
      subtype: "below_threshold_rounding",
      expected_loss: 0,
      expected_verdict: "normal",
      description: "Selisih pembulatan biaya Rp500 di bawah ambang deteksi",
    });
  }

  // Trap 3: Completed only 2 days ago (2026-12-25), settlement still pending normally -> order #93
  {
    const o = orders[92];
    o.order_date = "2026-12-22";
    o.completed_date = "2026-12-25";
    o.settlement_amount = null;
    o.settlement_date = null;
    traps.push({
      id: "GT-TRAP-3",
      order_id: o.order_id,
      category: "TRAP_NORMAL",
      subtype: "within_settlement_window",
      expected_loss: 0,
      expected_verdict: "normal",
      description: "Pesanan baru selesai 2 hari lalu (masih dalam masa tunggu pencairan 5 hari)",
    });
  }

  const totalClaimableLoss = anomalies
    .filter((a) => a.expected_verdict === "claim")
    .reduce((sum, a) => sum + a.expected_loss, 0);

  return {
    orders,
    returns,
    groundTruth: {
      period: "2026-12",
      total_orders: orders.length,
      total_returns: returns.length,
      total_claimable_loss: totalClaimableLoss,
      anomalies,
      traps,
    },
  };
}
