const { queryOne } = require('../config/database');
const AppError = require('../utils/errors');
const { parseJsonField } = require('../utils/response');

function roundMoney(val) {
  return Math.round((Number(val) + Number.EPSILON) * 100) / 100;
}

function isDateActive(validUntil) {
  if (!validUntil) return true;
  return new Date(validUntil).getTime() >= Date.now();
}

async function computePriceBreakdown({ course, batch = null, couponCode = null, conn = null }) {
  const execOne = async (sql, params) => {
    if (conn) {
      const [rows] = await conn.execute(sql, params);
      return rows[0] || null;
    }
    return queryOne(sql, params);
  };

  const currency = (batch && batch.currency) || course.currency || 'INR';
  const taxRate = Number(
    batch && batch.tax_rate !== null && batch.tax_rate !== undefined
      ? batch.tax_rate
      : course.tax_rate || 0
  );
  const registrationFee = Number(
    batch && batch.registration_fee !== null && batch.registration_fee !== undefined
      ? batch.registration_fee
      : course.registration_fee || 0
  );
  const installmentOptions = parseJsonField(
    (batch && batch.installment_options) || course.installment_options,
    []
  );

  const hasBatchFee = batch && batch.batch_fee !== null && batch.batch_fee !== undefined;
  const basePrice = Number(hasBatchFee ? batch.batch_fee : course.standard_price || 0);

  let earlyBirdApplied = false;
  let discountedPrice = basePrice;
  let discountAmount = 0;

  if (
    batch &&
    batch.early_bird_price !== null &&
    batch.early_bird_price !== undefined &&
    isDateActive(batch.early_bird_valid_until) &&
    Number(batch.early_bird_price) < basePrice
  ) {
    earlyBirdApplied = true;
    discountedPrice = Number(batch.early_bird_price);
    discountAmount = roundMoney(basePrice - discountedPrice);
  } else {
    const useBatchDisc =
      batch &&
      (hasBatchFee ||
        Number(batch.discount_amount || 0) > 0 ||
        Number(batch.discount_percentage || 0) > 0);
    const offerValidUntil = useBatchDisc ? batch.offer_valid_until : course.offer_valid_until;

    if (isDateActive(offerValidUntil)) {
      const flat = Number(useBatchDisc ? batch.discount_amount : course.discount_amount || 0);
      const pct = Number(useBatchDisc ? batch.discount_percentage : course.discount_percentage || 0);
      const rawDisc = flat + basePrice * (pct / 100);
      discountAmount = roundMoney(Math.min(rawDisc, basePrice));
      discountedPrice = roundMoney(Math.max(basePrice - discountAmount, 0));
    }
  }

  let coupon = null;
  let couponDiscount = 0;

  if (couponCode && String(couponCode).trim()) {
    const code = String(couponCode).trim().toUpperCase();
    const sql = conn
      ? 'SELECT * FROM coupons WHERE UPPER(code) = ? AND deleted_at IS NULL FOR UPDATE'
      : 'SELECT * FROM coupons WHERE UPPER(code) = ? AND deleted_at IS NULL';
    coupon = await execOne(sql, [code]);

    if (!coupon || !coupon.is_active) {
      throw AppError.badRequest('Invalid or inactive coupon code');
    }
    const now = Date.now();
    if (coupon.valid_from && new Date(coupon.valid_from).getTime() > now) {
      throw AppError.badRequest('Coupon is not yet active');
    }
    if (coupon.valid_until && new Date(coupon.valid_until).getTime() < now) {
      throw AppError.badRequest('Coupon has expired');
    }
    if (coupon.max_uses !== null && coupon.used_count >= coupon.max_uses) {
      throw AppError.badRequest('Coupon usage limit reached');
    }
    if (coupon.course_id && coupon.course_id !== course.id) {
      throw AppError.badRequest('Coupon is not valid for this course');
    }
    if (coupon.batch_id && (!batch || coupon.batch_id !== batch.id)) {
      throw AppError.badRequest('Coupon is not valid for this batch');
    }
    if (discountedPrice < Number(coupon.min_order_amount || 0)) {
      throw AppError.badRequest(
        `Minimum order amount of ${coupon.min_order_amount} required for this coupon`
      );
    }

    if (coupon.discount_type === 'percentage') {
      couponDiscount = discountedPrice * (Number(coupon.discount_value) / 100);
    } else {
      couponDiscount = Number(coupon.discount_value);
    }

    if (coupon.max_discount_amount !== null && coupon.max_discount_amount !== undefined) {
      couponDiscount = Math.min(couponDiscount, Number(coupon.max_discount_amount));
    }
    couponDiscount = roundMoney(Math.min(couponDiscount, discountedPrice));
  }

  const taxableSubtotal = roundMoney(Math.max(discountedPrice - couponDiscount, 0) + registrationFee);
  const taxAmount = roundMoney(taxableSubtotal * (taxRate / 100));
  const finalPayable = roundMoney(taxableSubtotal + taxAmount);

  return {
    currency,
    base_price: roundMoney(basePrice),
    discount_amount: discountAmount,
    discounted_price: discountedPrice,
    early_bird_applied: earlyBirdApplied,
    coupon_id: coupon ? coupon.id : null,
    coupon_code: coupon ? coupon.code : null,
    coupon_discount: couponDiscount,
    registration_fee: roundMoney(registrationFee),
    tax_rate: taxRate,
    tax_amount: taxAmount,
    final_payable: finalPayable,
    installment_options: installmentOptions,
  };
}

module.exports = {
  computePriceBreakdown,
  roundMoney,
};
