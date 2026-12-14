import {
  ALL_STANDARD_ITEM_KEYS,
  Gender,
  GradeGroup,
  MOE_2014_UNIVERSITY_STANDARD,
  ScoringStandardData,
  StandardItemKey,
  getDemographicKey,
  getItemDisplayName,
} from '../../data/standards/index';
import {
  FitnessScoreResult,
  calculateFitnessScore,
  evaluateBmiValue,
  scoreDiscreteItem,
} from '../scoring/index';
import {
  RawFitnessInput,
  ceilToSeconds,
  ceilToTenths,
  formatItemValue,
  formatSecondsToMinSec,
  roundTo,
} from '../validation/index';

export interface ItemConstraint {
  /** 固定预期值（如用户估计自己 50 米大概跑 7.5 秒） */
  expectedValue?: number;
  /** 数值下界（注意：对 50m/长跑而言较小数值代表更快成绩） */
  minNumeric?: number;
  /** 数值上界（注意：对 50m/长跑而言较大数值代表更慢成绩） */
  maxNumeric?: number;
}

export interface PredictionRequest {
  gender: Gender;
  gradeGroup: GradeGroup;
  targetTotalScore: number;
  /** 已完成并锁定的项目输入（未填或留空的项目自动视为待倒推项） */
  lockedInput: RawFitnessInput;
  /** 可选：显式指定要锁定的项目集合（若未传，则以 lockedInput 中所有有效项为锁定项） */
  lockedKeys?: StandardItemKey[];
  /** 待测项目的预期成绩或能力范围约束 */
  constraints?: Partial<Record<StandardItemKey, ItemConstraint>>;
  /** 用户希望优先发力的项目列表 */
  priorityItems?: StandardItemKey[];
  /** 是否允许附加分参与倒推计算，默认 true */
  allowBonus?: boolean;
  standard?: ScoringStandardData;
}

export interface PredictedItemTarget {
  key: StandardItemKey;
  name: string;
  weight: number;
  /** 达成该档位所需的最低标准值（或满足约束的代表值） */
  requiredValue: number;
  /** 友好的展示文案（如 "3'42\" 以内"、"≥ 15 次"、"17.9 ~ 23.9（正常）"） */
  requirementText: string;
  standardScore: number;
  weightedScore: number;
  bonusScore: number;
  totalContribution: number;
  isBonusApplied: boolean;
}

export interface PredictionPlan {
  id: string;
  strategy: 'minimum' | 'balanced' | 'priority' | 'margin' | 'bonus_leverage' | 'max_achievable';
  title: string;
  description: string;
  items: PredictedItemTarget[];
  /** 经过正向评分引擎重新核验的完整结果 */
  verifiedResult: FitnessScoreResult;
  verifiedTotalScore: number;
  verifiedStandardScore: number;
  verifiedBonusScore: number;
}

export type PredictionStatus = 'feasible' | 'already_reached' | 'unreachable' | 'invalid_request';

export interface PredictionResult {
  status: PredictionStatus;
  error?: string;
  targetTotalScore: number;
  lockedItems: StandardItemKey[];
  unlockedItems: StandardItemKey[];
  lockedStandardScore: number;
  lockedBonusScore: number;
  lockedTotalScore: number;
  /** 距离目标还需贡献的分值（保留 1 位小数） */
  neededContribution: number;
  /** 考虑用户约束后理论最高可达总分 */
  theoreticalMaxTotal: number;
  /** 若目标不可达，距离目标还差多少分 */
  shortfall: number;
  /** 可行倒推方案列表（所有方案均经正向评分引擎校验） */
  plans: PredictionPlan[];
  /** 当目标不可达时，展示在约束下的理论最高组合 */
  maxAchievablePlan?: PredictionPlan;
  /** 当已测分已达目标时，提示仍需完成的必测项目 */
  remainingMandatoryReminder?: string;
}

interface CandidateState {
  itemKey: StandardItemKey;
  /** 用于正向引擎核验的值（对 BMI 存代表性 BMI，转换为具体身高体重） */
  representativeValue: number;
  /** 档位阈值说明文本 */
  requirementText: string;
  standardScore: number;
  weightedScore: number;
  bonusScore: number;
  /** 总贡献 × 20 后的精确整数单位（0.05 分为 1 单位） */
  contributionUnits: number;
  /** 归一化难度分 [0..1.5]，用于客观的均衡/重点分配启发式，不代表主观运动处方 */
  tierRank: number;
  /** 仅 BMI 项使用，供正向引擎构造身高体重 */
  syntheticHeightCm?: number;
  syntheticWeightKg?: number;
}

/**
 * 将某 BMI 档位映射到一个精准落在该档位内的标准身高体重（供正向引擎严格校验）
 */
function syntheticBmiAnthropometry(
  score: number,
  gender: Gender,
  bmiConstraintValue?: number
): { heightCm: number; weightKg: number; bmi: number } {
  const heightCm = 170;
  const heightM = 1.7;
  let targetBmi: number;
  if (bmiConstraintValue !== undefined) {
    targetBmi = roundTo(bmiConstraintValue, 1);
  } else if (score === 100) {
    targetBmi = gender === 'male' ? 21.0 : 20.5;
  } else if (score === 80) {
    targetBmi = 25.0;
  } else {
    targetBmi = 29.0;
  }
  const weightKg = roundTo(targetBmi * heightM * heightM, 1);
  const actualBmi = roundTo(weightKg / (heightM * heightM), 1);
  return { heightCm, weightKg, bmi: actualBmi };
}

function formatRequirementText(
  itemKey: StandardItemKey,
  value: number,
  standardScore: number,
  bonusScore: number,
  gender: Gender,
  isHigherBetter: boolean,
  isObeseConstrained = false
): string {
  if (itemKey === 'bmi') {
    if (standardScore === 100) {
      return gender === 'male' ? 'BMI 17.9 ~ 23.9（正常）' : 'BMI 17.2 ~ 23.9（正常）';
    }
    if (standardScore === 80) {
      return gender === 'male'
        ? 'BMI ≤ 17.8 或 24.0 ~ 27.9（低体重/超重）'
        : 'BMI ≤ 17.1 或 24.0 ~ 27.9（低体重/超重）';
    }
    return isObeseConstrained ? 'BMI ≥ 28.0（肥胖档 60 分）' : '任意合理 BMI（最低保底 60 分）';
  }

  if (standardScore === 0) {
    return '完成测试即可（0 分保底）';
  }

  const formattedVal =
    itemKey === 'endurance'
      ? formatSecondsToMinSec(value)
      : formatItemValue(itemKey, value, gender);

  const bonusSuffix = bonusScore > 0 ? `（含 +${bonusScore} 附加分）` : '';
  return isHigherBetter ? `≥ ${formattedVal}${bonusSuffix}` : `≤ ${formattedVal}${bonusSuffix}`;
}

interface DomainRule {
  min: number;
  max: number;
  integerOnly: boolean;
  strictIntegerExpected: boolean;
  normalize: (v: number) => number;
}

function getItemDomainRule(itemKey: StandardItemKey, gender: Gender): DomainRule {
  switch (itemKey) {
    case 'bmi':
      return {
        min: 10,
        max: 80,
        integerOnly: false,
        strictIntegerExpected: false,
        normalize: (v) => roundTo(v, 1),
      };
    case 'vitalCapacity':
      return {
        min: 0,
        max: 12000,
        integerOnly: true,
        strictIntegerExpected: false,
        normalize: (v) => Math.floor(v),
      };
    case 'run50m':
      return {
        min: 4.5,
        max: 30,
        integerOnly: false,
        strictIntegerExpected: false,
        normalize: (v) => ceilToTenths(v),
      };
    case 'sitAndReach':
      return {
        min: -30,
        max: 50,
        integerOnly: false,
        strictIntegerExpected: false,
        normalize: (v) => roundTo(v, 1),
      };
    case 'standingLongJump':
      return {
        min: 0,
        max: 400,
        integerOnly: true,
        strictIntegerExpected: false,
        normalize: (v) => Math.floor(v),
      };
    case 'strength':
      return {
        min: 0,
        max: gender === 'male' ? 100 : 150,
        integerOnly: true,
        strictIntegerExpected: true,
        normalize: (v) => Math.round(v),
      };
    case 'endurance':
      return {
        min: 90,
        max: 1200,
        integerOnly: false,
        strictIntegerExpected: false,
        normalize: (v) => ceilToSeconds(v),
      };
  }
}

type BuildCandidatesResult = { ok: true; states: CandidateState[] } | { ok: false; error: string };

/**
 * 为单个未测项目构建严格遵循正式评分表和用户约束的离散候选状态列表
 */
function buildCandidatesForItem(
  itemKey: StandardItemKey,
  gender: Gender,
  gradeGroup: GradeGroup,
  allowBonus: boolean,
  constraint: ItemConstraint | undefined,
  standard: ScoringStandardData
): BuildCandidatesResult {
  const meta = standard.items[itemKey];
  const weight = meta.weight;
  const domain = getItemDomainRule(itemKey, gender);
  const displayName = getItemDisplayName(itemKey, gender, standard);

  // 0. 校验固定预期值与区间边界是否在合法域内
  if (constraint?.expectedValue !== undefined) {
    const rawExpected = constraint.expectedValue;
    if (!Number.isFinite(rawExpected) || rawExpected < domain.min || rawExpected > domain.max) {
      return {
        ok: false,
        error: `${displayName}预期值超出合理范围（${domain.min} ~ ${domain.max}）`,
      };
    }
    if (domain.strictIntegerExpected && !Number.isInteger(rawExpected)) {
      return {
        ok: false,
        error: `${displayName}预期值须为整数次`,
      };
    }
  }

  const rawBounds = normalizeBounds(constraint);
  let effectiveBounds: { low: number; high: number } | undefined;
  if (rawBounds) {
    let low = Number.isFinite(rawBounds.low) ? Math.max(domain.min, rawBounds.low) : domain.min;
    let high = Number.isFinite(rawBounds.high) ? Math.min(domain.max, rawBounds.high) : domain.max;

    if (domain.integerOnly) {
      low = Math.ceil(low - 1e-9);
      high = Math.floor(high + 1e-9);
    }

    if (low > high + 1e-9) {
      return {
        ok: false,
        error: `${displayName}能力范围无效或不含有效数值，请调整后重试`,
      };
    }

    effectiveBounds = { low, high };
  }

  // 1. BMI 特殊处理（仅 60 / 80 / 100 三个离散分档）
  if (itemKey === 'bmi') {
    if (constraint?.expectedValue !== undefined) {
      const normalizedBmi = domain.normalize(constraint.expectedValue);
      const ev = evaluateBmiValue(normalizedBmi, gender, standard);
      const synth = syntheticBmiAnthropometry(ev.score, gender, ev.roundedBmi);
      const weighted = roundTo(ev.score * weight, 2);
      return {
        ok: true,
        states: [
          {
            itemKey: 'bmi',
            representativeValue: ev.roundedBmi,
            requirementText: `BMI ${ev.roundedBmi.toFixed(1)}（${ev.categoryLabel}）`,
            standardScore: ev.score,
            weightedScore: weighted,
            bonusScore: 0,
            contributionUnits: Math.round(weighted * 20),
            tierRank: ev.score === 100 ? 0.5 : ev.score === 80 ? 0.25 : 0,
            syntheticHeightCm: synth.heightCm,
            syntheticWeightKg: synth.weightKg,
          },
        ],
      };
    }

    const allBmiScores = [60, 80, 100];
    const states: CandidateState[] = [];
    const isObeseConstrained = Boolean(effectiveBounds && effectiveBounds.low >= 28.0 - 1e-9);

    for (const sc of allBmiScores) {
      // 如果设置了 BMI 区间，检验是否存在落在该区间的合法有限 BMI 对应此分数
      let chosenBmi: number | undefined;
      if (effectiveBounds) {
        const probePoints =
          sc === 100
            ? [gender === 'male' ? 17.9 : 17.2, 21.0, 23.9]
            : sc === 80
              ? [gender === 'male' ? 17.8 : 17.1, 24.0, 25.0, 27.9]
              : [28.0, 30.0];
        const candidatesInBound = [
          ...probePoints.filter(
            (p) => p >= effectiveBounds.low - 1e-9 && p <= effectiveBounds.high + 1e-9
          ),
          effectiveBounds.low,
          effectiveBounds.high,
        ];
        chosenBmi = candidatesInBound.find(
          (val) => evaluateBmiValue(val, gender, standard).score === sc
        );
        if (chosenBmi === undefined) {
          continue;
        }
      }

      const synth = syntheticBmiAnthropometry(sc, gender, chosenBmi);
      const weighted = roundTo(sc * weight, 2);
      states.push({
        itemKey: 'bmi',
        representativeValue: synth.bmi,
        requirementText: formatRequirementText(
          'bmi',
          synth.bmi,
          sc,
          0,
          gender,
          true,
          isObeseConstrained
        ),
        standardScore: sc,
        weightedScore: weighted,
        bonusScore: 0,
        contributionUnits: Math.round(weighted * 20),
        tierRank: sc === 100 ? 0.5 : sc === 80 ? 0.25 : 0,
        syntheticHeightCm: synth.heightCm,
        syntheticWeightKg: synth.weightKg,
      });
    }

    return {
      ok: true,
      states:
        states.length > 0
          ? states
          : [
              (() => {
                const fallbackVal = effectiveBounds ? effectiveBounds.low : 21.0;
                const ev = evaluateBmiValue(fallbackVal, gender, standard);
                const synth = syntheticBmiAnthropometry(ev.score, gender, ev.roundedBmi);
                const weighted = roundTo(ev.score * weight, 2);
                return {
                  itemKey: 'bmi',
                  representativeValue: synth.bmi,
                  requirementText: `BMI ${ev.roundedBmi.toFixed(1)}（${ev.categoryLabel}）`,
                  standardScore: ev.score,
                  weightedScore: weighted,
                  bonusScore: 0,
                  contributionUnits: Math.round(weighted * 20),
                  tierRank: 0.3,
                  syntheticHeightCm: synth.heightCm,
                  syntheticWeightKg: synth.weightKg,
                };
              })(),
            ],
    };
  }

  // 2. 其余 6 项标准离散评分表
  const demoKey = getDemographicKey(gender, gradeGroup);
  const tiers = standard.tables[demoKey][itemKey];
  const isHigherBetter = meta.direction === 'higher';

  // 若用户给定了固定预期值，先按正向引擎规则规范化后再映射离散档位
  if (constraint?.expectedValue !== undefined && Number.isFinite(constraint.expectedValue)) {
    const val = domain.normalize(constraint.expectedValue);
    const scored = scoreDiscreteItem(itemKey, val, gender, gradeGroup, standard);
    const effectiveBonus = allowBonus ? scored.bonusScore : 0;
    const weighted = roundTo(scored.standardScore * weight, 2);
    return {
      ok: true,
      states: [
        {
          itemKey,
          representativeValue: val,
          requirementText: formatRequirementText(
            itemKey,
            val,
            scored.standardScore,
            effectiveBonus,
            gender,
            isHigherBetter
          ),
          standardScore: scored.standardScore,
          weightedScore: weighted,
          bonusScore: effectiveBonus,
          contributionUnits: Math.round((weighted + effectiveBonus) * 20),
          tierRank: scored.standardScore / 100 + effectiveBonus * 0.05,
        },
      ],
    };
  }

  // 构建全量离散状态（从低到高排序：0 分 -> 10 分 ... -> 100 分 -> +1 ... +10）
  const lowestTier = tiers[tiers.length - 1];
  const zeroRepresentative = computeZeroRepresentative(
    itemKey,
    lowestTier.threshold,
    isHigherBetter
  );
  const rawStates: CandidateState[] = [
    {
      itemKey,
      representativeValue: zeroRepresentative,
      requirementText: formatRequirementText(
        itemKey,
        zeroRepresentative,
        0,
        0,
        gender,
        isHigherBetter
      ),
      standardScore: 0,
      weightedScore: 0,
      bonusScore: 0,
      contributionUnits: 0,
      tierRank: 0,
    },
  ];

  // 标准档位（反转使从低分到高分排列）
  const ascTiers = [...tiers].reverse();
  ascTiers.forEach((tier, idx) => {
    const weighted = roundTo(tier.score * weight, 2);
    rawStates.push({
      itemKey,
      representativeValue: tier.threshold,
      requirementText: formatRequirementText(
        itemKey,
        tier.threshold,
        tier.score,
        0,
        gender,
        isHigherBetter
      ),
      standardScore: tier.score,
      weightedScore: weighted,
      bonusScore: 0,
      contributionUnits: Math.round(weighted * 20),
      tierRank: (idx + 1) / ascTiers.length,
    });
  });

  // 附加分档位（若允许且该项目支持加分）
  if (allowBonus && meta.hasBonus && (itemKey === 'strength' || itemKey === 'endurance')) {
    const baseline100 = tiers[0].threshold;
    const ascBonus = [...standard.bonusTables[gender][itemKey]].reverse();
    ascBonus.forEach((bt) => {
      const reqVal = isHigherBetter ? baseline100 + bt.delta : baseline100 - bt.delta;
      // 防止极端无效时间
      if (itemKey === 'endurance' && reqVal < 90) {
        return;
      }
      const weighted = roundTo(100 * weight, 2);
      rawStates.push({
        itemKey,
        representativeValue: reqVal,
        requirementText: formatRequirementText(
          itemKey,
          reqVal,
          100,
          bt.bonus,
          gender,
          isHigherBetter
        ),
        standardScore: 100,
        weightedScore: weighted,
        bonusScore: bt.bonus,
        contributionUnits: Math.round((weighted + bt.bonus) * 20),
        tierRank: 1.0 + bt.bonus * 0.08,
      });
    });
  }

  // 若无区间约束，直接返回全部离散档位
  if (!effectiveBounds) {
    return { ok: true, states: rawStates };
  }

  // 按能力区间 [effectiveBounds.low, effectiveBounds.high] 精确过滤，保证每个代表值有限且落于合法区间内
  const filteredMap = new Map<string, CandidateState>();

  const registerIfValid = (rawVal: number, rankOverride?: number) => {
    if (!Number.isFinite(rawVal)) {
      return;
    }
    const val = domain.normalize(rawVal);
    if (val < domain.min - 1e-9 || val > domain.max + 1e-9) {
      return;
    }
    const scored = scoreDiscreteItem(itemKey, val, gender, gradeGroup, standard);
    const effectiveBonus = allowBonus ? scored.bonusScore : 0;
    const key = `${scored.standardScore}_${effectiveBonus}`;
    const weighted = roundTo(scored.standardScore * weight, 2);
    const existing = filteredMap.get(key);
    // 同一得分档保留更省力的代表值（高优取较小值，低优取较大值）
    if (
      !existing ||
      (isHigherBetter ? val < existing.representativeValue : val > existing.representativeValue)
    ) {
      filteredMap.set(key, {
        itemKey,
        representativeValue: val,
        requirementText: formatRequirementText(
          itemKey,
          val,
          scored.standardScore,
          effectiveBonus,
          gender,
          isHigherBetter
        ),
        standardScore: scored.standardScore,
        weightedScore: weighted,
        bonusScore: effectiveBonus,
        contributionUnits: Math.round((weighted + effectiveBonus) * 20),
        tierRank:
          rankOverride ??
          scored.standardScore / 100 + (effectiveBonus > 0 ? effectiveBonus * 0.08 : 0),
      });
    }
  };

  // 先注册落在区间内的标准离散档位
  for (const st of rawStates) {
    if (
      st.representativeValue >= effectiveBounds.low - 1e-9 &&
      st.representativeValue <= effectiveBounds.high + 1e-9
    ) {
      registerIfValid(st.representativeValue, st.tierRank);
    }
  }

  // 再探测有限边界点（确保窄区间落于两档之间时依然产出准确离散档位，且不污染开放端）
  if (rawBounds && Number.isFinite(rawBounds.low)) {
    registerIfValid(effectiveBounds.low);
  }
  if (rawBounds && Number.isFinite(rawBounds.high)) {
    registerIfValid(effectiveBounds.high);
  }

  if (filteredMap.size === 0) {
    registerIfValid(effectiveBounds.low);
    registerIfValid(effectiveBounds.high);
  }

  return {
    ok: true,
    states: Array.from(filteredMap.values()).sort(
      (a, b) => a.contributionUnits - b.contributionUnits
    ),
  };
}

function normalizeBounds(constraint?: ItemConstraint): { low: number; high: number } | undefined {
  if (!constraint) {
    return undefined;
  }
  const hasMin = constraint.minNumeric !== undefined && Number.isFinite(constraint.minNumeric);
  const hasMax = constraint.maxNumeric !== undefined && Number.isFinite(constraint.maxNumeric);
  if (!hasMin && !hasMax) {
    return undefined;
  }
  if (hasMin && hasMax) {
    return {
      low: Math.min(constraint.minNumeric!, constraint.maxNumeric!),
      high: Math.max(constraint.minNumeric!, constraint.maxNumeric!),
    };
  }
  if (hasMin) {
    return { low: constraint.minNumeric!, high: Number.POSITIVE_INFINITY };
  }
  return { low: Number.NEGATIVE_INFINITY, high: constraint.maxNumeric! };
}

function computeZeroRepresentative(
  itemKey: Exclude<StandardItemKey, 'bmi'>,
  lowestThreshold: number,
  isHigherBetter: boolean
): number {
  switch (itemKey) {
    case 'vitalCapacity':
      return Math.max(500, lowestThreshold - 100);
    case 'run50m':
      return roundTo(lowestThreshold + 0.5, 1);
    case 'sitAndReach':
      return roundTo(lowestThreshold - 1.0, 1);
    case 'standingLongJump':
      return Math.max(50, lowestThreshold - 10);
    case 'strength':
      return 0;
    case 'endurance':
      return lowestThreshold + 30;
    default:
      return isHigherBetter ? 0 : lowestThreshold + 10;
  }
}

interface BuiltPlanInternal {
  plan: PredictionPlan;
  effectiveTotalRaw: number;
}

/**
 * 合并已锁定输入与倒推生成的候选状态，并用正向评分引擎严格校验
 * 当 allowBonus 为 false 时，仅保留已锁定项的原有附加分，不把待测项附加分计入达标判断
 */
function buildAndVerifyPlan(
  id: string,
  strategy: PredictionPlan['strategy'],
  title: string,
  description: string,
  chosenStates: CandidateState[],
  baseLockedInput: RawFitnessInput,
  gender: Gender,
  gradeGroup: GradeGroup,
  allowBonus: boolean,
  lockedBonusScore: number,
  standard: ScoringStandardData
): BuiltPlanInternal {
  const mergedInput: RawFitnessInput = { ...baseLockedInput };

  for (const state of chosenStates) {
    if (state.itemKey === 'bmi') {
      mergedInput.heightCm = state.syntheticHeightCm ?? 170;
      mergedInput.weightKg = state.syntheticWeightKg ?? 60.7;
    } else {
      mergedInput[state.itemKey] = state.representativeValue;
    }
  }

  const verifiedResult = calculateFitnessScore(mergedInput, gender, gradeGroup, standard);
  const items: PredictedItemTarget[] = chosenStates.map((st) => {
    const verifiedItem = verifiedResult.items[st.itemKey];
    const effectiveItemBonus = allowBonus ? verifiedItem.bonusScore : 0;
    return {
      key: st.itemKey,
      name: getItemDisplayName(st.itemKey, gender, standard),
      weight: standard.items[st.itemKey].weight,
      requiredValue: st.representativeValue,
      requirementText: st.requirementText,
      standardScore: verifiedItem.standardScore,
      weightedScore: verifiedItem.weightedScore,
      bonusScore: effectiveItemBonus,
      totalContribution: roundTo(verifiedItem.weightedScore + effectiveItemBonus, 2),
      isBonusApplied: effectiveItemBonus > 0,
    };
  });

  const effectiveBonusScore = allowBonus ? verifiedResult.bonusScore : lockedBonusScore;
  const effectiveTotalRaw = Math.min(
    standard.maxTotalScore,
    roundTo(verifiedResult.standardScoreRaw + effectiveBonusScore, 2)
  );
  const effectiveTotal = roundTo(effectiveTotalRaw, 1);

  return {
    effectiveTotalRaw,
    plan: {
      id,
      strategy,
      title,
      description,
      items,
      verifiedResult,
      verifiedTotalScore: effectiveTotal,
      verifiedStandardScore: verifiedResult.standardScore,
      verifiedBonusScore: effectiveBonusScore,
    },
  };
}

/**
 * 精确动态规划求解：在所有待测项目的离散状态组合中，找出满足目标总分且目标代价最小的精确组合
 */
function solveWithDp(
  candidateLists: CandidateState[][],
  lockedTotalUnits: number,
  targetTotalScore: number,
  costFn: (state: CandidateState, itemIndex: number) => number,
  baseLockedInput: RawFitnessInput,
  gender: Gender,
  gradeGroup: GradeGroup,
  allowBonus: boolean,
  lockedBonusScore: number,
  standard: ScoringStandardData
): CandidateState[] | null {
  const n = candidateLists.length;
  if (n === 0) {
    return [];
  }

  const MAX_UNITS = Math.round(standard.maxTotalScore * 20); // 2400
  const dp: Array<Map<number, { cost: number; prevUnits: number; stateIdx: number }>> = [];

  const initMap = new Map<number, { cost: number; prevUnits: number; stateIdx: number }>();
  initMap.set(0, { cost: 0, prevUnits: -1, stateIdx: -1 });
  dp.push(initMap);

  for (let i = 0; i < n; i++) {
    const prevMap = dp[i];
    const nextMap = new Map<number, { cost: number; prevUnits: number; stateIdx: number }>();
    const states = candidateLists[i];

    for (const [accUnits, entry] of prevMap.entries()) {
      for (let s = 0; s < states.length; s++) {
        const st = states[s];
        const nextUnits = Math.min(MAX_UNITS, accUnits + st.contributionUnits);
        const nextCost = entry.cost + costFn(st, i);
        const existing = nextMap.get(nextUnits);
        if (!existing || nextCost < existing.cost - 1e-9) {
          nextMap.set(nextUnits, {
            cost: nextCost,
            prevUnits: accUnits,
            stateIdx: s,
          });
        }
      }
    }
    dp.push(nextMap);
  }

  // 精确要求未舍入前即达到 targetTotalScore，避免学生依赖 59.95 进位赌运气
  const targetUnitsFloor = Math.max(0, Math.ceil(targetTotalScore * 20 - 1e-9) - lockedTotalUnits);
  const finalMap = dp[n];

  const sortedCandidates = Array.from(finalMap.entries())
    .filter(([units]) => units >= targetUnitsFloor)
    .sort((a, b) => a[1].cost - b[1].cost || a[0] - b[0]);

  const reconstruct = (endUnits: number): CandidateState[] => {
    const chosen: CandidateState[] = new Array(n);
    let curUnits = endUnits;
    for (let i = n - 1; i >= 0; i--) {
      const node = dp[i + 1].get(curUnits)!;
      chosen[i] = candidateLists[i][node.stateIdx];
      curUnits = node.prevUnits;
    }
    return chosen;
  };

  for (const [units] of sortedCandidates) {
    const chosen = reconstruct(units);
    const verified = buildAndVerifyPlan(
      'probe',
      'balanced',
      '',
      '',
      chosen,
      baseLockedInput,
      gender,
      gradeGroup,
      allowBonus,
      lockedBonusScore,
      standard
    );
    if (
      verified.plan.verifiedResult.isComplete &&
      verified.effectiveTotalRaw >= targetTotalScore - 1e-9
    ) {
      return chosen;
    }
  }

  return null;
}

function signatureOfPlan(states: CandidateState[]): string {
  return states
    .map((s) => `${s.itemKey}:${s.standardScore}:${s.bonusScore}:${s.representativeValue}`)
    .join('|');
}

/**
 * 目标分数倒推主引擎
 */
export function predictTargetScore(request: PredictionRequest): PredictionResult {
  const standard = request.standard ?? MOE_2014_UNIVERSITY_STANDARD;
  const { gender, gradeGroup, targetTotalScore } = request;
  const allowBonus = request.allowBonus !== false;

  if (
    !Number.isFinite(targetTotalScore) ||
    targetTotalScore < 0 ||
    targetTotalScore > standard.maxTotalScore
  ) {
    return {
      status: 'invalid_request',
      error: `目标总分须在 0 ~ ${standard.maxTotalScore} 分之间`,
      targetTotalScore,
      lockedItems: [],
      unlockedItems: [],
      lockedStandardScore: 0,
      lockedBonusScore: 0,
      lockedTotalScore: 0,
      neededContribution: 0,
      theoreticalMaxTotal: 0,
      shortfall: 0,
      plans: [],
    };
  }

  // 1. 先仅保留已锁定项，跑一遍正向评分引擎
  const rawScoreCheck = calculateFitnessScore(request.lockedInput, gender, gradeGroup, standard);
  const explicitLockedSet = request.lockedKeys ? new Set(request.lockedKeys) : null;

  const lockedItems: StandardItemKey[] = [];
  const unlockedItems: StandardItemKey[] = [];
  const cleanLockedInput: RawFitnessInput = {};

  for (const key of ALL_STANDARD_ITEM_KEYS) {
    const detail = rawScoreCheck.items[key];
    const shouldLock =
      detail.status === 'valid' && (explicitLockedSet === null || explicitLockedSet.has(key));
    if (shouldLock) {
      lockedItems.push(key);
      if (key === 'bmi') {
        cleanLockedInput.heightCm = request.lockedInput.heightCm;
        cleanLockedInput.weightKg = request.lockedInput.weightKg;
      } else if (key === 'endurance') {
        cleanLockedInput.endurance = request.lockedInput.endurance;
      } else {
        cleanLockedInput[key] = request.lockedInput[key];
      }
    } else {
      unlockedItems.push(key);
    }
  }

  const lockedResult = calculateFitnessScore(cleanLockedInput, gender, gradeGroup, standard);
  const lockedTotalUnits = Math.round(lockedResult.totalScoreRaw * 20);
  const lockedBonusScore = lockedResult.bonusScore;
  const neededContribution = Math.max(0, roundTo(targetTotalScore - lockedResult.totalScoreRaw, 2));

  // 2. 构建每个待测项目的候选离散状态（校验约束合法性）
  const candidateLists: CandidateState[][] = [];
  for (const key of unlockedItems) {
    const built = buildCandidatesForItem(
      key,
      gender,
      gradeGroup,
      allowBonus,
      request.constraints?.[key],
      standard
    );
    if (!built.ok) {
      return {
        status: 'invalid_request',
        error: built.error,
        targetTotalScore,
        lockedItems,
        unlockedItems,
        lockedStandardScore: lockedResult.standardScore,
        lockedBonusScore: lockedResult.bonusScore,
        lockedTotalScore: lockedResult.totalScore,
        neededContribution,
        theoreticalMaxTotal: lockedResult.totalScore,
        shortfall: 0,
        plans: [],
      };
    }
    candidateLists.push(built.states);
  }

  // 3. 计算约束下的理论最高可达组合（通过正向引擎实测）
  const maxStates = candidateLists.map((list) => list[list.length - 1]);
  const maxBuilt = buildAndVerifyPlan(
    'max-achievable',
    'max_achievable',
    '当前约束下的理论最高组合',
    '取各待测项目在当前设定范围内的最高评分档位计算所得',
    maxStates,
    cleanLockedInput,
    gender,
    gradeGroup,
    allowBonus,
    lockedBonusScore,
    standard
  );
  const maxPlan = maxBuilt.plan;
  const theoreticalMaxRaw = maxBuilt.effectiveTotalRaw;
  // 若精确未舍入分 < 目标，但四舍五入到 1 位小数会虚高到 >= 目标（如 59.95 -> 60.0），保留精确值避免自相矛盾
  const theoreticalMaxTotal =
    theoreticalMaxRaw < targetTotalScore - 1e-9 &&
    roundTo(theoreticalMaxRaw, 1) >= targetTotalScore - 1e-9
      ? theoreticalMaxRaw
      : roundTo(theoreticalMaxRaw, 1);

  // 4. 情况 A：已测项目累计分本身已达到或超过目标
  if (lockedResult.totalScoreRaw >= targetTotalScore - 1e-9) {
    const baselineStates = candidateLists.map((list) => list[0]);
    const baselineBuilt =
      unlockedItems.length > 0
        ? buildAndVerifyPlan(
            'already-reached-baseline',
            'minimum',
            '当前已达目标（剩余必测项保底参考）',
            '已锁定项目贡献分已满足目标总分，但高校体测通常要求完成全部必测项目方可核定成绩',
            baselineStates,
            cleanLockedInput,
            gender,
            gradeGroup,
            allowBonus,
            lockedBonusScore,
            standard
          )
        : undefined;

    const remainingNames = unlockedItems
      .map((k) => getItemDisplayName(k, gender, standard))
      .join('、');

    return {
      status: 'already_reached',
      targetTotalScore,
      lockedItems,
      unlockedItems,
      lockedStandardScore: lockedResult.standardScore,
      lockedBonusScore: lockedResult.bonusScore,
      lockedTotalScore: lockedResult.totalScore,
      neededContribution: 0,
      theoreticalMaxTotal,
      shortfall: 0,
      plans: baselineBuilt ? [baselineBuilt.plan] : [],
      remainingMandatoryReminder:
        unlockedItems.length > 0
          ? `当前已测项目累计 ${lockedResult.totalScore.toFixed(1)} 分，已达到 ${targetTotalScore} 分目标。但剩余必测项目（${remainingNames}）仍需按学校要求完成测试，缺考可能影响学年成绩评定。`
          : `全部项目已完成，当前总分 ${lockedResult.totalScore.toFixed(1)} 分已达到 ${targetTotalScore} 分目标。`,
    };
  }

  // 5. 情况 B：目标在当前约束下不可达（严格基于未舍入精确总分判定）
  if (theoreticalMaxRaw < targetTotalScore - 1e-9 || unlockedItems.length === 0) {
    const rawShortfall = Math.max(0, roundTo(targetTotalScore - theoreticalMaxRaw, 2));
    return {
      status: 'unreachable',
      targetTotalScore,
      lockedItems,
      unlockedItems,
      lockedStandardScore: lockedResult.standardScore,
      lockedBonusScore: lockedResult.bonusScore,
      lockedTotalScore: lockedResult.totalScore,
      neededContribution,
      theoreticalMaxTotal,
      shortfall: rawShortfall,
      plans: [],
      maxAchievablePlan: unlockedItems.length > 0 ? maxPlan : undefined,
    };
  }

  // 6. 情况 C：仅剩 1 个未测项目 -> 精确最低档位 + 可选容错一档
  if (unlockedItems.length === 1) {
    const states = candidateLists[0];
    const plans: PredictionPlan[] = [];
    let minIdx = -1;

    for (let i = 0; i < states.length; i++) {
      const candidateBuilt = buildAndVerifyPlan(
        'single-minimum',
        'minimum',
        '最低达标要求',
        '依据正式评分表从低到高匹配到的最低达标离散档位',
        [states[i]],
        cleanLockedInput,
        gender,
        gradeGroup,
        allowBonus,
        lockedBonusScore,
        standard
      );
      if (
        candidateBuilt.plan.verifiedResult.isComplete &&
        candidateBuilt.effectiveTotalRaw >= targetTotalScore - 1e-9
      ) {
        minIdx = i;
        plans.push(candidateBuilt.plan);
        break;
      }
    }

    if (minIdx >= 0 && minIdx + 1 < states.length) {
      const marginBuilt = buildAndVerifyPlan(
        'single-margin',
        'margin',
        '稳妥容错档位（高一档）',
        '在最低达标档基础上提高一个正式分档，为现场发挥预留容错空间',
        [states[minIdx + 1]],
        cleanLockedInput,
        gender,
        gradeGroup,
        allowBonus,
        lockedBonusScore,
        standard
      );
      if (marginBuilt.plan.verifiedResult.isComplete) {
        plans.push(marginBuilt.plan);
      }
    }

    const isFeasible = plans.length > 0;
    return {
      status: isFeasible ? 'feasible' : 'unreachable',
      targetTotalScore,
      lockedItems,
      unlockedItems,
      lockedStandardScore: lockedResult.standardScore,
      lockedBonusScore: lockedResult.bonusScore,
      lockedTotalScore: lockedResult.totalScore,
      neededContribution,
      theoreticalMaxTotal,
      shortfall: isFeasible ? 0 : Math.max(0, roundTo(targetTotalScore - theoreticalMaxRaw, 2)),
      plans,
      maxAchievablePlan: isFeasible ? undefined : maxPlan,
    };
  }

  // 7. 情况 D：剩余多个未测项目 -> 使用精确 DP 生成多种不同侧重的可行组合
  const plans: PredictionPlan[] = [];
  const seenSignatures = new Set<string>();

  const tryAddPlan = (
    id: string,
    strategy: PredictionPlan['strategy'],
    title: string,
    description: string,
    states: CandidateState[] | null
  ) => {
    if (!states) {
      return;
    }
    const sig = signatureOfPlan(states);
    if (seenSignatures.has(sig)) {
      return;
    }
    const verifiedBuilt = buildAndVerifyPlan(
      id,
      strategy,
      title,
      description,
      states,
      cleanLockedInput,
      gender,
      gradeGroup,
      allowBonus,
      lockedBonusScore,
      standard
    );
    if (
      verifiedBuilt.plan.verifiedResult.isComplete &&
      verifiedBuilt.effectiveTotalRaw >= targetTotalScore - 1e-9
    ) {
      seenSignatures.add(sig);
      plans.push(verifiedBuilt.plan);
    }
  };

  // 方案 1：均衡达标方案（尽量使各未测项目分档分布均匀，避免单项极端拔高）
  const balancedStates = solveWithDp(
    candidateLists,
    lockedTotalUnits,
    targetTotalScore,
    (st) => st.tierRank * st.tierRank * 10 + (st.bonusScore > 0 ? 4 + st.bonusScore * 0.8 : 0),
    cleanLockedInput,
    gender,
    gradeGroup,
    allowBonus,
    lockedBonusScore,
    standard
  );
  tryAddPlan(
    'multi-balanced',
    'balanced',
    '均衡分摊方案',
    '按分档位置均衡分配各待测项目目标，尽量避免单个项目要求过高（纯数学分档参考）',
    balancedStates
  );

  // 方案 2：用户优先项目突破方案（或默认按 20% 高权重项突破）
  const prioritySet = new Set<StandardItemKey>(
    request.priorityItems && request.priorityItems.length > 0
      ? request.priorityItems
      : ['endurance', 'run50m']
  );
  const priorityNames = unlockedItems
    .filter((k) => prioritySet.has(k))
    .map((k) => getItemDisplayName(k, gender, standard));

  if (priorityNames.length > 0 && priorityNames.length < unlockedItems.length) {
    const priorityStates = solveWithDp(
      candidateLists,
      lockedTotalUnits,
      targetTotalScore,
      (st) => {
        const isPriority = prioritySet.has(st.itemKey);
        const factor = isPriority ? 0.35 : 2.6;
        return (
          factor * st.tierRank * st.tierRank * 10 +
          (st.standardScore === 0 && !isPriority ? 0.5 : 0)
        );
      },
      cleanLockedInput,
      gender,
      gradeGroup,
      allowBonus,
      lockedBonusScore,
      standard
    );
    tryAddPlan(
      'multi-priority',
      'priority',
      request.priorityItems && request.priorityItems.length > 0
        ? '优先项目冲分方案'
        : '高权重项目侧重方案',
      `将更多分数贡献集中在「${priorityNames.join('、')}」，其余项目保持相对较低的达标档位`,
      priorityStates
    );
  }

  // 方案 3：附加分拉动方案（若允许加分且未测项目包含加分项）
  const unlockedBonusKeys = unlockedItems.filter((k) => standard.items[k].hasBonus);
  if (allowBonus && unlockedBonusKeys.length > 0) {
    const bonusSet = new Set(unlockedBonusKeys);
    const bonusStates = solveWithDp(
      candidateLists,
      lockedTotalUnits,
      targetTotalScore,
      (st) => {
        if (bonusSet.has(st.itemKey)) {
          // 鼓励加分项拿高分/附加分，以减轻其他弱项压力
          return st.tierRank * 2.5 - st.bonusScore * 0.25;
        }
        return st.tierRank * st.tierRank * 22;
      },
      cleanLockedInput,
      gender,
      gradeGroup,
      allowBonus,
      lockedBonusScore,
      standard
    );
    const bonusNames = unlockedBonusKeys.map((k) => getItemDisplayName(k, gender, standard));
    tryAddPlan(
      'multi-bonus-leverage',
      'bonus_leverage',
      '加分项拉动方案',
      `重点利用「${bonusNames.join('、')}」的高分或附加分特性，降低其他待测项目的档位要求`,
      bonusStates
    );
  }

  // 方案 4：稳妥容错方案（目标 + 1.5 分以内留有余量）
  const marginTarget = Math.min(theoreticalMaxRaw, roundTo(targetTotalScore + 1.5, 1));
  if (marginTarget > targetTotalScore + 0.1) {
    const marginStates = solveWithDp(
      candidateLists,
      lockedTotalUnits,
      marginTarget,
      (st) => st.tierRank * st.tierRank * 10 + (st.bonusScore > 0 ? 5 : 0),
      cleanLockedInput,
      gender,
      gradeGroup,
      allowBonus,
      lockedBonusScore,
      standard
    );
    tryAddPlan(
      'multi-margin',
      'margin',
      '稳妥余量方案',
      `按约 ${marginTarget.toFixed(1)} 分进行组合设计，比目标多留出小幅容错空间`,
      marginStates
    );
  }

  // 兜底：若去重后方案不足，补充一条「最低总分档优先（总难度线性最小）」方案
  if (plans.length < 2) {
    const linearStates = solveWithDp(
      candidateLists,
      lockedTotalUnits,
      targetTotalScore,
      (st) => st.tierRank * 10 + (st.standardScore < 60 ? 2 : 0),
      cleanLockedInput,
      gender,
      gradeGroup,
      allowBonus,
      lockedBonusScore,
      standard
    );
    tryAddPlan(
      'multi-linear',
      'balanced',
      '全项尽量及格方案',
      '在达标前提下优先减少不及格单项数量（各档位严格对应官方评分表）',
      linearStates
    );
  }

  return {
    status: plans.length > 0 ? 'feasible' : 'unreachable',
    targetTotalScore,
    lockedItems,
    unlockedItems,
    lockedStandardScore: lockedResult.standardScore,
    lockedBonusScore: lockedResult.bonusScore,
    lockedTotalScore: lockedResult.totalScore,
    neededContribution,
    theoreticalMaxTotal,
    shortfall: plans.length > 0 ? 0 : Math.max(0, roundTo(targetTotalScore - theoreticalMaxRaw, 2)),
    plans,
    maxAchievablePlan: plans.length === 0 ? maxPlan : undefined,
  };
}
