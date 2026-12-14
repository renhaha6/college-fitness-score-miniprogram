import { describe, expect, it } from 'vitest';
import {
  ALL_STANDARD_ITEM_KEYS,
  MOE_2014_UNIVERSITY_STANDARD,
  getDefaultStandard,
  getStandardById,
  listStandards,
} from '../miniprogram/data/standards/index';

describe('MOE 2014 大学评分标准数据完整性与独立核验点校验', () => {
  const std = getDefaultStandard();

  it('权重之和必须严格等于 1.00', () => {
    const sum = ALL_STANDARD_ITEM_KEYS.reduce((acc, key) => acc + std.items[key].weight, 0);
    expect(sum).toBeCloseTo(1.0, 10);
    expect(std.items.bmi.weight).toBe(0.15);
    expect(std.items.vitalCapacity.weight).toBe(0.15);
    expect(std.items.run50m.weight).toBe(0.2);
    expect(std.items.sitAndReach.weight).toBe(0.1);
    expect(std.items.standingLongJump.weight).toBe(0.1);
    expect(std.items.strength.weight).toBe(0.1);
    expect(std.items.endurance.weight).toBe(0.2);
  });

  it('保留完整元数据与双权威来源记录', () => {
    expect(std.documentNo).toBe('教体艺〔2014〕5号');
    expect(std.publishedDate).toBe('2014-07-07');
    expect(std.isNationalStandard).toBe(true);
    expect(std.sources.length).toBeGreaterThanOrEqual(2);
    expect(std.sources.some((s) => s.role === 'primary_official')).toBe(true);
    expect(std.sources.some((s) => s.role === 'cross_verification')).toBe(true);
    expect(std.uncertainties.length).toBeGreaterThan(0);
    expect(listStandards().length).toBeGreaterThanOrEqual(1);
    expect(getStandardById('unknown-id').id).toBe(MOE_2014_UNIVERSITY_STANDARD.id);
  });

  it('四类人群所有单项评分表必须严格单调（分数降序、阈值方向一致）', () => {
    const groups = ['male_y12', 'male_y34', 'female_y12', 'female_y34'] as const;
    const itemKeys = [
      'vitalCapacity',
      'run50m',
      'sitAndReach',
      'standingLongJump',
      'strength',
      'endurance',
    ] as const;

    for (const group of groups) {
      for (const itemKey of itemKeys) {
        const tiers = std.tables[group][itemKey];
        const isHigher = std.items[itemKey].direction === 'higher';

        // 男生引体向上正式评分表为 15 档（78/74/70/66/62 为空），其余全部 20 档
        if ((group === 'male_y12' || group === 'male_y34') && itemKey === 'strength') {
          expect(tiers.length).toBe(15);
        } else {
          expect(tiers.length).toBe(20);
        }

        for (let i = 1; i < tiers.length; i++) {
          expect(tiers[i].score).toBeLessThan(tiers[i - 1].score);
          if (isHigher) {
            expect(tiers[i].threshold).toBeLessThan(tiers[i - 1].threshold);
          } else {
            expect(tiers[i].threshold).toBeGreaterThan(tiers[i - 1].threshold);
          }
        }
      }
    }
  });

  it('大三大四同分数要求应严格不低于大一大二标准', () => {
    const itemKeys = [
      'vitalCapacity',
      'run50m',
      'sitAndReach',
      'standingLongJump',
      'strength',
      'endurance',
    ] as const;

    for (const itemKey of itemKeys) {
      const isHigher = std.items[itemKey].direction === 'higher';
      const pairs = [
        ['male_y12', 'male_y34'],
        ['female_y12', 'female_y34'],
      ] as const;

      for (const [y12, y34] of pairs) {
        const t12 = std.tables[y12][itemKey];
        const t34 = std.tables[y34][itemKey];
        expect(t12.length).toBe(t34.length);
        for (let i = 0; i < t12.length; i++) {
          expect(t12[i].score).toBe(t34[i].score);
          if (isHigher) {
            expect(t34[i].threshold).toBeGreaterThanOrEqual(t12[i].threshold);
          } else {
            expect(t34[i].threshold).toBeLessThanOrEqual(t12[i].threshold);
          }
        }
      }
    }
  });

  it('关键官方核验锚点（100分、80分、60分、10分）与《国家学生体质健康标准（2014年修订）》一致', () => {
    const find = (
      group: keyof typeof std.tables,
      item: keyof (typeof std.tables)['male_y12'],
      score: number
    ) => std.tables[group][item].find((t) => t.score === score)?.threshold;

    // 肺活量
    expect(find('male_y12', 'vitalCapacity', 100)).toBe(5040);
    expect(find('male_y12', 'vitalCapacity', 60)).toBe(3100);
    expect(find('male_y12', 'vitalCapacity', 10)).toBe(2300);
    expect(find('male_y34', 'vitalCapacity', 100)).toBe(5140);
    expect(find('male_y34', 'vitalCapacity', 60)).toBe(3200);
    expect(find('male_y34', 'vitalCapacity', 10)).toBe(2350);
    expect(find('female_y12', 'vitalCapacity', 100)).toBe(3400);
    expect(find('female_y12', 'vitalCapacity', 60)).toBe(2000);
    expect(find('female_y34', 'vitalCapacity', 100)).toBe(3450);
    expect(find('female_y34', 'vitalCapacity', 60)).toBe(2050);

    // 50米跑
    expect(find('male_y12', 'run50m', 100)).toBe(6.7);
    expect(find('male_y12', 'run50m', 60)).toBe(9.1);
    expect(find('male_y34', 'run50m', 100)).toBe(6.6);
    expect(find('male_y34', 'run50m', 60)).toBe(9.0);
    expect(find('female_y12', 'run50m', 100)).toBe(7.5);
    expect(find('female_y12', 'run50m', 60)).toBe(10.3);
    expect(find('female_y34', 'run50m', 100)).toBe(7.4);
    expect(find('female_y34', 'run50m', 60)).toBe(10.2);

    // 坐位体前屈（含负值）
    expect(find('male_y12', 'sitAndReach', 100)).toBe(24.9);
    expect(find('male_y12', 'sitAndReach', 60)).toBe(3.7);
    expect(find('male_y12', 'sitAndReach', 10)).toBe(-1.3);
    expect(find('male_y34', 'sitAndReach', 85)).toBe(19.9);
    expect(find('male_y34', 'sitAndReach', 80)).toBe(18.2);
    expect(find('male_y34', 'sitAndReach', 10)).toBe(-0.8);
    expect(find('female_y12', 'sitAndReach', 100)).toBe(25.8);
    expect(find('female_y12', 'sitAndReach', 60)).toBe(6.0);
    expect(find('female_y34', 'sitAndReach', 100)).toBe(26.3);
    expect(find('female_y34', 'sitAndReach', 80)).toBe(19.5);
    expect(find('female_y34', 'sitAndReach', 60)).toBe(6.5);

    // 立定跳远
    expect(find('male_y12', 'standingLongJump', 100)).toBe(273);
    expect(find('male_y12', 'standingLongJump', 60)).toBe(208);
    expect(find('male_y34', 'standingLongJump', 100)).toBe(275);
    expect(find('male_y34', 'standingLongJump', 60)).toBe(210);
    expect(find('female_y12', 'standingLongJump', 100)).toBe(207);
    expect(find('female_y12', 'standingLongJump', 60)).toBe(151);
    expect(find('female_y34', 'standingLongJump', 100)).toBe(208);
    expect(find('female_y34', 'standingLongJump', 60)).toBe(152);

    // 引体向上 / 1分钟仰卧起坐
    expect(find('male_y12', 'strength', 100)).toBe(19);
    expect(find('male_y12', 'strength', 60)).toBe(10);
    expect(find('male_y12', 'strength', 10)).toBe(5);
    expect(find('male_y34', 'strength', 100)).toBe(20);
    expect(find('male_y34', 'strength', 60)).toBe(11);
    expect(find('female_y12', 'strength', 100)).toBe(56);
    expect(find('female_y12', 'strength', 60)).toBe(26);
    expect(find('female_y34', 'strength', 100)).toBe(57);
    expect(find('female_y34', 'strength', 60)).toBe(27);

    // 1000米 / 800米
    expect(find('male_y12', 'endurance', 100)).toBe(197); // 3'17"
    expect(find('male_y12', 'endurance', 60)).toBe(272); // 4'32"
    expect(find('male_y34', 'endurance', 100)).toBe(195); // 3'15"
    expect(find('male_y34', 'endurance', 60)).toBe(270); // 4'30"
    expect(find('female_y12', 'endurance', 100)).toBe(198); // 3'18"
    expect(find('female_y12', 'endurance', 60)).toBe(274); // 4'34"
    expect(find('female_y34', 'endurance', 100)).toBe(196); // 3'16"
    expect(find('female_y34', 'endurance', 60)).toBe(272); // 4'32"
  });
});
