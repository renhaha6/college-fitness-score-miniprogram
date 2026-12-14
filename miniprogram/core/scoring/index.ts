import {
  ALL_STANDARD_ITEM_KEYS,
  BmiCategory,
  Gender,
  GradeGroup,
  GradeLevel,
  MOE_2014_UNIVERSITY_STANDARD,
  ScoringStandardData,
  StandardItemKey,
  getDemographicKey,
  getItemDisplayName,
} from '../../data/standards/index';
import {
  FieldStatus,
  RawFitnessInput,
  roundTo,
  validateEndurance,
  validateHeight,
  validateRun50m,
  validateSitAndReach,
  validateStandingLongJump,
  validateStrength,
  validateVitalCapacity,
  validateWeight,
} from '../validation/index';

export interface BmiEvaluation {
  rawBmi: number;
  roundedBmi: number;
  category: BmiCategory;
  categoryLabel: string;
  score: number;
}

export interface ItemScoreDetail {
  key: StandardItemKey;
  name: string;
  weight: number;
  status: FieldStatus;
  rawValue?: number;
  normalizedValue?: number;
  /** BMI 分类或单项等级 */
  categoryLabel?: string;
  bmiCategory?: BmiCategory;
  standardScore: number;
  weightedScore: number;
  bonusScore: number;
  totalContribution: number;
  level?: GradeLevel;
  levelLabel?: string;
  nextTierScore?: number;
  nextTierThreshold?: number;
  error?: string;
  warning?: string;
}

export interface NextGradeGap {
  targetLevel: GradeLevel | 'full_standard' | 'full_total';
  targetLabel: string;
  targetScore: number;
  gap: number;
}

export interface FitnessScoreResult {
  standardId: string;
  standardVersion: string;
  gender: Gender;
  gradeGroup: GradeGroup;
  /** 仅当全部 7 项均有效填报时为 true；未填满时不得将累计分冒充最终总分 */
  isComplete: boolean;
  hasInvalidInput: boolean;
  testedCount: number;
  totalItemCount: number;
  missingItems: StandardItemKey[];
  invalidItems: StandardItemKey[];
  bmi?: BmiEvaluation;
  items: Record<StandardItemKey, ItemScoreDetail>;
  itemList: ItemScoreDetail[];
  /** 已测项目精确标准分贡献之和（未舍入，最多 2 位小数） */
  standardScoreRaw: number;
  /** 展示用标准分（上限 100，保留 1 位小数） */
  standardScore: number;
  /** 附加分（上限 20，整数） */
  bonusScore: number;
  /** 未舍入总分（标准分 + 附加分，上限 120） */
  totalScoreRaw: number;
  /** 最终展示用总分（或已测累计分），上限 120，保留 1 位小数 */
  totalScore: number;
  /** 仅 isComplete 为 true 时评定正式等级 */
  grade?: GradeLevel;
  gradeLabel?: string;
  /** 距离下一等级/目标分差（isComplete 为 true 时基于最终总分；未完成时基于当前累计分仅作进度参考） */
  nextGrade?: NextGradeGap;
  /** 若未全部测试，剩余未测项目理论最高还可贡献的标准分与附加分 */
  remainingMaxStandard: number;
  remainingMaxBonus: number;
  maxPossibleTotal: number;
}

export function getGradeByScore(
  score: number,
  standard: ScoringStandardData = MOE_2014_UNIVERSITY_STANDARD
): { level: GradeLevel; label: string } {
  const rounded = roundTo(score, 1);
  for (const rule of standard.gradeThresholds) {
    if (rounded >= rule.minScore) {
      return { level: rule.level, label: rule.label };
    }
  }
  return { level: 'fail', label: '不及格' };
}

export function getNextGradeGap(
  score: number,
  standard: ScoringStandardData = MOE_2014_UNIVERSITY_STANDARD
): NextGradeGap | undefined {
  const rounded = roundTo(score, 1);
  if (rounded < 60) {
    return {
      targetLevel: 'pass',
      targetLabel: '及格（60分）',
      targetScore: 60,
      gap: roundTo(60 - rounded, 1),
    };
  }
  if (rounded < 80) {
    return {
      targetLevel: 'good',
      targetLabel: '良好（80分）',
      targetScore: 80,
      gap: roundTo(80 - rounded, 1),
    };
  }
  if (rounded < 90) {
    return {
      targetLevel: 'excellent',
      targetLabel: '优秀（90分）',
      targetScore: 90,
      gap: roundTo(90 - rounded, 1),
    };
  }
  if (rounded < standard.maxStandardScore) {
    return {
      targetLevel: 'full_standard',
      targetLabel: '满分标准（100分）',
      targetScore: standard.maxStandardScore,
      gap: roundTo(standard.maxStandardScore - rounded, 1),
    };
  }
  if (rounded < standard.maxTotalScore) {
    return {
      targetLevel: 'full_total',
      targetLabel: '满总分（120分）',
      targetScore: standard.maxTotalScore,
      gap: roundTo(standard.maxTotalScore - rounded, 1),
    };
  }
  return undefined;
}

/**
 * 计算并评定 BMI（按四舍五入保留 1 位小数对照国家标准档位）
 */
export function evaluateBmiValue(
  bmiRaw: number,
  gender: Gender,
  standard: ScoringStandardData = MOE_2014_UNIVERSITY_STANDARD
): BmiEvaluation {
  const roundedBmi = roundTo(bmiRaw, 1);
  const rules = standard.bmiRules[gender];

  for (const rule of rules) {
    const meetMin = rule.min === null || roundedBmi >= rule.min - 1e-9;
    const meetMax = rule.max === null || roundedBmi <= rule.max + 1e-9;
    if (meetMin && meetMax) {
      return {
        rawBmi: bmiRaw,
        roundedBmi,
        category: rule.category,
        categoryLabel: rule.label,
        score: rule.score,
      };
    }
  }

  // Fallback（正常不会触发，确保全实数覆盖）
  const fallback = rules[rules.length - 1];
  return {
    rawBmi: bmiRaw,
    roundedBmi,
    category: fallback.category,
    categoryLabel: fallback.label,
    score: fallback.score,
  };
}

export function calculateBmi(
  heightCm: number,
  weightKg: number,
  gender: Gender,
  standard: ScoringStandardData = MOE_2014_UNIVERSITY_STANDARD
): BmiEvaluation {
  const heightM = heightCm / 100;
  const rawBmi = weightKg / (heightM * heightM);
  return evaluateBmiValue(rawBmi, gender, standard);
}

/**
 * 严格按照离散评分表匹配单项标准分与附加分（绝不使用线性插值）
 */
export function scoreDiscreteItem(
  itemKey: Exclude<StandardItemKey, 'bmi'>,
  normalizedValue: number,
  gender: Gender,
  gradeGroup: GradeGroup,
  standard: ScoringStandardData = MOE_2014_UNIVERSITY_STANDARD
): {
  standardScore: number;
  bonusScore: number;
  nextTierScore?: number;
  nextTierThreshold?: number;
} {
  const demoKey = getDemographicKey(gender, gradeGroup);
  const tiers = standard.tables[demoKey][itemKey];
  const meta = standard.items[itemKey];
  const isHigherBetter = meta.direction === 'higher';

  let matchedIndex = -1;
  for (let i = 0; i < tiers.length; i++) {
    const t = tiers[i];
    const achieved = isHigherBetter
      ? normalizedValue >= t.threshold - 1e-9
      : normalizedValue <= t.threshold + 1e-9;
    if (achieved) {
      matchedIndex = i;
      break;
    }
  }

  const standardScore = matchedIndex >= 0 ? tiers[matchedIndex].score : 0;

  // 下一更高档位提示
  let nextTierScore: number | undefined;
  let nextTierThreshold: number | undefined;
  if (matchedIndex === -1) {
    const lowestTier = tiers[tiers.length - 1];
    nextTierScore = lowestTier.score;
    nextTierThreshold = lowestTier.threshold;
  } else if (matchedIndex > 0) {
    const higherTier = tiers[matchedIndex - 1];
    nextTierScore = higherTier.score;
    nextTierThreshold = higherTier.threshold;
  }

  // 计算附加分（仅当标准分已达 100 分且该项目为加分项）
  let bonusScore = 0;
  if (
    meta.hasBonus &&
    standardScore === 100 &&
    (itemKey === 'strength' || itemKey === 'endurance')
  ) {
    const baseline100 = tiers[0].threshold;
    const bonusTiers = standard.bonusTables[gender][itemKey];
    const delta = isHigherBetter ? normalizedValue - baseline100 : baseline100 - normalizedValue;

    for (const bt of bonusTiers) {
      if (delta >= bt.delta - 1e-9) {
        bonusScore = bt.bonus;
        break;
      }
    }

    // 若尚未拿满 10 分附加分，提示下一加分档
    if (bonusScore < 10) {
      const nextBonusTarget = bonusScore + 1;
      const nextBonusTier = bonusTiers.find((bt) => bt.bonus === nextBonusTarget);
      if (nextBonusTier) {
        nextTierScore = 100 + nextBonusTier.bonus;
        nextTierThreshold = isHigherBetter
          ? baseline100 + nextBonusTier.delta
          : baseline100 - nextBonusTier.delta;
      }
    }
  }

  return {
    standardScore,
    bonusScore,
    nextTierScore,
    nextTierThreshold,
  };
}

/**
 * 主评分引擎：根据性别、年级组和用户输入计算完整体测成绩报告
 */
export function calculateFitnessScore(
  input: RawFitnessInput,
  gender: Gender,
  gradeGroup: GradeGroup,
  standard: ScoringStandardData = MOE_2014_UNIVERSITY_STANDARD
): FitnessScoreResult {
  const items = {} as Record<StandardItemKey, ItemScoreDetail>;

  // 1. BMI（由身高和体重计算）
  const hParsed = validateHeight(input.heightCm);
  const wParsed = validateWeight(input.weightKg);
  const bmiMeta = standard.items.bmi;
  let bmiEval: BmiEvaluation | undefined;

  if (hParsed.status === 'untested' && wParsed.status === 'untested') {
    items.bmi = {
      key: 'bmi',
      name: getItemDisplayName('bmi', gender, standard),
      weight: bmiMeta.weight,
      status: 'untested',
      standardScore: 0,
      weightedScore: 0,
      bonusScore: 0,
      totalContribution: 0,
    };
  } else if (hParsed.status === 'invalid' || wParsed.status === 'invalid') {
    items.bmi = {
      key: 'bmi',
      name: getItemDisplayName('bmi', gender, standard),
      weight: bmiMeta.weight,
      status: 'invalid',
      standardScore: 0,
      weightedScore: 0,
      bonusScore: 0,
      totalContribution: 0,
      error: hParsed.error ?? wParsed.error,
    };
  } else if (hParsed.status === 'untested' || wParsed.status === 'untested') {
    items.bmi = {
      key: 'bmi',
      name: getItemDisplayName('bmi', gender, standard),
      weight: bmiMeta.weight,
      status: 'untested',
      standardScore: 0,
      weightedScore: 0,
      bonusScore: 0,
      totalContribution: 0,
      warning: hParsed.status === 'untested' ? '请补充身高以计算 BMI' : '请补充体重以计算 BMI',
    };
  } else {
    bmiEval = calculateBmi(hParsed.value!, wParsed.value!, gender, standard);
    const weighted = roundTo(bmiEval.score * bmiMeta.weight, 2);
    const grade = getGradeByScore(bmiEval.score, standard);
    items.bmi = {
      key: 'bmi',
      name: getItemDisplayName('bmi', gender, standard),
      weight: bmiMeta.weight,
      status: 'valid',
      rawValue: bmiEval.rawBmi,
      normalizedValue: bmiEval.roundedBmi,
      categoryLabel: bmiEval.categoryLabel,
      bmiCategory: bmiEval.category,
      standardScore: bmiEval.score,
      weightedScore: weighted,
      bonusScore: 0,
      totalContribution: weighted,
      level: grade.level,
      levelLabel: grade.label,
    };
  }

  // 2. 其余 6 项标准离散评分项目
  const discreteValidators: Record<
    Exclude<StandardItemKey, 'bmi'>,
    () => ReturnType<typeof validateVitalCapacity>
  > = {
    vitalCapacity: () => validateVitalCapacity(input.vitalCapacity),
    run50m: () => validateRun50m(input.run50m),
    sitAndReach: () => validateSitAndReach(input.sitAndReach),
    standingLongJump: () => validateStandingLongJump(input.standingLongJump),
    strength: () => validateStrength(input.strength, gender),
    endurance: () => validateEndurance(input.endurance, gender),
  };

  for (const key of ALL_STANDARD_ITEM_KEYS) {
    if (key === 'bmi') {
      continue;
    }
    const meta = standard.items[key];
    const parsed = discreteValidators[key]();
    const displayName = getItemDisplayName(key, gender, standard);

    if (parsed.status !== 'valid') {
      items[key] = {
        key,
        name: displayName,
        weight: meta.weight,
        status: parsed.status,
        standardScore: 0,
        weightedScore: 0,
        bonusScore: 0,
        totalContribution: 0,
        error: parsed.error,
        warning: parsed.warning,
      };
      continue;
    }

    const scored = scoreDiscreteItem(key, parsed.normalizedValue!, gender, gradeGroup, standard);
    const weighted = roundTo(scored.standardScore * meta.weight, 2);
    const grade = getGradeByScore(scored.standardScore, standard);

    items[key] = {
      key,
      name: displayName,
      weight: meta.weight,
      status: 'valid',
      rawValue: parsed.value,
      normalizedValue: parsed.normalizedValue,
      standardScore: scored.standardScore,
      weightedScore: weighted,
      bonusScore: scored.bonusScore,
      totalContribution: roundTo(weighted + scored.bonusScore, 2),
      level: grade.level,
      levelLabel: grade.label,
      nextTierScore: scored.nextTierScore,
      nextTierThreshold: scored.nextTierThreshold,
      warning: parsed.warning,
    };
  }

  // 3. 汇总统计
  const itemList = ALL_STANDARD_ITEM_KEYS.map((key) => items[key]);
  const missingItems: StandardItemKey[] = [];
  const invalidItems: StandardItemKey[] = [];
  let testedCount = 0;
  let standardRawSum = 0;
  let bonusSum = 0;
  let remainingMaxStandard = 0;
  let remainingMaxBonus = 0;

  for (const item of itemList) {
    if (item.status === 'valid') {
      testedCount += 1;
      standardRawSum += item.weightedScore;
      bonusSum += item.bonusScore;
    } else {
      if (item.status === 'invalid') {
        invalidItems.push(item.key);
      } else {
        missingItems.push(item.key);
      }
      remainingMaxStandard += 100 * item.weight;
      if (standard.items[item.key].hasBonus) {
        remainingMaxBonus += 10;
      }
    }
  }

  const standardScoreRaw = Math.min(standard.maxStandardScore, roundTo(standardRawSum, 2));
  const bonusScore = Math.min(standard.maxBonusScore, bonusSum);
  const totalScoreRaw = Math.min(standard.maxTotalScore, roundTo(standardScoreRaw + bonusScore, 2));
  const standardScore = roundTo(standardScoreRaw, 1);
  const totalScore = roundTo(totalScoreRaw, 1);
  const isComplete = testedCount === ALL_STANDARD_ITEM_KEYS.length && invalidItems.length === 0;
  const maxPossibleTotal = Math.min(
    standard.maxTotalScore,
    roundTo(standardScoreRaw + remainingMaxStandard + bonusScore + remainingMaxBonus, 1)
  );

  const gradeInfo = isComplete ? getGradeByScore(totalScore, standard) : undefined;
  const nextGrade = getNextGradeGap(totalScore, standard);

  return {
    standardId: standard.id,
    standardVersion: standard.version,
    gender,
    gradeGroup,
    isComplete,
    hasInvalidInput: invalidItems.length > 0,
    testedCount,
    totalItemCount: ALL_STANDARD_ITEM_KEYS.length,
    missingItems,
    invalidItems,
    bmi: bmiEval,
    items,
    itemList,
    standardScoreRaw,
    standardScore,
    bonusScore,
    totalScoreRaw,
    totalScore,
    grade: gradeInfo?.level,
    gradeLabel: gradeInfo?.label,
    nextGrade,
    remainingMaxStandard: roundTo(remainingMaxStandard, 1),
    remainingMaxBonus,
    maxPossibleTotal,
  };
}
