import { describe, expect, it } from 'vitest';
import {
  calculateGraduationScore,
  getPresetYearsForSystem,
  reverseRequiredGraduationYearScore,
} from '../miniprogram/core/graduation/index';

describe('毕业体测成绩计算与反推（P0-5）', () => {
  it('标准四年制本科按毕业当年 50% + 其他学年平均 50% 计算', () => {
    // 大一70、大二80、大三90（均分80），大四70 => 70*0.5 + 80*0.5 = 75.0
    const res = calculateGraduationScore([70, 80, 90], 70);
    expect(res.valid).toBe(true);
    expect(res.isComplete).toBe(true);
    expect(res.otherYearsAverage).toBe(80);
    expect(res.otherYearsContribution).toBe(40);
    expect(res.graduationYearContribution).toBe(35);
    expect(res.finalScore).toBe(75);
    expect(res.gradeLabel).toBe('及格');
    expect(res.meetsGraduation50Line).toBe(true);
    expect(res.meetsPass60Line).toBe(true);
  });

  it('严格区分毕业 50 分底线与 60 分及格线', () => {
    // 均分 54，毕业学年 52 => 综合 53.0（满足50分毕业底线，但等级为不及格）
    const res = calculateGraduationScore([50, 56, 56], 52);
    expect(res.finalScore).toBe(53);
    expect(res.meetsGraduation50Line).toBe(true);
    expect(res.meetsPass60Line).toBe(false);
    expect(res.grade).toBe('fail');
    expect(res.warnings.some((w) => w.includes('50 分'))).toBe(true);

    // 均分 45，毕业学年 52 => 48.5（未达50分毕业底线）
    const fail50 = calculateGraduationScore([40, 50], 52);
    expect(fail50.finalScore).toBe(48.5);
    expect(fail50.meetsGraduation50Line).toBe(false);
  });

  it('兼容专科三年制、医学五年制、专升本两年制及单学年 100 分封顶选项', () => {
    expect(getPresetYearsForSystem('3-year').length).toBe(3);
    expect(getPresetYearsForSystem('5-year').length).toBe(5);
    expect(getPresetYearsForSystem('2-year').length).toBe(2);

    // 含附加分 110 分：默认不封顶 vs 100 分封顶
    const uncapped = calculateGraduationScore([110, 90], 110, { capYearAt100: false });
    expect(uncapped.finalScore).toBe(105);

    const capped = calculateGraduationScore([110, 90], 110, { capYearAt100: true });
    expect(capped.otherYearsAverage).toBe(95);
    expect(capped.finalScore).toBe(97.5);
  });

  it('反推毕业当年最低所需成绩（含已达标与不可达边界）', () => {
    // 前三年均分 60 => 冲 50 分毕业底线需毕业当年 40.0 分
    const req50 = reverseRequiredGraduationYearScore([55, 60, 65], 50);
    expect(req50.valid).toBe(true);
    expect(req50.reachable).toBe(true);
    expect(req50.requiredGraduationYearScore).toBe(40);

    // 前三年均分 50 => 冲 90 分优秀需 130 分 > 120 上限 => 不可达
    const req90 = reverseRequiredGraduationYearScore([50, 50, 50], 90);
    expect(req90.reachable).toBe(false);

    // 前三年均分 105 => 目标 50 分已凭前三年贡献 52.5 分达成
    const already = reverseRequiredGraduationYearScore([105, 105], 50);
    expect(already.alreadyReached).toBe(true);
    expect(already.requiredGraduationYearScore).toBe(0);
  });

  it('拦截非法成绩输入与空其他学年', () => {
    expect(calculateGraduationScore([-5, 70], 70).valid).toBe(false);
    expect(calculateGraduationScore([125, 70], 70).valid).toBe(false);
    expect(calculateGraduationScore([], 80).isComplete).toBe(false);
    expect(reverseRequiredGraduationYearScore([], 60).valid).toBe(false);
  });
});
