import { describe, expect, it } from 'vitest';
import {
  calculateBmi,
  calculateFitnessScore,
  evaluateBmiValue,
  scoreDiscreteItem,
} from '../miniprogram/core/scoring/index';
import {
  ceilToTenths,
  formatSecondsToMinSec,
  parseTimeStringToSeconds,
  validateEndurance,
} from '../miniprogram/core/validation/index';

describe('BMI 评分边界与分类校验', () => {
  it('男生 BMI 边界：低体重(<=17.8)、正常(17.9~23.9)、超重(24.0~27.9)、肥胖(>=28.0)', () => {
    expect(evaluateBmiValue(17.8, 'male')).toMatchObject({ category: 'underweight', score: 80 });
    expect(evaluateBmiValue(17.9, 'male')).toMatchObject({ category: 'normal', score: 100 });
    expect(evaluateBmiValue(23.9, 'male')).toMatchObject({ category: 'normal', score: 100 });
    expect(evaluateBmiValue(24.0, 'male')).toMatchObject({ category: 'overweight', score: 80 });
    expect(evaluateBmiValue(27.9, 'male')).toMatchObject({ category: 'overweight', score: 80 });
    expect(evaluateBmiValue(28.0, 'male')).toMatchObject({ category: 'obese', score: 60 });
  });

  it('女生 BMI 边界：低体重(<=17.1)、正常(17.2~23.9)、超重(24.0~27.9)、肥胖(>=28.0)', () => {
    expect(evaluateBmiValue(17.1, 'female')).toMatchObject({ category: 'underweight', score: 80 });
    expect(evaluateBmiValue(17.2, 'female')).toMatchObject({ category: 'normal', score: 100 });
    expect(evaluateBmiValue(17.5, 'female')).toMatchObject({ category: 'normal', score: 100 });
    // 同样的 17.5 在男生是低体重 80 分，在女生是正常 100 分
    expect(evaluateBmiValue(17.5, 'male')).toMatchObject({ category: 'underweight', score: 80 });
    expect(evaluateBmiValue(23.9, 'female')).toMatchObject({ category: 'normal', score: 100 });
    expect(evaluateBmiValue(24.0, 'female')).toMatchObject({ category: 'overweight', score: 80 });
    expect(evaluateBmiValue(28.0, 'female')).toMatchObject({ category: 'obese', score: 60 });
  });

  it('身高体重换算 BMI 并保留一位小数修约', () => {
    // 175cm, 65kg => 65 / 3.0625 = 21.224 => 21.2 正常 100 分
    const res = calculateBmi(175, 65, 'male');
    expect(res.roundedBmi).toBe(21.2);
    expect(res.score).toBe(100);

    // 170cm, 81kg => 81 / 2.89 = 28.027 => 28.0 肥胖 60 分
    const obese = calculateBmi(170, 81, 'male');
    expect(obese.roundedBmi).toBe(28.0);
    expect(obese.score).toBe(60);
  });
});

describe('离散档位评定、非插值规则与时间转换', () => {
  it('成绩落于两档位之间时严格按低一档计分，绝不线性插值', () => {
    // 大一大二男生肺活量：60分=3100, 62分=3220 => 3219ml 必须严格记 60 分
    expect(
      scoreDiscreteItem('vitalCapacity', 3219, 'male', 'freshman_sophomore').standardScore
    ).toBe(60);
    expect(
      scoreDiscreteItem('vitalCapacity', 3220, 'male', 'freshman_sophomore').standardScore
    ).toBe(62);
    expect(
      scoreDiscreteItem('vitalCapacity', 3099, 'male', 'freshman_sophomore').standardScore
    ).toBe(50);

    // 大一大二男生立定跳远：60分=208, 62分=212 => 211cm 严格记 60 分
    expect(
      scoreDiscreteItem('standingLongJump', 211, 'male', 'freshman_sophomore').standardScore
    ).toBe(60);

    // 大一大二男生 1000米：80分=3'42"(222s), 85分=3'34"(214s) => 3'35"(215s) 严格记 80 分
    expect(scoreDiscreteItem('endurance', 215, 'male', 'freshman_sophomore').standardScore).toBe(
      80
    );
    expect(scoreDiscreteItem('endurance', 214, 'male', 'freshman_sophomore').standardScore).toBe(
      85
    );
  });

  it('低于最低 10 分档位的成绩严格记 0 分', () => {
    expect(scoreDiscreteItem('strength', 4, 'male', 'freshman_sophomore').standardScore).toBe(0);
    expect(scoreDiscreteItem('strength', 0, 'male', 'freshman_sophomore').standardScore).toBe(0);
    expect(scoreDiscreteItem('strength', 5, 'male', 'junior_senior').standardScore).toBe(0);
    expect(scoreDiscreteItem('strength', 6, 'male', 'junior_senior').standardScore).toBe(10);
    expect(scoreDiscreteItem('run50m', 10.2, 'male', 'freshman_sophomore').standardScore).toBe(0);
    expect(scoreDiscreteItem('sitAndReach', -1.4, 'male', 'freshman_sophomore').standardScore).toBe(
      0
    );
  });

  it('坐位体前屈正确支持负值及 0 cm', () => {
    expect(scoreDiscreteItem('sitAndReach', -1.3, 'male', 'freshman_sophomore').standardScore).toBe(
      10
    );
    expect(scoreDiscreteItem('sitAndReach', -0.3, 'male', 'freshman_sophomore').standardScore).toBe(
      20
    );
    expect(scoreDiscreteItem('sitAndReach', 0, 'male', 'freshman_sophomore').standardScore).toBe(
      20
    );
    expect(scoreDiscreteItem('sitAndReach', -0.8, 'male', 'junior_senior').standardScore).toBe(10);
    expect(scoreDiscreteItem('sitAndReach', -0.9, 'male', 'junior_senior').standardScore).toBe(0);
  });

  it('50米跑执行非零进位（7.51 -> 7.6, 7.50 -> 7.5）', () => {
    expect(ceilToTenths(7.5)).toBe(7.5);
    expect(ceilToTenths(7.5)).toBe(7.5);
    expect(ceilToTenths(7.51)).toBe(7.6);
    expect(ceilToTenths(9.24)).toBe(9.3);

    const res = calculateFitnessScore({ run50m: '7.51' }, 'female', 'freshman_sophomore');
    expect(res.items.run50m.normalizedValue).toBe(7.6);
    expect(res.items.run50m.standardScore).toBe(95);
    expect(res.items.run50m.warning).toContain('非零进位');
  });

  it('长跑分秒转换与非法时间拦截', () => {
    expect(formatSecondsToMinSec(217)).toBe(`3'37"`);
    expect(formatSecondsToMinSec(242)).toBe(`4'02"`);
    expect(parseTimeStringToSeconds(`3'45"`)).toBe(225);
    expect(parseTimeStringToSeconds('4:32')).toBe(272);
    expect(parseTimeStringToSeconds('4分05秒')).toBe(245);
    expect(parseTimeStringToSeconds('3:60')).toBeNull();
    expect(validateEndurance({ minutes: 4, seconds: 60 }, 'male').status).toBe('invalid');
    expect(validateEndurance({ minutes: 0, seconds: 0 }, 'male').status).toBe('invalid');
    expect(validateEndurance({ minutes: '', seconds: '' }, 'male').status).toBe('untested');
    expect(validateEndurance({ minutes: 4, seconds: 32 }, 'male').normalizedValue).toBe(272);
  });
});

describe('男女附加分规则、100分标准分上限与120分总分上限', () => {
  it('男生引体向上与1000米跑附加分准确计分', () => {
    // 大一大二男生引体向上 100分=19次：20次=+1, 24次=+5, 29次=+10, 40次仍封顶=+10
    expect(scoreDiscreteItem('strength', 19, 'male', 'freshman_sophomore')).toMatchObject({
      standardScore: 100,
      bonusScore: 0,
    });
    expect(scoreDiscreteItem('strength', 20, 'male', 'freshman_sophomore')).toMatchObject({
      standardScore: 100,
      bonusScore: 1,
    });
    expect(scoreDiscreteItem('strength', 29, 'male', 'freshman_sophomore')).toMatchObject({
      standardScore: 100,
      bonusScore: 10,
    });
    expect(scoreDiscreteItem('strength', 40, 'male', 'freshman_sophomore')).toMatchObject({
      standardScore: 100,
      bonusScore: 10,
    });

    // 大一大二男生 1000米 100分=3'17"(197s)：快4s(193s)=+1, 快20s(177s)=+5, 快35s(162s)=+10, 快45s仍=+10
    expect(scoreDiscreteItem('endurance', 194, 'male', 'freshman_sophomore').bonusScore).toBe(0);
    expect(scoreDiscreteItem('endurance', 193, 'male', 'freshman_sophomore').bonusScore).toBe(1);
    expect(scoreDiscreteItem('endurance', 177, 'male', 'freshman_sophomore').bonusScore).toBe(5);
    expect(scoreDiscreteItem('endurance', 162, 'male', 'freshman_sophomore').bonusScore).toBe(10);
    expect(scoreDiscreteItem('endurance', 150, 'male', 'freshman_sophomore').bonusScore).toBe(10);
  });

  it('女生1分钟仰卧起坐与800米跑附加分准确计分（含非均匀档位 +2/+4/+6/+7..+13）', () => {
    // 大一大二女生仰卧起坐 100分=56次：+1次(57)=0, +2次(58)=+1, +4次(60)=+2, +6次(62)=+3, +7次(63)=+4, +13次(69)=+10
    expect(scoreDiscreteItem('strength', 57, 'female', 'freshman_sophomore').bonusScore).toBe(0);
    expect(scoreDiscreteItem('strength', 58, 'female', 'freshman_sophomore').bonusScore).toBe(1);
    expect(scoreDiscreteItem('strength', 59, 'female', 'freshman_sophomore').bonusScore).toBe(1);
    expect(scoreDiscreteItem('strength', 60, 'female', 'freshman_sophomore').bonusScore).toBe(2);
    expect(scoreDiscreteItem('strength', 62, 'female', 'freshman_sophomore').bonusScore).toBe(3);
    expect(scoreDiscreteItem('strength', 63, 'female', 'freshman_sophomore').bonusScore).toBe(4);
    expect(scoreDiscreteItem('strength', 69, 'female', 'freshman_sophomore').bonusScore).toBe(10);
    expect(scoreDiscreteItem('strength', 80, 'female', 'freshman_sophomore').bonusScore).toBe(10);

    // 大三大四女生 800米 100分=3'16"(196s)：每快5秒加1分，快50秒(146s)=+10
    expect(scoreDiscreteItem('endurance', 192, 'female', 'junior_senior').bonusScore).toBe(0);
    expect(scoreDiscreteItem('endurance', 191, 'female', 'junior_senior').bonusScore).toBe(1);
    expect(scoreDiscreteItem('endurance', 171, 'female', 'junior_senior').bonusScore).toBe(5);
    expect(scoreDiscreteItem('endurance', 146, 'female', 'junior_senior').bonusScore).toBe(10);
  });

  it('全项满标准分+满附加分严格封顶：标准分 100、附加分 20、总分 120（覆盖四人群）', () => {
    const maleY12Max = calculateFitnessScore(
      {
        heightCm: 175,
        weightKg: 65,
        vitalCapacity: 6000,
        run50m: 6.2,
        sitAndReach: 30,
        standingLongJump: 300,
        strength: 35,
        endurance: { minutes: 2, seconds: 38 },
      },
      'male',
      'freshman_sophomore'
    );
    expect(maleY12Max.isComplete).toBe(true);
    expect(maleY12Max.standardScore).toBe(100);
    expect(maleY12Max.bonusScore).toBe(20);
    expect(maleY12Max.totalScore).toBe(120);
    expect(maleY12Max.grade).toBe('excellent');
    expect(maleY12Max.nextGrade).toBeUndefined();

    const femaleY34Max = calculateFitnessScore(
      {
        heightCm: 165,
        weightKg: 54,
        vitalCapacity: 4000,
        run50m: 7.0,
        sitAndReach: 30,
        standingLongJump: 220,
        strength: 75,
        endurance: { minutes: 2, seconds: 20 },
      },
      'female',
      'junior_senior'
    );
    expect(femaleY34Max.isComplete).toBe(true);
    expect(femaleY34Max.standardScore).toBe(100);
    expect(femaleY34Max.bonusScore).toBe(20);
    expect(femaleY34Max.totalScore).toBe(120);
  });
});

describe('未测试、输入 0、无效数据与部分测试状态严格区分', () => {
  it('空表单全部为 untested，不得给最终等级，剩余满分理论空间为 120', () => {
    const empty = calculateFitnessScore({}, 'male', 'freshman_sophomore');
    expect(empty.isComplete).toBe(false);
    expect(empty.testedCount).toBe(0);
    expect(empty.grade).toBeUndefined();
    expect(empty.totalScore).toBe(0);
    expect(empty.maxPossibleTotal).toBe(120);
    expect(empty.missingItems.length).toBe(7);
  });

  it('区分“未测试”与“输入 0”：引体向上输入 0 记为已测 0 分，留空记为未测', () => {
    const withZero = calculateFitnessScore(
      { strength: 0, sitAndReach: 0 },
      'male',
      'freshman_sophomore'
    );
    expect(withZero.items.strength.status).toBe('valid');
    expect(withZero.items.strength.standardScore).toBe(0);
    expect(withZero.items.sitAndReach.status).toBe('valid');
    expect(withZero.items.sitAndReach.standardScore).toBe(20);
    expect(withZero.items.vitalCapacity.status).toBe('untested');
    expect(withZero.testedCount).toBe(2);
    expect(withZero.isComplete).toBe(false);
    expect(withZero.grade).toBeUndefined();
  });

  it('非法值与极端值被精准标记为 invalid，不污染有效项统计', () => {
    const res = calculateFitnessScore(
      {
        heightCm: 0,
        weightKg: 60,
        vitalCapacity: -100,
        run50m: 'abc',
        sitAndReach: 100,
        standingLongJump: 220,
        strength: 12.5,
        endurance: { minutes: 4, seconds: 75 },
      },
      'male',
      'freshman_sophomore'
    );
    expect(res.hasInvalidInput).toBe(true);
    expect(res.isComplete).toBe(false);
    expect(res.items.bmi.status).toBe('invalid');
    expect(res.items.vitalCapacity.status).toBe('invalid');
    expect(res.items.run50m.status).toBe('invalid');
    expect(res.items.sitAndReach.status).toBe('invalid');
    expect(res.items.strength.status).toBe('invalid');
    expect(res.items.endurance.status).toBe('invalid');
    expect(res.items.standingLongJump.status).toBe('valid');
    expect(res.items.standingLongJump.standardScore).toBe(66);
  });

  it('部分项目已测时返回累计分但不评定正式等级，且能精确提示剩余最高可达总分', () => {
    const partial = calculateFitnessScore(
      {
        heightCm: 175,
        weightKg: 65, // BMI 100 * 0.15 = 15
        vitalCapacity: 4300, // 80 * 0.15 = 12
        run50m: 7.5, // 76 * 0.20 = 15.2
        sitAndReach: 10.7, // 70 * 0.10 = 7.0
        standingLongJump: 228, // 70 * 0.10 = 7.0
      },
      'male',
      'freshman_sophomore'
    );
    // 累计 15 + 12 + 15.2 + 7 + 7 = 56.2，尚缺引体向上(10%+10加分)与1000米(20%+10加分)
    expect(partial.isComplete).toBe(false);
    expect(partial.grade).toBeUndefined();
    expect(partial.standardScore).toBe(56.2);
    expect(partial.remainingMaxStandard).toBe(30);
    expect(partial.remainingMaxBonus).toBe(20);
    expect(partial.maxPossibleTotal).toBe(106.2);
  });
});
