# 测试报告与未验证事项（docs/TEST_REPORT.md）

**执行日期**：2026-12-14  
**测试环境**：macOS / Node.js `v26.15.0` / npm `11.21.3` / TypeScript `5.8.2` / Vitest `3.2.7` / ESLint `9.39.5`

---

## 1. 实际执行的自动化验证与真实输出

### 1.1 TypeScript 类型检查（全局 + 小程序独立配置）
- 命令：`npm run typecheck && npm run build:check`
- 结果：**通过（Exit Code 0，0 Errors）**
- 覆盖范围：`miniprogram/**/*.ts`（基于 `miniprogram-api-typings`）、`tests/**/*.ts`、`vitest.config.ts`。

### 1.2 ESLint 静态代码检查
- 命令：`npm run lint`
- 结果：**通过（Exit Code 0，0 Errors，0 Warnings）**
- 规则重点：严禁 `any`（`@typescript-eslint/no-explicit-any: error`）、未使用变量报错、全仓库 `.ts` 与 `scripts/*.mjs` 全覆盖。

### 1.3 Vitest 自动化单元测试与覆盖率
- 命令：`npm run test:coverage`
- 结果：**7 个测试文件、42 条测试用例全部通过（42/42 Passed，总耗时 ~484ms）**

| 测试文件 | 用例数 | 状态 | 核心验证点 |
|---|---:|---|---|
| `tests/standards-integrity.test.ts` | 5 | PASS | 权重和严格=1.00、双权威来源与不确定性元数据、四人群全部 20/15 档严格单调、大三大四不低于大一大二、官方锚点（100/80/60/10 分）核验 |
| `tests/scoring.test.ts` | 15 | PASS | 男女 BMI 边界（17.8/17.9、17.1/17.2、23.9/24.0、27.9/28.0）、两档间严禁插值、低于 10 分档计 0 分、坐位体前屈负值与 0、50m 非零进位（7.51→7.6）、分秒转换与非法秒数拦截、男女附加分（含女仰卧非均匀阶梯）、100/120 分上限、未测/0/非法区分、部分测试状态 |
| `tests/prediction.test.ts` | 8 | PASS | 单项目最低离散档倒推、附加分开关参与倒推、已达目标提醒必测项、目标不可达与理论最高组合、多项目 DP 多种方案、窄区间落两档之间约束与优先项目重算、全部 7 项未测性能（<50ms）与非法目标拦截、全部方案正向复算校验 |
| `tests/graduation.test.ts` | 5 | PASS | 四年制 50%+50% 计算、毕业 50 分红线与 60 分及格区分、3/5/2 年学制与单学年 100 分封顶对照、毕业当年最低分反推（含已达标与不可达）、非法输入拦截 |
| `tests/storage.test.ts` | 2 | PASS | v0→v1 Schema 自动迁移并丢弃脏数据、增删改查、跨学年对比、草稿恢复与清空全部本机数据 |
| `tests/ad-config.test.ts` | 2 | PASS | 开发态全关闭且零伪造 ID、未达流量主资格/缺合法 ID/加载失败时静默降级隐藏 |
| `tests/edge-cases.test.ts` | 5 | PASS | 四人群手算对账、BMI 半填提醒、长跑小数秒非零进位、反序能力区间归一化与未锁 BMI 约束、多目标（50~110）未舍入严格达标不变式、损坏 Storage 容错 |

**实际覆盖率摘要（v8）**：
- 总核心模块行覆盖率：**87.86%**（函数覆盖率 **90.90%**）
- `core/scoring/index.ts`：**96.83%** 语句 / **95.06%** 分支 / **100%** 函数
- `core/prediction/index.ts`：**90.39%** 语句 / **83.68%** 分支 / **100%** 函数
- `data/standards/`：**98.06%** 语句
- `core/graduation/index.ts`：**81.89%** 语句 / **100%** 函数
- `core/storage/index.ts`：**82.06%** 语句
- `services/adConfig.ts`：**84.26%** 语句 / **100%** 函数

### 1.4 小程序工程结构、SEO 与隐私静态检查
- 命令：`npm run verify:project`
- 结果：**全部通过**
  - `project.config.json` 配置合规（未包含私密或伪造 AppID，采用 `touristappid`）；
  - `app.json` 全部 8 个页面四件套（`.ts/.json/.wxml/.wxss`）与全部 `usingComponents` 路径完整；
  - `tabBar` 4 导航项与 8 枚 81×81px PNG 图标齐全（单枚 < 1KB，远小于 40KB 上限）；
  - `sitemap.json` 长度 996 字符（≤ 5120 字符限制），已明确禁止收录 `pages/history/index` 与 `pages/profile/index`；
  - 隐私红线静态扫描通过：全目录零 `wx.login` / `wx.getUserProfile` / `wx.getLocation` / `wx.request` / `wx.uploadFile`；
  - `miniprogram/` 源码总大小 **303.2 KB**（远低于微信小程序 2048 KB 主包限制）。

---

## 2. 自动化测试过程中发现并已修复的问题

1. **毕业成绩反推“赌四舍五入”隐患**：初版反推在均分 60、目标 50 时因 `39.9×0.5 + 60×0.5 = 49.95` 四舍五入为 `50.0`，返回了 `39.9`。现已修复为严格要求未舍入前精确满足 `≥ 目标分`（返回 `40.0`），并同步收紧了目标倒推引擎的达标判定（要求 `totalScoreRaw >= targetTotalScore`），避免不同院校修约差异导致学生踩线挂科。
2. **本地存储 v0 迁移脏数据误迁移**：初版迁移对缺失 `totalScore` 的损坏对象误用 `?? 0` 转为 `0` 分记录。现已修复为严格校验 `typeof obj.totalScore === 'number'`，直接跳过损坏项。

---

## 3. 已知局限与未验证事项（必须真机回归，绝不虚报通过）

由于当前自动化执行环境受安全沙箱限制，**无法调用宿主机 `/Applications/wechatwebdevtools.app/Contents/MacOS/cli` 执行微信开发者工具 GUI 编译、真机预览或自动化截图**。以下项目尚未在微信客户端运行时实测，开发者导入微信开发者工具后**必须逐项人工实机验证**：

1. **微信开发者工具 TS 编译与 WXML/WXSS 渲染**：确认全部 8 个页面及 3 个自定义组件在微信开发者工具与真机正常编译渲染，无运行时警告；
2. **iOS / Android 键盘与输入体验**：重点验证坐位体前屈 `+/-` 符号切换、长跑分秒双框切换、底部安全区 `env(safe-area-inset-bottom)` 及软键盘弹起时输入框不被遮挡；
3. **Canvas 2D 成绩分享卡片导出与相册授权**：实测 `components/share-poster` 在真机上渲染清晰度、文字换行防溢出、`wx.canvasToTempFilePath` 导出 PNG 及 `wx.saveImageToPhotosAlbum` 拒绝后引导 `openSetting` 流程；
4. **微信原生态分享卡片与长尾参数跳转**：实测从微信好友分享卡片进入 `/pages/standard-detail/index?item=run1000m`、`/pages/target/index`、`/pages/graduation/index` 等路径是否免前置状态直接可用；
5. **微信搜一搜收录检测**：在开发者工具控制台开启 `checkSiteMap` 检查各页面收录命中提示，并在上线后通过公众平台核验真实收录状态；
6. **流量主真实广告组件**：当前广告总开关为关闭态且无真实 `adunit-id`，开通流量主填入真实 ID 后需实机验证 Banner 渲染高度与断网报错降级。
