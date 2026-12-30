# CoT Pregnancy Cheat / CoT 怀孕概率作弊

[![CI](https://github.com/XLWZ/CoT-PregnancyCheat/actions/workflows/ci.yml/badge.svg)](https://github.com/XLWZ/CoT-PregnancyCheat/actions/workflows/ci.yml)

**语言 / Language:** [中文](#中文) | [English](#english)

---

<a id="中文"></a>
## 中文

面向 **Course of Temptation**（SugarCube 2 + ModLoader）的怀孕概率透视与作弊向 Mod。

本 Mod 在不篡改原版怀孕判定概率的前提下，为主角与 NPC 面板补全透明的怀孕概率明细、在每次阴道内射后展示完整骰点过程，并在成人商店新增趣味向「无感™避孕套」。

- **透明概率与骰点**：支持在 **Character** 主角面板、**View Person** NPC 面板与阴道内射判定框中实时查看受孕概率与判定明细。
- **原版概率零改动**：除新增「无感™避孕套」本身（85% 破套率）外，不修改原版任何判定概率或随机数消耗顺序。
- **自动双语界面**：检测到 **ModI18N** 时自动显示中文，否则自动显示英文。
- **与 Overhaul 无缝协作**：自动识别 **CoT-PregnancyOverhaul** 并切换为只读集成模式，无需调整加载顺序。

> **提示**：除「无感™避孕套」商店物品与特性外，所有概率面板与判定框均需先开启作弊模式（`Options → Difficulty → Cheat Mode → Enable Cheats`）才会显示。

---

### 功能一览

#### 1. 人物面板显示怀孕概率

打开左侧 **Character** 面板（Essentials 页），在内容底部追加「怀孕概率」区块，实时展示：

- **周期与今日受孕率**：显示当前周期天数（原版模式下标注易孕窗口）及已计入周期、口服避孕药、IUD/皮下埋植与生育率倍率后的受孕率。
- **单次内射概率**：显示单次无套内射的怀孕概率，以及对方佩戴避孕套时的概率区间。
- **供体生育信息**：若主角可使他人怀孕，显示供体今日生育率、「单次内射使对方怀孕」的系数，以及输精管结扎状态。
- **避孕与倍率状态**：列出当前生效的避孕措施与非默认难度生育率倍率。
- **已怀孕详情**：已怀孕时显示怀孕天数、当前孕期、预产日（含剩余天数）与记录中的供体。

#### 2. NPC 人物信息面板（View Person）

在正文或 **People** 列表中点击 NPC 名字打开 **View Person** 对话框，在底部追加「怀孕概率 · NPC名」区块，展示：

- **受体数据**：该 NPC 的周期进度与今日受孕率，以及**你内射该 NPC** 的单次无套概率与你戴避孕套时的概率区间。
- **供体数据**：该 NPC 作为供体的今日生育率；若可让你怀孕，显示**该 NPC 内射你**的单次无套概率与戴套概率区间。
- **避孕与结扎状态**：显示该 NPC 的口服避孕药、IUD/皮下埋植或输精管结扎状态。
- **已怀孕详情**：显示怀孕天数、孕期、预产日与记录中的供体。

> 注意：NPC 面板中的作弊信息可能会剧透该角色的隐藏避孕或怀孕状态。

#### 3. 每次阴道内射后的怀孕判定框

在 `Options → Cheat` 页面新增 **「怀孕调试 / Pregnancy Debug」** 开关（对应存档变量 `$optpregrolldebug`，未设置时默认开启）。开启后，每次**阴道内射**（包含避孕套破裂）都会在当前段落正文末尾追加判定框：

- **常规判定**：显示供体与受体姓名、供体生育率、避孕套系数（若生效且未破）、受体受孕率、两次骰点与阈值的比较结果（通过 / 失败）以及最终结果（怀孕 / 未怀孕）。
- **受孕率为 0 时的原因说明**：若因怀孕内容未开启、受体已怀孕或无法怀孕、年龄生育率为 0、IUD/皮下埋植或供体结扎导致受孕率为 0，则显示「本次未进行判定」并列出具体原因。

#### 4. 新避孕套：无感™避孕套（Zero-Feel™ Condoms）

成人商店 **Steve's Movie Center and Romantic Supermart**（Sticky Steve's）新增出售「无感™避孕套」，其基础数值与原版超薄避孕套一致，但以极高破套率换取「自然至上」倾向豁免：

| 属性 | 无感™避孕套 *(本 Mod 新增)* | 超薄避孕套 *(原版参照)* |
| :--- | :--- | :--- |
| **双语名称** | 中文：`无感™避孕套`（`cn_name`）<br>英文：`Zero-Feel™ Condom`（商店：`Zero-Feel™ Condoms`） | 中文：超薄避孕套<br>英文：Ultra Thin Condom |
| **购买地点与分类** | Sticky Steve's → `Condoms` / `避孕套` 分类 | 常规售卖避孕套的商店 |
| **售价与数量** | `$28` / 每包 `10` 只 | `$28` / 每包 `10` 只 |
| **生育率系数** | `×0.05` | `×0.05` |
| **快感系数** | `×0.95` | `×0.95` |
| **破套率** | **`85%`** | `2%` |
| **「自然至上」*(Nature Prevails)* 惩罚** | **完全豁免**：不扣除 Composure，不显示“隔着套感觉不对”提示 | 保留原版自控惩罚与提示 |

- **沿用原版判定**：破套判定与怀孕判定完全使用原版逻辑；一旦发生破套，不再套用避孕套的生育率系数。
- **全场景双语名称**：怀孕判定框、遭遇动作菜单（戴上 / 借出）与商店界面均按当前语言显示避孕套名称——中文优先使用 `cn_name`（无感™避孕套），英文优先使用 `name`（Zero-Feel™ Condom）。
- **其他避孕套不受影响**：使用除无感™避孕套之外的任何避孕套时，原版「自然至上」自控惩罚保持不变。

#### 5. 双语界面自适应（ModI18N）

- 检测到 **ModI18N** 已加载时，所有面板、判定框、商店条目、动作菜单与作弊选项自动显示**中文**，并兼容 ModI18N 汉化后的「作弊开关」锚点。
- 未加载 ModI18N（例如英文原版游戏）时，所有界面元素自动切换为**英文**。

---

### 与 CoT-PregnancyOverhaul 兼容

本 Mod 通过 `window.CoTPregnancyOverhaul` 与 `setup.Pregnancy.__cotPregOverhaulWrapped` 等特征自动识别 **CoT-PregnancyOverhaul**。只要检测到 Overhaul 已完成对 `setup.Pregnancy` 的接管，本 Mod 就会自动切换为**只读集成模式**；未安装 Overhaul 时则 100% 保持原有行为。

> **加载顺序无关**：无论 Cheat 在前还是 Overhaul 在前，启动对账与事件钩子最终都会收敛到同一只读集成模式，不竞争判定权。

#### 运行模式对比

| 维度 | 独立运行（Vanilla） | 搭配 CoT-PregnancyOverhaul（只读集成） |
| :--- | :--- | :--- |
| **怀孕判定机制** | 复刻原版 `will_become_pregnant` 逻辑与 `State.random()` 顺序，仅记录数值 | 不包装/复刻 `will_become_pregnant`（保留 Overhaul 的恒 `false` 与换日结算）；外层只读观察 `inseminated` 与 `initiate_pregnancy` |
| **人物 / NPC 面板** | 展示原版今日周期、受孕率与避孕状态 | 调用 Overhaul 的 `fertility_today(target, day, false)`、`getContraception`、`expectedCycleProbability`、`is_fertile(donor, true)` 展示模型期望值 |
| **避孕套概率区间** | 按 `setup.miscitems` 的最小/最大 `fertilityMultiplier` 线性缩放 | 遍历所有避孕套，按 Overhaul 真实精子批次模型逐个计算后取 `[min, max]` |
| **内射判定框显示** | 显示供体/受体生育率、避孕套修正、两次骰点与即时结果 | 内射时显示有效精子注入量、避孕套阻隔/破套、杀精涂层、多次射精系数与精子池总量；换日受孕后显示结算受孕通知 |
| **UI 样式与作弊开关** | `.cot-pregcheat-*`；`$optpregrolldebug` | 与 Overhaul 的 `.cot-pregov-*` 及 `$optpregoverhauldebug` 完全独立，卡片与判定框可同时显示、互不覆盖 |
| **存档与状态管理** | 仅内存暂存待渲染判定框（不写入额外存档结构） | 同样仅内存暂存观测与待渲染记录，切档自动清空；Overhaul 的持久化状态独立存于 `V.cotPregOverhaul` |

#### 关键集成细节

- **避孕套真实批次区间估算**：在 Overhaul 模式下，本 Mod 不会把避孕套阻隔简单乘在受孕期望上，而是按 Overhaul 真实批次模型逐套计算后取 `[min, max]`：
  ```text
  S0 = BASE_SPERM × donorFactor × barrier × (spermicide ? SPERMICIDE_INITIAL_MULT : 1)
  dailySurvival = baseSurvival × (spermicide ? SPERMICIDE_DECAY_MULT : 1)
  ```
  低于 `MIN_SPERM` 的批次自动跳过，卵子端按 `K_BASE × viability × ageFert × opt × factor` 计算。因此杀精套的初始 `×0.5`、每日衰减额外 `×0.5` 与 `MIN_SPERM` 截断均完整计入（例如周期第 12 天的下界约 `0.16%`，而非仅按阻隔估算的 `0.61%`）。
- **后台 NPC 过滤与 PC 通知优先**：
  - 受孕通知仅在“调用前未孕 → 调用后怀孕”且调用前 Overhaul 状态存在匹配供体的存活精子与有效卵子窗口时记录；
  - 纯后台 `simulate_npc_sex` 产生的未现场观测 NPC 受孕会被自动过滤，仅展示与 **PC** 相关或本局经现场 `inseminated` 观测过的受体/配对；
  - 待显示队列达到上限时优先丢弃非 PC 记录，防止后台事件刷屏或挤掉 PC 自身的受孕通知。
- **无感™避孕套与「自然至上」完全兼容**：Overhaul 在注入精子时会动态读取 `setup.miscitems` 中的 `fertilityMultiplier`（`0.05`），而本 Mod 对 `EncounterActs` 的「自然至上」豁免修补照常生效。
- **切档与回档清理**：通过 SugarCube 的 `Save.onLoad.add`、`:storyinit` 与 `:enginerestart` 清空内存中的待渲染队列、上次判定与现场内射观测记录，并以 `State.turns` / `gameday` 倒退作为回档兜底；**不会**仅因 SugarCube 每次 `Engine.play` 深拷贝 `State.variables`（导致 `V` 引用变化）而误清刚入队的判定框。

---

### 安装与使用

#### 安装

1. 启动游戏（本 Mod 基于 `CourseOfTemptation-ModLoader-v0.8.5e-2.101.1` 开发与测试）。
2. 打开 **Mod 管理器**（游戏界面左下角按钮，也可尝试快捷键 `Ctrl+M` / `Alt+M`）。
3. 选择压缩包 `CoT-PregnancyCheat-v1.3.0.zip`，点击 **添加旁加载Mod**，确认提示成功。
4. 点击 **重新载入** 刷新页面，使 Mod 生效。

> **卸载**：在 Mod 管理器中移除该旁加载 Mod，随后点击 **重新载入** 即可。

#### 使用速查

| 目标 | 游戏内路径 | 说明 |
| :--- | :--- | :--- |
| **开启作弊模式** | `Options → Difficulty → Cheat Mode → Enable Cheats` | 所有概率面板与判定框的前置开关 |
| **查看主角怀孕概率** | 左侧 **Character** 按钮 → Essentials 页底部 | 需同时在 `Options → Content` 开启怀孕内容 |
| **查看 NPC 怀孕概率** | 正文 / **People** 列表点击 NPC 名字 → View Person 对话框底部 | 显示双向内射概率、周期与避孕状态 |
| **购买无感™避孕套** | 成人商店 Sticky Steve's → `Condoms` / `避孕套` 分类 | 无需开启作弊即可购买与使用 |
| **开关内射判定框** | `Options → Cheat → 怀孕调试 / Pregnancy Debug` | 存档变量 `$optpregrolldebug`，未设置时默认开启 |
| **Overhaul 生理面板开关** | `Options → Cheat → Pregnancy Overhaul Debug` | 仅同时安装 Overhaul 时出现，变量 `$optpregoverhauldebug`，与本 Mod 开关互不影响 |

---

### 技术说明与其他 Mod 兼容性

- **显示前提与触发范围**：概率面板与判定框仅在**开启作弊**且**开启怀孕内容**（`Options → Content`）时显示；判定框仅针对**阴道内射**事件（原版仅在阴道内射时调用怀孕判定，肛交、口交与外射不会产生判定）。
- **零概率与 RNG 改动**：除无感™避孕套本身（85% 破套率）外，本 Mod 不改变任何概率；在独立模式下完全复刻原版 `setup.Pregnancy.will_become_pregnant` 的逻辑与 `State.random()` 消耗顺序，只记录数值供展示。
- **第三方怀孕 Mod 自动降级**：本 Mod 通过特征检测原版 `will_become_pregnant` 判定行；若检测到其他 Mod 已改写该函数（且非 Overhaul），会自动退化为「代理调用 + 只显示最终结果」，不会强行覆盖对方逻辑。
- **`EncounterActs` 运行时幂等修补**：
  - 「自然至上」豁免在运行时仅向原版条件后追加 `_doer.condom isnot "zero-feel™ condom"`，原版惩罚文本、破套提示与怀孕逻辑完全保留；
  - 写入采用 `Story.get("EncounterActs").element.textContent`（SugarCube 2 中 `Passage.text` 为只读 getter），并在 `:storyready` / `:passageinit` / `:passagestart` 幂等复查，兼容 ModI18N 汉化或替换后的 passage 文本；
  - 若后续游戏版本改动 `EncounterActs` 结构导致未匹配到该条件，本 Mod 会保持 passage 原样不动，物品、商店与判定显示不受影响。
- **游戏结构变更容错**：若未来游戏更新改变了 `#character-dialog` 或 `setup.Pregnancy` 结构，面板可能停止显示，判定包装在特征检测失败时会自动降级为仅显示结果。
- **防御性分号（`;`）与 `WhoIsHere 1.0.0` 共存**：ModLoader 会把所有 Mod 的 `scriptFileList` 首尾拼接到同一个 `<script>` 中。若前一个 Mod 脚本末尾漏写分号（例如 `WhoIsHere 1.0.0` 的 `wihscript.js`），直接拼接以 `(` 开头的语句会触发 `(intermediate value)(...) is not a function` 并中断整段剧情脚本。本 Mod 脚本以防御性分号开头，可与 `WhoIsHere` 正常共存。

---

### 更新记录

- **`dev`（未发版）**
  - 新增对 **CoT-PregnancyOverhaul v1.0.0** 的自动兼容：两种加载顺序均收敛至只读集成模式，人物/NPC 面板展示模型期望与真实精子批次避孕套区间，判定框支持精子注入与换日结算受孕显示（过滤纯后台 NPC、优先保留 PC 通知），两套面板与开关完全独立共存，切档自动清理内存暂存状态。未安装 Overhaul 时行为不变。
- **`v1.3.0`**
  - 成人商店 Sticky Steve's 上架新避孕套「无感™避孕套」（主要属性与超薄避孕套一致，破套率 85%）。
  - 使用无感™避孕套时豁免「自然至上」（Nature Prevails）自控惩罚，其他避孕套保持原版行为。
  - 补全 ModI18N 中文名称/描述（`cn_name`）与测试覆盖；怀孕判定框与动作菜单（戴上 / 借出）均按当前语言显示避孕套名称（中文优先 `cn_name`，英文优先 `name`）。
  - 许可证变更为 `MITNC-1.1`。
- **`v1.2.0`**
  - 实现双语自适应界面：加载 ModI18N 时显示中文，否则显示英文，并兼容 ModI18N 汉化后的「作弊开关」标签。
- **`v1.1.1`**
  - 添加 MIT 许可证（`LICENSE` 随 Mod 压缩包分发）。
- **`v1.1.0`**
  - 新增 **View Person**（NPC 人物信息面板）的怀孕概率显示。
- **`v1.0.1`**
  - 在脚本开头添加防御性分号（`;`），修复与 `WhoIsHere 1.0.0` 等末尾缺少分号的 Mod 拼接时的 ASI 解析冲突。
- **`v1.0.0`**
  - 首个版本发布。

---

### 开发与维护

#### 文件结构

```text
.github/workflows/ci.yml      # CI：在 Node 22/24 上运行单元测试并构建 Mod 压缩包
.github/workflows/release.yml # CD：校验标签版本、运行测试、打包并发布 GitHub Release
boot.json                     # ModLoader 清单与元数据
package.json                  # 开发期测试依赖与 npm 脚本（不打包进 Mod）
package-lock.json             # 锁定的开发依赖树（供 CI `npm ci` 使用，不打包进 Mod）
README.md                     # 说明文档（随 Mod 分发）
LICENSE                       # MITNC-1.1 许可证（随 Mod 分发）
scripts/package.py            # 按 boot.json 文件列表生成 dist/CoT-PregnancyCheat-v<版本>.zip
src/pregnancy-cheat.js        # Mod 主逻辑
style/pregnancy-cheat.css     # 作用域样式（使用 .cot-pregcheat-* 前缀）
test/                         # 开发期单元测试（不打包进 Mod）
```

#### 本地测试与打包

```bash
npm ci            # 安装开发期测试依赖（jsdom / jquery）
npm test          # 运行单元测试（node test/run-tests.mjs）
npm run package   # 需要 python3；按 boot.json 输出 dist/CoT-PregnancyCheat-v<版本>.zip
```

#### GitHub Actions（CI / Release）

- **CI**（`.github/workflows/ci.yml`）：推送到 `master`、提交 Pull Request 或手动触发时，在 Node 22 / 24 上运行单元测试，并使用 Python 3.12 按 `boot.json` 打包构建产物上传。
- **Release**（`.github/workflows/release.yml`）：推送形如 `v1.3.0` 的标签（或手动触发并指定标签）时，在 Node 24 上运行测试、校验标签与 `boot.json` 中的 `version` 一致，随后打包并创建附带 `CoT-PregnancyCheat-v<版本>.zip` 的 GitHub Release。

> **发版流程**：同步更新 `boot.json`、`package.json`、`src/pregnancy-cheat.js` 与 `README.md` 中的版本号并提交，随后创建并推送对应标签，例如：`git tag v1.3.0 && git push origin v1.3.0`。

#### 开发者控制台接口

Mod 加载后会在全局暴露 `window.COTPregCheat` 便于浏览器控制台调试（防重入标志为 `window.__cotPregnancyCheatLoaded`）：

```js
window.COTPregCheat.version                        // '1.3.0'
window.COTPregCheat.state                          // 内部状态（mode / pending / lastRoll / content 等）
window.COTPregCheat.state.mode                     // 'vanilla'（独立运行）或 'overhaul'（Overhaul 只读集成）
window.COTPregCheat.shouldShowRoll()               // 当前是否应显示判定框
window.COTPregCheat.isOverhaulActive()             // 是否处于 CoT-PregnancyOverhaul 只读集成模式
window.COTPregCheat.buildPanelHtml()               // 生成主角人物面板 HTML
window.COTPregCheat.buildNpcPanelHtml(npc)         // 生成 NPC 面板 HTML
window.COTPregCheat.scan()                         // 手动触发面板与作弊开关扫描注入
window.COTPregCheat.zeroFeelCondomKey              // 'zero-feel™ condom'
window.COTPregCheat.ensureContent()                // 手动触发物品 / 商店 / EncounterActs 注入
window.COTPregCheat.patchNaturePrevailsExemption() // 重新检查并修补 EncounterActs
```

---

### 许可证

本项目（Mod 的代码、样式、文档与压缩包）采用 **MIT + No Capture License (`MITNC-1.1`)**（`LicenseRef-MITNC-1.1`，源码可用许可证），详见 [LICENSE](LICENSE)。

> 注意：本 Mod 不包含、也不授权《Course of Temptation》游戏本体及其素材；游戏本体版权归其原作者所有。`WhoIsHere` 等第三方 Mod 亦不属于本项目。

---

<a id="english"></a>
## English

A pregnancy-chance inspection and cheat-oriented mod for **Course of Temptation** (SugarCube 2 + ModLoader).

Without altering vanilla pregnancy probabilities, this mod adds transparent conception breakdowns to the Character and NPC panels, displays full roll details after every vaginal insemination, and introduces the novelty **Zero-Feel™ Condoms** at the adult store.

- **Transparent odds & rolls**: Live pregnancy chances in the **Character** panel, **View Person** NPC dialog, and post-insemination check boxes.
- **Zero vanilla RNG/odds mutation**: Aside from Zero-Feel™ Condoms themselves (85% break rate), vanilla probabilities and `State.random()` consumption order remain completely untouched.
- **Automatic bilingual UI**: Displays Chinese when **ModI18N** is loaded, and English otherwise.
- **Seamless Overhaul integration**: Automatically detects **CoT-PregnancyOverhaul** and switches to a read-only integration mode regardless of load order.

> **Note**: Apart from the Zero-Feel™ Condoms item/shop feature, all probability panels and check boxes require cheats to be enabled first (`Options → Difficulty → Cheat Mode → Enable Cheats`).

---

### Features

#### 1. Pregnancy Chance in the Character Panel

Opening the left-hand **Character** panel (Essentials tab) appends a **Pregnancy Chance** section at the bottom displaying:

- **Cycle & today's conception chance**: Shows the current cycle day (highlighting the fertile window in vanilla mode) and today's conception chance including cycle, oral contraceptives, IUD/implant, and fertility multiplier.
- **Single insemination odds**: Chance from a single unprotected insemination, plus the chance range when the partner wears a condom.
- **Donor fertility**: If the player can impregnate others, displays today's donor fertility, the single-insemination impregnation factor, and vasectomy status if applicable.
- **Contraception & difficulty multiplier**: Lists active contraceptive methods and any non-default difficulty fertility multiplier.
- **Active pregnancy info**: When pregnant, displays days pregnant, trimester, due date (with days remaining), and the recorded donor.

#### 2. NPC Pregnancy Chance (View Person Dialog)

Clicking an NPC's name in passage text or the **People** list opens the **View Person** dialog and appends a **Pregnancy Chance · NPC Name** section at the bottom showing:

- **As receiver**: The NPC's cycle day and today's conception chance, plus the odds when **you inseminate this NPC** (unprotected and with a condom range).
- **As donor**: The NPC's donor fertility today; if they can impregnate you, displays the odds when **this NPC inseminates you** (unprotected and with a condom range).
- **Contraception & vasectomy**: Shows oral contraceptives, IUD/implant, or vasectomy status.
- **Active pregnancy info**: Days pregnant, trimester, due date, and the recorded donor.

> Note: Cheat panels may reveal hidden NPC contraception or pregnancy state.

#### 3. Pregnancy Check Box After Each Vaginal Insemination

Adds a **Pregnancy Debug** toggle under `Options → Cheat` (stored in save variable `$optpregrolldebug`; enabled by default when unset). While enabled, every **vaginal insemination** (including condom breaks) appends a check box at the bottom of the passage:

- **Normal checks**: Displays donor and receiver names, donor fertility, active condom multiplier (if intact), receiver conception chance, both rolls compared against their thresholds (`Pass` / `Fail`), and the final result (`Pregnant` / `Not pregnant`).
- **Zero-fertility explanations**: When fertility is 0 due to pregnancy content being disabled, existing pregnancy, inability to conceive, age fertility 0, IUD/implant, or vasectomy, displays "No check was performed" along with the exact reasons.

#### 4. New Condom: Zero-Feel™ Condoms

The adult store **Steve's Movie Center and Romantic Supermart** (Sticky Steve's) stocks **Zero-Feel™ Condoms** — matching Ultra Thin Condoms in base stats while trading reliability for a **Nature Prevails** exemption:

| Property | Zero-Feel™ Condoms *(Added by this Mod)* | Ultra Thin Condoms *(Vanilla Reference)* |
| :--- | :--- | :--- |
| **Localized Names** | EN: `Zero-Feel™ Condom` (Shop: `Zero-Feel™ Condoms`)<br>ZH: `无感™避孕套` (`cn_name`) | EN: Ultra Thin Condom<br>ZH: 超薄避孕套 |
| **Shop & Category** | Sticky Steve's → `Condoms` / `避孕套` | Standard condom shops |
| **Price & Quantity** | `$28` / `10` per pack | `$28` / `10` per pack |
| **Fertility Multiplier** | `×0.05` | `×0.05` |
| **Pleasure Multiplier** | `×0.95` | `×0.95` |
| **Break Rate** | **`85%`** | `2%` |
| **Nature Prevails Penalty** | **Exempt**: no Composure loss and no "condom feels wrong" line | Keeps vanilla Composure penalty and text |

- **Vanilla mechanics preserved**: Break checks and pregnancy checks follow vanilla logic; once a condom breaks, its fertility multiplier is not applied.
- **Consistent localized display**: The check box, encounter action menu (`Wear` / `Offer to Lend`), and shop all display the condom name in the active language — English prefers `name` (`Zero-Feel™ Condom`), and Chinese prefers `cn_name` (`无感™避孕套`).
- **Other condoms untouched**: Every other condom retains the vanilla Nature Prevails Composure penalty.

#### 5. Automatic Bilingual Interface (ModI18N)

- When **ModI18N** is detected, all panels, check boxes, shop entries, action labels, and cheat options automatically display in **Chinese** (and match the localized `作弊开关` anchor label).
- Without ModI18N (such as the standard English game), everything displays in **English**.

---

### Compatibility with CoT-PregnancyOverhaul

This mod automatically detects **CoT-PregnancyOverhaul** via `window.CoTPregnancyOverhaul` and markers such as `setup.Pregnancy.__cotPregOverhaulWrapped`. Once Overhaul has taken over `setup.Pregnancy`, this mod switches to a **read-only integration mode**; without Overhaul installed, all original standalone behavior is 100% preserved.

> **Load-order independent**: Whether Cheat loads before or after Overhaul, startup reconciliation and event hooks converge to the same read-only integration mode without competing for conception control.

#### Standalone vs. Overhaul Integration

| Aspect | Standalone (Vanilla) | With CoT-PregnancyOverhaul (Read-Only Integration) |
| :--- | :--- | :--- |
| **Conception Logic** | Reproduces vanilla `will_become_pregnant` and `State.random()` order strictly for display | Does not wrap/reproduce `will_become_pregnant` (preserving Overhaul's constant `false` & overnight settlement); wraps outer `inseminated` read-only and observes `initiate_pregnancy` |
| **Character / NPC Panels** | Shows vanilla cycle day, daily fertility, and contraception | Uses Overhaul's `fertility_today(target, day, false)`, `getContraception`, `expectedCycleProbability`, and `is_fertile(donor, true)` to display model expectations |
| **Condom Chance Range** | Linearly scales by min/max `fertilityMultiplier` in `setup.miscitems` | Iterates every condom in `setup.miscitems` and evaluates each through Overhaul's real sperm-batch model before taking `[min, max]` |
| **Check Box Content** | Donor/receiver fertility, condom modifier, both rolls, and immediate outcome | Shows effective sperm injected, condom barrier/break state, spermicide coating, multi-ejaculation multiplier, and pool total; shows conception notices after overnight settlement |
| **UI & Cheat Toggles** | `.cot-pregcheat-*`; `$optpregrolldebug` | Completely independent from Overhaul's `.cot-pregov-*` and `$optpregoverhauldebug`; both panels and check boxes coexist without overwriting or duplicating |
| **Save State & Cleanup** | Transient in-memory pending queue only (no extra save schema) | Transient in-memory observation/pending queue cleared on slot switches; Overhaul's persistent state lives in `V.cotPregOverhaul` |

#### Key Integration Details

- **Real sperm-batch condom range**: Under Overhaul, condom ranges are computed per condom with Overhaul's batch model rather than a barrier-only multiplier:
  ```text
  S0 = BASE_SPERM × donorFactor × barrier × (spermicide ? SPERMICIDE_INITIAL_MULT : 1)
  dailySurvival = baseSurvival × (spermicide ? SPERMICIDE_DECAY_MULT : 1)
  ```
  Batches below `MIN_SPERM` are skipped, and the egg side evaluates `K_BASE × viability × ageFert × opt × factor`. Spermicide's initial `×0.5` kill, extra daily `×0.5` decay, and `MIN_SPERM` truncation are all accounted for (yielding a cycle day 12 lower bound of ~`0.16%`, instead of the barrier-only `0.61%`).
- **Background NPC filtering & PC priority**:
  - Conception notices are recorded only when a receiver transitions from not-pregnant to pregnant and the pre-call Overhaul state has live sperm from the matching donor plus an active egg window.
  - Unrelated background NPC conceptions from `simulate_npc_sex` are filtered out: only **PC**-involved events or receivers/pairs observed live via `inseminated` in the current session are shown.
  - When the pending queue reaches capacity, non-PC entries are evicted first so PC notices are never crowded out.
- **Zero-Feel™ Condoms & Nature Prevails compatibility**: Overhaul dynamically reads `fertilityMultiplier` (`0.05`) from `setup.miscitems` at injection time, and Cheat's `EncounterActs` exemption patch continues to work as normal.
- **Slot-switch & rollback cleanup**: In-memory pending boxes, last rolls, and live encounter observations are cleared via SugarCube's `Save.onLoad.add`, `:storyinit`, and `:enginerestart`, with `State.turns` / `gameday` rollback checks as fallbacks. Pending boxes are **never** cleared merely because SugarCube's `Engine.play` deep-clones `State.variables` (changing the `V` reference) during normal navigation.

---

### Installation & Usage

#### Installation

1. Launch the game (developed and tested on `CourseOfTemptation-ModLoader-v0.8.5e-2.101.1`).
2. Open the **Mod Manager** (button in the lower-left corner, or try `Ctrl+M` / `Alt+M`).
3. Select `CoT-PregnancyCheat-v1.3.0.zip`, click **Add Sideloaded Mod**, and confirm success.
4. Click **Reload** to activate the mod.

> **Uninstall**: Remove the sideloaded mod in the Mod Manager, then click **Reload**.

#### Quick Reference

| Action | In-Game Path | Notes |
| :--- | :--- | :--- |
| **Enable Cheats** | `Options → Difficulty → Cheat Mode → Enable Cheats` | Required for all probability panels and check boxes |
| **View PC Pregnancy Odds** | Left **Character** button → bottom of Essentials tab | Also requires pregnancy content enabled under `Options → Content` |
| **View NPC Pregnancy Odds** | Click an NPC name in text or **People** list → bottom of View Person | Displays mutual insemination odds, cycle, and contraception |
| **Buy Zero-Feel™ Condoms** | Sticky Steve's → `Condoms` category | Available and usable without enabling cheats |
| **Toggle Check Box** | `Options → Cheat → Pregnancy Debug` | Save variable `$optpregrolldebug` (defaults to enabled when unset) |
| **Overhaul Physiology Toggle** | `Options → Cheat → Pregnancy Overhaul Debug` | Appears when Overhaul is installed (`$optpregoverhauldebug`); independent from this mod |

---

### Technical Notes & Other Mod Compatibility

- **Display prerequisites & scope**: Panels and check boxes appear only while **cheats** and **pregnancy content** (`Options → Content`) are enabled. Check boxes apply strictly to **vaginal insemination** events because the base game only invokes pregnancy checks there (anal, oral, and external ejaculation do not trigger a check).
- **Zero odds or RNG changes**: Apart from Zero-Feel™ Condoms' own 85% break rate, this mod changes no probabilities. In standalone mode, it reproduces vanilla `setup.Pregnancy.will_become_pregnant` and `State.random()` consumption order identically, recording values strictly for display.
- **Third-party `will_become_pregnant` fallback**: The wrapper checks for the vanilla roll signature; if another (non-Overhaul) mod has modified `will_become_pregnant`, this mod gracefully degrades to delegating the call and displaying only the final outcome.
- **Idempotent runtime patching of `EncounterActs`**:
  - The Nature Prevails exemption appends only `_doer.condom isnot "zero-feel™ condom"` to the existing vanilla condition, leaving original penalty text, break messages, and pregnancy logic intact.
  - Patching writes through `Story.get("EncounterActs").element.textContent` (as `Passage.text` is a read-only getter in SugarCube 2) and re-checks idempotently on `:storyready` / `:passageinit` / `:passagestart` to stay compatible with passages translated or replaced by ModI18N.
  - If a future game update changes `EncounterActs` so the condition is not found, the passage is left untouched while items, shop entries, and check boxes continue working.
- **Resilience to game updates**: If a game update changes `#character-dialog` or `setup.Pregnancy`, panels may stop rendering while the check wrapper falls back safely to result-only display.
- **Defensive leading semicolon (`;`) & `WhoIsHere 1.0.0` coexistence**: ModLoader concatenates all `scriptFileList` scripts into a single `<script>`. If a preceding mod script lacks a trailing semicolon (such as `wihscript.js` in `WhoIsHere 1.0.0`), a following `(` statement throws `(intermediate value)(...) is not a function` and aborts the story script. This mod starts with a defensive semicolon and coexists cleanly with `WhoIsHere`.

---

### Changelog

- **`dev` (unreleased)**
  - Added automatic compatibility with **CoT-PregnancyOverhaul v1.0.0**: both load orders converge to a read-only integration mode; panels display model expectations and real sperm-batch condom ranges; check boxes display effective sperm injection and overnight-settlement conception notices (filtering unrelated background NPCs and prioritizing PC notices); both UI layers and toggles coexist independently; slot switches clear transient in-memory state. Standalone behavior is unchanged.
- **`v1.3.0`**
  - Added **Zero-Feel™ Condoms** to Sticky Steve's (main stats match Ultra Thin Condoms, 85% break rate).
  - Exempted Zero-Feel™ Condoms from the **Nature Prevails** Composure penalty while keeping vanilla behavior for all other condoms.
  - Added localized names/descriptions via `cn_name` and test coverage; the check box and encounter action menu (`Wear` / `Offer to Lend`) display condom names in the active language (Chinese prefers `cn_name`, English prefers `name`).
  - Switched license to `MITNC-1.1`.
- **`v1.2.0`**
  - Implemented automatic bilingual UI: Chinese when ModI18N is loaded, English otherwise; supports the localized `作弊开关` option anchor from ModI18N.
- **`v1.1.1`**
  - Added the MIT License (`LICENSE` bundled in the mod archive).
- **`v1.1.0`**
  - Added pregnancy chance display to the **View Person** (NPC info) dialog.
- **`v1.0.1`**
  - Added a defensive leading semicolon (`;`), fixing ASI concatenation conflicts with semicolon-less mod scripts such as `WhoIsHere 1.0.0`.
- **`v1.0.0`**
  - Initial release.

---

### Development & Maintenance

#### File Structure

```text
.github/workflows/ci.yml      # CI: runs unit tests on Node 22/24 and builds the mod archive
.github/workflows/release.yml # CD: verifies tag version, tests, packages, and publishes GitHub Release
boot.json                     # ModLoader manifest and metadata
package.json                  # Dev test dependencies and npm scripts (not packaged in the mod)
package-lock.json             # Locked dev dependency tree for CI `npm ci` (not packaged)
README.md                     # Documentation (included in mod archive)
LICENSE                       # MITNC-1.1 license (included in mod archive)
scripts/package.py            # Builds dist/CoT-PregnancyCheat-v<version>.zip from boot.json
src/pregnancy-cheat.js        # Main mod logic
style/pregnancy-cheat.css     # Scoped styles (prefixed with .cot-pregcheat-*)
test/                         # Development unit tests (not packaged in the mod)
```

#### Local Testing & Packaging

```bash
npm ci            # Install dev test dependencies (jsdom / jquery)
npm test          # Run unit tests (node test/run-tests.mjs)
npm run package   # Requires python3; outputs dist/CoT-PregnancyCheat-v<version>.zip
```

#### GitHub Actions (CI / Release)

- **CI** (`.github/workflows/ci.yml`): On pushes to `master`, pull requests, or manual dispatch, runs unit tests on Node 22 and 24 and builds the mod archive with Python 3.12 from `boot.json`, uploading it as a build artifact.
- **Release** (`.github/workflows/release.yml`): On pushes of a `v*` tag such as `v1.3.0` (or manual dispatch with a tag), runs tests on Node 24, verifies the tag matches `version` in `boot.json`, packages the archive, and publishes a GitHub Release with `CoT-PregnancyCheat-v<version>.zip` attached.

> **Releasing a new version**: Sync the version in `boot.json`, `package.json`, `src/pregnancy-cheat.js`, and `README.md`, commit, then create and push the matching tag — e.g., `git tag v1.3.0 && git push origin v1.3.0`.

#### Developer Console Interface

Once loaded, `window.COTPregCheat` is exposed for browser-console inspection (double-load guard: `window.__cotPregnancyCheatLoaded`):

```js
window.COTPregCheat.version                        // '1.3.0'
window.COTPregCheat.state                          // Internal state (mode / pending / lastRoll / content, etc.)
window.COTPregCheat.state.mode                     // 'vanilla' (standalone) or 'overhaul' (Overhaul integration)
window.COTPregCheat.shouldShowRoll()               // Whether the check box should currently be shown
window.COTPregCheat.isOverhaulActive()             // Whether read-only CoT-PregnancyOverhaul integration is active
window.COTPregCheat.buildPanelHtml()               // Build Character panel HTML
window.COTPregCheat.buildNpcPanelHtml(npc)         // Build View Person NPC panel HTML
window.COTPregCheat.scan()                         // Manually trigger panel/toggle DOM scan
window.COTPregCheat.zeroFeelCondomKey              // 'zero-feel™ condom'
window.COTPregCheat.ensureContent()                // Manually run item / shop / EncounterActs injection
window.COTPregCheat.patchNaturePrevailsExemption() // Re-check and patch EncounterActs
```

---

### License

This project (the mod's code, styles, documentation, and archive) is licensed under the **MIT + No Capture License (`MITNC-1.1`)** (`LicenseRef-MITNC-1.1`, source-available); see [LICENSE](LICENSE).

> Note: This mod does not include or license *Course of Temptation* or its assets; copyright in the base game belongs to its original author. Third-party mods such as `WhoIsHere` are not part of this project.
