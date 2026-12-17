export const DEFAULT_MCDM_WEIGHTS = {
  requirementMatching: 0.30,
  price: 0.25,
  quality: 0.15,
  ratings: 0.12,
  delivery: 0.10,
  warranty: 0.08,
};

export const MCDM_PRESETS = {
  balanced: {
    label: 'Balanced (ML Default)',
    description: 'Prioritizes mandatory requirements and overall value across all 6 criteria.',
    weights: { ...DEFAULT_MCDM_WEIGHTS },
  },
  lowest_price: {
    label: 'Best Price Focus',
    description: 'Emphasizes budget savings while still enforcing mandatory spec compliance.',
    weights: {
      requirementMatching: 0.25,
      price: 0.40,
      quality: 0.10,
      ratings: 0.10,
      delivery: 0.10,
      warranty: 0.05,
    },
  },
  highest_quality: {
    label: 'Quality & Warranty',
    description: 'Favors OEM quality, full spec match, verified ratings, and longer warranty.',
    weights: {
      requirementMatching: 0.32,
      price: 0.12,
      quality: 0.24,
      ratings: 0.14,
      delivery: 0.06,
      warranty: 0.12,
    },
  },
  fastest_delivery: {
    label: 'Fastest Delivery',
    description: 'Prioritizes rapid fulfillment ahead of deadline alongside compliance.',
    weights: {
      requirementMatching: 0.28,
      price: 0.18,
      quality: 0.12,
      ratings: 0.10,
      delivery: 0.27,
      warranty: 0.05,
    },
  },
};

const round1 = (num) => Math.round(num * 10) / 10;
const clamp = (num, min = 0, max = 100) => Math.min(max, Math.max(min, num));

/**
 * Normalizes custom or preset MCDM weights so they sum to 1.0.
 */
export const resolveWeights = (mode = 'balanced', customWeights = null) => {
  const base = MCDM_PRESETS[mode]?.weights || DEFAULT_MCDM_WEIGHTS;
  if (!customWeights || typeof customWeights !== 'object') {
    return { ...base };
  }

  const keys = Object.keys(DEFAULT_MCDM_WEIGHTS);
  const raw = {};
  let sum = 0;

  for (const key of keys) {
    const val = Number(customWeights[key]);
    const sanitized = Number.isFinite(val) && val >= 0 ? val : base[key];
    raw[key] = sanitized;
    sum += sanitized;
  }

  if (sum <= 0) {
    return { ...base };
  }

  const normalized = {};
  for (const key of keys) {
    normalized[key] = raw[key] / sum;
  }
  return normalized;
};

/**
 * Extracts warranty duration in months from explicit field, specs, or proposal text
 * so legacy bids in MongoDB are scored accurately alongside new bids.
 */
export const extractWarrantyMonths = (bid) => {
  const explicit = Number(bid?.warrantyMonths);
  if (Number.isFinite(explicit) && explicit > 0) {
    return explicit;
  }

  const specTexts = [
    ...(bid?.specsCompliance || []).filter((s) => s.satisfied).map((s) => s.spec || ''),
    ...(bid?.preferredOffered || []).filter((p) => p.included).map((p) => p.spec || ''),
    bid?.proposalMessage || '',
  ].join(' ');

  const yearMatch = specTexts.match(/(\d+(?:\.\d+)?)\s*[- ]?(?:year|yr)s?\s*(?:oem\s*)?warranty/i);
  if (yearMatch) {
    return Math.round(parseFloat(yearMatch[1]) * 12);
  }

  const monthMatch = specTexts.match(/(\d+)\s*[- ]?(?:month|mo)s?\s*(?:oem\s*)?warranty/i);
  if (monthMatch) {
    return parseInt(monthMatch[1], 10);
  }

  if (/warranty/i.test(specTexts)) {
    return 12;
  }

  return 0;
};

/**
 * Infers product condition quality score from explicit field or proposal/specs signals.
 */
const inferConditionProfile = (bid) => {
  if (bid?.productCondition === 'Brand New / OEM') {
    return { label: 'Brand New / OEM', score: 100 };
  }
  if (bid?.productCondition === 'Certified Refurbished') {
    return { label: 'Certified Refurbished', score: 78 };
  }
  if (bid?.productCondition === 'Standard') {
    return { label: 'Standard', score: 70 };
  }

  const combined = [
    ...(bid?.specsCompliance || []).filter((s) => s.satisfied).map((s) => s.spec || ''),
    bid?.proposalMessage || '',
  ]
    .join(' ')
    .toLowerCase();

  if (/refurbished|used|second\s*hand/.test(combined)) {
    return { label: 'Certified Refurbished', score: 78 };
  }
  if (/brand\s*new|sealed|oem|genuine|original/.test(combined)) {
    return { label: 'Brand New / OEM', score: 100 };
  }
  return { label: 'Brand New / OEM', score: 90 };
};

/**
 * Ranks competing bids for a buyer request using an explainable MCDM model.
 *
 * @param {Object} request - Mongoose Request document or plain object
 * @param {Array} bids - Populated Bid documents for the request
 * @param {Map|Object} sellerStatsMap - Historical seller stats keyed by sellerId string
 * @param {Object} options - { mode, customWeights }
 */
export const rankSellersWithMCDM = (request, bids = [], sellerStatsMap = {}, options = {}) => {
  const mode = MCDM_PRESETS[options.mode] ? options.mode : 'balanced';
  const weights = resolveWeights(mode, options.customWeights);

  if (!Array.isArray(bids) || bids.length === 0) {
    return {
      mode,
      weights,
      modelInfo: {
        algorithm: 'Weighted Multi-Criteria Decision Making (MCDM) with Mandatory Compliance Gate',
        criteriaCount: 6,
        totalBidsEvaluated: 0,
      },
      rankedSellers: [],
      summary: {
        bestValueBidId: null,
        averageScore: 0,
        lowestBidAmount: 0,
        fastestDeliveryDays: 0,
        compliantSellersCount: 0,
      },
    };
  }

  const prices = bids.map((b) => Number(b.bidAmount) || 0).filter((p) => p > 0);
  const deliveries = bids.map((b) => Number(b.deliveryTime) || 1);
  const minPrice = prices.length ? Math.min(...prices) : 0;
  const maxPrice = prices.length ? Math.max(...prices) : 0;
  const minDelivery = Math.min(...deliveries);
  const maxDelivery = Math.max(...deliveries);

  const budget = Number(request?.budget) || maxPrice || 1;
  const deadlineMs = request?.deadline ? new Date(request.deadline).getTime() : Date.now() + 7 * 86400000;
  const daysToDeadline = Math.max(1, Math.ceil((deadlineMs - Date.now()) / 86400000));

  const totalMandatory = request?.mandatorySpecs?.length || 0;
  const totalPreferred = request?.preferredSpecs?.length || 0;

  const scored = bids.map((bidObj) => {
    const bid = typeof bidObj.toObject === 'function' ? bidObj.toObject() : bidObj;
    const seller = bid.seller || {};
    const sellerId = String(seller._id || seller || '');
    const hist =
      sellerStatsMap instanceof Map
        ? sellerStatsMap.get(sellerId) || {}
        : sellerStatsMap[sellerId] || {};

    const bidAmount = Number(bid.bidAmount) || 0;
    const deliveryTime = Math.max(1, Number(bid.deliveryTime) || 1);
    const warrantyMonths = extractWarrantyMonths(bid);
    const condition = inferConditionProfile(bid);

    // 1. Requirement Matching (Mandatory prioritized 80/20 over preferred)
    const satisfiedMandatory = (bid.specsCompliance || []).filter((s) => s.satisfied).length;
    const includedPreferred = (bid.preferredOffered || []).filter((p) => p.included).length;

    const mandatoryRatio = totalMandatory > 0 ? clamp(satisfiedMandatory / totalMandatory, 0, 1) : 1;
    const preferredRatio = totalPreferred > 0 ? clamp(includedPreferred / totalPreferred, 0, 1) : 1;

    let requirementScore = 100;
    if (totalMandatory > 0 && totalPreferred > 0) {
      requirementScore = (mandatoryRatio * 0.8 + preferredRatio * 0.2) * 100;
    } else if (totalMandatory > 0) {
      requirementScore = mandatoryRatio * 100;
    } else if (totalPreferred > 0) {
      requirementScore = (0.7 + preferredRatio * 0.3) * 100;
    }

    // Mandatory Priority Gate: missing mandatory requirements incurs a multiplicative penalty
    const mandatoryGateMultiplier =
      totalMandatory > 0 && mandatoryRatio < 1 ? 0.65 + 0.35 * mandatoryRatio : 1;

    // 2. Price Competitiveness (60% budget fit + 40% peer comparison)
    let budgetFitScore = 80;
    if (budget > 0 && bidAmount > 0) {
      if (bidAmount <= budget) {
        const savingsRatio = (budget - bidAmount) / budget;
        budgetFitScore = 80 + Math.min(20, savingsRatio * 50);
      } else {
        const overRatio = (bidAmount - budget) / budget;
        budgetFitScore = Math.max(10, 80 - overRatio * 120);
      }
    }
    const peerPriceScore =
      maxPrice > minPrice ? ((maxPrice - bidAmount) / (maxPrice - minPrice)) * 100 : 90;
    const priceScore = clamp(budgetFitScore * 0.6 + peerPriceScore * 0.4);

    // 3. Product Quality (condition + QARM spec score + proposal detail)
    const qarmScore = Number.isFinite(Number(bid.qualityScore))
      ? Number(bid.qualityScore)
      : requirementScore;
    const msgLen = (bid.proposalMessage || '').trim().length;
    const proposalClarityScore = msgLen >= 100 ? 100 : msgLen >= 40 ? 85 : msgLen >= 15 ? 70 : 55;
    const qualityScore = clamp(
      condition.score * 0.4 + qarmScore * 0.4 + proposalClarityScore * 0.2
    );

    // 4. Seller Ratings & Historical Confidence (Bayesian smoothing)
    const rawRating = clamp(Number(seller.rating) || 5.0, 0, 5);
    const completedOrders = Number(hist.completedOrders) || 0;
    const acceptedOrders = Number(hist.acceptedOrders) || 0;
    const totalSellerBids = Number(hist.totalBids) || 0;
    const bayesianRating =
      (rawRating * (completedOrders + 2) + 4.2 * 3) / (completedOrders + 5);
    const proBonus = seller.tier === 'Pro' ? 4 : 0;
    const ratingsScore = clamp((bayesianRating / 5) * 100 + proBonus);

    // 5. Delivery Time (55% deadline fit + 45% peer speed)
    let deadlineFitScore = 85;
    if (deliveryTime <= Math.max(1, Math.floor(daysToDeadline * 0.5))) {
      deadlineFitScore = 100;
    } else if (deliveryTime <= daysToDeadline) {
      const ratio = deliveryTime / daysToDeadline;
      deadlineFitScore = 100 - (ratio - 0.5) * 50;
    } else {
      const overDaysRatio = (deliveryTime - daysToDeadline) / daysToDeadline;
      deadlineFitScore = Math.max(15, 75 - overDaysRatio * 60);
    }
    const peerDeliveryScore =
      maxDelivery > minDelivery
        ? ((maxDelivery - deliveryTime) / (maxDelivery - minDelivery)) * 100
        : 90;
    const deliveryScore = clamp(deadlineFitScore * 0.55 + peerDeliveryScore * 0.45);

    // 6. Warranty Coverage (0 months -> 20 base, 12m -> ~62.5, 24m+ -> 100)
    const warrantyScore =
      warrantyMonths > 0 ? clamp(25 + (Math.min(warrantyMonths, 24) / 24) * 75) : 20;

    const parameterScores = {
      requirementMatching: round1(requirementScore),
      price: round1(priceScore),
      quality: round1(qualityScore),
      ratings: round1(ratingsScore),
      delivery: round1(deliveryScore),
      warranty: round1(warrantyScore),
    };

    const weightedContributions = {
      requirementMatching: round1(parameterScores.requirementMatching * weights.requirementMatching),
      price: round1(parameterScores.price * weights.price),
      quality: round1(parameterScores.quality * weights.quality),
      ratings: round1(parameterScores.ratings * weights.ratings),
      delivery: round1(parameterScores.delivery * weights.delivery),
      warranty: round1(parameterScores.warranty * weights.warranty),
    };

    const rawWeightedSum =
      weightedContributions.requirementMatching +
      weightedContributions.price +
      weightedContributions.quality +
      weightedContributions.ratings +
      weightedContributions.delivery +
      weightedContributions.warranty;

    const finalScore = round1(clamp(rawWeightedSum * mandatoryGateMultiplier));

    return {
      bid,
      bidId: String(bid._id),
      sellerId,
      bidAmount,
      deliveryTime,
      warrantyMonths,
      productCondition: condition.label,
      mandatoryCompliance: {
        satisfied: satisfiedMandatory,
        total: totalMandatory,
        ratio: round1(mandatoryRatio * 100),
        penaltyApplied: mandatoryGateMultiplier < 1,
        penaltyFactor: round1(mandatoryGateMultiplier * 100),
      },
      preferredCompliance: {
        included: includedPreferred,
        total: totalPreferred,
        ratio: round1(preferredRatio * 100),
      },
      sellerMetrics: {
        rating: round1(rawRating),
        bayesianRating: round1(bayesianRating),
        completedOrders,
        acceptedOrders,
        totalBids: totalSellerBids,
        tier: seller.tier || 'Free',
      },
      parameterScores,
      weightedContributions,
      finalScore,
    };
  });

  // Sort from best to worst using ML finalScore, then mandatory match, price, delivery
  scored.sort((a, b) => {
    if (b.finalScore !== a.finalScore) return b.finalScore - a.finalScore;
    if (b.mandatoryCompliance.ratio !== a.mandatoryCompliance.ratio) {
      return b.mandatoryCompliance.ratio - a.mandatoryCompliance.ratio;
    }
    if (a.bidAmount !== b.bidAmount) return a.bidAmount - b.bidAmount;
    return a.deliveryTime - b.deliveryTime;
  });

  const maxWarranty = Math.max(...scored.map((s) => s.warrantyMonths));
  const maxRating = Math.max(...scored.map((s) => s.sellerMetrics.rating));

  const rankedSellers = scored.map((entry, idx) => {
    const rank = idx + 1;
    const isBestValue = rank === 1;
    const badges = [];

    if (isBestValue) badges.push('Best Value');
    if (entry.mandatoryCompliance.total > 0 && entry.mandatoryCompliance.ratio === 100) {
      badges.push('100% Spec Match');
    } else if (entry.mandatoryCompliance.total > 0 && entry.mandatoryCompliance.ratio < 100) {
      badges.push('Missing Mandatory');
    }
    if (entry.bidAmount === minPrice && bids.length > 1) badges.push('Lowest Price');
    if (entry.deliveryTime === minDelivery && bids.length > 1) badges.push('Fastest Delivery');
    if (entry.warrantyMonths > 0 && entry.warrantyMonths === maxWarranty && bids.length > 1) {
      badges.push('Best Warranty');
    }
    if (entry.sellerMetrics.rating === maxRating && entry.sellerMetrics.rating >= 4.5 && bids.length > 1) {
      badges.push('Top Rated');
    }
    if (entry.sellerMetrics.tier === 'Pro') badges.push('Pro Seller');

    const strengths = [];
    const tradeoffs = [];
    const explanation = [];

    // Build transparent ranking explanation
    if (entry.mandatoryCompliance.total > 0) {
      if (entry.mandatoryCompliance.ratio === 100) {
        const msg = `Satisfied all ${entry.mandatoryCompliance.satisfied}/${entry.mandatoryCompliance.total} mandatory requirements (+${entry.weightedContributions.requirementMatching} pts).`;
        strengths.push(msg);
        explanation.push(msg);
      } else {
        const msg = `Only ${entry.mandatoryCompliance.satisfied}/${entry.mandatoryCompliance.total} mandatory specs met — mandatory compliance penalty applied (${entry.mandatoryCompliance.penaltyFactor}% gate).`;
        tradeoffs.push(msg);
        explanation.push(msg);
      }
    } else {
      explanation.push(
        `Requirement alignment scored ${entry.parameterScores.requirementMatching}/100 (+${entry.weightedContributions.requirementMatching} pts).`
      );
    }

    if (budget > 0) {
      const diff = budget - entry.bidAmount;
      if (diff >= 0) {
        const msg = `Quoted ₹${entry.bidAmount.toLocaleString()} (₹${diff.toLocaleString()} within your ₹${budget.toLocaleString()} budget; Price score ${entry.parameterScores.price}/100).`;
        strengths.push(msg);
        explanation.push(msg);
      } else {
        const msg = `Quoted ₹${entry.bidAmount.toLocaleString()}, which is ₹${Math.abs(diff).toLocaleString()} above budget (Price score ${entry.parameterScores.price}/100).`;
        tradeoffs.push(msg);
        explanation.push(msg);
      }
    }

    explanation.push(
      `Product quality (${entry.productCondition}) scored ${entry.parameterScores.quality}/100; seller rating ${entry.sellerMetrics.rating}/5 (${entry.sellerMetrics.completedOrders} completed orders) scored ${entry.parameterScores.ratings}/100.`
    );

    if (entry.deliveryTime === minDelivery) {
      strengths.push(`Fastest delivery timeline at ${entry.deliveryTime} day(s).`);
    } else if (entry.deliveryTime > daysToDeadline) {
      tradeoffs.push(`Delivery (${entry.deliveryTime} days) exceeds target deadline (${daysToDeadline} days left).`);
    }

    if (entry.warrantyMonths > 0) {
      strengths.push(`Includes ${entry.warrantyMonths}-month warranty coverage.`);
    } else {
      tradeoffs.push('No explicit warranty period specified.');
    }

    explanation.push(
      `Delivery in ${entry.deliveryTime} day(s) (${entry.parameterScores.delivery}/100) and ${
        entry.warrantyMonths > 0 ? `${entry.warrantyMonths}-month warranty` : 'no warranty'
      } (${entry.parameterScores.warranty}/100).`
    );

    return {
      ...entry,
      rank,
      isBestValue,
      badges,
      strengths,
      tradeoffs,
      explanation,
    };
  });

  const avgScore =
    rankedSellers.reduce((acc, s) => acc + s.finalScore, 0) / rankedSellers.length;

  return {
    mode,
    weights,
    modelInfo: {
      algorithm: 'Weighted Multi-Criteria Decision Making (MCDM) with Mandatory Compliance Gate',
      criteriaCount: 6,
      totalBidsEvaluated: rankedSellers.length,
    },
    rankedSellers,
    summary: {
      bestValueBidId: rankedSellers[0]?.bidId || null,
      averageScore: round1(avgScore),
      lowestBidAmount: minPrice,
      fastestDeliveryDays: minDelivery,
      compliantSellersCount: rankedSellers.filter(
        (s) => s.mandatoryCompliance.total === 0 || s.mandatoryCompliance.ratio === 100
      ).length,
    },
  };
};
