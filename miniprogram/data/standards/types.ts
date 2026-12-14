export type Gender = 'male' | 'female';

export type GradeGroup = 'freshman_sophomore' | 'junior_senior';

export type DemographicKey =
  | 'male_y12'
  | 'male_y34'
  | 'female_y12'
  | 'female_y34';

/**
 * 大学阶段 7 个评分组（其中力量项和耐力项按性别区分具体项目名称）
 */
export type StandardItemKey =
  | 'bmi'
  | 'vitalCapacity'
  | 'run50m'
  | 'sitAndReach'
  | 'standingLongJump'
  | 'strength'
  | 'endurance';

export type DetailedItemSlug =
  | 'bmi'
  | 'vitalCapacity'
  | 'run50m'
  | 'sitAndReach'
  | 'standingLongJump'
  | 'pullUps'
  | 'sitUps'
  | 'run1000m'
  | 'run800m'
  | 'bonus';

export type ScoreDirection = 'higher' | 'lower';

export type GradeLevel = 'excellent' | 'good' | 'pass' | 'fail';

export type BmiCategory = 'underweight' | 'normal' | 'overweight' | 'obese';

export interface ScoreTier {
  /** 单项标准分（100, 95, 90, ..., 60, 50, ..., 10） */
  score: number;
  /** 达到该档位所需的阈值（高优指标为 >= threshold，低优指标为 <= threshold） */
  threshold: number;
}

export interface BonusTier {
  /** 附加分（1 ~ 10） */
  bonus: number;
  /**
   * 相对单项100分基准的超额幅度：
   * - 高优指标（引体向上/仰卧起坐）：超过100分基准的次数（>= delta）
   * - 低优指标（1000米/800米）：快于100分基准的秒数（>= delta，即 baseline - actual >= delta）
   */
  delta: number;
}

export interface BmiBracket {
  category: BmiCategory;
  label: string;
  min: number | null;
  max: number | null;
  score: number;
}

export interface ItemMetadata {
  key: StandardItemKey;
  weight: number;
  direction?: ScoreDirection;
  maleName: string;
  femaleName: string;
  maleSlug: DetailedItemSlug;
  femaleSlug: DetailedItemSlug;
  unit: string;
  maleUnit?: string;
  femaleUnit?: string;
  hasBonus: boolean;
  /** 是否允许负数输入（仅坐位体前屈允许负数） */
  allowNegative?: boolean;
  /** 展示精度（小数位数） */
  precision: number;
}

export interface SourceReference {
  title: string;
  organization: string;
  documentNo?: string;
  publishedDate?: string;
  url: string;
  role: 'primary_official' | 'cross_verification';
}

export interface GradeThresholdRule {
  level: GradeLevel;
  label: string;
  minScore: number;
  maxScore: number | null;
}

export interface ScoringStandardData {
  id: string;
  name: string;
  shortName: string;
  version: string;
  documentNo: string;
  publishedDate: string;
  verifiedDate: string;
  scope: string;
  isNationalStandard: boolean;
  maxStandardScore: number;
  maxBonusScore: number;
  maxTotalScore: number;
  graduationPassLine: number;
  sources: SourceReference[];
  uncertainties: string[];
  gradeThresholds: GradeThresholdRule[];
  items: Record<StandardItemKey, ItemMetadata>;
  bmiRules: Record<Gender, BmiBracket[]>;
  /** 各人群单项评分表（不包含 BMI；按 score 降序排列） */
  tables: Record<DemographicKey, Record<Exclude<StandardItemKey, 'bmi'>, ScoreTier[]>>;
  /** 各性别加分指标评分表（按 bonus 降序排列） */
  bonusTables: Record<
    Gender,
    {
      strength: BonusTier[];
      endurance: BonusTier[];
    }
  >;
}
