# 大学生体测成绩计算器（微信小程序）

一款基于微信原生小程序 + TypeScript 打造的纯前端大学生体质健康测试成绩计算与目标倒推工具，严格依据教育部《国家学生体质健康标准（2014年修订）》（教体艺〔2014〕5号）构建。

**核心理念：打开即用、计算准确、无需登录、无强制广告、不收集个人隐私。**

> 本工具依据公开的体质健康评分标准提供辅助计算，计算结果仅供参考，实际成绩及毕业要求以所在学校认定为准。

---

## 一、核心功能（P0 闭环已完整实现）

1. **体测成绩计算器（首页 / SEO 核心入口）**
   - 完整支持四类人群：男生大一大二、男生大三大四、女生大一大二、女生大三大四；
   - 实时计算 BMI 分类、各项目标准分、权重、加权贡献分、附加分、学年总分（上限 120 分）、等级与距下一等级分差；
   - 长跑采用「分 + 秒」输入；坐位体前屈内置 `+/-` 符号切换键，解决 iOS 数字键盘无负号痛点；
   - 严格区分未测试（留空）、输入 `0`（有效 0 分）与无效数据；未填满 7 项时仅展示已测累计分与剩余理论最高分，绝不冒充最终总分；
   - 支持本地草稿自动保存/恢复与清空。
2. **目标分数倒推模拟器（核心差异化功能）**
   - 锁定已完成项目，选择 50 / 60 / 80 / 90 / 100 或自定义目标总分（0~120）；
   - 基于正式评分表离散档位，采用精确动态规划（DP）与剪枝生成多种可行成绩组合（支持单项目最低档、多项目均衡/优先项目/加分拉动/稳妥余量方案）；
   - 支持用户自定义能力范围、固定预期成绩、优先冲分项目以及附加分开关；
   - 清晰识别「已测分已达目标（仍提示完成剩余必测项）」与「目标不可达（展示理论最高分与差距）」；
   - 所有输出方案均经过正向评分引擎二次复算核验，绝不线性插值。
3. **体测评分标准查询与单项长尾专题页**
   - 完整展示四类人群 7 项标准表与男女附加分加分表，高亮及格/良好/优秀关键档位；
   - 为 1000米、800米、引体向上、仰卧起坐、肺活量、50米、坐位体前屈、立定跳远、BMI、附加分提供独立可访问专题入口（`pages/standard-detail/index?item=...`），承接微信搜一搜长尾词需求。
4. **本地历史成绩记录**
   - 纯微信本地 Storage 存储（含 Schema 版本迁移机制），支持记录学年/年级/测试日期/备注、增删改查、柱状趋势图、跨学年单科对比及一键清空全部本机数据。
5. **毕业体测成绩计算器**
   - 严格按「毕业当年 50% + 其他学年平均得分 50%」计算并展示完整公式过程；
   - 支持反推毕业当年最低所需成绩，兼容四年制本科、三年制专科、五年制本科、二年制专升本及「单学年 100 分封顶」可选开关；
   - 明确区分「毕业 50 分结业/肄业红线」与「学年 60 分及格」。
6. **隐私友好成绩分享卡片（Canvas 2D）**
   - 用户主动触发生成高分成绩海报，默认隐藏具体身高、体重等个人敏感数据，支持保存到相册（最小权限申请）与转发微信好友；
   - 小程序码默认关闭，待上线取得正式小程序码图片后再启用。

---

## 二、环境要求

- **Node.js**：>= 18.x（本项目验证环境为 Node v26.15.0 / npm 11.21.3）
- **微信开发者工具**：最新稳定版（用于导入预览、真机调试与上传提审）
- **操作系统**：macOS / Windows

---

## 三、安装与常用命令

```bash
# 1. 安装开发与测试依赖（miniprogram 运行时零第三方依赖）
npm install

# 2. 运行全部自动化测试（Vitest）
npm test

# 3. 运行测试覆盖率报告
npm run test:coverage

# 4. TypeScript 类型检查（全局 + miniprogram 独立配置）
npm run typecheck
npm run build:check

# 5. ESLint 代码检查
npm run lint

# 6. 小程序工程完整性、SEO sitemap、隐私红线及包体积静态扫描
npm run verify:project

# 7. 一键执行全量校验
npm run verify:all
```

---

## 四、导入微信开发者工具与待配置项说明

### 4.1 必须由您自行填写的配置项（本项目严禁伪造凭据）

| 配置项 | 文件路径 | 当前状态 | 上线前操作说明 |
|---|---|---|---|
| **正式微信小程序 AppID** | 复制 `project.private.config.json.example` 为 `project.private.config.json`（已被 `.gitignore` 忽略） | 公共配置使用 `touristappid` | 在微信公众平台注册并获取真实 AppID 后填入 `project.private.config.json` 的 `appid` 字段 |
| **微信流量主广告位 ID** | `miniprogram/services/adConfig.ts` | 总开关 `masterEnabled: false`，全部 `unitId: ""` | 满足微信流量主开通条件并审核通过后，创建广告位并填入真实 `adunit-xxxx`，再开启对应开关 |
| **正式小程序码资源** | `miniprogram/services/appConfig.ts` | `enableMiniProgramCode: false` | 正式发布后从微信后台下载小程序码并放置到 `miniprogram/assets/`，按需启用 |

### 4.2 导入步骤

1. 打开 **微信开发者工具**，选择「导入项目」；
2. 项目目录选择本仓库根目录（包含 `project.config.json`）；
3. 若仅体验预览，可保留 `touristappid`（测试号）；若需真机调试或提审，填入您自己的真实 AppID；
4. 确认详情 -> 本地设置中已开启 **「使用 TypeScript 编译插件」**（已在 `project.config.json` 中预设 `useCompilerPlugins: ["typescript"]`）；
5. 编译成功后即可在模拟器或点击「真机调试」扫码测试全部 8 个页面。

---

## 五、目录结构

```text
.
├── assets/brand/                 # 品牌 Logo 资源（SVG / 1024px JPG / 512px PNG）
├── docs/                         # 完整产品、设计、架构、核验、SEO、发布与测试文档
├── miniprogram/
│   ├── assets/                   # 小程序内轻量图标（8 枚 81x81 tabBar PNG + 144px Logo）
│   ├── components/
│   │   ├── ad-slot/              # 统一广告预留与静默降级组件
│   │   ├── score-ring/           # 实时得分进度环组件
│   │   └── share-poster/         # Canvas 2D 成绩分享卡片组件
│   ├── core/                     # 100% 纯 TypeScript 业务逻辑（零 wx.* 依赖，可跨端复用）
│   │   ├── graduation/           # 毕业体测成绩计算与反推引擎
│   │   ├── prediction/           # 目标分数倒推引擎（离散 DP + 正向核验）
│   │   ├── scoring/              # 核心评分引擎
│   │   ├── storage/              # 版本化本地存储与数据迁移管理
│   │   └── validation/           # 输入解析、精度修约、非零进位与时间转换
│   ├── data/standards/           # 结构化版本化评分标准配置（MOE 2014 大学完整表）
│   ├── pages/
│   │   ├── calculator/           # P0-1 体测成绩计算器（首页）
│   │   ├── target/               # P0-2 目标分数倒推模拟器
│   │   ├── standards/            # P0-3 评分标准总览页
│   │   ├── standard-detail/      # P0-3 单项评分标准长尾 SEO 专题页
│   │   ├── graduation/           # P0-5 毕业体测成绩计算器
│   │   ├── history/              # P0-4 本地历史成绩与对比页（sitemap 已 disallow）
│   │   ├── profile/              # 我的工具箱
│   │   └── about/                # 关于、评分依据与隐私声明
│   ├── services/                 # 广告配置、应用配置与 Storage 单例
│   ├── app.ts / app.json / app.wxss / sitemap.json
├── scripts/
│   ├── generate-icons.mjs        # 可复现抗锯齿 tabBar PNG 图标生成器
│   └── verify-project.mjs        # 工程完整性、SEO、隐私合规与体积扫描脚本
├── tests/                        # Vitest 自动化测试套件
├── project.config.json
├── project.private.config.json.example
└── package.json
```

---

## 六、项目文档导航

- [产品需求文档（docs/PRD.md）](docs/PRD.md)
- [UI/UX 设计规范（docs/DESIGN.md）](docs/DESIGN.md)
- [技术架构与核心算法说明（docs/ARCHITECTURE.md）](docs/ARCHITECTURE.md)
- [评分标准来源与双源交叉核验记录（docs/SCORING_SOURCES.md）](docs/SCORING_SOURCES.md)
- [微信 SEO 优化与冷启动运营方案（docs/SEO.md）](docs/SEO.md)
- [注册、备案、审核、发布与流量主指南（docs/RELEASE.md）](docs/RELEASE.md)
- [隐私政策与数据处理说明（docs/PRIVACY.md）](docs/PRIVACY.md)
- [自动化测试报告与未验证事项（docs/TEST_REPORT.md）](docs/TEST_REPORT.md)
- [后续版本规划与 30 天流量验证计划（docs/ROADMAP.md）](docs/ROADMAP.md)
