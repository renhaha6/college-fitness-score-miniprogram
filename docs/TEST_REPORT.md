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
- 结果：**8 个测试文件、47 条测试用例全部通过（47/47 Passed，总耗时 ~509ms）**

| 测试文件 | 用例数 | 状态 | 核心验证点 |
|---|---:|---|---|
| `tests/standards-integrity.test.ts` | 5 | PASS | 权重和严格=1.00、双权威来源与不确定性元数据、四人群全部 20/15 档严格单调、大三大四不低于大一大二、官方锚点（100/80/60/10 分）核验 |
| `tests/scoring.test.ts` | 15 | PASS | 男女 BMI 边界（17.8/17.9、17.1/17.2、23.9/24.0、27.9/28.0）、两档间严禁插值、低于 10 分档计 0 分、坐位体前屈负值与 0、50m 非零进位（7.51→7.6）、分秒转换与非法秒数拦截、男女附加分（含女仰卧非均匀阶梯）、100/120 分上限、未测/0/非法区分、部分测试状态 |
| `tests/prediction.test.ts` | 8 | PASS | 单项目最低离散档倒推、附加分开关参与倒推、已达目标提醒必测项、目标不可达与理论最高组合、多项目 DP 多种方案、窄区间落两档之间约束与优先项目重算、全部 7 项未测性能（<50ms）与非法目标拦截、全部方案正向复算校验 |
| `tests/graduation.test.ts` | 5 | PASS | 四年制 50%+50% 计算、毕业 50 分红线与 60 分及格区分、3/5/2 年学制与单学年 100 分封顶对照、毕业当年最低分反推（含已达标与不可达）、非法输入拦截 |
| `tests/storage.test.ts` | 2 | PASS | v0→v1 Schema 自动迁移并丢弃脏数据、增删改查、跨学年对比、草稿恢复与清空全部本机数据 |
| `tests/ad-config.test.ts` | 2 | PASS | 开发态全关闭且零伪造 ID、未达流量主资格/缺合法 ID/加载失败时静默降级隐藏 |
| `tests/edge-cases.test.ts` | 5 | PASS | 四人群手算对账、BMI 半填提醒、长跑小数秒非零进位、反序能力区间归一化与未锁 BMI 约束、多目标（50~110）未舍入严格达标不变式、损坏 Storage 容错 |
| `tests/regression-audit.test.ts` | 5 | PASS | 单边能力约束防 `±Infinity`、关闭附加分防待测加分泄漏、`59.95` 舍入边界不可达一致性、约束规范化与非法区间拦截、损坏部分历史记录/空白补丁/非十进制毕业输入/未知广告位容错 |

**实际覆盖率摘要（v8）**：
- 总核心模块行覆盖率：**88.83%**（分支覆盖率 **82.82%** / 函数覆盖率 **88.23%**）
- `core/scoring/index.ts`：**96.85%** 语句 / **95.12%** 分支 / **100%** 函数
- `core/prediction/index.ts`：**91.52%** 语句 / **86.87%** 分支
- `data/standards/`：**98.25%** 语句
- `core/graduation/index.ts`：**81.74%** 语句 / **100%** 函数
- `core/storage/index.ts`：**83.96%** 语句
- `services/adConfig.ts`：**85.56%** 语句 / **100%** 函数

### 1.4 Prettier 代码格式与小程序工程静态检查
- 命令：`npm run format:check && npm run verify:project`
- 结果：**全部通过**
  - Prettier 全仓 `.ts / .json / .mjs` 格式检查 100% 通过；
  - `project.config.json` 配置合规（未包含私密或伪造 AppID，采用 `touristappid`）；
  - `app.json` 全部 8 个页面四件套（`.ts/.json/.wxml/.wxss`）与全部 `usingComponents` 路径完整；
  - 全部 3 个自定义组件均已配置 `"styleIsolation": "apply-shared"`，确保全局按钮与排版样式在微信运行时生效；
  - `tabBar` 4 导航项与 8 枚 81×81px PNG 图标齐全（单枚 < 1KB，远小于 40KB 上限）；所有指向 tabBar 的 `<navigator>` 均声明 `open-type="switchTab"`；
  - `sitemap.json` 长度 996 字符（≤ 5120 字符限制），已明确禁止收录 `pages/history/index` 与 `pages/profile/index`；
  - 隐私红线与兼容性扫描通过：全目录零 `wx.login` / `wx.getUserProfile` / `wx.getLocation` / `wx.request` / `wx.uploadFile`，零 `inset:` WXSS 兼容性问题，`standard-detail` 朋友圈分享携带 `query`，`history` 已配置公开入口转发；
  - `miniprogram/` 源码总大小 **322.7 KB**（远低于微信小程序 2048 KB 主包限制）。

---

## 2. 自动化测试与深度代码审计过程中发现并已修复的问题

1. **毕业成绩反推“赌四舍五入”隐患**：初版反推在均分 60、目标 50 时因 `39.9×0.5 + 60×0.5 = 49.95` 四舍五入为 `50.0`，返回了 `39.9`。现已修复为严格要求未舍入前精确满足 `≥ 目标分`（返回 `40.0`），并同步收紧了目标倒推引擎的达标判定（要求 `totalScoreRaw >= targetTotalScore`），避免不同院校修约差异导致学生踩线挂科。
2. **本地存储 v0 迁移与脏数据校验漏洞**：初版迁移对缺失 `totalScore` 的损坏对象误用 `?? 0` 转为 `0` 分记录，且 `isValidRecordShape` 未校验 `testDate`/`createdAt`/`itemScores` 导致部分损坏记录在排序时触发 `TypeError`。现已全部加严校验并在 `updateHistoryRecord` 中阻止空白字符串覆盖有效字段。
3. **倒推引擎单边能力约束 `±Infinity` 注入缺陷**：此前用户仅填下限或仅填上限（如仅填引体向上上限 12 次或 BMI 上限 25）时，`normalizeBounds` 产生的 `±Infinity` 会被写入候选状态并导致正向引擎校验失败（`isComplete: false`）。现已改为按各项目合法定义域裁剪并仅探测有限边界。
4. **倒推引擎关闭附加分（`allowBonus: false`）泄漏与 `59.95` 舍入边界缺陷**：此前关闭附加分时若约束值超出 100 分基准，`buildAndVerifyPlan` 仍会从正向引擎带入附加分；且理论最高精确总分 `59.95` 舍入成 `60.0` 时单项目倒推误返 `status: 'feasible'` 且 `plans: []`。现已在校验阶段严格隔离待测项附加分并统一以未舍入精确分判定可达性。
5. **微信小程序样式隔离、v2 按钮宽度、分享参数与交互提示修复**：为 3 个自定义组件补全 `"styleIsolation": "apply-shared"`；在 `app.wxss` 覆写 `style: v2` 按钮默认 `184px` 宽度；修正 `share-poster` 100+ 分与徽章重叠问题并补齐小程序码按配置绘制；为 `standard-detail` 朋友圈分享补全 `query`、为 `history` 补全 `onShareAppMessage` 与历史海报附加分还原、为 `target` / `graduation` 补全锁定项与自定义约束/目标行内错误提示；替换全部 `inset: 0` 为四向定位以兼容旧版 WebView。

---

## 3. 已知局限与未验证事项（必须真机回归，绝不虚报通过）

由于当前自动化执行环境受安全沙箱限制，**无法调用宿主机 `/Applications/wechatwebdevtools.app/Contents/MacOS/cli` 执行微信开发者工具 GUI 编译、真机预览或自动化截图**。以下项目尚未在微信客户端运行时实测，开发者导入微信开发者工具后**必须逐项人工实机验证**：

1. **微信开发者工具 TS 编译与 WXML/WXSS 渲染**：确认全部 8 个页面及 3 个自定义组件在微信开发者工具与真机正常编译渲染，无运行时警告；
2. **iOS / Android 键盘与输入体验**：重点验证坐位体前屈 `+/-` 符号切换、长跑分秒双框切换、底部安全区 `env(safe-area-inset-bottom)` 及软键盘弹起时输入框不被遮挡；
3. **Canvas 2D 成绩分享卡片导出与相册授权**：实测 `components/share-poster` 在真机上渲染清晰度、文字换行防溢出、`wx.canvasToTempFilePath` 导出 PNG 及 `wx.saveImageToPhotosAlbum` 拒绝后引导 `openSetting` 流程；
4. **微信原生态分享卡片与长尾参数跳转**：实测从微信好友分享卡片进入 `/pages/standard-detail/index?item=run1000m`、`/pages/target/index`、`/pages/graduation/index` 等路径是否免前置状态直接可用；
5. **微信搜一搜收录检测**：在开发者工具控制台开启 `checkSiteMap` 检查各页面收录命中提示，并在上线后通过公众平台核验真实收录状态；
6. **流量主真实广告组件**：当前广告总开关为关闭态且无真实 `adunit-id`，开通流量主填入真实 ID 后需实机验证 Banner 渲染高度与断网报错降级。
