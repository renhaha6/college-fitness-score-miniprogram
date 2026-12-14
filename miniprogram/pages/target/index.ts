import {
  ItemConstraint,
  PredictionPlan,
  PredictionResult,
  predictTargetScore,
} from '../../core/prediction/index';
import {
  RawFitnessInput,
  parseTimeStringToSeconds,
  splitSeconds,
} from '../../core/validation/index';
import {
  ALL_STANDARD_ITEM_KEYS,
  Gender,
  GradeGroup,
  StandardItemKey,
  getDemographicLabel,
  getItemDisplayName,
} from '../../data/standards/index';
import { APP_CONFIG, SHARE_PRESETS } from '../../services/appConfig';
import { getStorageManager } from '../../services/storageService';

interface LockedForm {
  heightCm: string;
  weightKg: string;
  vitalCapacity: string;
  run50m: string;
  sitAndReachSign: '+' | '-';
  sitAndReachAbs: string;
  standingLongJump: string;
  strength: string;
  enduranceMin: string;
  enduranceSec: string;
}

interface ConstraintFormItem {
  minText: string;
  maxText: string;
  expectedText: string;
  expanded: boolean;
}

type ConstraintFormMap = Record<StandardItemKey, ConstraintFormItem>;

const EMPTY_LOCKED_FORM: LockedForm = {
  heightCm: '',
  weightKg: '',
  vitalCapacity: '',
  run50m: '',
  sitAndReachSign: '+',
  sitAndReachAbs: '',
  standingLongJump: '',
  strength: '',
  enduranceMin: '',
  enduranceSec: '',
};

function createEmptyConstraints(): ConstraintFormMap {
  return {
    bmi: { minText: '', maxText: '', expectedText: '', expanded: false },
    vitalCapacity: { minText: '', maxText: '', expectedText: '', expanded: false },
    run50m: { minText: '', maxText: '', expectedText: '', expanded: false },
    sitAndReach: { minText: '', maxText: '', expectedText: '', expanded: false },
    standingLongJump: { minText: '', maxText: '', expectedText: '', expanded: false },
    strength: { minText: '', maxText: '', expectedText: '', expanded: false },
    endurance: { minText: '', maxText: '', expectedText: '', expanded: false },
  };
}

function createEmptyLockFlags(): Record<StandardItemKey, boolean> {
  return {
    bmi: false,
    vitalCapacity: false,
    run50m: false,
    sitAndReach: false,
    standingLongJump: false,
    strength: false,
    endurance: false,
  };
}

function parseConstraintNum(itemKey: StandardItemKey, raw: string): number | undefined {
  const trimmed = raw.trim();
  if (!trimmed) {
    return undefined;
  }
  if (itemKey === 'endurance') {
    const secs = parseTimeStringToSeconds(trimmed);
    return secs !== null ? secs : undefined;
  }
  const num = Number(trimmed);
  return Number.isFinite(num) ? num : undefined;
}

function buildLockedInput(form: LockedForm, lockedMap: Record<StandardItemKey, boolean>): RawFitnessInput {
  const input: RawFitnessInput = {};
  if (lockedMap.bmi) {
    input.heightCm = form.heightCm;
    input.weightKg = form.weightKg;
  }
  if (lockedMap.vitalCapacity) {
    input.vitalCapacity = form.vitalCapacity;
  }
  if (lockedMap.run50m) {
    input.run50m = form.run50m;
  }
  if (lockedMap.sitAndReach && form.sitAndReachAbs.trim() !== '') {
    input.sitAndReach =
      form.sitAndReachSign === '-' ? `-${form.sitAndReachAbs.trim()}` : form.sitAndReachAbs.trim();
  }
  if (lockedMap.standingLongJump) {
    input.standingLongJump = form.standingLongJump;
  }
  if (lockedMap.strength) {
    input.strength = form.strength;
  }
  if (lockedMap.endurance) {
    input.endurance = { minutes: form.enduranceMin, seconds: form.enduranceSec };
  }
  return input;
}

function buildConstraintsPayload(
  map: ConstraintFormMap
): Partial<Record<StandardItemKey, ItemConstraint>> {
  const result: Partial<Record<StandardItemKey, ItemConstraint>> = {};
  for (const key of ALL_STANDARD_ITEM_KEYS) {
    const entry = map[key];
    const expectedValue = parseConstraintNum(key, entry.expectedText);
    const minNumeric = parseConstraintNum(key, entry.minText);
    const maxNumeric = parseConstraintNum(key, entry.maxText);
    if (expectedValue !== undefined || minNumeric !== undefined || maxNumeric !== undefined) {
      result[key] = { expectedValue, minNumeric, maxNumeric };
    }
  }
  return result;
}

interface PlanView {
  id: string;
  title: string;
  description: string;
  verifiedTotalText: string;
  verifiedStandardText: string;
  verifiedBonus: number;
  items: Array<{
    key: StandardItemKey;
    name: string;
    weightPercent: number;
    requirementText: string;
    standardScore: number;
    bonusScore: number;
    contributionText: string;
  }>;
}

function formatPlanForView(plan: PredictionPlan): PlanView {
  return {
    id: plan.id,
    title: plan.title,
    description: plan.description,
    verifiedTotalText: plan.verifiedTotalScore.toFixed(1),
    verifiedStandardText: plan.verifiedStandardScore.toFixed(1),
    verifiedBonus: plan.verifiedBonusScore,
    items: plan.items.map((it) => ({
      key: it.key,
      name: it.name,
      weightPercent: Math.round(it.weight * 100),
      requirementText: it.requirementText,
      standardScore: it.standardScore,
      bonusScore: it.bonusScore,
      contributionText: it.totalContribution.toFixed(1),
    })),
  };
}

Page({
  data: {
    disclaimerShort: APP_CONFIG.disclaimerShort,
    gender: 'male' as Gender,
    gradeGroup: 'freshman_sophomore' as GradeGroup,
    demographicLabel: getDemographicLabel('male', 'freshman_sophomore'),
    targetPresets: [
      { score: 50, label: '50 毕业线' },
      { score: 60, label: '60 及格' },
      { score: 80, label: '80 良好' },
      { score: 90, label: '90 优秀' },
      { score: 100, label: '100 满分' },
    ],
    targetScore: 60,
    customTargetInput: '',
    allowBonus: true,
    hasCalcDraft: false,
    lockedMap: createEmptyLockFlags(),
    priorityMap: createEmptyLockFlags(),
    form: { ...EMPTY_LOCKED_FORM } as LockedForm,
    constraints: createEmptyConstraints(),
    itemMetaList: [] as Array<{
      key: StandardItemKey;
      name: string;
      weightText: string;
      constraintPlaceholder: string;
    }>,
    prediction: null as PredictionResult | null,
    planViews: [] as PlanView[],
    maxPlanView: null as PlanView | null,
    lockedTotalText: '0.0',
    neededText: '60.0',
    theoreticalMaxText: '120.0',
    shortfallText: '0.0',
  },

  onLoad() {
    const pref = getStorageManager().getUserPreference();
    this.setData(
      {
        gender: pref.gender,
        gradeGroup: pref.gradeGroup,
      },
      () => {
        this.refreshItemMeta();
        this.syncDraftFlag();
        this.recalculate();
      }
    );
  },

  onShow() {
    this.syncDraftFlag();
  },

  syncDraftFlag() {
    const draft = getStorageManager().getDraft();
    const hasDraft = Boolean(
      draft &&
        Object.values(draft.input).some((v) => {
          if (v === null || v === undefined || v === '') {
            return false;
          }
          if (typeof v === 'object') {
            return Boolean(v.minutes || v.seconds);
          }
          return true;
        })
    );
    this.setData({ hasCalcDraft: hasDraft });
  },

  refreshItemMeta() {
    const { gender } = this.data;
    const weights: Record<StandardItemKey, string> = {
      bmi: '15%',
      vitalCapacity: '15%',
      run50m: '20%',
      sitAndReach: '10%',
      standingLongJump: '10%',
      strength: '10%',
      endurance: '20%',
    };
    const placeholders: Record<StandardItemKey, string> = {
      bmi: '如 21.5',
      vitalCapacity: gender === 'male' ? '如 4300' : '如 3000',
      run50m: gender === 'male' ? '如 7.5' : '如 8.5',
      sitAndReach: '如 15.0 或 -0.5',
      standingLongJump: gender === 'male' ? '如 235' : '如 175',
      strength: gender === 'male' ? '如 12' : '如 42',
      endurance: `如 3:55 或 4'10"`,
    };
    const itemMetaList = ALL_STANDARD_ITEM_KEYS.map((key) => ({
      key,
      name: getItemDisplayName(key, gender),
      weightText: weights[key],
      constraintPlaceholder: placeholders[key],
    }));
    this.setData({
      itemMetaList,
      demographicLabel: getDemographicLabel(this.data.gender, this.data.gradeGroup),
    });
  },

  recalculate() {
    const { gender, gradeGroup, targetScore, allowBonus, form, lockedMap, priorityMap, constraints } =
      this.data;

    const lockedKeys = ALL_STANDARD_ITEM_KEYS.filter((k) => lockedMap[k]);
    const priorityItems = ALL_STANDARD_ITEM_KEYS.filter((k) => !lockedMap[k] && priorityMap[k]);
    const lockedInput = buildLockedInput(form, lockedMap);
    const constraintPayload = buildConstraintsPayload(constraints);

    const prediction = predictTargetScore({
      gender,
      gradeGroup,
      targetTotalScore: targetScore,
      lockedInput,
      lockedKeys,
      constraints: constraintPayload,
      priorityItems,
      allowBonus,
    });

    this.setData({
      prediction,
      planViews: prediction.plans.map(formatPlanForView),
      maxPlanView: prediction.maxAchievablePlan
        ? formatPlanForView(prediction.maxAchievablePlan)
        : null,
      lockedTotalText: prediction.lockedTotalScore.toFixed(1),
      neededText: prediction.neededContribution.toFixed(1),
      theoreticalMaxText: prediction.theoreticalMaxTotal.toFixed(1),
      shortfallText: prediction.shortfall.toFixed(1),
    });
  },

  onImportFromCalculator() {
    const draft = getStorageManager().getDraft();
    if (!draft) {
      wx.showToast({ title: '算分页暂无已填成绩', icon: 'none' });
      return;
    }

    const raw = draft.input;
    const sitRaw =
      raw.sitAndReach !== null && raw.sitAndReach !== undefined
        ? String(raw.sitAndReach).trim()
        : '';
    const isNeg = sitRaw.startsWith('-');
    const sitAbs = isNeg ? sitRaw.slice(1) : sitRaw.replace(/^\+/, '');

    let enduranceMin = '';
    let enduranceSec = '';
    if (raw.endurance && typeof raw.endurance === 'object') {
      enduranceMin =
        raw.endurance.minutes !== null && raw.endurance.minutes !== undefined
          ? String(raw.endurance.minutes)
          : '';
      enduranceSec =
        raw.endurance.seconds !== null && raw.endurance.seconds !== undefined
          ? String(raw.endurance.seconds)
          : '';
    } else if (typeof raw.endurance === 'number') {
      const sp = splitSeconds(raw.endurance);
      enduranceMin = String(sp.minutes);
      enduranceSec = String(sp.seconds);
    }

    const nextForm: LockedForm = {
      heightCm: raw.heightCm !== null && raw.heightCm !== undefined ? String(raw.heightCm) : '',
      weightKg: raw.weightKg !== null && raw.weightKg !== undefined ? String(raw.weightKg) : '',
      vitalCapacity:
        raw.vitalCapacity !== null && raw.vitalCapacity !== undefined
          ? String(raw.vitalCapacity)
          : '',
      run50m: raw.run50m !== null && raw.run50m !== undefined ? String(raw.run50m) : '',
      sitAndReachSign: isNeg ? '-' : '+',
      sitAndReachAbs: sitAbs,
      standingLongJump:
        raw.standingLongJump !== null && raw.standingLongJump !== undefined
          ? String(raw.standingLongJump)
          : '',
      strength: raw.strength !== null && raw.strength !== undefined ? String(raw.strength) : '',
      enduranceMin,
      enduranceSec,
    };

    const nextLocked: Record<StandardItemKey, boolean> = {
      bmi: Boolean(nextForm.heightCm.trim() && nextForm.weightKg.trim()),
      vitalCapacity: Boolean(nextForm.vitalCapacity.trim()),
      run50m: Boolean(nextForm.run50m.trim()),
      sitAndReach: Boolean(nextForm.sitAndReachAbs.trim()),
      standingLongJump: Boolean(nextForm.standingLongJump.trim()),
      strength: Boolean(nextForm.strength.trim()),
      endurance: Boolean(nextForm.enduranceMin.trim() || nextForm.enduranceSec.trim()),
    };

    this.setData(
      {
        gender: draft.gender,
        gradeGroup: draft.gradeGroup,
        form: nextForm,
        lockedMap: nextLocked,
      },
      () => {
        this.refreshItemMeta();
        this.recalculate();
        wx.showToast({ title: '已导入并锁定已测项', icon: 'success' });
      }
    );
  },

  onSelectGender(e: WechatMiniprogram.TouchEvent) {
    const gender = e.currentTarget.dataset.gender as Gender;
    this.setData({ gender }, () => {
      this.refreshItemMeta();
      this.recalculate();
    });
  },

  onSelectGradeGroup(e: WechatMiniprogram.TouchEvent) {
    const gradeGroup = e.currentTarget.dataset.group as GradeGroup;
    this.setData({ gradeGroup }, () => {
      this.refreshItemMeta();
      this.recalculate();
    });
  },

  onSelectTargetPreset(e: WechatMiniprogram.TouchEvent) {
    const score = Number(e.currentTarget.dataset.score);
    this.setData({ targetScore: score, customTargetInput: '' }, () => this.recalculate());
  },

  onCustomTargetInput(e: WechatMiniprogram.Input) {
    const val = e.detail.value;
    const num = Number(val);
    this.setData({ customTargetInput: val });
    if (val.trim() !== '' && Number.isFinite(num) && num >= 0 && num <= 120) {
      this.setData({ targetScore: num }, () => this.recalculate());
    }
  },

  onToggleBonus(e: WechatMiniprogram.SwitchChange) {
    this.setData({ allowBonus: e.detail.value }, () => this.recalculate());
  },

  onToggleLock(e: WechatMiniprogram.TouchEvent) {
    const key = e.currentTarget.dataset.key as StandardItemKey;
    const nextVal = !this.data.lockedMap[key];
    this.setData(
      {
        [`lockedMap.${key}`]: nextVal,
        [`priorityMap.${key}`]: nextVal ? false : this.data.priorityMap[key],
      },
      () => this.recalculate()
    );
  },

  onTogglePriority(e: WechatMiniprogram.TouchEvent) {
    const key = e.currentTarget.dataset.key as StandardItemKey;
    const nextVal = !this.data.priorityMap[key];
    this.setData({ [`priorityMap.${key}`]: nextVal }, () => this.recalculate());
  },

  onToggleConstraintPanel(e: WechatMiniprogram.TouchEvent) {
    const key = e.currentTarget.dataset.key as StandardItemKey;
    const nextVal = !this.data.constraints[key].expanded;
    this.setData({ [`constraints.${key}.expanded`]: nextVal });
  },

  onLockedFieldInput(e: WechatMiniprogram.Input) {
    const field = e.currentTarget.dataset.field as keyof LockedForm;
    const key = e.currentTarget.dataset.key as StandardItemKey;
    const val = e.detail.value;
    const updates: Record<string, unknown> = {
      [`form.${field}`]: val,
    };
    if (val.trim() !== '') {
      updates[`lockedMap.${key}`] = true;
    }
    this.setData(updates, () => this.recalculate());
  },

  onToggleSitSign() {
    const nextSign = this.data.form.sitAndReachSign === '+' ? '-' : '+';
    this.setData({ 'form.sitAndReachSign': nextSign }, () => this.recalculate());
  },

  onConstraintInput(e: WechatMiniprogram.Input) {
    const key = e.currentTarget.dataset.key as StandardItemKey;
    const field = e.currentTarget.dataset.field as 'minText' | 'maxText' | 'expectedText';
    this.setData({ [`constraints.${key}.${field}`]: e.detail.value }, () => this.recalculate());
  },

  onClearConstraint(e: WechatMiniprogram.TouchEvent) {
    const key = e.currentTarget.dataset.key as StandardItemKey;
    this.setData(
      {
        [`constraints.${key}.minText`]: '',
        [`constraints.${key}.maxText`]: '',
        [`constraints.${key}.expectedText`]: '',
      },
      () => this.recalculate()
    );
  },

  onResetAll() {
    this.setData(
      {
        form: { ...EMPTY_LOCKED_FORM },
        lockedMap: createEmptyLockFlags(),
        priorityMap: createEmptyLockFlags(),
        constraints: createEmptyConstraints(),
        targetScore: 60,
        customTargetInput: '',
        allowBonus: true,
      },
      () => this.recalculate()
    );
  },

  onShareAppMessage() {
    return SHARE_PRESETS.target;
  },

  onShareTimeline() {
    return { title: SHARE_PRESETS.target.title };
  },
});
