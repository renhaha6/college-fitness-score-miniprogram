import { PosterPayload } from '../../components/share-poster/index';
import { calculateFitnessScore } from '../../core/scoring/index';
import { HistoryComparison, HistoryRecord } from '../../core/storage/index';
import {
  ALL_STANDARD_ITEM_KEYS,
  MOE_2014_UNIVERSITY_STANDARD,
  getDemographicLabel,
  getItemDisplayName,
} from '../../data/standards/index';
import { APP_CONFIG, SHARE_PRESETS } from '../../services/appConfig';
import { getStorageManager } from '../../services/storageService';

interface TrendBarItem {
  id: string;
  label: string;
  score: number;
  heightPct: number;
  tone: string;
}

interface CompareDiffView {
  name: string;
  olderScore: number;
  newerScore: number;
  diffText: string;
  positive: boolean;
  negative: boolean;
}

Page({
  data: {
    localStorageNotice: APP_CONFIG.localStorageNotice,
    disclaimerShort: APP_CONFIG.disclaimerShort,
    records: [] as HistoryRecord[],
    trendBars: [] as TrendBarItem[],
    compareOptions: [] as string[],
    compareIdxA: 0,
    compareIdxB: 1,
    comparison: null as HistoryComparison | null,
    compareDiffViews: [] as CompareDiffView[],
    editingId: '',
    editAcademicYear: '',
    editGradeName: '',
    editTestDate: '',
    editNote: '',
    showEditModal: false,
    showPoster: false,
    posterPayload: null as PosterPayload | null,
  },

  onShow() {
    this.loadRecords();
  },

  loadRecords() {
    const records = getStorageManager().listHistory();
    // 趋势图按时间正序展示（最多最近 8 次）
    const chrono = [...records].reverse().slice(-8);
    const trendBars: TrendBarItem[] = chrono.map((r) => ({
      id: r.id,
      label: `${r.gradeName}`,
      score: r.totalScore,
      heightPct: Math.max(12, Math.min(100, Math.round((r.totalScore / 120) * 100))),
      tone:
        r.totalScore >= 90
          ? 'excellent'
          : r.totalScore >= 80
            ? 'good'
            : r.totalScore >= 60
              ? 'pass'
              : 'fail',
    }));

    const compareOptions = records.map(
      (r) => `${r.academicYear} ${r.gradeName} (${r.totalScore.toFixed(1)}分)`
    );
    const compareIdxA = 0;
    const compareIdxB = records.length > 1 ? 1 : 0;

    this.setData({ records, trendBars, compareOptions, compareIdxA, compareIdxB }, () => {
      this.refreshComparison();
    });
  },

  refreshComparison() {
    const { records, compareIdxA, compareIdxB } = this.data;
    if (records.length < 2 || compareIdxA === compareIdxB) {
      this.setData({ comparison: null, compareDiffViews: [] });
      return;
    }
    const recA = records[compareIdxA];
    const recB = records[compareIdxB];
    if (!recA || !recB) {
      return;
    }
    const comparison = getStorageManager().compareRecords(recA.id, recB.id);
    if (!comparison) {
      this.setData({ comparison: null, compareDiffViews: [] });
      return;
    }
    const gender = comparison.newer.gender;
    const compareDiffViews: CompareDiffView[] = comparison.itemDiffs.map((d) => ({
      name: getItemDisplayName(d.key, gender),
      olderScore: d.olderScore,
      newerScore: d.newerScore,
      diffText: d.diff > 0 ? `+${d.diff}` : `${d.diff}`,
      positive: d.diff > 0,
      negative: d.diff < 0,
    }));
    this.setData({ comparison, compareDiffViews });
  },

  onCompareChangeA(e: WechatMiniprogram.PickerChange) {
    this.setData({ compareIdxA: Number(e.detail.value) }, () => this.refreshComparison());
  },

  onCompareChangeB(e: WechatMiniprogram.PickerChange) {
    this.setData({ compareIdxB: Number(e.detail.value) }, () => this.refreshComparison());
  },

  onEditRecord(e: WechatMiniprogram.TouchEvent) {
    const id = e.currentTarget.dataset.id as string;
    const rec = this.data.records.find((r) => r.id === id);
    if (!rec) {
      return;
    }
    this.setData({
      showEditModal: true,
      editingId: rec.id,
      editAcademicYear: rec.academicYear,
      editGradeName: rec.gradeName,
      editTestDate: rec.testDate,
      editNote: rec.note ?? '',
    });
  },

  onCloseEditModal() {
    this.setData({ showEditModal: false });
  },

  noop() {
    // 阻止弹窗内部点击关闭
  },

  onEditFieldInput(e: WechatMiniprogram.Input) {
    const field = e.currentTarget.dataset.field as string;
    this.setData({ [field]: e.detail.value });
  },

  onEditDateChange(e: WechatMiniprogram.PickerChange) {
    this.setData({ editTestDate: String(e.detail.value) });
  },

  onConfirmEdit() {
    const { editingId, editAcademicYear, editGradeName, editTestDate, editNote } = this.data;
    if (!editAcademicYear.trim() || !editGradeName.trim()) {
      wx.showToast({ title: '学年与年级不能为空', icon: 'none' });
      return;
    }
    getStorageManager().updateHistoryRecord(editingId, {
      academicYear: editAcademicYear.trim(),
      gradeName: editGradeName.trim(),
      testDate: editTestDate,
      note: editNote.trim(),
    });
    this.setData({ showEditModal: false });
    this.loadRecords();
    wx.showToast({ title: '已更新记录', icon: 'success' });
  },

  onDeleteRecord(e: WechatMiniprogram.TouchEvent) {
    const id = e.currentTarget.dataset.id as string;
    wx.showModal({
      title: '删除这条记录',
      content: '删除后无法恢复，确定删除吗？',
      confirmColor: '#DC2626',
      success: (res) => {
        if (res.confirm) {
          getStorageManager().deleteHistoryRecord(id);
          this.loadRecords();
          wx.showToast({ title: '已删除', icon: 'success' });
        }
      },
    });
  },

  onClearAll() {
    wx.showModal({
      title: '清空全部本地数据',
      content: '将清空本机保存的所有体测历史记录与输入草稿，且无法恢复，确定继续吗？',
      confirmColor: '#DC2626',
      success: (res) => {
        if (res.confirm) {
          getStorageManager().clearAllData();
          this.loadRecords();
          wx.showToast({ title: '已清空本机数据', icon: 'success' });
        }
      },
    });
  },

  onShareRecordPoster(e: WechatMiniprogram.TouchEvent) {
    const id = e.currentTarget.dataset.id as string;
    const rec = this.data.records.find((r) => r.id === id);
    if (!rec) {
      return;
    }
    const std = MOE_2014_UNIVERSITY_STANDARD;
    // 若历史记录保留完整原始输入，按正向评分引擎精确还原各单项附加分、贡献分与 BMI 分类；否则降级使用已存单项分
    const recomputed =
      rec.input && Object.keys(rec.input).length > 0
        ? calculateFitnessScore(rec.input, rec.gender, rec.gradeGroup, std)
        : null;

    const items = ALL_STANDARD_ITEM_KEYS.map((key) => {
      const weight = std.items[key].weight;
      if (recomputed && recomputed.testedCount > 0) {
        const detail = recomputed.items[key];
        return {
          name: detail.name,
          standardScore: detail.standardScore,
          bonusScore: detail.bonusScore,
          weightPercent: Math.round(weight * 100),
          contribution: detail.totalContribution,
          categoryLabel: detail.categoryLabel,
          tested: detail.status === 'valid',
        };
      }
      const sc = rec.itemScores[key];
      const tested = sc !== undefined;
      return {
        name: getItemDisplayName(key, rec.gender),
        standardScore: sc ?? 0,
        bonusScore: 0,
        weightPercent: Math.round(weight * 100),
        contribution: tested ? Math.round(sc! * weight * 100) / 100 : 0,
        tested,
      };
    });
    const payload: PosterPayload = {
      demographicLabel: `${getDemographicLabel(rec.gender, rec.gradeGroup)} · ${rec.academicYear}`,
      isComplete: items.every((i) => i.tested),
      totalScore: rec.totalScore,
      standardScore: rec.standardScore,
      bonusScore: rec.bonusScore,
      gradeLabel: rec.gradeLabel,
      gradeTone:
        rec.totalScore >= 90
          ? 'excellent'
          : rec.totalScore >= 80
            ? 'good'
            : rec.totalScore >= 60
              ? 'pass'
              : 'fail',
      items,
    };
    this.setData({ posterPayload: payload, showPoster: true });
  },

  onClosePoster() {
    this.setData({ showPoster: false });
  },

  onShareAppMessage() {
    // 始终分享公开算分首页，绝不暴露私人历史页路径与个人身高体重明细
    const poster = this.data.posterPayload;
    if (poster && poster.isComplete) {
      return {
        title: `我的大学体测成绩 ${poster.totalScore.toFixed(1)} 分（${poster.gradeLabel}），你也来测测！`,
        path: SHARE_PRESETS.calculator.path,
      };
    }
    return SHARE_PRESETS.calculator;
  },
});
