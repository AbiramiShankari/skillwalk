use chrono::{DateTime, Utc};
use rust_decimal::Decimal;
use serde::{Deserialize, Serialize};
use utoipa::ToSchema;
use uuid::Uuid;

use crate::{
    errors::{AppError, AppResult},
    models::{Batch, Coupon, Course},
    utils::round_money,
};

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct PriceBreakdown {
    pub original_price: Decimal,
    pub discounted_price: Decimal,
    pub course_or_batch_discount: Decimal,
    pub coupon_discount: Decimal,
    pub registration_fee: Decimal,
    pub tax_rate: Decimal,
    pub tax_amount: Decimal,
    pub final_payable: Decimal,
    pub currency: String,
    pub early_bird_applied: bool,
    pub offer_label: Option<String>,
    pub coupon_code: Option<String>,
    pub coupon_id: Option<Uuid>,
    pub installment_options: serde_json::Value,
}

/// Computes authoritative pricing on the backend.
/// Never accepts or trusts client-supplied totals or discounts.
pub fn compute_price_breakdown(
    course: &Course,
    batch: Option<&Batch>,
    coupon: Option<&Coupon>,
    now: DateTime<Utc>,
) -> AppResult<PriceBreakdown> {
    let currency = batch
        .and_then(|b| b.currency.as_deref())
        .unwrap_or(&course.currency)
        .to_string();

    let tax_rate = batch
        .and_then(|b| b.tax_rate)
        .unwrap_or(course.tax_rate);

    let registration_fee = batch
        .and_then(|b| b.registration_fee)
        .unwrap_or(course.registration_fee);

    let installment_options = batch
        .and_then(|b| b.installment_options.clone())
        .unwrap_or_else(|| course.installment_options.clone());

    let (base_price, disc_amount, disc_pct, offer_title, offer_valid_until, early_bird_price, early_bird_until) =
        if let Some(b) = batch {
            (
                b.batch_fee.unwrap_or(course.standard_price),
                if b.batch_fee.is_some() || b.discount_amount > Decimal::ZERO || b.discount_percentage > Decimal::ZERO {
                    b.discount_amount
                } else {
                    course.discount_amount
                },
                if b.batch_fee.is_some() || b.discount_amount > Decimal::ZERO || b.discount_percentage > Decimal::ZERO {
                    b.discount_percentage
                } else {
                    course.discount_percentage
                },
                b.offer_title.clone().or_else(|| course.offer_title.clone()),
                b.offer_valid_until.or(course.offer_valid_until),
                b.early_bird_price,
                b.early_bird_valid_until,
            )
        } else {
            (
                course.standard_price,
                course.discount_amount,
                course.discount_percentage,
                course.offer_title.clone(),
                course.offer_valid_until,
                None,
                None,
            )
        };

    let offer_active = offer_valid_until.map(|d| d >= now).unwrap_or(true);
    let early_bird_active = match (early_bird_price, early_bird_until) {
        (Some(_), Some(until)) => until >= now,
        (Some(_), None) => true,
        _ => false,
    };

    let mut effective_after_offer = base_price;
    let mut early_bird_applied = false;
    let mut offer_label = None;

    if early_bird_active {
        if let Some(eb_price) = early_bird_price {
            if eb_price < effective_after_offer {
                effective_after_offer = eb_price;
                early_bird_applied = true;
                offer_label = Some("Early-Bird Offer".to_string());
            }
        }
    }

    if !early_bird_applied && offer_active {
        let pct_discount = if disc_pct > Decimal::ZERO {
            base_price * (disc_pct / Decimal::from(100))
        } else {
            Decimal::ZERO
        };
        let combined = disc_amount + pct_discount;
        if combined > Decimal::ZERO {
            effective_after_offer = (base_price - combined).max(Decimal::ZERO);
            offer_label = offer_title;
        }
    }

    let course_or_batch_discount = round_money((base_price - effective_after_offer).max(Decimal::ZERO));
    let discounted_price = round_money(effective_after_offer);

    let mut coupon_discount = Decimal::ZERO;
    let mut applied_coupon_code = None;
    let mut applied_coupon_id = None;

    if let Some(c) = coupon {
        if !c.is_active {
            return Err(AppError::BadRequest("Coupon is no longer active".to_string()));
        }
        if c.valid_from > now {
            return Err(AppError::BadRequest("Coupon is not yet valid".to_string()));
        }
        if let Some(until) = c.valid_until {
            if until < now {
                return Err(AppError::BadRequest("Coupon has expired".to_string()));
            }
        }
        if let Some(max_uses) = c.max_uses {
            if c.used_count >= max_uses {
                return Err(AppError::BadRequest("Coupon usage limit reached".to_string()));
            }
        }
        if let Some(target_course) = c.course_id {
            if target_course != course.id {
                return Err(AppError::BadRequest("Coupon is not valid for this course".to_string()));
            }
        }
        if let Some(target_batch) = c.batch_id {
            match batch {
                Some(b) if b.id == target_batch => {}
                _ => return Err(AppError::BadRequest("Coupon is not valid for this batch".to_string())),
            }
        }
        if discounted_price < c.min_order_amount {
            return Err(AppError::BadRequest(format!(
                "Minimum course fee of {} {} required for this coupon",
                c.min_order_amount, currency
            )));
        }

        let raw_coupon_disc = match c.discount_type.as_str() {
            "percentage" => discounted_price * (c.discount_value / Decimal::from(100)),
            "fixed" => c.discount_value,
            _ => Decimal::ZERO,
        };
        let capped = match c.max_discount_amount {
            Some(max_d) => raw_coupon_disc.min(max_d),
            None => raw_coupon_disc,
        };
        coupon_discount = round_money(capped.min(discounted_price));
        applied_coupon_code = Some(c.code.clone());
        applied_coupon_id = Some(c.id);
    }

    let taxable_subtotal = (discounted_price - coupon_discount).max(Decimal::ZERO) + registration_fee;
    let tax_amount = round_money(taxable_subtotal * (tax_rate / Decimal::from(100)));
    let final_payable = round_money(taxable_subtotal + tax_amount);

    Ok(PriceBreakdown {
        original_price: round_money(base_price),
        discounted_price,
        course_or_batch_discount,
        coupon_discount,
        registration_fee: round_money(registration_fee),
        tax_rate,
        tax_amount,
        final_payable,
        currency,
        early_bird_applied,
        offer_label,
        coupon_code: applied_coupon_code,
        coupon_id: applied_coupon_id,
        installment_options,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::Duration;
    use serde_json::json;

    fn sample_course() -> Course {
        let now = Utc::now();
        Course {
            id: Uuid::new_v4(),
            category_id: None,
            name: "Full Stack Engineering".to_string(),
            slug: "full-stack-engineering".to_string(),
            short_description: "Short".to_string(),
            full_description: "Full".to_string(),
            target_audience: "graduates".to_string(),
            level: "intermediate".to_string(),
            duration_label: "16 Weeks".to_string(),
            duration_hours: 160,
            learning_mode: "hybrid".to_string(),
            language: "English".to_string(),
            thumbnail_url: None,
            banner_url: None,
            learning_outcomes: json!([]),
            prerequisites: json!([]),
            eligibility: None,
            certificate_available: true,
            is_featured: true,
            status: "published".to_string(),
            seo_title: None,
            seo_description: None,
            standard_price: Decimal::from(20000),
            discount_amount: Decimal::from(2000),
            discount_percentage: Decimal::ZERO,
            registration_fee: Decimal::from(1000),
            installment_options: json!([]),
            currency: "INR".to_string(),
            tax_rate: Decimal::from(18),
            offer_title: Some("Launch Discount".to_string()),
            offer_valid_until: Some(now + Duration::days(10)),
            published_at: Some(now),
            created_by: None,
            created_at: now,
            updated_at: now,
        }
    }

    #[test]
    fn calculates_course_discount_tax_and_coupon() {
        let now = Utc::now();
        let course = sample_course();
        let coupon = Coupon {
            id: Uuid::new_v4(),
            code: "SKILL10".to_string(),
            description: None,
            discount_type: "percentage".to_string(),
            discount_value: Decimal::from(10),
            max_discount_amount: Some(Decimal::from(1500)),
            min_order_amount: Decimal::from(5000),
            course_id: None,
            batch_id: None,
            max_uses: Some(50),
            used_count: 1,
            valid_from: now - Duration::days(1),
            valid_until: Some(now + Duration::days(5)),
            is_active: true,
            created_at: now,
            updated_at: now,
        };

        let breakdown = compute_price_breakdown(&course, None, Some(&coupon), now).unwrap();
        // 20000 - 2000 = 18000; 10% coupon = 1800 capped at 1500 => 16500 + 1000 reg = 17500; 18% tax = 3150; total = 20650
        assert_eq!(breakdown.original_price, Decimal::from(20000));
        assert_eq!(breakdown.discounted_price, Decimal::from(18000));
        assert_eq!(breakdown.coupon_discount, Decimal::from(1500));
        assert_eq!(breakdown.tax_amount, Decimal::from(3150));
        assert_eq!(breakdown.final_payable, Decimal::from(20650));
    }
}
