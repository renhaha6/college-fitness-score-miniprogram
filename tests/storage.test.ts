import { describe, expect, it } from 'vitest';
import { calculateFitnessScore } from '../miniprogram/core/scoring/index';
import {
  LocalStorageManager,
  STORAGE_KEYS,
  STORAGE_SCHEMA_VERSION,
  createMemoryStorageAdapter,
} from '../miniprogram/core/storage/index';

describe('本地历史记录、草稿恢复与数据迁移（P0-4）', () => {
  it('支持 v0 旧版数据自动迁移到 v1 并清理旧 key', () => {
    const adapter = createMemoryStorageAdapter({
      [STORAGE_KEYS.LEGACY_HISTORY_V0]: [
        {
          id: 'legacy_1',
          academicYear: '2024-2025',
          gradeName: '大一',
          gender: 'male',
          gradeGroup: 'freshman_sophomore',
          testDate: '2024-10-15',
          totalScore: 81.5,
          standardScore: 81.5,
          bonusScore: 0,
          gradeLabel: '良好',
        },
        { bad: 'corrupted' },
      ],
    });

    const mgr = new LocalStorageManager(adapter);
    expect(adapter.getItem(STORAGE_KEYS.SCHEMA_VERSION)).toBe(STORAGE_SCHEMA_VERSION);
    expect(adapter.getItem(STORAGE_KEYS.LEGACY_HISTORY_V0)).toBeNull();

    const list = mgr.listHistory();
    expect(list.length).toBe(1);
    expect(list[0].id).toBe('legacy_1');
    expect(list[0].schemaVersion).toBe(STORAGE_SCHEMA_VERSION);
    expect(list[0].totalScore).toBe(81.5);
  });

  it('支持历史记录增删改查、跨学年对比、草稿恢复及清空全部数据', () => {
    const adapter = createMemoryStorageAdapter();
    const mgr = new LocalStorageManager(adapter);

    const inputY1 = {
      heightCm: 175,
      weightKg: 66,
      vitalCapacity: 3820,
      run50m: 7.7,
      sitAndReach: 10.7,
      standingLongJump: 228,
      strength: 10,
      endurance: { minutes: 4, seconds: 12 },
    };
    const resY1 = calculateFitnessScore(inputY1, 'male', 'freshman_sophomore');

    const inputY2 = {
      ...inputY1,
      vitalCapacity: 4550,
      strength: 16,
      endurance: { minutes: 3, seconds: 42 },
    };
    const resY2 = calculateFitnessScore(inputY2, 'male', 'freshman_sophomore');

    const rec1 = mgr.addHistoryRecord({
      academicYear: '2024-2025',
      gradeName: '大一',
      testDate: '2024-10-20',
      note: '秋季体测',
      input: inputY1,
      result: resY1,
    });
    const rec2 = mgr.addHistoryRecord({
      academicYear: '2025-2026',
      gradeName: '大二',
      testDate: '2025-10-18',
      note: '秋季体测',
      input: inputY2,
      result: resY2,
    });

    expect(mgr.listHistory().length).toBe(2);
    // 默认按日期倒序
    expect(mgr.listHistory()[0].id).toBe(rec2.id);

    // 修改记录
    const patched = mgr.updateHistoryRecord(rec1.id, { note: '大一补测更新' });
    expect(patched?.note).toBe('大一补测更新');

    // 跨学年对比
    const cmp = mgr.compareRecords(rec2.id, rec1.id);
    expect(cmp).not.toBeNull();
    expect(cmp!.older.id).toBe(rec1.id);
    expect(cmp!.newer.id).toBe(rec2.id);
    expect(cmp!.totalDiff).toBeGreaterThan(0);

    // 草稿保存与恢复
    mgr.saveDraft('male', 'freshman_sophomore', inputY1);
    expect(mgr.getDraft()?.input.heightCm).toBe(175);

    // 删除单条
    expect(mgr.deleteHistoryRecord(rec1.id)).toBe(true);
    expect(mgr.deleteHistoryRecord('non-existent')).toBe(false);
    expect(mgr.listHistory().length).toBe(1);

    // 清空全部本地数据
    mgr.clearAllData();
    expect(mgr.listHistory().length).toBe(0);
    expect(mgr.getDraft()).toBeNull();
  });
});
