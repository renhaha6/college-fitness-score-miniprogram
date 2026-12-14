import {
  GradeLevel,
  MOE_2014_UNIVERSITY_STANDARD,
  ScoringStandardData,
} from '../../data/standards/index';
import { getGradeByScore } from '../scoring/index';
import { isBlankInput, roundTo } from '../validation/index';

export type AcademicSystem = '4-year' | '3-year' | '5-year' | '2-year' | 'custom';

export interface GraduationYearEntry {
  label: string;
  score: string | number | null | undefined;
  isGraduationYear?: boolean;
}

export interface GraduationCalcOptions {
  /** 是否将单学年成绩按 100 分封顶（默认 false，按教育部原文采用含附加分的学年总分） */
  capYearAt100?: boolean;
  standard?: ScoringStandardData;
}

export interface GraduationCalcResult {
  valid: boolean;
  error?: string;
  /** 是否具备完整计算条件（包含毕业学年及至少一个其他学年） */
  isComplete: boolean;
  otherYearScores: number[];
  otherYearsAverage: number;
  otherYearsContribution: number;
  graduationYearScore?: number;
  graduationYearContribution?: number;
  finalScore?: number;
  grade?: GradeLevel;
  gradeLabel?: string;
  /** 是否达到国家标准毕业 50 分底线（仅作辅助参考，不代表学校正式毕业资格认定） */
  meetsGraduation50Line?: boolean;
  /** 是否达到 60 分及格线（注意与 50 分毕业底线的区别） */
  meetsPass60Line?: boolean;
  formulaText: string;
  warnings: string[];
}

export interface GraduationReverseResult {
  valid: boolean;
  error?: string;
  targetGraduationScore: number;
  otherYearsAverage: number;
  otherYearsContribution: number;
  /** 毕业当年至少需要达到的学年总分（精确到 0.1） */
  requiredGraduationYearScore: number;
  maxAllowedYearScore: number;
  reachable: boolean;
  alreadyReached: boolean;
  explanation: string;
}

function parseYearScore(
  raw: string | number | null | undefined,
  maxScore: number
): { status: 'empty' | 'valid' | 'invalid'; value?: number; error?: string } {
  if (isBlankInput(raw)) {
    return { status: 'empty' };
  }
  let num: number;
  if (typeof raw === 'number') {
    num = raw;
  } else {
    const trimmed = String(raw).trim();
    if (!/^[+-]?(\d+(\.\d*)?|\.\d+)$/.test(trimmed)) {
      return { status: 'invalid', error: '学年成绩必须为有效数字' };
    }
    num = Number(trimmed);
  }
  if (!Number.isFinite(num)) {
    return { status: 'invalid', error: '学年成绩必须为有效数字' };
  }
  if (num < 0 || num > maxScore) {
    return { status: 'invalid', error: `单学年成绩须在 0 ~ ${maxScore} 分之间` };
  }
  return { status: 'valid', value: roundTo(num, 1) };
}

/**
 * 毕业体测成绩计算器（依据《国家学生体质健康标准（2014年修订）》）：
 * 毕业成绩 = 毕业当年学年总分 × 50% + 其他学年总分平均得分 × 50%
 */
export function calculateGraduationScore(
  otherYearRawScores: Array<string | number | null | undefined>,
  graduationYearRawScore: string | number | null | undefined,
  options: GraduationCalcOptions = {}
): GraduationCalcResult {
  const standard = options.standard ?? MOE_2014_UNIVERSITY_STANDARD;
  const cap100 = options.capYearAt100 === true;
  const maxRaw = standard.maxTotalScore; // 允许用户输入 0~120，开启封顶时再截断至 100
  const warnings: string[] = [];

  const otherYearScores: number[] = [];
  for (let i = 0; i < otherYearRawScores.length; i++) {
    const parsed = parseYearScore(otherYearRawScores[i], maxRaw);
    if (parsed.status === 'invalid') {
      return {
        valid: false,
        error: `第 ${i + 1} 学年成绩无效：${parsed.error}`,
        isComplete: false,
        otherYearScores: [],
        otherYearsAverage: 0,
        otherYearsContribution: 0,
        formulaText: '',
        warnings,
      };
    }
    if (parsed.status === 'valid') {
      const effective = cap100 ? Math.min(100, parsed.value!) : parsed.value!;
      if (cap100 && parsed.value! > 100) {
        warnings.push(`第 ${i + 1} 学年实测 ${parsed.value} 分已按所选规则以 100 分封顶计入`);
      }
      otherYearScores.push(effective);
    }
  }

  const gradParsed = parseYearScore(graduationYearRawScore, maxRaw);
  if (gradParsed.status === 'invalid') {
    return {
      valid: false,
      error: `毕业当年成绩无效：${gradParsed.error}`,
      isComplete: false,
      otherYearScores,
      otherYearsAverage: 0,
      otherYearsContribution: 0,
      formulaText: '',
      warnings,
    };
  }

  if (otherYearScores.length === 0) {
    return {
      valid: true,
      isComplete: false,
      otherYearScores: [],
      otherYearsAverage: 0,
      otherYearsContribution: 0,
      graduationYearScore:
        gradParsed.status === 'valid'
          ? cap100
            ? Math.min(100, gradParsed.value!)
            : gradParsed.value!
          : undefined,
      formulaText: '请至少填写 1 个其他学年成绩，以按“毕业当年 50% + 其他学年平均 50%”计算。',
      warnings: [
        '国家标准要求结合毕业当年与其他学年成绩评定；若因转学、专升本或免测仅有单学年成绩，请以所在学校具体教务/体育部折算规定为准。',
      ],
    };
  }

  const otherSum = otherYearScores.reduce((acc, s) => acc + s, 0);
  const otherYearsAverageRaw = otherSum / otherYearScores.length;
  const otherYearsAverage = roundTo(otherYearsAverageRaw, 2);
  const otherYearsContribution = roundTo(otherYearsAverageRaw * 0.5, 2);

  if (gradParsed.status === 'empty') {
    return {
      valid: true,
      isComplete: false,
      otherYearScores,
      otherYearsAverage,
      otherYearsContribution,
      formulaText: `其他 ${otherYearScores.length} 个学年均分 ${otherYearsAverage.toFixed(1)} × 50% = ${otherYearsContribution.toFixed(2)} 分（待填毕业当年成绩）`,
      warnings,
    };
  }

  const effectiveGradScore = cap100 ? Math.min(100, gradParsed.value!) : gradParsed.value!;
  if (cap100 && gradParsed.value! > 100) {
    warnings.push(`毕业当年实测 ${gradParsed.value} 分已按所选规则以 100 分封顶计入`);
  }

  const graduationYearContribution = roundTo(effectiveGradScore * 0.5, 2);
  const finalScore = roundTo(graduationYearContribution + otherYearsContribution, 1);
  const gradeInfo = getGradeByScore(finalScore, standard);

  if (finalScore >= 50 && finalScore < 60) {
    warnings.push(
      '提示：毕业体测综合成绩 ≥ 50 分满足国家文件毕业底线，但等级仍属于“不及格”（< 60 分），部分高校评优、学位或推免要求以本校规定为准。'
    );
  }

  return {
    valid: true,
    isComplete: true,
    otherYearScores,
    otherYearsAverage,
    otherYearsContribution,
    graduationYearScore: effectiveGradScore,
    graduationYearContribution,
    finalScore,
    grade: gradeInfo.level,
    gradeLabel: gradeInfo.label,
    meetsGraduation50Line: finalScore >= standard.graduationPassLine,
    meetsPass60Line: finalScore >= 60,
    formulaText: `${effectiveGradScore.toFixed(1)} × 50% + ${otherYearsAverage.toFixed(2)} × 50% = ${finalScore.toFixed(1)} 分`,
    warnings,
  };
}

/**
 * 反推毕业当年至少需要考多少分才能达到指定毕业目标分（如 50 / 60 / 80 / 90）
 */
export function reverseRequiredGraduationYearScore(
  otherYearRawScores: Array<string | number | null | undefined>,
  targetGraduationScore: number,
  options: GraduationCalcOptions = {}
): GraduationReverseResult {
  const standard = options.standard ?? MOE_2014_UNIVERSITY_STANDARD;
  const maxAllowedYearScore = options.capYearAt100 ? 100 : standard.maxTotalScore;

  if (
    !Number.isFinite(targetGraduationScore) ||
    targetGraduationScore < 0 ||
    targetGraduationScore > maxAllowedYearScore
  ) {
    return {
      valid: false,
      error: `毕业目标分须在 0 ~ ${maxAllowedYearScore} 分之间`,
      targetGraduationScore,
      otherYearsAverage: 0,
      otherYearsContribution: 0,
      requiredGraduationYearScore: 0,
      maxAllowedYearScore,
      reachable: false,
      alreadyReached: false,
      explanation: '',
    };
  }

  const base = calculateGraduationScore(otherYearRawScores, null, options);
  if (!base.valid) {
    return {
      valid: false,
      error: base.error,
      targetGraduationScore,
      otherYearsAverage: 0,
      otherYearsContribution: 0,
      requiredGraduationYearScore: 0,
      maxAllowedYearScore,
      reachable: false,
      alreadyReached: false,
      explanation: '',
    };
  }

  if (base.otherYearScores.length === 0) {
    return {
      valid: false,
      error: '请先填写至少 1 个其他学年成绩再进行反推',
      targetGraduationScore,
      otherYearsAverage: 0,
      otherYearsContribution: 0,
      requiredGraduationYearScore: 0,
      maxAllowedYearScore,
      reachable: false,
      alreadyReached: false,
      explanation: '',
    };
  }

  // 反推：gradScore * 0.5 + otherAvg * 0.5 >= target => gradScore >= 2 * target - otherAvg
  // 为稳妥达标（避免 49.94 舍入为 49.9），向上保留 1 位小数，并验证正向计算
  const otherAvgRaw =
    base.otherYearScores.reduce((acc, s) => acc + s, 0) / base.otherYearScores.length;
  const rawNeeded = 2 * targetGraduationScore - otherAvgRaw;

  if (rawNeeded <= 0) {
    return {
      valid: true,
      targetGraduationScore,
      otherYearsAverage: base.otherYearsAverage,
      otherYearsContribution: base.otherYearsContribution,
      requiredGraduationYearScore: 0,
      maxAllowedYearScore,
      reachable: true,
      alreadyReached: true,
      explanation: `其他学年均分已贡献 ${base.otherYearsContribution.toFixed(1)} 分，仅凭此前学年已达到 ${targetGraduationScore} 分目标（但仍须按校规参加毕业当年体测）。`,
    };
  }

  // 向上取整至 0.1 分，确保未舍入前精确满足 grad*0.5 + otherAvg*0.5 >= target（不赌四舍五入进位）
  const req = Math.ceil(rawNeeded * 10 - 1e-9) / 10;

  const reachable = req <= maxAllowedYearScore;
  const maxPossibleGrad = calculateGraduationScore(
    otherYearRawScores,
    maxAllowedYearScore,
    options
  ).finalScore;

  return {
    valid: true,
    targetGraduationScore,
    otherYearsAverage: base.otherYearsAverage,
    otherYearsContribution: base.otherYearsContribution,
    requiredGraduationYearScore: roundTo(req, 1),
    maxAllowedYearScore,
    reachable,
    alreadyReached: false,
    explanation: reachable
      ? `其他学年均分 ${base.otherYearsAverage.toFixed(1)}（贡献 ${base.otherYearsContribution.toFixed(1)} 分），毕业当年至少需要达到 ${req.toFixed(1)} 分，毕业综合成绩方可达到 ${targetGraduationScore} 分。`
      : `其他学年均分 ${base.otherYearsAverage.toFixed(1)}（贡献 ${base.otherYearsContribution.toFixed(1)} 分），即使毕业当年达到上限 ${maxAllowedYearScore} 分，毕业综合成绩最高为 ${maxPossibleGrad?.toFixed(1) ?? '--'} 分，无法达到 ${targetGraduationScore} 分。`,
  };
}

export function getPresetYearsForSystem(system: AcademicSystem): string[] {
  switch (system) {
    case '4-year':
      return ['大一', '大二', '大三', '大四（毕业学年）'];
    case '3-year':
      return ['大一', '大二', '大三（毕业学年）'];
    case '5-year':
      return ['大一', '大二', '大三', '大四', '大五（毕业学年）'];
    case '2-year':
      return ['第一学年', '第二学年（毕业学年）'];
    case 'custom':
      return ['第1学年', '第2学年', '第3学年', '毕业学年'];
  }
}
