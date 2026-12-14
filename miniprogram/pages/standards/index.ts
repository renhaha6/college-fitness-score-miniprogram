import { formatSecondsToMinSec } from '../../core/validation/index';
import {
  DetailedItemSlug,
  Gender,
  GradeGroup,
  ITEM_SLUG_MAP,
  MOE_2014_UNIVERSITY_STANDARD,
  StandardItemKey,
  getDemographicKey,
  getDemographicLabel,
  getItemDisplayName,
} from '../../data/standards/index';
import { APP_CONFIG, SHARE_PRESETS } from '../../services/appConfig';

interface TableRowView {
  score: number;
  gradeTag: string;
  gradeTone: 'excellent' | 'good' | 'pass' | 'fail';
  y12Text: string;
  y34Text: string;
  highlight: boolean;
}

interface BonusRowView {
  bonus: number;
  strengthDelta: string;
  enduranceDelta: string;
  strengthAbs: string;
  enduranceAbs: string;
}

function formatThreshold(itemKey: Exclude<StandardItemKey, 'bmi'>, val: number): string {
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

function getTierTag(score: number): { tag: string; tone: TableRowView['gradeTone'] } {
  if (score >= 90) {
    return { tag: '优秀', tone: 'excellent' };
  }
  if (score >= 80) {
    return { tag: '良好', tone: 'good' };
  }
  if (score >= 60) {
    return { tag: '及格', tone: 'pass' };
  }
  return { tag: '不及格', tone: 'fail' };
}

Page({
  data: {
    disclaimerShort: APP_CONFIG.disclaimerShort,
    standardName: MOE_2014_UNIVERSITY_STANDARD.name,
    documentNo: MOE_2014_UNIVERSITY_STANDARD.documentNo,
    publishedDate: MOE_2014_UNIVERSITY_STANDARD.publishedDate,
    gender: 'male' as Gender,
    gradeGroup: 'freshman_sophomore' as GradeGroup,
    demographicLabel: getDemographicLabel('male', 'freshman_sophomore'),
    activeItem: 'endurance' as StandardItemKey,
    itemTabs: [] as Array<{ key: StandardItemKey; name: string; weight: string }>,
    bmiRows: [] as Array<{ label: string; rangeText: string; score: number; tone: string }>,
    tierRows: [] as TableRowView[],
    bonusRows: [] as BonusRowView[],
    activeItemName: '1000米跑',
    activeItemWeight: '20%',
    topicLinks: [] as Array<{ slug: DetailedItemSlug; seoTitle: string; title: string }>,
  },

  onLoad() {
    const slugs: DetailedItemSlug[] = [
      'run1000m',
      'run800m',
      'pullUps',
      'sitUps',
      'vitalCapacity',
      'run50m',
      'sitAndReach',
      'standingLongJump',
      'bmi',
      'bonus',
    ];
    const topicLinks = slugs.map((slug) => ({
      slug,
      seoTitle: ITEM_SLUG_MAP[slug].seoTitle,
      title: ITEM_SLUG_MAP[slug].title,
    }));
    this.setData({ topicLinks }, () => this.rebuildTables());
  },

  rebuildTables() {
    const std = MOE_2014_UNIVERSITY_STANDARD;
    const { gender, gradeGroup, activeItem } = this.data;

    const tabOrder: StandardItemKey[] = [
      'endurance',
      'run50m',
      'strength',
      'vitalCapacity',
      'standingLongJump',
      'sitAndReach',
      'bmi',
    ];
    const itemTabs = tabOrder.map((key) => ({
      key,
      name: getItemDisplayName(key, gender, std),
      weight: `${Math.round(std.items[key].weight * 100)}%`,
    }));

    // BMI 行
    const bmiRows = std.bmiRules[gender].map((b) => {
      let rangeText = '';
      if (b.min === null && b.max !== null) {
        rangeText = `≤ ${b.max.toFixed(1)}`;
      } else if (b.min !== null && b.max === null) {
        rangeText = `≥ ${b.min.toFixed(1)}`;
      } else {
        rangeText = `${b.min!.toFixed(1)} ~ ${b.max!.toFixed(1)}`;
      }
      return {
        label: b.label,
        rangeText,
        score: b.score,
        tone: b.score === 100 ? 'excellent' : b.score === 80 ? 'good' : 'pass',
      };
    });

    // 非 BMI 单项评分表（并列展示大一大二 & 大三大四，高亮当前所选年级）
    let tierRows: TableRowView[] = [];
    if (activeItem !== 'bmi') {
      const y12Key = getDemographicKey(gender, 'freshman_sophomore');
      const y34Key = getDemographicKey(gender, 'junior_senior');
      const y12Tiers = std.tables[y12Key][activeItem];
      const y34Tiers = std.tables[y34Key][activeItem];
      tierRows = y12Tiers.map((t12, i) => {
        const t34 = y34Tiers[i];
        const info = getTierTag(t12.score);
        return {
          score: t12.score,
          gradeTag: info.tag,
          gradeTone: info.tone,
          y12Text: formatThreshold(activeItem, t12.threshold),
          y34Text: formatThreshold(activeItem, t34.threshold),
          highlight: t12.score === 100 || t12.score === 90 || t12.score === 80 || t12.score === 60,
        };
      });
    }

    // 附加分表（基于当前人群的 100 分基准换算实际达标值）
    const demoKey = getDemographicKey(gender, gradeGroup);
    const strengthBase = std.tables[demoKey].strength[0].threshold;
    const enduranceBase = std.tables[demoKey].endurance[0].threshold;
    const strBonus = std.bonusTables[gender].strength;
    const endBonus = std.bonusTables[gender].endurance;
    const bonusRows: BonusRowView[] = strBonus.map((sb, i) => {
      const eb = endBonus[i];
      return {
        bonus: sb.bonus,
        strengthDelta: `+${sb.delta} 次`,
        enduranceDelta: `快 ${eb.delta} 秒`,
        strengthAbs: `${strengthBase + sb.delta} 次`,
        enduranceAbs: formatSecondsToMinSec(enduranceBase - eb.delta),
      };
    });

    this.setData({
      demographicLabel: getDemographicLabel(gender, gradeGroup),
      itemTabs,
      bmiRows,
      tierRows,
      bonusRows,
      activeItemName: getItemDisplayName(activeItem, gender, std),
      activeItemWeight: `${Math.round(std.items[activeItem].weight * 100)}%`,
    });
  },

  onSelectGender(e: WechatMiniprogram.TouchEvent) {
    const gender = e.currentTarget.dataset.gender as Gender;
    this.setData({ gender }, () => this.rebuildTables());
  },

  onSelectGradeGroup(e: WechatMiniprogram.TouchEvent) {
    const gradeGroup = e.currentTarget.dataset.group as GradeGroup;
    this.setData({ gradeGroup }, () => this.rebuildTables());
  },

  onSelectItem(e: WechatMiniprogram.TouchEvent) {
    const key = e.currentTarget.dataset.key as StandardItemKey;
    this.setData({ activeItem: key }, () => this.rebuildTables());
  },

  onShareAppMessage() {
    return SHARE_PRESETS.standards;
  },

  onShareTimeline() {
    return { title: SHARE_PRESETS.standards.title };
  },
});
