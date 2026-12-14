import { describe, expect, it } from 'vitest';
import { calculateGraduationScore } from '../miniprogram/core/graduation/index';
import { predictTargetScore } from '../miniprogram/core/prediction/index';
import { calculateFitnessScore } from '../miniprogram/core/scoring/index';
import {
  LocalStorageManager,
  STORAGE_KEYS,
  createMemoryStorageAdapter,
} from '../miniprogram/core/storage/index';
import { AdSlotKey, DEFAULT_AD_CONFIG, resolveAdSlotState } from '../miniprogram/services/adConfig';

describe('审计回归测试：精准锁定核心引擎、存储与广告边界缺陷', () => {
  it('BUG-1: 单边能力约束（仅 maxNumeric 或仅 minNumeric）不得产生 ±Infinity 或导致正向校验失败', () => {
    const locked5 = {
      heightCm: 175,
      weightKg: 65, // 15.0
      vitalCapacity: 3700, // 10.5
      run50m: 8.1, // 14.0
      sitAndReach: 10.7, // 7.0
      standingLongJump: 228, // 7.0
    };

    // 仅设引体向上上限 maxNumeric=12，且仅设 1000m 最快能力 minNumeric=230
    const res = predictTargetScore({
      gender: 'male',
      gradeGroup: 'freshman_sophomore',
      targetTotalScore: 60,
      lockedInput: locked5,
      constraints: {
        strength: { maxNumeric: 12 },
        endurance: { minNumeric: 230 },
      },
    });

    expect(res.status).toBe('feasible');
    expect(res.plans.length).toBeGreaterThanOrEqual(1);
    for (const plan of res.plans) {
      expect(plan.verifiedResult.isComplete).toBe(true);
      expect(plan.verifiedResult.hasInvalidInput).toBe(false);
      for (const item of plan.items) {
        expect(Number.isFinite(item.requiredValue)).toBe(true);
      }
      const strItem = plan.items.find((i) => i.key === 'strength')!;
      const endItem = plan.items.find((i) => i.key === 'endurance')!;
      expect(strItem.requiredValue).toBeLessThanOrEqual(12);
      expect(endItem.requiredValue).toBeGreaterThanOrEqual(230);
    }

    // 未锁定 BMI 且仅设单边上限 maxNumeric=25 或下限 minNumeric=20
    const bmiLocked6 = {
      vitalCapacity: 3700,
      run50m: 8.1,
      sitAndReach: 10.7,
      standingLongJump: 228,
      strength: 10,
      endurance: 272,
    };

    const bmiMaxOnly = predictTargetScore({
      gender: 'male',
      gradeGroup: 'freshman_sophomore',
      targetTotalScore: 65,
      lockedInput: bmiLocked6,
      constraints: {
        bmi: { maxNumeric: 25.0 },
      },
    });
    expect(bmiMaxOnly.status).toBe('feasible');
    for (const plan of bmiMaxOnly.plans) {
      expect(plan.verifiedResult.isComplete).toBe(true);
      expect(plan.verifiedResult.items.bmi.status).toBe('valid');
      expect(Number.isFinite(plan.items[0].requiredValue)).toBe(true);
      expect(plan.items[0].requiredValue).toBeLessThanOrEqual(25.0);
    }

    const bmiMinOnly = predictTargetScore({
      gender: 'male',
      gradeGroup: 'freshman_sophomore',
      targetTotalScore: 65,
      lockedInput: bmiLocked6,
      constraints: {
        bmi: { minNumeric: 20.0 },
      },
    });
    expect(bmiMinOnly.status).toBe('feasible');
    for (const plan of bmiMinOnly.plans) {
      expect(plan.verifiedResult.isComplete).toBe(true);
      expect(plan.verifiedResult.items.bmi.status).toBe('valid');
      expect(Number.isFinite(plan.items[0].requiredValue)).toBe(true);
      expect(plan.items[0].requiredValue).toBeGreaterThanOrEqual(20.0);
    }
  });

  it('BUG-2: 关闭附加分（allowBonus: false）时，即使约束值超过100分基准也不得把待测项附加分计入达标', () => {
    const locked6 = {
      heightCm: 175,
      weightKg: 65, // 15.0
      vitalCapacity: 3700, // 10.5
      run50m: 8.1, // 14.0
      sitAndReach: 10.7, // 7.0
      standingLongJump: 228, // 7.0
      strength: 10, // 6.0 => 累计 59.5
    };

    // 固定预期 170s（标准分100=20分，实际超基准可加7分），但 allowBonus=false
    const resExpected = predictTargetScore({
      gender: 'male',
      gradeGroup: 'freshman_sophomore',
      targetTotalScore: 83,
      lockedInput: locked6,
      allowBonus: false,
      constraints: {
        endurance: { expectedValue: 170 },
      },
    });
    expect(resExpected.status).toBe('unreachable');
    expect(resExpected.theoreticalMaxTotal).toBe(79.5);
    expect(resExpected.maxAchievablePlan?.verifiedBonusScore).toBe(0);
    expect(resExpected.maxAchievablePlan?.items[0].bonusScore).toBe(0);

    // 能力区间落在加分区 [162, 180]，allowBonus=false 仍不得计入待测项附加分
    const resRange = predictTargetScore({
      gender: 'male',
      gradeGroup: 'freshman_sophomore',
      targetTotalScore: 83,
      lockedInput: locked6,
      allowBonus: false,
      constraints: {
        endurance: { minNumeric: 162, maxNumeric: 180 },
      },
    });
    expect(resRange.status).toBe('unreachable');
    expect(resRange.theoreticalMaxTotal).toBe(79.5);
    expect(resRange.maxAchievablePlan?.verifiedBonusScore).toBe(0);
  });

  it('BUG-3: 理论最高未舍入分为 59.95（四舍五入为 60.0）时，目标 60 必须返回 unreachable 且 shortfall > 0，绝不返回 feasible + 空方案', () => {
    const locked6Sum5395 = {
      heightCm: 170,
      weightKg: 82, // BMI 28.4 肥胖 => 60 * 0.15 = 9.00
      vitalCapacity: 4550, // 85 * 0.15 = 12.75
      run50m: 8.5, // 66 * 0.20 = 13.20
      sitAndReach: 10.7, // 70 * 0.10 = 7.00
      standingLongJump: 208, // 60 * 0.10 = 6.00
      strength: 10, // 60 * 0.10 = 6.00
      // 累计精确 = 53.95
    };

    const res = predictTargetScore({
      gender: 'male',
      gradeGroup: 'freshman_sophomore',
      targetTotalScore: 60,
      lockedInput: locked6Sum5395,
      constraints: {
        // 1000m 限制在 5'32"(332s, 30分=6.0) ~ 6'12"(372s, 10分=2.0) => 最高精确 59.95
        endurance: { minNumeric: 332, maxNumeric: 372 },
      },
    });

    expect(res.status).toBe('unreachable');
    expect(res.plans).toEqual([]);
    expect(res.shortfall).toBeCloseTo(0.05, 5);
    expect(res.theoreticalMaxTotal).toBe(59.95);
    expect(res.maxAchievablePlan).toBeDefined();
  });

  it('BUG-4: 约束值包含小数坐位体前屈/非整数力量区间/越界约束时，应与正向引擎保持一致或返回 invalid_request', () => {
    const locked6Sum645 = {
      heightCm: 175,
      weightKg: 65, // 15.0
      vitalCapacity: 3700, // 10.5
      run50m: 8.1, // 14.0
      standingLongJump: 228, // 7.0
      strength: 10, // 6.0
      endurance: 272, // 12.0 => 累计 64.5
    };

    // 坐位体前屈 expectedValue: 3.66 在正向验证中四舍五入为 3.7 (60分=6.0) => 64.5 + 6.0 = 70.5
    const sitRes = predictTargetScore({
      gender: 'male',
      gradeGroup: 'freshman_sophomore',
      targetTotalScore: 70.5,
      lockedInput: locked6Sum645,
      constraints: {
        sitAndReach: { expectedValue: 3.66 },
      },
    });
    expect(sitRes.status).toBe('feasible');
    expect(sitRes.plans[0].items[0].requiredValue).toBe(3.7);
    expect(sitRes.plans[0].items[0].standardScore).toBe(60);
    expect(sitRes.plans[0].verifiedResult.isComplete).toBe(true);

    // 力量项区间 [10.2, 10.8] 不含整数次，应明确返回 invalid_request
    const badStrengthRange = predictTargetScore({
      gender: 'male',
      gradeGroup: 'freshman_sophomore',
      targetTotalScore: 60,
      lockedInput: {
        heightCm: 175,
        weightKg: 65,
        vitalCapacity: 3700,
        run50m: 8.1,
        sitAndReach: 10.7,
        standingLongJump: 228,
        endurance: 272,
      },
      constraints: {
        strength: { minNumeric: 10.2, maxNumeric: 10.8 },
      },
    });
    expect(badStrengthRange.status).toBe('invalid_request');

    // 越界预期值（50米跑 2.0 秒）应返回 invalid_request
    const outOfRangeRun50 = predictTargetScore({
      gender: 'male',
      gradeGroup: 'freshman_sophomore',
      targetTotalScore: 80,
      lockedInput: {},
      constraints: {
        run50m: { expectedValue: 2.0 },
      },
    });
    expect(outOfRangeRun50.status).toBe('invalid_request');
  });

  it('BUG-7: 损坏的部分历史记录、空白更新补丁、十六进制毕业输入与未知广告位 key 均安全容错', () => {
    const adapter = createMemoryStorageAdapter({
      [STORAGE_KEYS.SCHEMA_VERSION]: 1,
      [STORAGE_KEYS.HISTORY_RECORDS]: [
        {
          id: 'partial_corrupt_1',
          academicYear: '2025-2026',
          totalScore: 80,
          gender: 'male',
        },
        {
          id: 'partial_corrupt_2',
          academicYear: '2024-2025',
          totalScore: 75,
          gender: 'male',
        },
      ],
    });
    const mgr = new LocalStorageManager(adapter);
    expect(() => mgr.listHistory()).not.toThrow();
    expect(mgr.listHistory()).toEqual([]);

    // 空白字符串更新不得覆盖原有有效学年/年级
    const sampleRes = calculateFitnessScore(
      { heightCm: 175, weightKg: 65 },
      'male',
      'freshman_sophomore'
    );
    const added = mgr.addHistoryRecord({
      academicYear: '2025-2026',
      gradeName: '大二',
      testDate: '2025-10-15',
      input: { heightCm: 175, weightKg: 65 },
      result: sampleRes,
    });
    const updated = mgr.updateHistoryRecord(added.id, {
      academicYear: '   ',
      gradeName: '',
      testDate: '  ',
      note: '   ',
    });
    expect(updated?.academicYear).toBe('2025-2026');
    expect(updated?.gradeName).toBe('大二');
    expect(updated?.testDate).toBe('2025-10-15');
    expect(updated?.note).toBeUndefined();

    // 毕业计算器应拒绝非十进制字面量（如 0x40 / 1e2）
    expect(calculateGraduationScore(['0x40', 80], 80).valid).toBe(false);
    expect(calculateGraduationScore(['1e2', 80], 80).valid).toBe(false);

    // 未知广告位 key 不崩溃且返回不可渲染
    expect(() =>
      resolveAdSlotState('nonExistentSlot' as AdSlotKey, DEFAULT_AD_CONFIG, false)
    ).not.toThrow();
    expect(
      resolveAdSlotState('nonExistentSlot' as AdSlotKey, DEFAULT_AD_CONFIG, false).shouldRender
    ).toBe(false);
  });
});
