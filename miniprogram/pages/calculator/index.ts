import { PosterPayload } from '../../components/share-poster/index';
import { FitnessScoreResult, calculateFitnessScore } from '../../core/scoring/index';
import {
  RawFitnessInput,
  formatItemValue,
  formatSecondsToMinSec,
  splitSeconds,
} from '../../core/validation/index';
import {
  Gender,
  GradeGroup,
  StandardItemKey,
  getDemographicLabel,
} from '../../data/standards/index';
import { APP_CONFIG, SHARE_PRESETS } from '../../services/appConfig';
import { getStorageManager } from '../../services/storageService';

interface FormState {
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

const EMPTY_FORM: FormState = {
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

function currentAcademicYear(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth() + 1;
  return m >= 8 ? `${y}-${y + 1}` : `${y - 1}-${y}`;
}

function todayStr(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formToRawInput(form: FormState): RawFitnessInput {
  let sitAndReach: string | undefined;
  if (form.sitAndReachAbs.trim() !== '') {
    sitAndReach =
      form.sitAndReachSign === '-' ? `-${form.sitAndReachAbs.trim()}` : form.sitAndReachAbs.trim();
  }

  return {
    heightCm: form.heightCm,
    weightKg: form.weightKg,
    vitalCapacity: form.vitalCapacity,
    run50m: form.run50m,
    sitAndReach,
    standingLongJump: form.standingLongJump,
    strength: form.strength,
    endurance: {
      minutes: form.enduranceMin,
      seconds: form.enduranceSec,
    },
  };
}

function rawInputToForm(raw: RawFitnessInput): FormState {
  const sitRaw =
    raw.sitAndReach !== null && raw.sitAndReach !== undefined ? String(raw.sitAndReach).trim() : '';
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
  } else if (typeof raw.endurance === 'number' && Number.isFinite(raw.endurance)) {
    const parts = splitSeconds(raw.endurance);
    enduranceMin = String(parts.minutes);
    enduranceSec = String(parts.seconds);
  }

  return {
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
}

function hasAnyFormValue(form: FormState): boolean {
  return Boolean(
    form.heightCm.trim() ||
    form.weightKg.trim() ||
    form.vitalCapacity.trim() ||
    form.run50m.trim() ||
    form.sitAndReachAbs.trim() ||
    form.standingLongJump.trim() ||
    form.strength.trim() ||
    form.enduranceMin.trim() ||
    form.enduranceSec.trim()
  );
}

Page({
  data: {
    brandName: APP_CONFIG.brandName,
    disclaimerShort: APP_CONFIG.disclaimerShort,
    gender: 'male' as Gender,
    gradeGroup: 'freshman_sophomore' as GradeGroup,
    demographicLabel: getDemographicLabel('male', 'freshman_sophomore'),
    form: { ...EMPTY_FORM } as FormState,
    hasDraftToRestore: false,
    result: null as FitnessScoreResult | null,
    ringLabel: '待录入',
    ringSubLabel: '0/7 项',
    ringTone: 'muted',
    ringMaxScore: 100,
    totalScoreText: '0.0',
    standardScoreText: '0.0',
    maxPossibleText: '120.0',
    bmiText: '--',
    bmiCategoryText: '未计算',
    nextHints: {} as Record<StandardItemKey, string>,
    showSaveModal: false,
    saveAcademicYear: currentAcademicYear(),
    saveGradeOptions: ['大一', '大二', '大三', '大四'],
    saveGradeIndex: 0,
    saveTestDate: todayStr(),
    saveNote: '',
    showPoster: false,
    posterPayload: null as PosterPayload | null,
  },

  onLoad() {
    const storage = getStorageManager();
    const pref = storage.getUserPreference();
    const draft = storage.getDraft();
    const hasDraft = Boolean(draft && hasAnyFormValue(rawInputToForm(draft.input)));

    this.setData(
      {
        gender: pref.gender,
        gradeGroup: pref.gradeGroup,
        demographicLabel: getDemographicLabel(pref.gender, pref.gradeGroup),
        hasDraftToRestore: hasDraft,
      },
      () => {
        this.recalculate(false);
      }
    );
  },

  onShow() {
    const storage = getStorageManager();
    const draft = storage.getDraft();
    const pref = storage.getUserPreference();
    const formHasVal = hasAnyFormValue(this.data.form);
    if (!draft && formHasVal && !this.data.showSaveModal && !this.data.showPoster) {
      // 用户在其他页面点击「清除本机全部数据」后回到首页，同步清空残余输入
      this.setData(
        {
          gender: pref.gender,
          gradeGroup: pref.gradeGroup,
          form: { ...EMPTY_FORM },
          hasDraftToRestore: false,
        },
        () => this.recalculate(false)
      );
      return;
    }
    if (
      !formHasVal &&
      (pref.gender !== this.data.gender || pref.gradeGroup !== this.data.gradeGroup)
    ) {
      this.setData(
        {
          gender: pref.gender,
          gradeGroup: pref.gradeGroup,
          hasDraftToRestore: Boolean(draft && hasAnyFormValue(rawInputToForm(draft.input))),
        },
        () => this.recalculate(false)
      );
    }
  },

  recalculate(persistDraft = true) {
    const { gender, gradeGroup, form } = this.data;
    const rawInput = formToRawInput(form);
    const result = calculateFitnessScore(rawInput, gender, gradeGroup);

    const ringLabel = result.isComplete
      ? (result.gradeLabel ?? '已评定')
      : result.testedCount === 0
        ? '待录入'
        : '已测累计';
    const ringTone = result.isComplete
      ? (result.grade ?? 'muted')
      : result.testedCount > 0
        ? 'muted'
        : 'muted';
    const ringMaxScore = result.totalScore > 100 ? 120 : 100;

    const nextHints = {} as Record<StandardItemKey, string>;
    for (const item of result.itemList) {
      if (item.status === 'valid' && item.nextTierScore && item.nextTierThreshold !== undefined) {
        const threshText =
          item.key === 'endurance'
            ? formatSecondsToMinSec(item.nextTierThreshold)
            : formatItemValue(item.key, item.nextTierThreshold, gender);
        const label =
          item.nextTierScore > 100
            ? `附加 +${item.nextTierScore - 100} 分需 ${threshText}`
            : `下一档 ${item.nextTierScore} 分需 ${threshText}`;
        nextHints[item.key] = label;
      } else {
        nextHints[item.key] = '';
      }
    }

    this.setData({
      result,
      demographicLabel: getDemographicLabel(gender, gradeGroup),
      ringLabel,
      ringSubLabel: `${result.testedCount}/${result.totalItemCount} 项`,
      ringTone,
      ringMaxScore,
      totalScoreText: result.totalScore.toFixed(1),
      standardScoreText: result.standardScore.toFixed(1),
      maxPossibleText: result.maxPossibleTotal.toFixed(1),
      bmiText: result.bmi ? result.bmi.roundedBmi.toFixed(1) : '--',
      bmiCategoryText: result.bmi ? result.bmi.categoryLabel : '输入身高体重自动算',
      nextHints,
    });

    if (persistDraft) {
      const storage = getStorageManager();
      if (hasAnyFormValue(form)) {
        storage.saveDraft(gender, gradeGroup, rawInput);
        this.setData({ hasDraftToRestore: false });
      } else {
        storage.clearDraft();
      }
    }
  },

  onSelectGender(e: WechatMiniprogram.TouchEvent) {
    const gender = e.currentTarget.dataset.gender as Gender;
    if (gender === this.data.gender) {
      return;
    }
    const storage = getStorageManager();
    storage.saveUserPreference({ gender, gradeGroup: this.data.gradeGroup });
    this.setData({ gender }, () => this.recalculate(true));
  },

  onSelectGradeGroup(e: WechatMiniprogram.TouchEvent) {
    const gradeGroup = e.currentTarget.dataset.group as GradeGroup;
    if (gradeGroup === this.data.gradeGroup) {
      return;
    }
    const storage = getStorageManager();
    storage.saveUserPreference({ gender: this.data.gender, gradeGroup });
    const defaultGradeIdx = gradeGroup === 'freshman_sophomore' ? 0 : 2;
    this.setData({ gradeGroup, saveGradeIndex: defaultGradeIdx }, () => this.recalculate(true));
  },

  onFieldInput(e: WechatMiniprogram.Input) {
    const field = e.currentTarget.dataset.field as keyof FormState;
    const val = e.detail.value;
    this.setData({ [`form.${field}`]: val }, () => this.recalculate(true));
  },

  onToggleSitSign() {
    const nextSign = this.data.form.sitAndReachSign === '+' ? '-' : '+';
    this.setData({ 'form.sitAndReachSign': nextSign }, () => this.recalculate(true));
  },

  onRestoreDraft() {
    const draft = getStorageManager().getDraft();
    if (!draft) {
      wx.showToast({ title: '暂无可恢复草稿', icon: 'none' });
      return;
    }
    const form = rawInputToForm(draft.input);
    this.setData(
      {
        gender: draft.gender,
        gradeGroup: draft.gradeGroup,
        form,
        hasDraftToRestore: false,
      },
      () => {
        this.recalculate(false);
        wx.showToast({ title: '已恢复上次草稿', icon: 'success' });
      }
    );
  },

  onDismissDraftBanner() {
    this.setData({ hasDraftToRestore: false });
  },

  onClearForm() {
    if (!hasAnyFormValue(this.data.form)) {
      wx.showToast({ title: '当前表单已为空', icon: 'none' });
      return;
    }
    wx.showModal({
      title: '清空当前输入',
      content: '确认清空所有体测输入项吗？已保存的历史记录不受影响。',
      confirmColor: '#DC2626',
      success: (res) => {
        if (res.confirm) {
          getStorageManager().clearDraft();
          this.setData({ form: { ...EMPTY_FORM }, hasDraftToRestore: false }, () =>
            this.recalculate(false)
          );
        }
      },
    });
  },

  onGoTarget() {
    const { gender, gradeGroup, form } = this.data;
    if (hasAnyFormValue(form)) {
      getStorageManager().saveDraft(gender, gradeGroup, formToRawInput(form));
    }
    wx.switchTab({ url: '/pages/target/index' });
  },

  onOpenSaveModal() {
    const { result, gradeGroup } = this.data;
    if (!result || result.testedCount === 0) {
      wx.showToast({ title: '请先填写至少一项有效成绩', icon: 'none' });
      return;
    }
    if (result.hasInvalidInput) {
      wx.showToast({ title: '存在无效输入，请修正后再保存', icon: 'none' });
      return;
    }
    this.setData({
      showSaveModal: true,
      saveAcademicYear: currentAcademicYear(),
      saveGradeIndex: gradeGroup === 'freshman_sophomore' ? 0 : 2,
      saveTestDate: todayStr(),
      saveNote: result.isComplete ? '常规体测' : `部分成绩(${result.testedCount}/7项)`,
    });
  },

  onCloseSaveModal() {
    this.setData({ showSaveModal: false });
  },

  noop() {
    // 阻止点击弹窗内容触发遮罩关闭
  },

  onSaveFieldInput(e: WechatMiniprogram.Input) {
    const field = e.currentTarget.dataset.field as string;
    this.setData({ [field]: e.detail.value });
  },

  onSaveGradeChange(e: WechatMiniprogram.PickerChange) {
    this.setData({ saveGradeIndex: Number(e.detail.value) });
  },

  onSaveDateChange(e: WechatMiniprogram.PickerChange) {
    this.setData({ saveTestDate: String(e.detail.value) });
  },

  onConfirmSave() {
    const {
      result,
      form,
      saveAcademicYear,
      saveGradeOptions,
      saveGradeIndex,
      saveTestDate,
      saveNote,
    } = this.data;
    if (!result) {
      return;
    }
    getStorageManager().addHistoryRecord({
      academicYear: saveAcademicYear,
      gradeName: saveGradeOptions[saveGradeIndex] ?? '大一',
      testDate: saveTestDate,
      note: saveNote,
      input: formToRawInput(form),
      result,
    });
    this.setData({ showSaveModal: false });
    wx.showToast({ title: '已保存到本机历史', icon: 'success' });
  },

  onOpenPoster() {
    const { result, demographicLabel } = this.data;
    if (!result || result.testedCount === 0) {
      wx.showToast({ title: '请先录入成绩后再生成海报', icon: 'none' });
      return;
    }
    const payload: PosterPayload = {
      demographicLabel,
      isComplete: result.isComplete,
      totalScore: result.totalScore,
      standardScore: result.standardScore,
      bonusScore: result.bonusScore,
      gradeLabel: result.isComplete
        ? (result.gradeLabel ?? '已评定')
        : `已测 ${result.testedCount}/7 项`,
      gradeTone: result.grade ?? 'muted',
      items: result.itemList.map((item) => ({
        name: item.name,
        standardScore: item.standardScore,
        bonusScore: item.bonusScore,
        weightPercent: Math.round(item.weight * 100),
        contribution: item.totalContribution,
        categoryLabel: item.categoryLabel,
        tested: item.status === 'valid',
      })),
    };
    this.setData({ posterPayload: payload, showPoster: true });
  },

  onClosePoster() {
    this.setData({ showPoster: false });
  },

  onShareAppMessage() {
    const { result } = this.data;
    if (result && result.isComplete) {
      return {
        title: `我的大学体测算分 ${result.totalScore.toFixed(1)} 分（${result.gradeLabel}），你也来测测！`,
        path: SHARE_PRESETS.calculator.path,
      };
    }
    return SHARE_PRESETS.calculator;
  },

  onShareTimeline() {
    return {
      title: SHARE_PRESETS.calculator.title,
    };
  },
});
