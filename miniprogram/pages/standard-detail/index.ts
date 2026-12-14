import { formatSecondsToMinSec } from '../../core/validation/index';
import {
  DetailedItemSlug,
  Gender,
  ITEM_SLUG_MAP,
  MOE_2014_UNIVERSITY_STANDARD,
  StandardItemKey,
  getDemographicKey,
} from '../../data/standards/index';
import { APP_CONFIG } from '../../services/appConfig';

interface DetailRow {
  score: number;
  tag: string;
  tone: string;
  y12: string;
  y34: string;
  highlight: boolean;
}

interface BonusDetailRow {
  bonus: number;
  deltaText: string;
  y12Abs: string;
  y34Abs: string;
}

function formatVal(itemKey: Exclude<StandardItemKey, 'bmi'>, val: number): string {
  switch (itemKey) {
    case 'vitalCapacity':
      return `${val} ml`;
    case 'run50m':
      return `${val.toFixed(1)} 秒`;
    case 'sitAndReach':
      return `${val.toFixed(1)} cm`;
    case 'standingLongJump':
      return `${val} cm`;
    case 'strength':
      return `${val} 次`;
    case 'endurance':
      return formatSecondsToMinSec(val);
  }
}

Page({
  data: {
    disclaimerShort: APP_CONFIG.disclaimerShort,
    slug: 'run1000m' as DetailedItemSlug,
    seoTitle: '大学生1000米评分标准',
    description: '',
    gender: 'male' as Gender,
    lockGender: false,
    isBmi: false,
    isBonusOnly: false,
    weightText: '20%',
    bmiRows: [] as Array<{ label: string; rangeText: string; score: number; tone: string }>,
    rows: [] as DetailRow[],
    bonusRows: [] as BonusDetailRow[],
    bonusPairRows: [] as Array<{
      bonus: number;
      maleStrength: string;
      maleEndurance: string;
      femaleStrength: string;
      femaleEndurance: string;
    }>,
    ruleTips: [] as string[],
  },

  onLoad(options: Record<string, string | undefined>) {
    const rawSlug = options.item as DetailedItemSlug | undefined;
    const slug: DetailedItemSlug = rawSlug && ITEM_SLUG_MAP[rawSlug] ? rawSlug : 'run1000m';
    const info = ITEM_SLUG_MAP[slug];
    const gender: Gender = info.defaultGender ?? 'male';
    const lockGender = Boolean(info.defaultGender);

    wx.setNavigationBarTitle({ title: info.seoTitle });

    this.setData(
      {
        slug,
        seoTitle: info.seoTitle,
        description: info.description,
        gender,
        lockGender,
      },
      () => this.buildContent()
    );
  },

  buildContent() {
    const std = MOE_2014_UNIVERSITY_STANDARD;
    const { slug, gender } = this.data;
    const info = ITEM_SLUG_MAP[slug];

    if (info.itemKey === 'bonus') {
      const mStr = std.bonusTables.male.strength;
      const mEnd = std.bonusTables.male.endurance;
      const fStr = std.bonusTables.female.strength;
      const fEnd = std.bonusTables.female.endurance;
      const bonusPairRows = mStr.map((_, i) => ({
        bonus: mStr[i].bonus,
        maleStrength: `+${mStr[i].delta}次`,
        maleEndurance: `快${mEnd[i].delta}秒`,
        femaleStrength: `+${fStr[i].delta}次`,
        femaleEndurance: `快${fEnd[i].delta}秒`,
      }));
      this.setData({
        isBonusOnly: true,
        isBmi: false,
        weightText: '最高 +20 分',
        bonusPairRows,
        ruleTips: [
          '大学阶段附加分指标：男生为引体向上与 1000 米跑，女生为 1 分钟仰卧起坐与 800 米跑。',
          '单项成绩必须先达到 100 分满分标准，超过 100 分基准的部分才按加分表计算附加分。',
          '每项最高加 10 分，两项合计最高加 20 分；学年总分 = 标准分（满100）+ 附加分（满20），最高 120 分。',
        ],
      });
      return;
    }

    const itemKey = info.itemKey;
    const meta = std.items[itemKey];
    const weightText = `${Math.round(meta.weight * 100)}%`;

    if (itemKey === 'bmi') {
      const bmiRows = std.bmiRules[gender].map((b) => ({
        label: b.label,
        rangeText:
          b.min === null
            ? `≤ ${b.max!.toFixed(1)}`
            : b.max === null
              ? `≥ ${b.min.toFixed(1)}`
              : `${b.min.toFixed(1)} ~ ${b.max.toFixed(1)}`,
        score: b.score,
        tone: b.score === 100 ? 'excellent' : b.score === 80 ? 'good' : 'pass',
      }));
      this.setData({
        isBmi: true,
        isBonusOnly: false,
        weightText,
        bmiRows,
        ruleTips: [
          '计算公式：BMI = 体重(kg) ÷ 身高(m)²，一般四舍五入保留 1 位小数后查表。',
          '大学一至四年级采用统一的 BMI 评分表，但男生与女生低体重边界略有区别（男 ≤17.8，女 ≤17.1）。',
          '低体重与超重均为 80 分，正常为 100 分，肥胖为 60 分。',
        ],
      });
      return;
    }

    const y12Key = getDemographicKey(gender, 'freshman_sophomore');
    const y34Key = getDemographicKey(gender, 'junior_senior');
    const y12Tiers = std.tables[y12Key][itemKey];
    const y34Tiers = std.tables[y34Key][itemKey];

    const rows: DetailRow[] = y12Tiers.map((t12, i) => {
      const score = t12.score;
      const tag = score >= 90 ? '优秀' : score >= 80 ? '良好' : score >= 60 ? '及格' : '不及格';
      const tone = score >= 90 ? 'excellent' : score >= 80 ? 'good' : score >= 60 ? 'pass' : 'fail';
      return {
        score,
        tag,
        tone,
        y12: formatVal(itemKey, t12.threshold),
        y34: formatVal(itemKey, y34Tiers[i].threshold),
        highlight: score === 100 || score === 90 || score === 80 || score === 60,
      };
    });

    let bonusRows: BonusDetailRow[] = [];
    if (meta.hasBonus && (itemKey === 'strength' || itemKey === 'endurance')) {
      const base12 = y12Tiers[0].threshold;
      const base34 = y34Tiers[0].threshold;
      const isHigher = meta.direction === 'higher';
      bonusRows = std.bonusTables[gender][itemKey].map((bt) => ({
        bonus: bt.bonus,
        deltaText: isHigher ? `超 100 分 +${bt.delta} 次` : `快于 100 分 ${bt.delta} 秒`,
        y12Abs: formatVal(itemKey, isHigher ? base12 + bt.delta : base12 - bt.delta),
        y34Abs: formatVal(itemKey, isHigher ? base34 + bt.delta : base34 - bt.delta),
      }));
    }

    const ruleTips: string[] = [
      '成绩介于两个评分档位之间时，按较低一档计分（不进行线性插值）；低于 10 分档记 0 分。',
    ];
    if (itemKey === 'run50m') {
      ruleTips.push('50米跑精确到 0.1 秒，小数点后第 2 位非零进位（例如 7.51 秒按 7.6 秒计分）。');
    }
    if (itemKey === 'sitAndReach') {
      ruleTips.push('坐位体前屈允许记录负值，测试两次取较好成绩。');
    }
    if (itemKey === 'strength' && gender === 'male') {
      ruleTips.push('男生引体向上在官方评分表中 78/74/70/66/62 分档为空白，共 15 个有效标准分档。');
    }
    if (meta.hasBonus) {
      ruleTips.push(
        '该项目同时为国家标准附加分指标，超越 100 分标准后最高可额外获得 10 分附加分。'
      );
    }

    this.setData({
      isBmi: false,
      isBonusOnly: false,
      weightText,
      rows,
      bonusRows,
      ruleTips,
    });
  },

  onSwitchGender(e: WechatMiniprogram.TouchEvent) {
    const gender = e.currentTarget.dataset.gender as Gender;
    this.setData({ gender }, () => this.buildContent());
  },

  onShareAppMessage() {
    return {
      title: `${this.data.seoTitle}（2014年修订完整评分表）`,
      path: `/pages/standard-detail/index?item=${this.data.slug}`,
    };
  },

  onShareTimeline() {
    return {
      title: `${this.data.seoTitle}（国家学生体质健康标准）`,
      query: `item=${this.data.slug}`,
    };
  },
});
