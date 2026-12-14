import { describe, expect, it } from 'vitest';
import { predictTargetScore } from '../miniprogram/core/prediction/index';
import { calculateFitnessScore } from '../miniprogram/core/scoring/index';

describe('目标分数倒推模拟器（P0-2 核心算法与正向核验）', () => {
  const sampleMaleY12Locked6 = {
    heightCm: 175,
    weightKg: 65, // BMI 100 -> 15.0
    vitalCapacity: 3700, // 70 -> 10.5
    run50m: 8.1, // 70 -> 14.0
    sitAndReach: 10.7, // 70 -> 7.0
    standingLongJump: 228, // 70 -> 7.0
    strength: 10, // 60 -> 6.0
    // 累计 = 15 + 10.5 + 14 + 7 + 7 + 6 = 59.5，仅剩 1000米未测
  };

  it('单项目倒推：仅剩 1000 米，精确计算最低达标离散档位并通过正向引擎验证', () => {
    // 当前 59.5，目标 75.0 => 1000米至少需贡献 15.5 分 => 单项分 >= 77.5 => 正式评分表最低档 78 分（3'47" = 227s）
    const res = predictTargetScore({
      gender: 'male',
      gradeGroup: 'freshman_sophomore',
      targetTotalScore: 75,
      lockedInput: sampleMaleY12Locked6,
    });

    expect(res.status).toBe('feasible');
    expect(res.unlockedItems).toEqual(['endurance']);
    expect(res.lockedTotalScore).toBe(59.5);
    expect(res.neededContribution).toBe(15.5);
    expect(res.plans.length).toBeGreaterThanOrEqual(1);

    const minPlan = res.plans[0];
    expect(minPlan.items[0].standardScore).toBe(78);
    expect(minPlan.items[0].requiredValue).toBe(227);
    expect(minPlan.verifiedTotalScore).toBe(75.1);

    // 独立调用正向引擎二次核验
    const recheck = calculateFitnessScore(
      { ...sampleMaleY12Locked6, endurance: minPlan.items[0].requiredValue },
      'male',
      'freshman_sophomore'
    );
    expect(recheck.isComplete).toBe(true);
    expect(recheck.totalScore).toBeGreaterThanOrEqual(75);
    expect(recheck.totalScore).toBe(minPlan.verifiedTotalScore);

    // 确认低一档（76分 -> 232s）确实不足 75 分
    const lowerCheck = calculateFitnessScore(
      { ...sampleMaleY12Locked6, endurance: 232 },
      'male',
      'freshman_sophomore'
    );
    expect(lowerCheck.totalScore).toBeLessThan(75);
  });

  it('单项目倒推支持附加分参与（当需要超过100分标准分时自动启用加分档）', () => {
    // 当前 59.5，目标 83.0 => 1000米需要贡献 23.5 分 => 标准分 100(20分) + 附加分 +4(快16s => 181s = 3'01")
    const withBonus = predictTargetScore({
      gender: 'male',
      gradeGroup: 'freshman_sophomore',
      targetTotalScore: 83,
      lockedInput: sampleMaleY12Locked6,
      allowBonus: true,
    });
    expect(withBonus.status).toBe('feasible');
    expect(withBonus.plans[0].items[0].standardScore).toBe(100);
    expect(withBonus.plans[0].items[0].bonusScore).toBe(4);
    expect(withBonus.plans[0].items[0].requiredValue).toBe(181);
    expect(withBonus.plans[0].verifiedTotalScore).toBe(83.5);

    // 关闭附加分后，83 分应变为不可达（最高 59.5 + 20 = 79.5）
    const noBonus = predictTargetScore({
      gender: 'male',
      gradeGroup: 'freshman_sophomore',
      targetTotalScore: 83,
      lockedInput: sampleMaleY12Locked6,
      allowBonus: false,
    });
    expect(noBonus.status).toBe('unreachable');
    expect(noBonus.theoreticalMaxTotal).toBe(79.5);
    expect(noBonus.shortfall).toBe(3.5);
  });

  it('已测累计分已达目标时明确返回 already_reached 且附带剩余必测项提醒', () => {
    const res = predictTargetScore({
      gender: 'male',
      gradeGroup: 'freshman_sophomore',
      targetTotalScore: 50,
      lockedInput: sampleMaleY12Locked6,
    });
    expect(res.status).toBe('already_reached');
    expect(res.neededContribution).toBe(0);
    expect(res.remainingMandatoryReminder).toContain('1000米跑');
  });

  it('目标不可达时返回理论最高分与差距，并给出最高可达参考组合', () => {
    const res = predictTargetScore({
      gender: 'male',
      gradeGroup: 'freshman_sophomore',
      targetTotalScore: 95,
      lockedInput: sampleMaleY12Locked6,
    });
    // 最高 59.5 + 20(1000m标准分) + 10(1000m附加分) = 89.5 < 95
    expect(res.status).toBe('unreachable');
    expect(res.theoreticalMaxTotal).toBe(89.5);
    expect(res.shortfall).toBe(5.5);
    expect(res.maxAchievablePlan).toBeDefined();
    expect(res.maxAchievablePlan?.verifiedTotalScore).toBe(89.5);
  });

  it('多项目倒推：生成多种可行方案，且全部满足正向评分验证', () => {
    const locked3 = {
      heightCm: 162,
      weightKg: 52, // 女生 BMI 19.8 -> 100 * 0.15 = 15.0
      vitalCapacity: 2800, // 大一大二女 76 * 0.15 = 11.4
      sitAndReach: 15.1, // 74 * 0.10 = 7.4
      // 累计 33.8，剩余 50m、立定跳远、仰卧起坐、800m 四项未测
    };

    const res = predictTargetScore({
      gender: 'female',
      gradeGroup: 'freshman_sophomore',
      targetTotalScore: 80,
      lockedInput: locked3,
    });

    expect(res.status).toBe('feasible');
    expect(res.unlockedItems).toEqual(['run50m', 'standingLongJump', 'strength', 'endurance']);
    expect(res.plans.length).toBeGreaterThanOrEqual(2);

    for (const plan of res.plans) {
      expect(plan.verifiedResult.isComplete).toBe(true);
      expect(plan.verifiedTotalScore).toBeGreaterThanOrEqual(80);
      expect(plan.items.length).toBe(4);
    }
  });

  it('用户能力区间约束（含窄区间落于两档位之间）和优先项目重算均生效', () => {
    const locked4 = {
      heightCm: 175,
      weightKg: 65, // 15.0
      vitalCapacity: 3700, // 10.5
      sitAndReach: 10.7, // 7.0
      standingLongJump: 228, // 7.0
      // 累计 39.5，剩余 run50m, strength, endurance
    };

    const res = predictTargetScore({
      gender: 'male',
      gradeGroup: 'freshman_sophomore',
      targetTotalScore: 80,
      lockedInput: locked4,
      constraints: {
        // 50米最快只能跑 7.4s，最慢 8.2s
        run50m: { minNumeric: 7.4, maxNumeric: 8.2 },
        // 引体向上预计最多 12 个
        strength: { minNumeric: 0, maxNumeric: 12 },
        // 1000米区间故意设在两档之间（3'43"=223s ~ 3'46"=226s，均落入 78 分档 227s）
        endurance: { minNumeric: 223, maxNumeric: 226 },
      },
      priorityItems: ['run50m'],
    });

    // 校验 1000m 在 [223,226] 最高 78*0.2=15.6；50m 在 [7.4,8.2] 最高 76*0.2=15.2（7.5s）；引体最多 12个=68*0.1=6.8
    // 理论最高 = 39.5 + 15.6 + 15.2 + 6.8 = 77.1 < 80 => 精准识别在能力区间约束下不可达！
    expect(res.status).toBe('unreachable');
    expect(res.theoreticalMaxTotal).toBe(77.1);

    // 降低目标到 75 分，应在约束内可行，且所有推荐值严格落在用户区间内
    const feasibleRes = predictTargetScore({
      gender: 'male',
      gradeGroup: 'freshman_sophomore',
      targetTotalScore: 75,
      lockedInput: locked4,
      constraints: {
        run50m: { minNumeric: 7.4, maxNumeric: 8.2 },
        strength: { minNumeric: 0, maxNumeric: 12 },
        endurance: { minNumeric: 223, maxNumeric: 226 },
      },
      priorityItems: ['run50m'],
    });

    expect(feasibleRes.status).toBe('feasible');
    for (const plan of feasibleRes.plans) {
      expect(plan.verifiedTotalScore).toBeGreaterThanOrEqual(75);
      const r50 = plan.items.find((i) => i.key === 'run50m')!;
      const str = plan.items.find((i) => i.key === 'strength')!;
      const end = plan.items.find((i) => i.key === 'endurance')!;
      expect(r50.requiredValue).toBeGreaterThanOrEqual(7.4);
      expect(r50.requiredValue).toBeLessThanOrEqual(8.2);
      expect(str.requiredValue).toBeLessThanOrEqual(12);
      expect(end.requiredValue).toBeGreaterThanOrEqual(223);
      expect(end.requiredValue).toBeLessThanOrEqual(226);
    }
  });

  it('全部 7 项未测（含 BMI 未锁定）也能快速求解并通过正向核验', () => {
    const start = Date.now();
    const res = predictTargetScore({
      gender: 'male',
      gradeGroup: 'junior_senior',
      targetTotalScore: 90,
      lockedInput: {},
    });
    const elapsed = Date.now() - start;

    expect(res.status).toBe('feasible');
    expect(res.unlockedItems.length).toBe(7);
    expect(res.plans.length).toBeGreaterThanOrEqual(2);
    expect(elapsed).toBeLessThan(500);
    for (const plan of res.plans) {
      expect(plan.verifiedTotalScore).toBeGreaterThanOrEqual(90);
      expect(plan.verifiedResult.isComplete).toBe(true);
    }
  });

  it('非法目标总分返回 invalid_request', () => {
    expect(
      predictTargetScore({
        gender: 'male',
        gradeGroup: 'freshman_sophomore',
        targetTotalScore: 125,
        lockedInput: {},
      }).status
    ).toBe('invalid_request');
    expect(
      predictTargetScore({
        gender: 'male',
        gradeGroup: 'freshman_sophomore',
        targetTotalScore: -1,
        lockedInput: {},
      }).status
    ).toBe('invalid_request');
  });
});
