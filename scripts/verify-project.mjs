/**
 * 微信小程序工程完整性、SEO 配置、隐私合规与包体积静态检查脚本
 */
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const mpRoot = path.join(root, 'miniprogram');

const errors = [];
const info = [];

function assert(cond, msg) {
  if (!cond) {
    errors.push(msg);
  }
}

function readJson(filePath) {
  const raw = fs.readFileSync(filePath, 'utf8');
  return JSON.parse(raw);
}

// 1. project.config.json 检查
const projectConfig = readJson(path.join(root, 'project.config.json'));
assert(
  projectConfig.miniprogramRoot === 'miniprogram/',
  'project.config.json miniprogramRoot 应为 miniprogram/'
);
assert(
  projectConfig.appid === 'touristappid' || projectConfig.appid.startsWith('__REPLACE'),
  `project.config.json 不得提交伪造或私密 AppID，当前为: ${projectConfig.appid}`
);
info.push(`project.config.json 校验通过（appid=${projectConfig.appid}）`);

// 2. app.json 页面与 tabBar 检查
const appJson = readJson(path.join(mpRoot, 'app.json'));
assert(Array.isArray(appJson.pages) && appJson.pages.length >= 6, 'app.json pages 数量异常');

for (const pagePath of appJson.pages) {
  for (const ext of ['.ts', '.json', '.wxml', '.wxss']) {
    const full = path.join(mpRoot, `${pagePath}${ext}`);
    assert(fs.existsSync(full), `缺失页面文件: miniprogram/${pagePath}${ext}`);
  }
  // 检查组件引用路径
  const pageJsonPath = path.join(mpRoot, `${pagePath}.json`);
  if (fs.existsSync(pageJsonPath)) {
    const pageJson = readJson(pageJsonPath);
    const comps = pageJson.usingComponents || {};
    for (const [compName, relPath] of Object.entries(comps)) {
      const compBase = path.resolve(path.dirname(pageJsonPath), relPath);
      for (const ext of ['.ts', '.json', '.wxml', '.wxss']) {
        assert(
          fs.existsSync(`${compBase}${ext}`),
          `页面 ${pagePath} 引用组件 ${compName} 缺失文件: ${relPath}${ext}`
        );
      }
    }
  }
}
info.push(`app.json 全部 ${appJson.pages.length} 个页面及其四件套与组件引用完整`);

for (const tab of appJson.tabBar.list) {
  assert(
    appJson.pages.includes(tab.pagePath),
    `tabBar 页面不在 app.json pages 中: ${tab.pagePath}`
  );
  for (const iconKey of ['iconPath', 'selectedIconPath']) {
    const iconFull = path.join(mpRoot, tab[iconKey]);
    assert(fs.existsSync(iconFull), `缺失 tabBar 图标: ${tab[iconKey]}`);
    if (fs.existsSync(iconFull)) {
      const stat = fs.statSync(iconFull);
      assert(
        stat.size <= 40 * 1024,
        `tabBar 图标超过微信 40KB 限制: ${tab[iconKey]} (${stat.size}B)`
      );
    }
  }
}
info.push(`tabBar 全部 ${appJson.tabBar.list.length} 个导航项及 8 枚 PNG 图标合规`);

// 3. sitemap.json 检查（符合微信 5120 UTF-8 字符限制，且禁止收录私人历史页）
const sitemapPath = path.join(mpRoot, 'sitemap.json');
const sitemapRaw = fs.readFileSync(sitemapPath, 'utf8');
assert(sitemapRaw.length <= 5120, `sitemap.json 超过微信 5120 字符限制: ${sitemapRaw.length}`);
const sitemap = JSON.parse(sitemapRaw);
const historyRule = sitemap.rules.find((r) => r.page === 'pages/history/index');
assert(
  historyRule && historyRule.action === 'disallow',
  'sitemap.json 必须禁止收录 pages/history/index'
);
const calcRule = sitemap.rules.find((r) => r.page === 'pages/calculator/index');
assert(calcRule && calcRule.action === 'allow', 'sitemap.json 必须允许收录 pages/calculator/index');
info.push(`sitemap.json 校验通过（${sitemapRaw.length} 字符，私人历史页已配置 disallow）`);

// 4. 隐私红线、WeChat 兼容性与 SEO 静态扫描 & 包体积统计
const FORBIDDEN_APIS = [
  'wx.login',
  'wx.getUserProfile',
  'wx.getUserInfo',
  'wx.getLocation',
  'wx.getFuzzyLocation',
  'wx.request(',
  'wx.uploadFile',
];

const tabBarPagePaths = new Set(appJson.tabBar.list.map((t) => `/${t.pagePath}`));

let totalBytes = 0;
function walkDir(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkDir(full);
    } else {
      totalBytes += fs.statSync(full).size;
      const rel = path.relative(root, full);
      if (entry.name.endsWith('.ts')) {
        const content = fs.readFileSync(full, 'utf8');
        for (const api of FORBIDDEN_APIS) {
          assert(!content.includes(api), `隐私/纯前端红线违规：${rel} 包含禁用调用 ${api}`);
        }
      } else if (entry.name.endsWith('.wxss')) {
        const content = fs.readFileSync(full, 'utf8');
        assert(
          !/(^|[\s{;])inset\s*:/m.test(content),
          `WXSS 兼容性告警：${rel} 使用了 inset 简写，请改为 top/right/bottom/left`
        );
      } else if (entry.name.endsWith('.wxml')) {
        const content = fs.readFileSync(full, 'utf8');
        const navMatches = content.matchAll(/<navigator\b([^>]*)>/g);
        for (const m of navMatches) {
          const attrs = m[1];
          const urlMatch = attrs.match(/url="([^"?]+)/);
          if (urlMatch && tabBarPagePaths.has(urlMatch[1])) {
            assert(
              /open-type="switchTab"/.test(attrs),
              `导航错误：${rel} 跳转到 tabBar 页 ${urlMatch[1]} 必须声明 open-type="switchTab"`
            );
          }
        }
        assert(
          !/<view class="card-title-row">\s*<view>/.test(content),
          `布局告警：${rel} 中 .card-title-row 内的标题容器应使用 .card-title-main 以防标题与副标题同行粘连`
        );
        assert(
          !/<text\b[^>]*>[^<]*\n[^<]*<\/text>/.test(content),
          `排版告警：${rel} 存在包含原始换行的 <text> 标签，微信小程序会渲染空行导致垂直错位`
        );
      }
    }
  }
}
walkDir(mpRoot);

// 5. 自定义组件样式隔离、WeChat v2 按钮覆盖与分享配置检查
const appWxss = fs.readFileSync(path.join(mpRoot, 'app.wxss'), 'utf8');
for (const btnCls of ['btn-primary', 'btn-secondary', 'btn-ghost']) {
  assert(
    appWxss.includes(`button.${btnCls}:not([size='mini'])`),
    `app.wxss 必须包含 button.${btnCls}:not([size='mini']) 以覆写 style: v2 默认 184px 宽度`
  );
}

const compRoot = path.join(mpRoot, 'components');
if (fs.existsSync(compRoot)) {
  for (const entry of fs.readdirSync(compRoot, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      const compJsonPath = path.join(compRoot, entry.name, 'index.json');
      if (fs.existsSync(compJsonPath)) {
        const compJson = readJson(compJsonPath);
        assert(
          compJson.styleIsolation === 'apply-shared',
          `组件 ${entry.name} 建议配置 styleIsolation: "apply-shared" 以继承 app.wxss 全局样式`
        );
      }
      const compWxssPath = path.join(compRoot, entry.name, 'index.wxss');
      if (fs.existsSync(compWxssPath)) {
        const compWxss = fs.readFileSync(compWxssPath, 'utf8');
        const selectorHeaders = compWxss.replace(/\/\*[\s\S]*?\*\//g, '').match(/[^{}]+\{/g) ?? [];
        for (const sel of selectorHeaders) {
          assert(
            !/\[[^\]]+\]/.test(sel) && !/(^|[\s,+>~])(button|view|text|input)\b/.test(sel),
            `组件 WXSS 告警：components/${entry.name}/index.wxss 不应使用标签/属性选择器: ${sel.trim()}`
          );
        }
      }
    }
  }
}

const stdDetailTs = fs.readFileSync(path.join(mpRoot, 'pages/standard-detail/index.ts'), 'utf8');
assert(
  /onShareTimeline[\s\S]*query\s*:/.test(stdDetailTs),
  'pages/standard-detail/index.ts 的 onShareTimeline 必须携带 query 参数'
);
const historyTs = fs.readFileSync(path.join(mpRoot, 'pages/history/index.ts'), 'utf8');
assert(
  /onShareAppMessage\s*\(/.test(historyTs),
  'pages/history/index.ts 包含分享海报组件，必须实现 onShareAppMessage 防止泄漏私人路径'
);

const totalKb = (totalBytes / 1024).toFixed(1);
assert(totalBytes < 1024 * 1024, `miniprogram 包体积偏大: ${totalKb} KB`);
info.push(
  `miniprogram 零外部请求/零隐私采集/WXSS与组件兼容性静态扫描通过，源码总大小 ${totalKb} KB（远低于 2048 KB 上限）`
);

if (errors.length > 0) {
  console.error('❌ 工程检查未通过：');
  for (const err of errors) {
    console.error(`  - ${err}`);
  }
  process.exit(1);
}

console.log('✅ 工程静态完整性与合规检查全部通过：');
for (const line of info) {
  console.log(`  - ${line}`);
}
