import { MOE_2014_UNIVERSITY_STANDARD } from './moe-2014-university';
import {
  DemographicKey,
  DetailedItemSlug,
  Gender,
  GradeGroup,
  ItemMetadata,
  ScoringStandardData,
  StandardItemKey,
} from './types';

export * from './types';
export { MOE_2014_UNIVERSITY_STANDARD };

const STANDARD_REGISTRY: Record<string, ScoringStandardData> = {
  [MOE_2014_UNIVERSITY_STANDARD.id]: MOE_2014_UNIVERSITY_STANDARD,
};

export function getDefaultStandard(): ScoringStandardData {
  return MOE_2014_UNIVERSITY_STANDARD;
}

export function getStandardById(id?: string): ScoringStandardData {
  if (!id) {
    return MOE_2014_UNIVERSITY_STANDARD;
  }
  return STANDARD_REGISTRY[id] ?? MOE_2014_UNIVERSITY_STANDARD;
}

export function listStandards(): ScoringStandardData[] {
  return Object.values(STANDARD_REGISTRY);
}

export function getDemographicKey(gender: Gender, gradeGroup: GradeGroup): DemographicKey {
  if (gender === 'male') {
    return gradeGroup === 'freshman_sophomore' ? 'male_y12' : 'male_y34';
  }
  return gradeGroup === 'freshman_sophomore' ? 'female_y12' : 'female_y34';
}

export function getDemographicLabel(gender: Gender, gradeGroup: GradeGroup): string {
  const genderLabel = gender === 'male' ? '男生' : '女生';
  const gradeLabel = gradeGroup === 'freshman_sophomore' ? '大一、大二' : '大三、大四';
  return `${genderLabel} · ${gradeLabel}`;
}

export function getItemDisplayName(
  itemKey: StandardItemKey,
  gender: Gender,
  standard: ScoringStandardData = MOE_2014_UNIVERSITY_STANDARD
): string {
  const meta: ItemMetadata = standard.items[itemKey];
  return gender === 'male' ? meta.maleName : meta.femaleName;
}

export const ALL_STANDARD_ITEM_KEYS: readonly StandardItemKey[] = [
  'bmi',
  'vitalCapacity',
  'run50m',
  'sitAndReach',
  'standingLongJump',
  'strength',
  'endurance',
] as const;

export const ITEM_SLUG_MAP: Record<
  DetailedItemSlug,
  {
    itemKey: StandardItemKey | 'bonus';
    title: string;
    seoTitle: string;
    defaultGender?: Gender;
    description: string;
  }
> = {
  bmi: {
    itemKey: 'bmi',
    title: '体重指数（BMI）',
    seoTitle: '大学生体测BMI评分标准',
    description: '体重指数占大学体测总分 15%，男生正常区间 17.9~23.9，女生正常区间 17.2~23.9。',
  },
  vitalCapacity: {
    itemKey: 'vitalCapacity',
    title: '肺活量',
    seoTitle: '大学生肺活量评分标准',
    description: '肺活量占大学体测总分 15%，衡量呼吸系统机能，按大一大二与大三大四分别评定。',
  },
  run50m: {
    itemKey: 'run50m',
    title: '50米跑',
    seoTitle: '大学生50米跑评分标准',
    description: '50米跑占大学体测总分 20%，记录精确到 0.1 秒并执行非零进位规则。',
  },
  sitAndReach: {
    itemKey: 'sitAndReach',
    title: '坐位体前屈',
    seoTitle: '大学生坐位体前屈评分标准',
    description:
      '坐位体前屈占大学体测总分 10%，支持负数实测值记录，大一大二男生 10 分档最低至 -1.3cm。',
  },
  standingLongJump: {
    itemKey: 'standingLongJump',
    title: '立定跳远',
    seoTitle: '大学生立定跳远评分标准',
    description: '立定跳远占大学体测总分 10%，反映下肢爆发力，测试两次取最好成绩。',
  },
  pullUps: {
    itemKey: 'strength',
    title: '引体向上（男）',
    seoTitle: '大学生引体向上评分标准',
    defaultGender: 'male',
    description:
      '引体向上为男生必测与加分项，权重 10%，超过 100 分基准可额外获得最高 10 分附加分。',
  },
  sitUps: {
    itemKey: 'strength',
    title: '1分钟仰卧起坐（女）',
    seoTitle: '大学生仰卧起坐评分标准',
    defaultGender: 'female',
    description:
      '1分钟仰卧起坐为女生必测与加分项，权重 10%，超过 100 分基准可获得最高 10 分附加分。',
  },
  run1000m: {
    itemKey: 'endurance',
    title: '1000米跑（男）',
    seoTitle: '大学生1000米评分标准',
    defaultGender: 'male',
    description:
      '1000米跑为男生高权重与加分项，权重 20%，快于 100 分基准可额外获得最高 10 分附加分。',
  },
  run800m: {
    itemKey: 'endurance',
    title: '800米跑（女）',
    seoTitle: '大学生800米评分标准',
    defaultGender: 'female',
    description:
      '800米跑为女生高权重与加分项，权重 20%，快于 100 分基准可额外获得最高 10 分附加分。',
  },
  bonus: {
    itemKey: 'bonus',
    title: '附加分加分标准',
    seoTitle: '大学生体测加分标准',
    description:
      '大学阶段男生加分项为引体向上与1000米跑，女生为1分钟仰卧起坐与800米跑，单项最高加10分、总计最高加20分。',
  },
};
