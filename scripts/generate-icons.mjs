/**
 * 纯 Node.js 抗锯齿 PNG 图标生成器（无外部依赖，生成微信小程序 tabBar 81x81 PNG 图标）
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const SIZE = 81;
const SAMPLES = 4; // 4x4 超级采样抗锯齿

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  const combined = Buffer.concat([typeBuf, data]);
  crcBuf.writeUInt32BE(crc32(combined), 0);
  return Buffer.concat([len, combined, crcBuf]);
}

function encodePng(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4 + 1;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    raw[y * stride] = 0;
    rgba.copy(raw, y * stride + 1, y * width * 4, (y + 1) * width * 4);
  }
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', idat),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

// 几何 SDF 工具函数（归一化坐标系 [0, 81]）
function sdRoundedBox(px, py, cx, cy, bx, by, r) {
  const qx = Math.abs(px - cx) - bx + r;
  const qy = Math.abs(py - cy) - by + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
}

function sdCircle(px, py, cx, cy, r) {
  return Math.hypot(px - cx, py - cy) - r;
}

function sdSegment(px, py, ax, ay, bx, by) {
  const pax = px - ax;
  const pay = py - ay;
  const bax = bx - ax;
  const bay = by - ay;
  const h = Math.max(0, Math.min(1, (pax * bax + pay * bay) / (bax * bax + bay * bay)));
  return Math.hypot(pax - bax * h, pay - bay * h);
}

const ICONS = {
  // 算分：圆角计算器机身 + 顶屏 + 4枚圆点键
  calc(x, y, active) {
    const outer = sdRoundedBox(x, y, 40.5, 40.5, 22, 26, 7);
    const screen = sdRoundedBox(x, y, 40.5, 26, 13.5, 5.5, 2.5);
    const d1 = sdCircle(x, y, 31, 41, 3.2);
    const d2 = sdCircle(x, y, 40.5, 41, 3.2);
    const d3 = sdCircle(x, y, 50, 41, 3.2);
    const d4 = sdCircle(x, y, 31, 52, 3.2);
    const d5 = sdRoundedBox(x, y, 45.25, 52, 8.2, 3.2, 2.6);
    const keys = Math.min(d1, d2, d3, d4, d5);

    if (active) {
      // 实心主体挖空屏幕与按键
      const body = outer <= 0 && screen > 0 && keys > 0;
      return body ? 1 : 0;
    }
    const border = Math.abs(outer) <= 2.3;
    const scrBorder = Math.abs(screen) <= 2.0;
    return border || scrBorder || keys <= 0 ? 1 : 0;
  },

  // 倒推：靶心 + 目标指向箭头
  target(x, y, active) {
    const c1 = Math.abs(sdCircle(x, y, 40.5, 40.5, 24)) - (active ? 3.2 : 2.3);
    const c2 = Math.abs(sdCircle(x, y, 40.5, 40.5, 14.5)) - (active ? 3.0 : 2.2);
    const center = sdCircle(x, y, 40.5, 40.5, active ? 6.2 : 4.8);
    // 顶部指向小标
    const shaft = sdSegment(x, y, 40.5, 40.5, 59, 22) - 2.3;
    const head1 = sdSegment(x, y, 59, 22, 51, 22) - 2.1;
    const head2 = sdSegment(x, y, 59, 22, 59, 30) - 2.1;
    return Math.min(c1, c2, center, shaft, head1, head2) <= 0 ? 1 : 0;
  },

  // 标准：榜单/文档表
  standards(x, y, active) {
    const outer = sdRoundedBox(x, y, 40.5, 40.5, 21, 25, 6);
    const l1 = sdSegment(x, y, 29, 30, 52, 30) - 2.4;
    const l2 = sdSegment(x, y, 29, 41, 52, 41) - 2.4;
    const l3 = sdSegment(x, y, 29, 52, 44, 52) - 2.4;
    const lines = Math.min(l1, l2, l3);

    if (active) {
      return outer <= 0 && lines > 0 ? 1 : 0;
    }
    return Math.abs(outer) <= 2.3 || lines <= 0 ? 1 : 0;
  },

  // 我的：用户轮廓
  profile(x, y, active) {
    const head = sdCircle(x, y, 40.5, 28, 10.5);
    const body = sdRoundedBox(x, y, 40.5, 59, 21, 14, 14);
    const clip = y <= 63 && y >= 43;

    if (active) {
      return head <= 0 || (body <= 0 && clip) ? 1 : 0;
    }
    const headStroke = Math.abs(head) <= 2.3;
    const bodyStroke = Math.abs(body) <= 2.3 && y <= 63;
    return headStroke || bodyStroke ? 1 : 0;
  },
};

function renderIcon(drawFn, color, active) {
  const rgba = Buffer.alloc(SIZE * SIZE * 4);
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      let sum = 0;
      for (let sy = 0; sy < SAMPLES; sy++) {
        for (let sx = 0; sx < SAMPLES; sx++) {
          const px = x + (sx + 0.5) / SAMPLES;
          const py = y + (sy + 0.5) / SAMPLES;
          sum += drawFn(px, py, active);
        }
      }
      const alpha = Math.round((sum / (SAMPLES * SAMPLES)) * 255);
      const idx = (y * SIZE + x) * 4;
      rgba[idx] = color[0];
      rgba[idx + 1] = color[1];
      rgba[idx + 2] = color[2];
      rgba[idx + 3] = alpha;
    }
  }
  return encodePng(SIZE, SIZE, rgba);
}

const outDir = path.resolve(process.cwd(), 'miniprogram/assets/icons');
fs.mkdirSync(outDir, { recursive: true });

const NORMAL_COLOR = [107, 114, 128]; // #6B7280
const ACTIVE_COLOR = [5, 150, 105]; // #059669

for (const [name, fn] of Object.entries(ICONS)) {
  fs.writeFileSync(path.join(outDir, `${name}.png`), renderIcon(fn, NORMAL_COLOR, false));
  fs.writeFileSync(path.join(outDir, `${name}-active.png`), renderIcon(fn, ACTIVE_COLOR, true));
}

console.log(`Generated ${Object.keys(ICONS).length * 2} crisp 81x81 PNG tabBar icons in ${outDir}`);
