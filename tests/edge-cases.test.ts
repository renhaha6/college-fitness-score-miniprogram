import { describe, expect, it } from 'vitest';
import { predictTargetScore } from '../miniprogram/core/prediction/index';
import { calculateFitnessScore } from '../miniprogram/core/scoring/index';
import {
  LocalStorageManager,
  STORAGE_KEYS,
  createMemoryStorageAdapter,
} from '../miniprogram/core/storage/index';
import { formatItemValue } from '../miniprogram/core/validation/index';
import { Gender, GradeGroup, StandardItemKey } from '../miniprogram/data/standards/index';

describe('深度边界条件与对抗性场景测试', () => {
  it('四类人群全项手算对照（精确验证权重、大一大二与大三大四分档差异）', () => {
    // 同一组实测成绩在男生大一大二 vs 大三大四的差异
    const maleInput = {
      heightCm: 178,
      weightKg: 70, // BMI 22.1 -> 正常 100 * 0.15 = 15.0
      vitalCapacity: 4300, // Y12=80(12.0), Y34=78(11.7)
      run50m: 7.1, // Y12=80(16.0), Y34=78(15.6)
      sitAndReach: 17.7, // Y12=80(8.0), Y34=78(7.8)
      standingLongJump: 248, // Y12=80(8.0), Y34=78(7.8)
      strength: 15, // Y12=80(8.0), Y34=76(7.6) (引体向上无78档!)
      endurance: { minutes: 3, seconds: 42 }, // 222s: Y12=80(16.0), Y34=78(15.6)
    };

    const y12 = calculateFitnessScore(maleInput, 'male', 'freshman_sophomore');
    expect(y12.isComplete).toBe(true);
    expect(y12.standardScore).toBe(83); // 15 + 12 + 16 + 8 + 8 + 8 + 16 = 83.0
    expect(y12.grade).toBe('good');

    const y34 = calculateFitnessScore(maleInput, 'male', 'junior_senior');
    expect(y34.isComplete).toBe(true);
    expect(y34.items.strength.standardScore).toBe(76);
    expect(y34.standardScore).toBe(81.1); // 15 + 11.7 + 15.6 + 7.8 + 7.8 + 7.6 + 15.6 = 81.1
    expect(y34.grade).toBe('good');

    // 女生大一大二 vs 大三大四对照
    const femaleInput = {
      heightCm: 164,
      weightKg: 54, // BMI 20.1 -> 100 * 0.15 = 15.0
      vitalCapacity: 3000, // Y12=80(12.0), Y34=78(11.7)
      run50m: 8.3, // Y12=80(16.0), Y34=78(15.6)
      sitAndReach: 19.0, // Y12=80(8.0), Y34=78(7.8)
      standingLongJump: 181, // Y12=80(8.0), Y34=78(7.8)
      strength: 46, // Y12=80(8.0), Y34=78(7.8)
      endurance: { minutes: 3, seconds: 44 }, // 224s: Y12=80(16.0), Y34=78(15.6)
    };
    const fy12 = calculateFitnessScore(femaleInput, 'female', 'freshman_sophomore');
    expect(fy12.standardScore).toBe(83);
    const fy34 = calculateFitnessScore(femaleInput, 'female', 'junior_senior');
    expect(fy34.standardScore).toBe(81.3); // 15 + 11.7 + 15.6 + 7.8 + 7.8 + 7.8 + 15.6 = 81.3
  });

  it('BMI 半填写提示、输入 0 区分与长跑小数秒非零进位', () => {
    const onlyHeight = calculateFitnessScore({ heightCm: 175 }, 'male', 'freshman_sophomore');
    expect(onlyHeight.items.bmi.status).toBe('untested');
    expect(onlyHeight.items.bmi.warning).toContain('体重');

    const zeroHigher = calculateFitnessScore(
      { vitalCapacity: 0, standingLongJump: 0, run50m: 0, endurance: 0 },
      'male',
      'freshman_sophomore'
    );
    expect(zeroHigher.items.vitalCapacity.status).toBe('valid');
    expect(zeroHigher.items.vitalCapacity.standardScore).toBe(0);
    expect(zeroHigher.items.standingLongJump.status).toBe('valid');
    expect(zeroHigher.items.standingLongJump.standardScore).toBe(0);
    expect(zeroHigher.items.run50m.status).toBe('invalid');
    expect(zeroHigher.items.endurance.status).toBe('invalid');

    // 大一大二男 1000m 80分=222s；222.1s 非零进位为 223s => 落到 78 分
    const decRun = calculateFitnessScore({ endurance: 222.1 }, 'male', 'freshman_sophomore');
    expect(decRun.items.endurance.normalizedValue).toBe(223);
    expect(decRun.items.endurance.standardScore).toBe(78);
    expect(decRun.items.endurance.warning).toContain('非零进位');
  });

  it('倒推引擎支持固定 expectedValue、反序区间自动修正以及未锁定 BMI 区间约束', () => {
    const res = predictTargetScore({
      gender: 'male',
      gradeGroup: 'freshman_sophomore',
      targetTotalScore: 70,
      lockedInput: {
        vitalCapacity: 3700, // 70 -> 10.5
        run50m: 8.1, // 70 -> 14.0
        sitAndReach: 10.7, // 70 -> 7.0
        standingLongJump: 228, // 70 -> 7.0
      },
      constraints: {
        // BMI 限制在超重区间 [24.5, 27.0] => 只能得 80 分 (12.0)
        bmi: { minNumeric: 24.5, maxNumeric: 27.0 },
        // 引体向上固定预期 10 次 => 60 分 (6.0)
        strength: { expectedValue: 10 },
        // 1000m 反序填写 [270, 210] => 应自动归一化为 [210, 270]
        endurance: { minNumeric: 270, maxNumeric: 210 },
      },
    });

    expect(res.status).toBe('feasible');
    expect(res.plans.length).toBeGreaterThanOrEqual(1);
    for (const plan of res.plans) {
      const bmiItem = plan.items.find((i) => i.key === 'bmi')!;
      const strItem = plan.items.find((i) => i.key === 'strength')!;
      const endItem = plan.items.find((i) => i.key === 'endurance')!;
      expect(bmiItem.standardScore).toBe(80);
      expect(strItem.standardScore).toBe(60);
      expect(endItem.requiredValue).toBeGreaterThanOrEqual(210);
      expect(endItem.requiredValue).toBeLessThanOrEqual(270);
      // 严禁依赖四舍五入赌运气，原始未舍入总分必须 >= 70
      expect(plan.verifiedResult.totalScoreRaw).toBeGreaterThanOrEqual(70);
    }
  });

  it('倒推引擎在四类人群与多组目标（50/60/80/90/100/110）下 100% 通过正向复算不变式', () => {
    const scenarios: Array<{ gender: Gender; group: GradeGroup; target: number }> = [
      { gender: 'male', group: 'freshman_sophomore', target: 50 },
      { gender: 'male', group: 'freshman_sophomore', target: 60 },
      { gender: 'male', group: 'junior_senior', target: 80 },
      { gender: 'female', group: 'freshman_sophomore', target: 90 },
      { gender: 'female', group: 'junior_senior', target: 100 },
      { gender: 'male', group: 'freshman_sophomore', target: 110 },
    ];

    for (const sc of scenarios) {
      const pred = predictTargetScore({
        gender: sc.gender,
        gradeGroup: sc.group,
        targetTotalScore: sc.target,
        lockedInput: {
          heightCm: 170,
          weightKg: 60,
          vitalCapacity: sc.gender === 'male' ? 3700 : 2500,
        },
      });
      expect(pred.status).toBe('feasible');
      for (const plan of pred.plans) {
        expect(plan.verifiedResult.isComplete).toBe(true);
        expect(plan.verifiedResult.totalScoreRaw).toBeGreaterThanOrEqual(sc.target - 1e-9);
        expect(plan.verifiedTotalScore).toBeGreaterThanOrEqual(sc.target);
      }
    }
  });

  it('存储层面对损坏数据（非数组/空对象）与格式化函数全项兜底不崩溃', () => {
    const adapter = createMemoryStorageAdapter({
      [STORAGE_KEYS.SCHEMA_VERSION]: 1,
      [STORAGE_KEYS.HISTORY_RECORDS]: 'corrupted-string',
      [STORAGE_KEYS.CALCULATOR_DRAFT]: 'bad-draft',
    });
    const mgr = new LocalStorageManager(adapter);
    expect(mgr.listHistory()).toEqual([]);
    expect(mgr.getDraft()).toBeNull();
    expect(mgr.getUserPreference()).toEqual({
      gender: 'male',
      gradeGroup: 'freshman_sophomore',
    });

    const keys: StandardItemKey[] = [
      'bmi',
      'vitalCapacity',
      'run50m',
      'sitAndReach',
      'standingLongJump',
      'strength',
      'endurance',
    ];
    for (const key of keys) {
      expect(formatItemValue(key, 100, 'male').length).toBeGreaterThan(0);
    }
  });
});
