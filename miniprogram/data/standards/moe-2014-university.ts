import { ScoringStandardData, ScoreTier } from './types';

const FULL_20_SCORES = [
  100, 95, 90, 85, 80, 78, 76, 74, 72, 70, 68, 66, 64, 62, 60, 50, 40, 30, 20, 10,
] as const;

/**
 * 大学男生引体向上在教育部《国家学生体质健康标准（2014年修订）》正式评分表中，
 * 及格段（60~78分）因整数次数间隔，78/74/70/66/62 分档为空白，共 15 个有效分档。
 */
const PULL_UPS_15_SCORES = [100, 95, 90, 85, 80, 76, 72, 68, 64, 60, 50, 40, 30, 20, 10] as const;

function buildTiers(scores: readonly number[], thresholds: readonly number[]): ScoreTier[] {
  if (scores.length !== thresholds.length) {
    throw new Error(
      `Invalid scoring tier table: scores(${scores.length}) !== thresholds(${thresholds.length})`
    );
  }
  return scores.map((score, index) => ({
    score,
    threshold: thresholds[index],
  }));
}

/**
 * 将「分'秒"」转换为总秒数，避免手算出错
 */
function ms(minutes: number, seconds: number): number {
  return minutes * 60 + seconds;
}

/**
 * 《国家学生体质健康标准（2014年修订）》（教体艺〔2014〕5号）普通高等学校完整评分标准配置
 * 所有数值均对照教育部正式文件与多所高校体育部公开正式评分表交叉核验。
 * 核验详情见 docs/SCORING_SOURCES.md。
 */
export const MOE_2014_UNIVERSITY_STANDARD: ScoringStandardData = {
  id: 'moe-2014-university',
  name: '国家学生体质健康标准（2014年修订）· 大学阶段',
  shortName: '国家标准（2014年修订）',
  version: '2014-rev.1',
  documentNo: '教体艺〔2014〕5号',
  publishedDate: '2014-07-07',
  verifiedDate: '2026-12-14',
  scope: '普通高等学校全日制本专科学生（大一至大四）',
  isNationalStandard: true,
  maxStandardScore: 100,
  maxBonusScore: 20,
  maxTotalScore: 120,
  graduationPassLine: 50,
  sources: [
    {
      title: '教育部关于印发《国家学生体质健康标准（2014年修订）》的通知',
      organization: '中华人民共和国教育部',
      documentNo: '教体艺〔2014〕5号',
      publishedDate: '2014-07-07',
      url: 'https://www.moe.gov.cn/jyb_xxgk/xxgk/neirong/fenlei/sxml_twyjy/twyjy_tyws/tyws_xgzc/201407/t20140708_171692.html',
      role: 'primary_official',
    },
    {
      title: '教育部信息公开正文页（2014年修订通知与评分表）',
      organization: '中华人民共和国教育部',
      documentNo: '教体艺〔2014〕5号',
      publishedDate: '2014-07-07',
      url: 'https://www.moe.gov.cn/srcsite/A17/moe_943/s3285/201407/t20140717_171667.html',
      role: 'primary_official',
    },
    {
      title: '同济大学体育教学部《国家学生体质健康标准（2014年修订）》大学单项评分表',
      organization: '同济大学体育教学部 (tongji.edu.cn)',
      url: 'https://www.tongji.edu.cn/',
      role: 'cross_verification',
    },
    {
      title: '宁夏大学 / 青岛大学 / 北京科技大学 / 重庆大学体育部公开评分标准与加分表',
      organization: 'nxu.edu.cn / qdu.edu.cn / ustb.edu.cn / cqu.edu.cn',
      url: 'https://www.ustb.edu.cn/',
      role: 'cross_verification',
    },
  ],
  uncertainties: [
    'BMI 四舍五入边界：正式评分表以 1 位小数列示（如男 17.8 与 17.9），本引擎按行业通用统计习惯先将 BMI 四舍五入保留 1 位小数再匹配档位；个别高校系统可能直接比较未修约浮点值，边界值（如 17.85、23.95）存在 0.1 差异可能。',
    '学年总分小数修约：各单项加权得分可能产生 2 位小数（如 95×15%=14.25），本引擎在精确求和后按四舍五入保留 1 位小数（89.95 进为 90.0）以对齐官方“80.0~89.9 / 90.0及以上”等级区间；极少数院校可能截断或保留两位小数。',
    '毕业成绩单学年上限：教育部原文规定毕业成绩按“毕业当年学年总分的 50% 与其他学年总分平均得分的 50% 之和”评定，未明文限制单学年是否剔除附加分（即是否按 100 分封顶），本工具默认按实得学年总分计算并提供“单学年100分封顶”可选对照，具体以所在学校教务/体育部规则为准。',
    '特殊学制与免测/补测：专科三年制、医学/建筑五年制、专升本两年制及因病免测、补测折算政策在正式文件中无统一细则，具体毕业认定以所在学校规定为准。',
  ],
  gradeThresholds: [
    { level: 'excellent', label: '优秀', minScore: 90.0, maxScore: null },
    { level: 'good', label: '良好', minScore: 80.0, maxScore: 89.9 },
    { level: 'pass', label: '及格', minScore: 60.0, maxScore: 79.9 },
    { level: 'fail', label: '不及格', minScore: 0, maxScore: 59.9 },
  ],
  items: {
    bmi: {
      key: 'bmi',
      weight: 0.15,
      maleName: '体重指数（BMI）',
      femaleName: '体重指数（BMI）',
      maleSlug: 'bmi',
      femaleSlug: 'bmi',
      unit: 'kg/m²',
      hasBonus: false,
      precision: 1,
    },
    vitalCapacity: {
      key: 'vitalCapacity',
      weight: 0.15,
      direction: 'higher',
      maleName: '肺活量',
      femaleName: '肺活量',
      maleSlug: 'vitalCapacity',
      femaleSlug: 'vitalCapacity',
      unit: 'ml',
      hasBonus: false,
      precision: 0,
    },
    run50m: {
      key: 'run50m',
      weight: 0.2,
      direction: 'lower',
      maleName: '50米跑',
      femaleName: '50米跑',
      maleSlug: 'run50m',
      femaleSlug: 'run50m',
      unit: '秒',
      hasBonus: false,
      precision: 1,
    },
    sitAndReach: {
      key: 'sitAndReach',
      weight: 0.1,
      direction: 'higher',
      maleName: '坐位体前屈',
      femaleName: '坐位体前屈',
      maleSlug: 'sitAndReach',
      femaleSlug: 'sitAndReach',
      unit: 'cm',
      hasBonus: false,
      allowNegative: true,
      precision: 1,
    },
    standingLongJump: {
      key: 'standingLongJump',
      weight: 0.1,
      direction: 'higher',
      maleName: '立定跳远',
      femaleName: '立定跳远',
      maleSlug: 'standingLongJump',
      femaleSlug: 'standingLongJump',
      unit: 'cm',
      hasBonus: false,
      precision: 0,
    },
    strength: {
      key: 'strength',
      weight: 0.1,
      direction: 'higher',
      maleName: '引体向上',
      femaleName: '1分钟仰卧起坐',
      maleSlug: 'pullUps',
      femaleSlug: 'sitUps',
      unit: '次',
      hasBonus: true,
      precision: 0,
    },
    endurance: {
      key: 'endurance',
      weight: 0.2,
      direction: 'lower',
      maleName: '1000米跑',
      femaleName: '800米跑',
      maleSlug: 'run1000m',
      femaleSlug: 'run800m',
      unit: '分·秒',
      hasBonus: true,
      precision: 0,
    },
  },
  bmiRules: {
    male: [
      { category: 'underweight', label: '低体重', min: null, max: 17.8, score: 80 },
      { category: 'normal', label: '正常', min: 17.9, max: 23.9, score: 100 },
      { category: 'overweight', label: '超重', min: 24.0, max: 27.9, score: 80 },
      { category: 'obese', label: '肥胖', min: 28.0, max: null, score: 60 },
    ],
    female: [
      { category: 'underweight', label: '低体重', min: null, max: 17.1, score: 80 },
      { category: 'normal', label: '正常', min: 17.2, max: 23.9, score: 100 },
      { category: 'overweight', label: '超重', min: 24.0, max: 27.9, score: 80 },
      { category: 'obese', label: '肥胖', min: 28.0, max: null, score: 60 },
    ],
  },
  tables: {
    male_y12: {
      vitalCapacity: buildTiers(
        FULL_20_SCORES,
        [
          5040, 4920, 4800, 4550, 4300, 4180, 4060, 3940, 3820, 3700, 3580, 3460, 3340, 3220, 3100,
          2940, 2780, 2620, 2460, 2300,
        ]
      ),
      run50m: buildTiers(
        FULL_20_SCORES,
        [
          6.7, 6.8, 6.9, 7.0, 7.1, 7.3, 7.5, 7.7, 7.9, 8.1, 8.3, 8.5, 8.7, 8.9, 9.1, 9.3, 9.5, 9.7,
          9.9, 10.1,
        ]
      ),
      sitAndReach: buildTiers(
        FULL_20_SCORES,
        [
          24.9, 23.1, 21.3, 19.5, 17.7, 16.3, 14.9, 13.5, 12.1, 10.7, 9.3, 7.9, 6.5, 5.1, 3.7, 2.7,
          1.7, 0.7, -0.3, -1.3,
        ]
      ),
      standingLongJump: buildTiers(
        FULL_20_SCORES,
        [
          273, 268, 263, 256, 248, 244, 240, 236, 232, 228, 224, 220, 216, 212, 208, 203, 198, 193,
          188, 183,
        ]
      ),
      strength: buildTiers(
        PULL_UPS_15_SCORES,
        [19, 18, 17, 16, 15, 14, 13, 12, 11, 10, 9, 8, 7, 6, 5]
      ),
      endurance: buildTiers(FULL_20_SCORES, [
        ms(3, 17),
        ms(3, 22),
        ms(3, 27),
        ms(3, 34),
        ms(3, 42),
        ms(3, 47),
        ms(3, 52),
        ms(3, 57),
        ms(4, 2),
        ms(4, 7),
        ms(4, 12),
        ms(4, 17),
        ms(4, 22),
        ms(4, 27),
        ms(4, 32),
        ms(4, 52),
        ms(5, 12),
        ms(5, 32),
        ms(5, 52),
        ms(6, 12),
      ]),
    },
    male_y34: {
      vitalCapacity: buildTiers(
        FULL_20_SCORES,
        [
          5140, 5020, 4900, 4650, 4400, 4280, 4160, 4040, 3920, 3800, 3680, 3560, 3440, 3320, 3200,
          3030, 2860, 2690, 2520, 2350,
        ]
      ),
      run50m: buildTiers(
        FULL_20_SCORES,
        [
          6.6, 6.7, 6.8, 6.9, 7.0, 7.2, 7.4, 7.6, 7.8, 8.0, 8.2, 8.4, 8.6, 8.8, 9.0, 9.2, 9.4, 9.6,
          9.8, 10.0,
        ]
      ),
      sitAndReach: buildTiers(
        FULL_20_SCORES,
        [
          25.1, 23.3, 21.5, 19.9, 18.2, 16.8, 15.4, 14.0, 12.6, 11.2, 9.8, 8.4, 7.0, 5.6, 4.2, 3.2,
          2.2, 1.2, 0.2, -0.8,
        ]
      ),
      standingLongJump: buildTiers(
        FULL_20_SCORES,
        [
          275, 270, 265, 258, 250, 246, 242, 238, 234, 230, 226, 222, 218, 214, 210, 205, 200, 195,
          190, 185,
        ]
      ),
      strength: buildTiers(
        PULL_UPS_15_SCORES,
        [20, 19, 18, 17, 16, 15, 14, 13, 12, 11, 10, 9, 8, 7, 6]
      ),
      endurance: buildTiers(FULL_20_SCORES, [
        ms(3, 15),
        ms(3, 20),
        ms(3, 25),
        ms(3, 32),
        ms(3, 40),
        ms(3, 45),
        ms(3, 50),
        ms(3, 55),
        ms(4, 0),
        ms(4, 5),
        ms(4, 10),
        ms(4, 15),
        ms(4, 20),
        ms(4, 25),
        ms(4, 30),
        ms(4, 50),
        ms(5, 10),
        ms(5, 30),
        ms(5, 50),
        ms(6, 10),
      ]),
    },
    female_y12: {
      vitalCapacity: buildTiers(
        FULL_20_SCORES,
        [
          3400, 3350, 3300, 3150, 3000, 2900, 2800, 2700, 2600, 2500, 2400, 2300, 2200, 2100, 2000,
          1960, 1920, 1880, 1840, 1800,
        ]
      ),
      run50m: buildTiers(
        FULL_20_SCORES,
        [
          7.5, 7.6, 7.7, 8.0, 8.3, 8.5, 8.7, 8.9, 9.1, 9.3, 9.5, 9.7, 9.9, 10.1, 10.3, 10.5, 10.7,
          10.9, 11.1, 11.3,
        ]
      ),
      sitAndReach: buildTiers(
        FULL_20_SCORES,
        [
          25.8, 24.0, 22.2, 20.6, 19.0, 17.7, 16.4, 15.1, 13.8, 12.5, 11.2, 9.9, 8.6, 7.3, 6.0, 5.2,
          4.4, 3.6, 2.8, 2.0,
        ]
      ),
      standingLongJump: buildTiers(
        FULL_20_SCORES,
        [
          207, 201, 195, 188, 181, 178, 175, 172, 169, 166, 163, 160, 157, 154, 151, 146, 141, 136,
          131, 126,
        ]
      ),
      strength: buildTiers(
        FULL_20_SCORES,
        [56, 54, 52, 49, 46, 44, 42, 40, 38, 36, 34, 32, 30, 28, 26, 24, 22, 20, 18, 16]
      ),
      endurance: buildTiers(FULL_20_SCORES, [
        ms(3, 18),
        ms(3, 24),
        ms(3, 30),
        ms(3, 37),
        ms(3, 44),
        ms(3, 49),
        ms(3, 54),
        ms(3, 59),
        ms(4, 4),
        ms(4, 9),
        ms(4, 14),
        ms(4, 19),
        ms(4, 24),
        ms(4, 29),
        ms(4, 34),
        ms(4, 44),
        ms(4, 54),
        ms(5, 4),
        ms(5, 14),
        ms(5, 24),
      ]),
    },
    female_y34: {
      vitalCapacity: buildTiers(
        FULL_20_SCORES,
        [
          3450, 3400, 3350, 3200, 3050, 2950, 2850, 2750, 2650, 2550, 2450, 2350, 2250, 2150, 2050,
          2010, 1970, 1930, 1890, 1850,
        ]
      ),
      run50m: buildTiers(
        FULL_20_SCORES,
        [
          7.4, 7.5, 7.6, 7.9, 8.2, 8.4, 8.6, 8.8, 9.0, 9.2, 9.4, 9.6, 9.8, 10.0, 10.2, 10.4, 10.6,
          10.8, 11.0, 11.2,
        ]
      ),
      sitAndReach: buildTiers(
        FULL_20_SCORES,
        [
          26.3, 24.4, 22.4, 21.0, 19.5, 18.2, 16.9, 15.6, 14.3, 13.0, 11.7, 10.4, 9.1, 7.8, 6.5,
          5.7, 4.9, 4.1, 3.3, 2.5,
        ]
      ),
      standingLongJump: buildTiers(
        FULL_20_SCORES,
        [
          208, 202, 196, 189, 182, 179, 176, 173, 170, 167, 164, 161, 158, 155, 152, 147, 142, 137,
          132, 127,
        ]
      ),
      strength: buildTiers(
        FULL_20_SCORES,
        [57, 55, 53, 50, 47, 45, 43, 41, 39, 37, 35, 33, 31, 29, 27, 25, 23, 21, 19, 17]
      ),
      endurance: buildTiers(FULL_20_SCORES, [
        ms(3, 16),
        ms(3, 22),
        ms(3, 28),
        ms(3, 35),
        ms(3, 42),
        ms(3, 47),
        ms(3, 52),
        ms(3, 57),
        ms(4, 2),
        ms(4, 7),
        ms(4, 12),
        ms(4, 17),
        ms(4, 22),
        ms(4, 27),
        ms(4, 32),
        ms(4, 42),
        ms(4, 52),
        ms(5, 2),
        ms(5, 12),
        ms(5, 22),
      ]),
    },
  },
  bonusTables: {
    male: {
      // 男生引体向上加分表：超过100分基准后每多1个加1分，最高加10分
      strength: [
        { bonus: 10, delta: 10 },
        { bonus: 9, delta: 9 },
        { bonus: 8, delta: 8 },
        { bonus: 7, delta: 7 },
        { bonus: 6, delta: 6 },
        { bonus: 5, delta: 5 },
        { bonus: 4, delta: 4 },
        { bonus: 3, delta: 3 },
        { bonus: 2, delta: 2 },
        { bonus: 1, delta: 1 },
      ],
      // 男生1000米跑加分表：快于100分基准的秒数，最高加10分
      endurance: [
        { bonus: 10, delta: 35 },
        { bonus: 9, delta: 32 },
        { bonus: 8, delta: 29 },
        { bonus: 7, delta: 26 },
        { bonus: 6, delta: 23 },
        { bonus: 5, delta: 20 },
        { bonus: 4, delta: 16 },
        { bonus: 3, delta: 12 },
        { bonus: 2, delta: 8 },
        { bonus: 1, delta: 4 },
      ],
    },
    female: {
      // 女生1分钟仰卧起坐加分表：超过100分基准的次数，最高加10分
      strength: [
        { bonus: 10, delta: 13 },
        { bonus: 9, delta: 12 },
        { bonus: 8, delta: 11 },
        { bonus: 7, delta: 10 },
        { bonus: 6, delta: 9 },
        { bonus: 5, delta: 8 },
        { bonus: 4, delta: 7 },
        { bonus: 3, delta: 6 },
        { bonus: 2, delta: 4 },
        { bonus: 1, delta: 2 },
      ],
      // 女生800米跑加分表：快于100分基准的秒数，最高加10分
      endurance: [
        { bonus: 10, delta: 50 },
        { bonus: 9, delta: 45 },
        { bonus: 8, delta: 40 },
        { bonus: 7, delta: 35 },
        { bonus: 6, delta: 30 },
        { bonus: 5, delta: 25 },
        { bonus: 4, delta: 20 },
        { bonus: 3, delta: 15 },
        { bonus: 2, delta: 10 },
        { bonus: 1, delta: 5 },
      ],
    },
  },
};
