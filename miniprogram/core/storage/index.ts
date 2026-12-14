import { Gender, GradeGroup, StandardItemKey } from '../../data/standards/types';
import { FitnessScoreResult } from '../scoring/index';
import { RawFitnessInput, roundTo } from '../validation/index';

export const STORAGE_SCHEMA_VERSION = 1;

export const STORAGE_KEYS = {
  SCHEMA_VERSION: 'tice_schema_version',
  HISTORY_RECORDS: 'tice_history_records_v1',
  LEGACY_HISTORY_V0: 'tice_history',
  CALCULATOR_DRAFT: 'tice_calculator_draft_v1',
  USER_PREF: 'tice_user_pref_v1',
} as const;

export interface StorageAdapter {
  getItem(key: string): unknown;
  setItem(key: string, value: unknown): void;
  removeItem(key: string): void;
}

export interface UserPreference {
  gender: Gender;
  gradeGroup: GradeGroup;
}

export interface CalculatorDraft {
  gender: Gender;
  gradeGroup: GradeGroup;
  input: RawFitnessInput;
  updatedAt: string;
}

export interface HistoryRecord {
  id: string;
  schemaVersion: number;
  /** 学年标签，如 "2025-2026" */
  academicYear: string;
  /** 具体年级，如 "大一" / "大二" / "大三" / "大四" */
  gradeName: string;
  gender: Gender;
  gradeGroup: GradeGroup;
  /** 测试日期 YYYY-MM-DD */
  testDate: string;
  /** 备注（非隐私，如 "秋季体测" / "补测"） */
  note?: string;
  input: RawFitnessInput;
  standardScore: number;
  bonusScore: number;
  totalScore: number;
  gradeLabel: string;
  itemScores: Partial<Record<StandardItemKey, number>>;
  createdAt: string;
  updatedAt: string;
}

export interface HistoryComparison {
  older: HistoryRecord;
  newer: HistoryRecord;
  totalDiff: number;
  standardDiff: number;
  bonusDiff: number;
  itemDiffs: Array<{
    key: StandardItemKey;
    olderScore: number;
    newerScore: number;
    diff: number;
  }>;
}

/**
 * 默认微信本地 Storage 适配器
 */
export function createWeChatStorageAdapter(): StorageAdapter {
  return {
    getItem(key: string): unknown {
      try {
        const val = wx.getStorageSync(key);
        return val === '' ? null : val;
      } catch {
        return null;
      }
    },
    setItem(key: string, value: unknown): void {
      try {
        wx.setStorageSync(key, value);
      } catch (err) {
        console.error('[Storage] setStorageSync failed:', err);
      }
    },
    removeItem(key: string): void {
      try {
        wx.removeStorageSync(key);
      } catch (err) {
        console.error('[Storage] removeStorageSync failed:', err);
      }
    },
  };
}

/**
 * 内存 Storage 适配器（供自动化测试使用）
 */
export function createMemoryStorageAdapter(initial?: Record<string, unknown>): StorageAdapter {
  const store = new Map<string, unknown>(Object.entries(initial ?? {}));
  return {
    getItem(key: string): unknown {
      return store.has(key) ? store.get(key) : null;
    },
    setItem(key: string, value: unknown): void {
      store.set(key, JSON.parse(JSON.stringify(value)));
    },
    removeItem(key: string): void {
      store.delete(key);
    },
  };
}

function generateId(): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `rec_${Date.now()}_${rand}`;
}

function isValidRecordShape(raw: unknown): raw is HistoryRecord {
  if (!raw || typeof raw !== 'object') {
    return false;
  }
  const r = raw as Record<string, unknown>;
  return (
    typeof r.id === 'string' &&
    r.id.length > 0 &&
    typeof r.academicYear === 'string' &&
    typeof r.gradeName === 'string' &&
    typeof r.testDate === 'string' &&
    typeof r.createdAt === 'string' &&
    typeof r.totalScore === 'number' &&
    Number.isFinite(r.totalScore) &&
    typeof r.standardScore === 'number' &&
    Number.isFinite(r.standardScore) &&
    typeof r.bonusScore === 'number' &&
    Number.isFinite(r.bonusScore) &&
    (r.gender === 'male' || r.gender === 'female') &&
    (r.gradeGroup === 'freshman_sophomore' || r.gradeGroup === 'junior_senior') &&
    Boolean(r.itemScores && typeof r.itemScores === 'object')
  );
}

/**
 * 本地存储与历史记录管理器（不收集任何个人身份隐私，仅存设备本地）
 */
export class LocalStorageManager {
  private readonly adapter: StorageAdapter;

  constructor(adapter: StorageAdapter) {
    this.adapter = adapter;
    this.migrateIfNeeded();
  }

  /**
   * 数据版本迁移：将旧版 v0 历史记录平滑迁移至 v1 结构
   */
  public migrateIfNeeded(): void {
    const currentVersion = Number(this.adapter.getItem(STORAGE_KEYS.SCHEMA_VERSION) ?? 0);
    if (currentVersion >= STORAGE_SCHEMA_VERSION) {
      return;
    }

    const legacyRaw = this.adapter.getItem(STORAGE_KEYS.LEGACY_HISTORY_V0);
    if (Array.isArray(legacyRaw) && legacyRaw.length > 0) {
      const migrated: HistoryRecord[] = [];
      const now = new Date().toISOString();

      for (const item of legacyRaw) {
        if (!item || typeof item !== 'object') {
          continue;
        }
        const obj = item as Record<string, unknown>;
        const gender: Gender = obj.gender === 'female' ? 'female' : 'male';
        const gradeGroup: GradeGroup =
          obj.gradeGroup === 'junior_senior' ? 'junior_senior' : 'freshman_sophomore';
        if (typeof obj.totalScore !== 'number' || !Number.isFinite(obj.totalScore)) {
          continue;
        }
        const total = obj.totalScore;
        migrated.push({
          id: typeof obj.id === 'string' && obj.id ? obj.id : generateId(),
          schemaVersion: STORAGE_SCHEMA_VERSION,
          academicYear:
            typeof obj.academicYear === 'string' && obj.academicYear
              ? obj.academicYear
              : '历史记录',
          gradeName:
            typeof obj.gradeName === 'string' && obj.gradeName
              ? obj.gradeName
              : gradeGroup === 'freshman_sophomore'
                ? '大一/大二'
                : '大三/大四',
          gender,
          gradeGroup,
          testDate:
            typeof obj.testDate === 'string' && obj.testDate ? obj.testDate : now.slice(0, 10),
          note: typeof obj.note === 'string' ? obj.note : undefined,
          input: (obj.input && typeof obj.input === 'object' ? obj.input : {}) as RawFitnessInput,
          standardScore: Number.isFinite(Number(obj.standardScore))
            ? Number(obj.standardScore)
            : Math.min(100, total),
          bonusScore: Number.isFinite(Number(obj.bonusScore)) ? Number(obj.bonusScore) : 0,
          totalScore: total,
          gradeLabel: typeof obj.gradeLabel === 'string' ? obj.gradeLabel : '已记录',
          itemScores:
            obj.itemScores && typeof obj.itemScores === 'object'
              ? (obj.itemScores as Partial<Record<StandardItemKey, number>>)
              : {},
          createdAt: typeof obj.createdAt === 'string' ? obj.createdAt : now,
          updatedAt: now,
        });
      }

      if (migrated.length > 0) {
        const existing = this.listHistory();
        this.adapter.setItem(STORAGE_KEYS.HISTORY_RECORDS, [...migrated, ...existing]);
      }
      this.adapter.removeItem(STORAGE_KEYS.LEGACY_HISTORY_V0);
    }

    this.adapter.setItem(STORAGE_KEYS.SCHEMA_VERSION, STORAGE_SCHEMA_VERSION);
  }

  public getUserPreference(): UserPreference {
    const raw = this.adapter.getItem(STORAGE_KEYS.USER_PREF);
    if (raw && typeof raw === 'object') {
      const obj = raw as Record<string, unknown>;
      const gender: Gender = obj.gender === 'female' ? 'female' : 'male';
      const gradeGroup: GradeGroup =
        obj.gradeGroup === 'junior_senior' ? 'junior_senior' : 'freshman_sophomore';
      return { gender, gradeGroup };
    }
    return { gender: 'male', gradeGroup: 'freshman_sophomore' };
  }

  public saveUserPreference(pref: UserPreference): void {
    this.adapter.setItem(STORAGE_KEYS.USER_PREF, pref);
  }

  public getDraft(): CalculatorDraft | null {
    const raw = this.adapter.getItem(STORAGE_KEYS.CALCULATOR_DRAFT);
    if (!raw || typeof raw !== 'object') {
      return null;
    }
    const obj = raw as Record<string, unknown>;
    if ((obj.gender !== 'male' && obj.gender !== 'female') || !obj.input) {
      return null;
    }
    return {
      gender: obj.gender,
      gradeGroup: obj.gradeGroup === 'junior_senior' ? 'junior_senior' : 'freshman_sophomore',
      input: obj.input as RawFitnessInput,
      updatedAt: typeof obj.updatedAt === 'string' ? obj.updatedAt : '',
    };
  }

  public saveDraft(gender: Gender, gradeGroup: GradeGroup, input: RawFitnessInput): void {
    const draft: CalculatorDraft = {
      gender,
      gradeGroup,
      input,
      updatedAt: new Date().toISOString(),
    };
    this.adapter.setItem(STORAGE_KEYS.CALCULATOR_DRAFT, draft);
  }

  public clearDraft(): void {
    this.adapter.removeItem(STORAGE_KEYS.CALCULATOR_DRAFT);
  }

  public listHistory(): HistoryRecord[] {
    const raw = this.adapter.getItem(STORAGE_KEYS.HISTORY_RECORDS);
    if (!Array.isArray(raw)) {
      return [];
    }
    return raw
      .filter(isValidRecordShape)
      .sort(
        (a, b) => b.testDate.localeCompare(a.testDate) || b.createdAt.localeCompare(a.createdAt)
      );
  }

  public addHistoryRecord(params: {
    academicYear: string;
    gradeName: string;
    testDate: string;
    note?: string;
    input: RawFitnessInput;
    result: FitnessScoreResult;
  }): HistoryRecord {
    const now = new Date().toISOString();
    const itemScores: Partial<Record<StandardItemKey, number>> = {};
    for (const item of params.result.itemList) {
      if (item.status === 'valid') {
        itemScores[item.key] = item.standardScore;
      }
    }

    const record: HistoryRecord = {
      id: generateId(),
      schemaVersion: STORAGE_SCHEMA_VERSION,
      academicYear: params.academicYear.trim() || `${new Date().getFullYear()}学年`,
      gradeName: params.gradeName.trim() || '未注明年级',
      gender: params.result.gender,
      gradeGroup: params.result.gradeGroup,
      testDate: params.testDate.trim() || now.slice(0, 10),
      note: params.note?.trim() || undefined,
      input: params.input,
      standardScore: params.result.standardScore,
      bonusScore: params.result.bonusScore,
      totalScore: params.result.totalScore,
      gradeLabel: params.result.gradeLabel ?? '部分成绩',
      itemScores,
      createdAt: now,
      updatedAt: now,
    };

    const existing = this.listHistory();
    this.adapter.setItem(STORAGE_KEYS.HISTORY_RECORDS, [record, ...existing]);
    return record;
  }

  public updateHistoryRecord(
    id: string,
    patch: Partial<
      Pick<
        HistoryRecord,
        | 'academicYear'
        | 'gradeName'
        | 'testDate'
        | 'note'
        | 'input'
        | 'standardScore'
        | 'bonusScore'
        | 'totalScore'
        | 'gradeLabel'
        | 'itemScores'
      >
    >
  ): HistoryRecord | null {
    const records = this.listHistory();
    const idx = records.findIndex((r) => r.id === id);
    if (idx < 0) {
      return null;
    }
    const existing = records[idx];
    const sanitizedPatch = { ...patch };
    if (typeof sanitizedPatch.academicYear === 'string') {
      const trimmed = sanitizedPatch.academicYear.trim();
      sanitizedPatch.academicYear = trimmed || existing.academicYear;
    }
    if (typeof sanitizedPatch.gradeName === 'string') {
      const trimmed = sanitizedPatch.gradeName.trim();
      sanitizedPatch.gradeName = trimmed || existing.gradeName;
    }
    if (typeof sanitizedPatch.testDate === 'string') {
      const trimmed = sanitizedPatch.testDate.trim();
      sanitizedPatch.testDate = trimmed || existing.testDate;
    }
    if (typeof sanitizedPatch.note === 'string') {
      const trimmed = sanitizedPatch.note.trim();
      sanitizedPatch.note = trimmed || undefined;
    }
    const updated: HistoryRecord = {
      ...existing,
      ...sanitizedPatch,
      updatedAt: new Date().toISOString(),
    };
    records[idx] = updated;
    this.adapter.setItem(STORAGE_KEYS.HISTORY_RECORDS, records);
    return updated;
  }

  public deleteHistoryRecord(id: string): boolean {
    const records = this.listHistory();
    const next = records.filter((r) => r.id !== id);
    if (next.length === records.length) {
      return false;
    }
    this.adapter.setItem(STORAGE_KEYS.HISTORY_RECORDS, next);
    return true;
  }

  public compareRecords(recordAId: string, recordBId: string): HistoryComparison | null {
    const records = this.listHistory();
    const recA = records.find((r) => r.id === recordAId);
    const recB = records.find((r) => r.id === recordBId);
    if (!recA || !recB) {
      return null;
    }

    const isAOlder =
      recA.testDate < recB.testDate ||
      (recA.testDate === recB.testDate && recA.createdAt <= recB.createdAt);
    const older = isAOlder ? recA : recB;
    const newer = isAOlder ? recB : recA;

    const allKeys: StandardItemKey[] = [
      'bmi',
      'vitalCapacity',
      'run50m',
      'sitAndReach',
      'standingLongJump',
      'strength',
      'endurance',
    ];

    const itemDiffs = allKeys.map((key) => {
      const olderScore = older.itemScores[key] ?? 0;
      const newerScore = newer.itemScores[key] ?? 0;
      return {
        key,
        olderScore,
        newerScore,
        diff: roundTo(newerScore - olderScore, 1),
      };
    });

    return {
      older,
      newer,
      totalDiff: roundTo(newer.totalScore - older.totalScore, 1),
      standardDiff: roundTo(newer.standardScore - older.standardScore, 1),
      bonusDiff: roundTo(newer.bonusScore - older.bonusScore, 1),
      itemDiffs,
    };
  }

  public clearAllData(): void {
    this.adapter.removeItem(STORAGE_KEYS.HISTORY_RECORDS);
    this.adapter.removeItem(STORAGE_KEYS.LEGACY_HISTORY_V0);
    this.adapter.removeItem(STORAGE_KEYS.CALCULATOR_DRAFT);
    this.adapter.removeItem(STORAGE_KEYS.USER_PREF);
  }
}
