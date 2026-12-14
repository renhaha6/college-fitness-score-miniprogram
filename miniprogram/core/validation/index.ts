import { Gender, StandardItemKey } from '../../data/standards/types';

export type FieldStatus = 'untested' | 'valid' | 'invalid';

export interface ParsedFieldResult {
  status: FieldStatus;
  value?: number;
  normalizedValue?: number;
  error?: string;
  warning?: string;
}

export interface RunTimeInput {
  minutes?: string | number | null;
  seconds?: string | number | null;
}

export interface RawFitnessInput {
  heightCm?: string | number | null;
  weightKg?: string | number | null;
  vitalCapacity?: string | number | null;
  run50m?: string | number | null;
  sitAndReach?: string | number | null;
  standingLongJump?: string | number | null;
  /** 男生为引体向上，女生为1分钟仰卧起坐 */
  strength?: string | number | null;
  /** 支持总秒数（number/string）或 { minutes, seconds } 或 "3'45\"" / "3:45" */
  endurance?: number | string | RunTimeInput | null;
}

/**
 * 安全的四舍五入（避免 IEEE-754 浮点误差及 -0）
 */
export function roundTo(value: number, decimals: number): number {
  const factor = Math.pow(10, decimals);
  const rounded = (Math.sign(value) * Math.round(Math.abs(value) * factor + 1e-9)) / factor;
  return Object.is(rounded, -0) ? 0 : rounded;
}

/**
 * 50米跑非零进位至 0.1 秒（如 7.51 -> 7.6，7.50 -> 7.5）
 */
export function ceilToTenths(value: number): number {
  const scaled = Math.round(value * 10000) / 1000;
  return Math.ceil(scaled - 1e-9) / 10;
}

/**
 * 长跑非零进位至整秒（如 225.1 -> 226，225.0 -> 225）
 */
export function ceilToSeconds(value: number): number {
  const scaled = Math.round(value * 1000) / 1000;
  return Math.ceil(scaled - 1e-9);
}

/**
 * 判断输入是否为空（未测试）
 */
export function isBlankInput(raw: unknown): boolean {
  if (raw === null || raw === undefined) {
    return true;
  }
  if (typeof raw === 'string') {
    return raw.trim() === '';
  }
  return false;
}

function parseRawNumber(raw: string | number): number | null {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? raw : null;
  }
  const trimmed = raw.trim();
  if (!/^[+-]?(\d+(\.\d*)?|\.\d+)$/.test(trimmed)) {
    return null;
  }
  const num = Number(trimmed);
  return Number.isFinite(num) ? num : null;
}

/**
 * 格式化秒数为「分'秒"」（例如 217 -> 3'37"）
 */
export function formatSecondsToMinSec(totalSeconds: number): string {
  const safeSeconds = Math.max(0, Math.round(totalSeconds));
  const mins = Math.floor(safeSeconds / 60);
  const secs = safeSeconds % 60;
  const paddedSecs = secs < 10 ? `0${secs}` : `${secs}`;
  return `${mins}'${paddedSecs}"`;
}

/**
 * 拆分总秒数为 { minutes, seconds }
 */
export function splitSeconds(totalSeconds: number): { minutes: number; seconds: number } {
  const safeSeconds = Math.max(0, Math.round(totalSeconds));
  return {
    minutes: Math.floor(safeSeconds / 60),
    seconds: safeSeconds % 60,
  };
}

/**
 * 解析分秒字符串，如 "3'45\"", "3:45", "3分45秒", "3.45"(不推荐，避免歧义故拒绝纯小数当作分秒)
 */
export function parseTimeStringToSeconds(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) {
    return null;
  }
  // 匹配 3'45" / 3'45 / 3:45 / 3：45 / 3分45秒 / 3分45
  const match = trimmed.match(/^(\d+)\s*(?:['’′:：]|分)\s*(\d+(?:\.\d+)?)\s*(?:["”″]|秒)?$/);
  if (match) {
    const minutes = Number(match[1]);
    const seconds = Number(match[2]);
    if (!Number.isFinite(minutes) || !Number.isFinite(seconds) || seconds < 0 || seconds >= 60) {
      return null;
    }
    return minutes * 60 + seconds;
  }
  // 匹配纯数字总秒数（例如 "215"）
  if (/^\d+(?:\.\d+)?$/.test(trimmed)) {
    const num = Number(trimmed);
    return Number.isFinite(num) ? num : null;
  }
  return null;
}

export function validateHeight(raw: string | number | null | undefined): ParsedFieldResult {
  if (isBlankInput(raw)) {
    return { status: 'untested' };
  }
  const value = parseRawNumber(raw as string | number);
  if (value === null) {
    return { status: 'invalid', error: '请输入有效的身高数值（cm）' };
  }
  if (value <= 0) {
    return { status: 'invalid', error: '身高必须大于 0 cm' };
  }
  if (value < 100 || value > 250) {
    return { status: 'invalid', error: '身高超出合理范围（100 ~ 250 cm）' };
  }
  return { status: 'valid', value, normalizedValue: roundTo(value, 1) };
}

export function validateWeight(raw: string | number | null | undefined): ParsedFieldResult {
  if (isBlankInput(raw)) {
    return { status: 'untested' };
  }
  const value = parseRawNumber(raw as string | number);
  if (value === null) {
    return { status: 'invalid', error: '请输入有效的体重数值（kg）' };
  }
  if (value <= 0) {
    return { status: 'invalid', error: '体重必须大于 0 kg' };
  }
  if (value < 25 || value > 250) {
    return { status: 'invalid', error: '体重超出合理范围（25 ~ 250 kg）' };
  }
  return { status: 'valid', value, normalizedValue: roundTo(value, 1) };
}

export function validateVitalCapacity(raw: string | number | null | undefined): ParsedFieldResult {
  if (isBlankInput(raw)) {
    return { status: 'untested' };
  }
  const value = parseRawNumber(raw as string | number);
  if (value === null) {
    return { status: 'invalid', error: '请输入有效的肺活量数值（ml）' };
  }
  if (value < 0) {
    return { status: 'invalid', error: '肺活量不能为负数' };
  }
  if (value > 12000) {
    return { status: 'invalid', error: '肺活量超出合理范围（0 ~ 12000 ml）' };
  }
  if (!Number.isInteger(value)) {
    return {
      status: 'valid',
      value,
      normalizedValue: Math.floor(value),
      warning: '肺活量通常记录整数毫升，已向下取整匹配档位',
    };
  }
  if (value === 0) {
    return {
      status: 'valid',
      value: 0,
      normalizedValue: 0,
      warning: '当前输入为 0 ml，本项计 0 分；如尚未测试请留空',
    };
  }
  return { status: 'valid', value, normalizedValue: value };
}

export function validateRun50m(raw: string | number | null | undefined): ParsedFieldResult {
  if (isBlankInput(raw)) {
    return { status: 'untested' };
  }
  const value = parseRawNumber(raw as string | number);
  if (value === null) {
    return { status: 'invalid', error: '请输入有效的 50 米跑秒数' };
  }
  if (value <= 0) {
    return { status: 'invalid', error: '50 米跑用时必须大于 0 秒' };
  }
  if (value < 4.5 || value > 30) {
    return { status: 'invalid', error: '50 米跑成绩超出合理范围（4.5 ~ 30.0 秒）' };
  }
  const normalized = ceilToTenths(value);
  const warning =
    Math.abs(normalized - value) > 1e-6
      ? `按国家体测非零进位规则，${value}秒按 ${normalized.toFixed(1)}秒计分`
      : undefined;
  return { status: 'valid', value, normalizedValue: normalized, warning };
}

export function validateSitAndReach(raw: string | number | null | undefined): ParsedFieldResult {
  if (isBlankInput(raw)) {
    return { status: 'untested' };
  }
  const value = parseRawNumber(raw as string | number);
  if (value === null) {
    return { status: 'invalid', error: '请输入有效的坐位体前屈数值（cm）' };
  }
  if (value < -30 || value > 50) {
    return { status: 'invalid', error: '坐位体前屈超出合理范围（-30.0 ~ 50.0 cm）' };
  }
  return { status: 'valid', value, normalizedValue: roundTo(value, 1) };
}

export function validateStandingLongJump(
  raw: string | number | null | undefined
): ParsedFieldResult {
  if (isBlankInput(raw)) {
    return { status: 'untested' };
  }
  const value = parseRawNumber(raw as string | number);
  if (value === null) {
    return { status: 'invalid', error: '请输入有效的立定跳远数值（cm）' };
  }
  if (value < 0) {
    return { status: 'invalid', error: '立定跳远不能为负数' };
  }
  if (value > 400) {
    return { status: 'invalid', error: '立定跳远超出合理范围（0 ~ 400 cm）' };
  }
  const normalized = Math.floor(value);
  if (value === 0) {
    return {
      status: 'valid',
      value: 0,
      normalizedValue: 0,
      warning: '当前输入为 0 cm，本项计 0 分；如尚未测试请留空',
    };
  }
  return { status: 'valid', value, normalizedValue: normalized };
}

export function validateStrength(
  raw: string | number | null | undefined,
  gender: Gender
): ParsedFieldResult {
  if (isBlankInput(raw)) {
    return { status: 'untested' };
  }
  const label = gender === 'male' ? '引体向上' : '1分钟仰卧起坐';
  const maxVal = gender === 'male' ? 100 : 150;
  const value = parseRawNumber(raw as string | number);
  if (value === null) {
    return { status: 'invalid', error: `请输入有效的${label}次数` };
  }
  if (value < 0) {
    return { status: 'invalid', error: `${label}次数不能为负数` };
  }
  if (!Number.isInteger(value)) {
    return { status: 'invalid', error: `${label}必须为整数次` };
  }
  if (value > maxVal) {
    return { status: 'invalid', error: `${label}次数超出合理范围（0 ~ ${maxVal} 次）` };
  }
  return { status: 'valid', value, normalizedValue: value };
}

export function validateEndurance(
  raw: number | string | RunTimeInput | null | undefined,
  gender: Gender
): ParsedFieldResult {
  const label = gender === 'male' ? '1000米跑' : '800米跑';
  if (raw === null || raw === undefined) {
    return { status: 'untested' };
  }

  let totalSeconds: number | null = null;

  if (typeof raw === 'number') {
    if (!Number.isFinite(raw)) {
      return { status: 'invalid', error: `请输入有效的${label}用时` };
    }
    totalSeconds = raw;
  } else if (typeof raw === 'string') {
    if (isBlankInput(raw)) {
      return { status: 'untested' };
    }
    totalSeconds = parseTimeStringToSeconds(raw);
    if (totalSeconds === null) {
      return { status: 'invalid', error: `请输入有效的${label}时间（如 3'45"）` };
    }
  } else {
    const minBlank = isBlankInput(raw.minutes);
    const secBlank = isBlankInput(raw.seconds);
    if (minBlank && secBlank) {
      return { status: 'untested' };
    }
    const mins = minBlank ? 0 : parseRawNumber(raw.minutes as string | number);
    const secs = secBlank ? 0 : parseRawNumber(raw.seconds as string | number);
    if (mins === null || secs === null) {
      return { status: 'invalid', error: `${label}分/秒格式无效` };
    }
    if (!Number.isInteger(mins) || mins < 0) {
      return { status: 'invalid', error: `${label}分钟数须为非负整数` };
    }
    if (secs < 0 || secs >= 60) {
      return { status: 'invalid', error: `${label}秒数须在 0 ~ 59 之间` };
    }
    totalSeconds = mins * 60 + secs;
  }

  if (totalSeconds <= 0) {
    return { status: 'invalid', error: `${label}用时必须大于 0 秒` };
  }
  if (totalSeconds < 90 || totalSeconds > 1200) {
    return { status: 'invalid', error: `${label}用时超出合理范围（1'30" ~ 20'00"）` };
  }

  const normalized = ceilToSeconds(totalSeconds);
  const warning =
    Math.abs(normalized - totalSeconds) > 1e-6
      ? `按国家体测非零进位规则，已进位至 ${formatSecondsToMinSec(normalized)} 计分`
      : undefined;

  return { status: 'valid', value: totalSeconds, normalizedValue: normalized, warning };
}

export function formatItemValue(
  itemKey: StandardItemKey,
  value: number,
  gender: Gender
): string {
  switch (itemKey) {
    case 'bmi':
      return `${roundTo(value, 1).toFixed(1)}`;
    case 'vitalCapacity':
      return `${Math.round(value)} ml`;
    case 'run50m':
      return `${roundTo(value, 1).toFixed(1)} 秒`;
    case 'sitAndReach':
      return `${roundTo(value, 1).toFixed(1)} cm`;
    case 'standingLongJump':
      return `${Math.round(value)} cm`;
    case 'strength':
      return `${Math.round(value)} 次`;
    case 'endurance':
      return formatSecondsToMinSec(value);
    default: {
      const _exhaustive: never = itemKey;
      void gender;
      return String(_exhaustive);
    }
  }
}
