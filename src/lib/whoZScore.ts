import {
  getLmsTable,
  INDICATOR_META,
  type GrowthIndicatorKey,
  type LmsTuple,
} from '../data/whoTables';
import type { Sex } from './ageCalculator';

export type SeverityTone = 'optimal' | 'caution' | 'critical' | 'neutral';

export interface ZScoreResult {
  indicator: GrowthIndicatorKey;
  shortLabel: string;
  label: string;
  unit: string;
  measuredValue: number;
  xValue: number; // age in months OR height in cm
  xLabel: string;
  L: number;
  M: number;
  S: number;
  sdMinus3: number;
  sdMinus2: number;
  sdMinus1: number;
  sdPlus1: number;
  sdPlus2: number;
  sdPlus3: number;
  zScore: number;
  percentile: number;
  classification: string;
  clinicalNote: string;
  tone: SeverityTone;
  flaggedExtreme: boolean;
  wasRestricted: boolean;
  sourceStandard: string;
}

export interface AnthropometricInput {
  sex: Sex;
  ageMonths: number;
  weightKg?: number;
  heightCm?: number;
  measuredPosition: 'recumbent' | 'standing';
}

export interface FullAssessmentResult {
  sex: Sex;
  ageMonths: number;
  bmi?: number;
  adjustedHeightCm: number | undefined;
  heightAdjustmentNote?: string;
  results: ZScoreResult[];
  skippedIndicators: { label: string; reason: string }[];
}

/**
 * Linear interpolation of LMS parameters between knot points in the WHO table.
 */
export function interpolateLMS(
  table: readonly LmsTuple[],
  x: number
): { L: number; M: number; S: number } | null {
  if (table.length === 0) return null;
  const minX = table[0][0];
  const maxX = table[table.length - 1][0];
  if (x < minX - 1e-6 || x > maxX + 1e-6) return null;

  const clampedX = Math.max(minX, Math.min(maxX, x));

  for (let i = 0; i < table.length - 1; i++) {
    const [x0, l0, m0, s0] = table[i];
    const [x1, l1, m1, s1] = table[i + 1];
    if (clampedX >= x0 && clampedX <= x1) {
      const span = x1 - x0;
      if (span === 0) return { L: l0, M: m0, S: s0 };
      const t = (clampedX - x0) / span;
      return {
        L: l0 + (l1 - l0) * t,
        M: m0 + (m1 - m0) * t,
        S: s0 + (s1 - s0) * t,
      };
    }
  }

  const last = table[table.length - 1];
  return { L: last[1], M: last[2], S: last[3] };
}

/**
 * Inverse LMS calculation: computes the measurement value corresponding to a target Z-score.
 */
export function valueFromZ(z: number, L: number, M: number, S: number): number {
  if (Math.abs(L) < 1e-6) {
    return M * Math.exp(S * z);
  }
  const base = 1 + L * S * z;
  if (base <= 0) return 0;
  return M * Math.pow(base, 1 / L);
}

/**
 * Standard normal cumulative distribution function Φ(z)
 * Abramowitz & Stegun formula 7.1.26 (max error < 7.5e-8).
 */
export function normalCDF(z: number): number {
  const sign = z < 0 ? -1 : 1;
  const absZ = Math.abs(z) / Math.SQRT2;

  const p = 0.3275911;
  const a1 = 0.254829592;
  const a2 = -0.284496736;
  const a3 = 1.421413741;
  const a4 = -1.453152027;
  const a5 = 1.061405429;

  const t = 1 / (1 + p * absZ);
  const erf =
    1 -
    (((((a5 * t + a4) * t + a3) * t + a2) * t + a1) * t) *
      Math.exp(-absZ * absZ);

  return 0.5 * (1 + sign * erf);
}

/**
 * Computes the WHO LMS Z-score, including WHO SD23 restricted tail adjustment
 * for weight-based indicators when |z| > 3.
 */
export function computeLmsZScore(
  y: number,
  L: number,
  M: number,
  S: number,
  restrictedTail: boolean
): { zScore: number; wasRestricted: boolean } {
  const rawZ =
    Math.abs(L) < 1e-6
      ? Math.log(y / M) / S
      : (Math.pow(y / M, L) - 1) / (L * S);

  if (!restrictedTail || (rawZ >= -3 && rawZ <= 3)) {
    return { zScore: rawZ, wasRestricted: false };
  }

  if (rawZ > 3) {
    const sd3Pos = valueFromZ(3, L, M, S);
    const sd2Pos = valueFromZ(2, L, M, S);
    const sd23Pos = sd3Pos - sd2Pos;
    if (sd23Pos > 0) {
      return { zScore: 3 + (y - sd3Pos) / sd23Pos, wasRestricted: true };
    }
  } else {
    const sd3Neg = valueFromZ(-3, L, M, S);
    const sd2Neg = valueFromZ(-2, L, M, S);
    const sd23Neg = sd2Neg - sd3Neg;
    if (sd23Neg > 0) {
      return { zScore: -3 + (y - sd3Neg) / sd23Neg, wasRestricted: true };
    }
  }

  return { zScore: rawZ, wasRestricted: false };
}

function classifyIndicator(
  indicator: GrowthIndicatorKey,
  z: number,
  ageMonths: number
): { classification: string; clinicalNote: string; tone: SeverityTone; flaggedExtreme: boolean } {
  const isOver5 = ageMonths > 60;

  if (indicator === 'wfa') {
    if (z < -3) {
      return {
        classification: 'SAM - Severe',
        clinicalNote: 'Below −3 SD (severe underweight for age). Seek medical review.',
        tone: 'critical',
        flaggedExtreme: true,
      };
    }
    if (z < -2) {
      return {
        classification: 'MAM - Moderate',
        clinicalNote: 'Between −3 SD and −2 SD (moderate underweight for age). Monitor nutrition closely.',
        tone: 'caution',
        flaggedExtreme: false,
      };
    }
    if (z > 2) {
      return {
        classification: 'High weight',
        clinicalNote: 'Above +2 SD; check weight-for-height or BMI-for-age to confirm.',
        tone: 'caution',
        flaggedExtreme: z > 3,
      };
    }
    return {
      classification: 'Normal',
      clinicalNote: 'Healthy weight range for age (−2 SD to +2 SD).',
      tone: 'optimal',
      flaggedExtreme: false,
    };
  }

  if (indicator === 'lhfa') {
    if (z < -3) {
      return {
        classification: 'Severe stunting',
        clinicalNote: 'Below −3 SD; much shorter than expected for age (long-term growth deficit).',
        tone: 'critical',
        flaggedExtreme: true,
      };
    }
    if (z < -2) {
      return {
        classification: 'Moderate stunting',
        clinicalNote: 'Between −3 SD and −2 SD; shorter than expected for age.',
        tone: 'caution',
        flaggedExtreme: false,
      };
    }
    if (z > 3) {
      return {
        classification: 'Very tall',
        clinicalNote: 'Above +3 SD; unusually tall for age.',
        tone: 'caution',
        flaggedExtreme: true,
      };
    }
    return {
      classification: 'Normal',
      clinicalNote: 'Healthy height/length range for age.',
      tone: 'optimal',
      flaggedExtreme: false,
    };
  }

  if (indicator === 'wflh') {
    if (z < -3) {
      return {
        classification: 'SAM - Severe',
        clinicalNote: 'Below −3 SD: Severe Acute Malnutrition. Seek urgent health care.',
        tone: 'critical',
        flaggedExtreme: true,
      };
    }
    if (z < -2) {
      return {
        classification: 'MAM - Moderate',
        clinicalNote: 'Between −3 SD and −2 SD: Moderate Acute Malnutrition. Support nutrition and follow up.',
        tone: 'caution',
        flaggedExtreme: false,
      };
    }
    if (z > 3) {
      return {
        classification: 'Obese',
        clinicalNote: 'Above +3 SD; very high weight for height.',
        tone: 'critical',
        flaggedExtreme: true,
      };
    }
    if (z > 2) {
      return {
        classification: 'Overweight',
        clinicalNote: 'Between +2 SD and +3 SD; above expected weight for height.',
        tone: 'caution',
        flaggedExtreme: false,
      };
    }
    if (z > 1) {
      return {
        classification: 'Risk of overweight',
        clinicalNote: 'Between +1 SD and +2 SD; keep an eye on weight trend.',
        tone: 'neutral',
        flaggedExtreme: false,
      };
    }
    return {
      classification: 'Normal',
      clinicalNote: 'Healthy weight for height/length (−2 SD to +1 SD).',
      tone: 'optimal',
      flaggedExtreme: false,
    };
  }

  // BMI-for-Age
  if (z < -3) {
    return {
      classification: 'SAM - Severe',
      clinicalNote: isOver5
        ? 'Below −3 SD: severe thinness. Seek medical care.'
        : 'Below −3 SD: Severe Acute Malnutrition. Seek urgent health care.',
      tone: 'critical',
      flaggedExtreme: true,
    };
  }
  if (z < -2) {
    return {
      classification: 'MAM - Moderate',
      clinicalNote: isOver5
        ? 'Between −3 SD and −2 SD: moderate thinness. Monitor nutrition.'
        : 'Between −3 SD and −2 SD: Moderate Acute Malnutrition. Support nutrition and follow up.',
      tone: 'caution',
      flaggedExtreme: false,
    };
  }
  if (z > (isOver5 ? 2 : 3)) {
    return {
      classification: 'Obese',
      clinicalNote: isOver5
        ? 'Above +2 SD (WHO 2007 threshold for 5–19 years).'
        : 'Above +3 SD (WHO 2006 threshold for 0–5 years).',
      tone: 'critical',
      flaggedExtreme: z > 3,
    };
  }
  if (z > (isOver5 ? 1 : 2)) {
    return {
      classification: 'Overweight',
      clinicalNote: isOver5
        ? 'Between +1 SD and +2 SD (WHO 2007 threshold for 5–19 years).'
        : 'Between +2 SD and +3 SD (WHO 2006 threshold for 0–5 years).',
      tone: 'caution',
      flaggedExtreme: false,
    };
  }
  if (!isOver5 && z > 1) {
    return {
      classification: 'Risk of overweight',
      clinicalNote: 'Between +1 SD and +2 SD; keep an eye on BMI trend.',
      tone: 'neutral',
      flaggedExtreme: false,
    };
  }
  return {
    classification: 'Normal',
    clinicalNote: isOver5
      ? 'Healthy BMI range for age (−2 SD to +1 SD).'
      : 'Healthy BMI range for age (−2 SD to +1 SD).',
    tone: 'optimal',
    flaggedExtreme: false,
  };
}

function buildResult(
  indicator: GrowthIndicatorKey,
  sex: Sex,
  measuredValue: number,
  xValue: number,
  ageMonths: number
): ZScoreResult | null {
  const meta = INDICATOR_META[indicator];
  const table = getLmsTable(indicator, sex);
  const lms = interpolateLMS(table, xValue);
  if (!lms) return null;

  const { L, M, S } = lms;
  const { zScore, wasRestricted } = computeLmsZScore(
    measuredValue,
    L,
    M,
    S,
    meta.restrictedTail
  );
  const percentile = Math.max(0.01, Math.min(99.99, normalCDF(zScore) * 100));
  const cls = classifyIndicator(indicator, zScore, ageMonths);

  const sourceStandard =
    indicator === 'wflh' || ageMonths <= 60
      ? 'WHO 2006'
      : 'WHO 2007';

  return {
    indicator,
    shortLabel: meta.shortLabel,
    label: meta.label,
    unit: meta.unit,
    measuredValue,
    xValue,
    xLabel: meta.xLabel,
    L,
    M,
    S,
    sdMinus3: valueFromZ(-3, L, M, S),
    sdMinus2: valueFromZ(-2, L, M, S),
    sdMinus1: valueFromZ(-1, L, M, S),
    sdPlus1: valueFromZ(1, L, M, S),
    sdPlus2: valueFromZ(2, L, M, S),
    sdPlus3: valueFromZ(3, L, M, S),
    zScore,
    percentile,
    classification: cls.classification,
    clinicalNote: cls.clinicalNote,
    tone: cls.tone,
    flaggedExtreme: cls.flaggedExtreme,
    wasRestricted,
    sourceStandard,
  };
}

export function evaluateGrowthAssessment(input: AnthropometricInput): FullAssessmentResult {
  const results: ZScoreResult[] = [];
  const skippedIndicators: { label: string; reason: string }[] = [];
  const { sex, ageMonths, weightKg, heightCm, measuredPosition } = input;

  // Apply official WHO 0.7 cm conversion if measurement position differs from age rule
  let adjustedHeightCm = heightCm;
  let heightAdjustmentNote: string | undefined;

  if (heightCm !== undefined && heightCm > 0) {
    if (ageMonths < 24 && measuredPosition === 'standing') {
      adjustedHeightCm = heightCm + 0.7;
      heightAdjustmentNote = 'Standing height measured under 24 mo: +0.7 cm added to convert to recumbent length.';
    } else if (ageMonths >= 24 && measuredPosition === 'recumbent') {
      adjustedHeightCm = Math.max(0, heightCm - 0.7);
      heightAdjustmentNote = 'Recumbent length measured at 24+ mo: −0.7 cm subtracted to convert to standing height.';
    }
  }

  let bmi: number | undefined;
  if (weightKg && weightKg > 0 && adjustedHeightCm && adjustedHeightCm > 0) {
    const hm = adjustedHeightCm / 100;
    bmi = weightKg / (hm * hm);
  }

  // 1. Weight-for-Age (0–120 mo)
  if (weightKg && weightKg > 0) {
    if (ageMonths >= 0 && ageMonths <= 120) {
      const r = buildResult('wfa', sex, weightKg, ageMonths, ageMonths);
      if (r) results.push(r);
    } else {
      skippedIndicators.push({
        label: 'Weight-for-Age',
        reason: 'WHO stops WFA at 10 years (120 mo); use BMI-for-Age above 10 years.',
      });
    }
  }

  // 2. Length / Height-for-Age (0–228 mo)
  if (adjustedHeightCm && adjustedHeightCm > 0) {
    if (ageMonths >= 0 && ageMonths <= 228) {
      const r = buildResult('lhfa', sex, adjustedHeightCm, ageMonths, ageMonths);
      if (r) results.push(r);
    } else {
      skippedIndicators.push({
        label: 'Length / Height-for-Age',
        reason: 'WHO reference covers 0 to 19 years (228 months).',
      });
    }
  }

  // 3. Weight-for-Length / Height (45–120 cm, 0–60 mo)
  if (weightKg && weightKg > 0 && adjustedHeightCm && adjustedHeightCm > 0) {
    if (ageMonths > 60) {
      skippedIndicators.push({
        label: 'Weight-for-Height',
        reason: 'Applicable for children 0–5 years (45–120 cm); use BMI-for-Age above 5 years.',
      });
    } else if (adjustedHeightCm < 45 || adjustedHeightCm > 120) {
      skippedIndicators.push({
        label: 'Weight-for-Length / Height',
        reason: 'WHO WFL/WFH tables cover 45.0 cm to 120.0 cm.',
      });
    } else {
      const r = buildResult('wflh', sex, weightKg, adjustedHeightCm, ageMonths);
      if (r) results.push(r);
    }
  }

  // 4. BMI-for-Age (0–228 mo)
  if (bmi && bmi > 0) {
    if (ageMonths >= 0 && ageMonths <= 228) {
      const r = buildResult('bfa', sex, bmi, ageMonths, ageMonths);
      if (r) results.push(r);
    } else {
      skippedIndicators.push({
        label: 'BMI-for-Age',
        reason: 'WHO reference covers 0 to 19 years (228 months).',
      });
    }
  }

  return {
    sex,
    ageMonths,
    bmi,
    adjustedHeightCm,
    heightAdjustmentNote,
    results,
    skippedIndicators,
  };
}

export function formatZScore(z: number): string {
  const rounded = Math.round(z * 100) / 100;
  return `${rounded > 0 ? '+' : ''}${rounded.toFixed(2)}`;
}

export function formatPercentile(p: number): string {
  if (p < 0.1) return '<0.1st';
  if (p > 99.9) return '>99.9th';
  const rounded = p.toFixed(1);
  const intPart = Math.floor(Number(rounded));
  const lastTwo = intPart % 100;
  let suffix = 'th';
  if (lastTwo < 11 || lastTwo > 13) {
    if (intPart % 10 === 1) suffix = 'st';
    else if (intPart % 10 === 2) suffix = 'nd';
    else if (intPart % 10 === 3) suffix = 'rd';
  }
  return `${rounded}${suffix}`;
}
