# CoT Pregnancy Cheat / CoT 怀孕概率作弊

[![CI](https://github.com/XLWZ/CoT-PregnancyCheat/actions/workflows/ci.yml/badge.svg)](https://github.com/XLWZ/CoT-PregnancyCheat/actions/workflows/ci.yml)

**语言 / Language:** [中文](#中文) | [English](#english)

---

<a id="中文"></a>
## 中文

面向 **Course of Temptation**（SugarCube 2 + ModLoader）的小型作弊向 Mod。
提供以下功能（除第 4 项物品/商店功能外，作弊显示功能需先在 Options → Difficulty 开启 **Enable Cheats**）：

1. **人物面板显示怀孕概率**
   打开左侧 **Character** 面板（Essentials 页）后，在内容末尾追加「怀孕概率」区块，显示：
   - 今日受孕率（已计入周期、口服避孕药、IUD/埋植、生育率倍率）；
   - 单次无套内射的怀孕概率，以及对方戴避孕套时的概率区间；
   - 若主角可使他人怀孕：供体今日生育率与「单次内射使对方怀孕」的系数；
   - 已怀孕时的天数、孕期、预产日与记录中的供体。

2. **NPC 人物信息面板显示怀孕概率**
   点击 NPC 名字打开 **View Person** 对话框（People 按钮进入也可），在对话框底部追加
   「怀孕概率 · NPC名」区块，显示：
   - 该 NPC 的周期与今日受孕率（作为受体）；
   - 你内射该 NPC 的单次怀孕概率（以及你戴避孕套时的概率区间）；
   - 该 NPC 作为供体的今日生育率；若可让你怀孕，显示「NPC 内射你」的单次概率；
   - 该 NPC 的避孕状态（口服避孕药 / IUD / 埋植 / 结扎）；
   - 该 NPC 已怀孕时的天数、孕期、预产日与记录中的供体。

3. **每次内射后的怀孕判定（作弊选项）**
   Options → **Cheat** 页新增「Pregnancy Debug」开关（默认开启）。开启时，每次
   **阴道内射**（包含避孕套破裂）后，在正文末尾显示本次判定：
   - 供体生育率、受体受孕率；
   - 避孕套系数（若生效）；
   - 两次骰点及与阈值的比较（通过 / 失败）；
   - 最终结果（怀孕 / 未怀孕）。

   若因怀孕内容未开启、受体已怀孕、IUD、结扎等原因导致受孕率为 0，则显示
   「本次未进行判定」及原因。

4. **新避孕套「无感™避孕套」**
   - 成人商店 **Steve's Movie Center and Romantic Supermart**（Sticky Steve's）新增出售
     「无感™避孕套」（英文界面显示 **Zero-Feel™ Condoms**）。
   - 主要指标与超薄避孕套一致：价格 $28 / 每包 10 只、生育率系数 ×0.05、快感系数 ×0.95；
     但破套率高达 **85%**（超薄避孕套为 2%）。
   - 使用它时不受 **「自然至上」（Nature Prevails）** 倾向的自控惩罚：不会扣除 Composure，
     也不会显示“隔着套感觉不对”的提示；使用其他避孕套时原版惩罚完全不变。
   - 破套判定与怀孕判定均沿用原版逻辑；破套后不会套用避孕套的生育率系数。
   - 怀孕判定框、动作菜单（戴上 / 借出）与商店都会按当前语言显示避孕套名称：
     中文优先使用 `cn_name`（无感™避孕套），英文优先使用 `name`（Zero-Feel™ Condom）。

5. **双语界面**
   检测到 **ModI18N** 已加载时界面显示中文；未加载 ModI18N（例如英文原版游戏）时，
   所有面板、判定框与作弊选项均自动显示英文。

6. **与 CoT-PregnancyOverhaul 自动兼容**
   检测到 **CoT-PregnancyOverhaul** 已接管 `setup.Pregnancy` 时，自动切换为只读集成模式：
   不参与原版即时判定/排卵周期模型的竞争，人物面板改为展示 Overhaul 模型期望值，并在
   判定框显示本次有效精子注入与换日结算受孕结果。两种加载顺序都可用；未安装 Overhaul
   时完全保持原有行为。

### 安装

1. 打开游戏（本 Mod 基于 CourseOfTemptation-ModLoader-v0.8.5e-2.101.1 开发与测试）。
2. 打开 **Mod 管理器**（界面左下角的按钮；也可尝试 Ctrl+M / Alt+M）。
3. 选择压缩包 CoT-PregnancyCheat-v1.3.0.zip，点击 **添加旁加载Mod**，确认结果提示成功。
4. 点击 **重新载入** 刷新页面，使 Mod 生效。

卸载：在 Mod 管理器中移除该旁加载 Mod，然后重新载入。

### 使用

- 先开启作弊：Options → Difficulty → Cheat Mode → **Enable Cheats**。
- 打开人物面板：左侧 **Character** 按钮 → Essentials 页底部。
- 打开 NPC 面板：在正文/People 列表中点击 NPC 名字 → View Person 对话框底部。
- 购买无感™避孕套：前往成人商店 Sticky Steve's → Condoms 分类 →
  Zero-Feel™ Condoms（ModI18N 中文界面显示「无感™避孕套」）。
- 关闭判定显示：Options → **Cheat** → Pregnancy Debug 取消勾选。
  （该开关是存档变量 $optpregrolldebug，未设置时默认开启。）
- 同时安装 CoT-PregnancyOverhaul 时，Overhaul 另有独立的 **Pregnancy Overhaul Debug**
  开关（存档变量 `$optpregoverhauldebug`）控制其生理状态面板；两个开关互不影响。

### 兼容性与说明

- 仅在**开启作弊**时显示；人物面板还需要开启怀孕内容（Options → Content 中的 pregnancy 相关选项）。
- 判定显示只针对**阴道内射**事件，因为原版只在这些事件中调用怀孕判定；肛交、口交、外射等不会产生判定。
- 除新增「无感™避孕套」本身（破套率 85%）外，本 Mod **不改变任何概率**：它完全复刻原版
  setup.Pregnancy.will_become_pregnant 的判定逻辑与 State.random() 消耗顺序，只把数值记录下来用于显示。
- 如果检测到其他 Mod 已经改写了 will_become_pregnant，本 Mod 会退化为
  「代理调用 + 只显示结果」，不会强行覆盖对方的判定逻辑。
- **与 CoT-PregnancyOverhaul 的兼容行为**（通过 `window.CoTPregnancyOverhaul` 与
  `setup.Pregnancy.__cotPregOverhaulWrapped` 等特征自动识别）：
  - 无论加载顺序是 Cheat 在前还是 Overhaul 在前，最终都收敛到同一只读集成模式：
    Cheat 不再包装/复刻 `will_become_pregnant`（保留 Overhaul 的恒 `false` 与换日结算），
    也不覆盖 Overhaul 的 `inseminated`；仅在 `inseminated` 外层对比精子池/上次注入记录，
    读取本次有效精子量、避孕套阻隔/破套、杀精涂层与多次射精系数，并监听
    `initiate_pregnancy` 显示换日结算后的受孕事件。受孕观察只在“调用前未孕 → 调用后怀孕”
    且调用前 Overhaul 状态存在匹配供体的存活精子与有效卵子窗口时记录；纯后台
    `simulate_npc_sex` 的未在场观测 NPC 会被过滤，只显示 `PC` 相关或本局经现场
    `inseminated` 观测过的受体/配对，避免刷屏及挤掉 PC 通知。
  - Cheat 的人物/NPC 面板改用 Overhaul 的 `fertility_today(pc, day, false)`、
    `getContraception`、`expectedCycleProbability`、`is_fertile(donor, true)` 等 API
    计算模型期望值。避孕套区间改为遍历 `setup.miscitems` 中所有避孕套、按 Overhaul 的
    真实精子批次模型逐个计算后取 `[min, max]`：批次初始量
    `S0 = BASE_SPERM × 供体因子 × 阻隔 ×（杀精套 ? SPERMICIDE_INITIAL_MULT : 1）`，
    每日存活率 `DAILY_SURVIVAL ×（杀精套 ? SPERMICIDE_DECAY_MULT : 1）`，低于
    `MIN_SPERM` 的批次跳过，卵子端按 `K_BASE × viability × ageFert × opt × factor` 计算。
    因此杀精套的初始 ×0.5、每日衰减再 ×0.5 与 `MIN_SPERM` 截断都会计入（周期第 12 天
    下界约 0.16%，而不再是仅按阻隔估算的 0.61%）。
  - 两套 UI/开关完全独立：面板类名/ID 分别为 `.cot-pregcheat-*` 与 `.cot-pregov-*`，
    开关变量分别为 `$optpregrolldebug` 与 `$optpregoverhauldebug`，重复扫描不会互相覆盖或
    重复注入。Cheat 判定框、Overhaul 生理状态卡片可同时显示。
  - **无感™避孕套**与 **Nature Prevails 豁免**不受影响：Overhaul 会在精子注入时动态读取
    `setup.miscitems` 中的 `fertilityMultiplier`（0.05），Cheat 对 `EncounterActs` 的条件
    修补照常生效。
  - 切档/新开档时，Cheat 优先通过 SugarCube 的 `Save.onLoad.add`、`:storyinit`、
    `:enginerestart` 清空内存 pending、上次判定与现场内射观测记录，并用
    `State.turns` 倒退 / `gameday` 倒退作为回档兜底；**不会**仅因 SugarCube 每次
    `Engine.play` 深拷贝 `State.variables`（`V` 引用变化）而误清刚入队的判定框。Overhaul 的
    持久化状态位于 `V.cotPregOverhaul`，随存档切换。
  - 未安装 Overhaul 时，本 Mod 保持原有 `will_become_pregnant`/`inseminated` 包装路径与全部
    原有功能。
- 本 Mod 通过包装 setup.Pregnancy 的相关函数、监听 SugarCube 的 :passagerender 事件显示判定；
  「自然至上」豁免则在运行时修补 EncounterActs：只在该 passage 的原有条件后追加一个
  `_doer.condom isnot "zero-feel™ condom"` 判断，原版惩罚文本、破套提示与怀孕判定逻辑保持不变。
  修补使用 `Story.get("EncounterActs").element.textContent`（SugarCube 2 中 `Passage.text`
  是只读 getter），并在 :storyready / :passageinit / :passagestart 时幂等地重新检查，
  兼容 ModI18N 替换/汉化后的 passage 文本。
- 若游戏版本更新导致 #character-dialog / setup.Pregnancy 结构变化，面板可能不再显示；
  判定包装使用原版判定行特征检测，失败时会自动退化为只显示结果。
- 若原版 EncounterActs 结构变化导致找不到「自然至上」条件，本 Mod 不会改动该 passage，
  其他功能（物品、商店、判定显示）仍正常工作。
- 脚本文件以防御性分号（;）开头：ModLoader 会把所有 Mod 脚本首尾拼接到同一个
  <script> 中，若前一个 Mod 的脚本末尾漏写分号（例如 WhoIsHere 1.0.0 的
  wihscript.js），拼接到以 ( 开头的语句时浏览器会报
  “(intermediate value)(...) is not a function” 并中断整段剧情脚本。
  本 Mod 已对此做防御，可与 WhoIsHere 正常共存。

### 更新记录

- dev（未发版）：新增对 CoT-PregnancyOverhaul v1.0.0 的自动兼容（两种加载顺序均收敛到
  只读集成模式；模型感知面板；精子注入与换日结算受孕显示；两套面板/开关共存；切档清理）。
  未安装 Overhaul 时原有行为不变。
- v1.3.0：成人商店 Sticky Steve's 上架新避孕套「无感™避孕套」（主要指标与超薄避孕套相同，
  破套率 85%）；使用它时豁免「自然至上」倾向的自控惩罚，其他避孕套保持原版行为；
  补充 ModI18N 中文名称/描述（cn_name）与测试覆盖；怀孕判定框与动作菜单（戴上/借出）
  也按当前语言显示避孕套名称（中文优先 cn_name，英文优先 name）；许可证改用 MITNC-1.1。
- v1.2.0：实现双语界面：加载 ModI18N 时显示中文，否则显示英文；同时兼容
  ModI18N 翻译后的中文「作弊开关」选项标签。
- v1.1.1：添加 MIT 许可证（LICENSE 随 Mod 压缩包分发）。
- v1.1.0：新增 View Person（NPC 人物信息面板）的怀孕概率显示。
- v1.0.1：增加脚本前置防御性分号，修复与 WhoIsHere 1.0.0 等“脚本末尾缺少分号”
  的 Mod 拼接时的 ASI 解析冲突（表现为浏览器弹窗报错、整段剧情脚本中断）。
- v1.0.0：首个版本。

### 文件结构

```
.github/workflows/ci.yml  # CI：运行单元测试并构建 Mod 压缩包
.github/workflows/release.yml # CD：校验标签版本、测试、打包并发布 GitHub Release
boot.json
README.md
package.json             # 测试依赖与 npm 脚本（不打包进 Mod）
scripts/package.py       # 按 boot.json 文件列表生成 dist/CoT-PregnancyCheat-v<版本>.zip
src/pregnancy-cheat.js    # Mod 主逻辑
style/pregnancy-cheat.css # 样式
test/                     # 开发期测试（不打包进 Mod）
```

### 开发与 CI/CD

本地运行测试与打包：

```bash
npm ci
npm test
npm run package   # 需要 python3；输出 dist/CoT-PregnancyCheat-v<版本>.zip
```

GitHub Actions 工作流（位于 `.github/workflows/`）：

- **CI**（`ci.yml`）：推送到 `master`、提交 Pull Request 或手动触发时，在 Node 22/24 上运行单元测试，并按 `boot.json` 声明的文件列表构建 Mod 压缩包，作为构建产物上传。
- **Release**（`release.yml`）：推送形如 `v1.3.0` 的标签（或手动指定标签）时，先运行测试，校验标签与 `boot.json` 中的 `version` 一致，再打包并创建 GitHub Release，附带 `CoT-PregnancyCheat-v<版本>.zip`。

发布新版本时，先同步更新 `boot.json`（以及 `package.json`、`README.md` 中的版本号），提交后创建并推送标签，例如：`git tag v1.3.0 && git push origin v1.3.0`。

### 开发者接口

加载后可通过浏览器控制台调试：

```js
window.COTPregCheat.version          // '1.3.0'
window.COTPregCheat.shouldShowRoll() // 当前是否应显示判定
window.COTPregCheat.state.mode       // 'vanilla'（独立运行）或 'overhaul'（Overhaul 集成）
window.COTPregCheat.buildPanelHtml() // 生成人物面板 HTML
window.COTPregCheat.state            // 内部状态（pending / lastRoll / content 等）
window.COTPregCheat.isOverhaulActive() // 是否处于 CoT-PregnancyOverhaul 只读集成模式
window.COTPregCheat.zeroFeelCondomKey // 'zero-feel™ condom'
window.COTPregCheat.ensureContent()   // 手动触发物品/商店/EncounterActs 注入
window.COTPregCheat.patchNaturePrevailsExemption() // 重新检查并修补 EncounterActs
```

### 许可证

本项目（Mod 的代码、样式、文档与压缩包）采用 **MIT + No Capture License (`MITNC-1.1`)**（`LicenseRef-MITNC-1.1`，源码可用许可证），详见 [LICENSE](LICENSE)。

> 注意：本 Mod 不包含、也不授权《Course of Temptation》游戏本体及其素材；
> 游戏本体版权归其原作者所有。`WhoIsHere` 等第三方 Mod 亦不属于本项目。

---

<a id="english"></a>
## English

A small cheat-oriented mod for **Course of Temptation** (SugarCube 2 + ModLoader).
It provides the following features (all cheat-display features except item 4 require you to enable cheats first under Options → Difficulty → **Enable Cheats**):

1. **Pregnancy chance in the Character panel**
   Opening the **Character** panel on the left (Essentials tab) appends a pregnancy chance section at the bottom showing:
   - Today's conception chance (including cycle, oral contraceptives, IUD/implant, and fertility multiplier);
   - The chance of pregnancy from a single unprotected insemination, and the chance range when the other person wears a condom;
   - If the player can impregnate others: today's donor fertility and the factor for impregnating someone with a single insemination;
   - When pregnant: days pregnant, trimester, due date, and the recorded donor.

2. **Pregnancy chance in the NPC View Person dialog**
   Clicking an NPC's name opens the **View Person** dialog (also reachable from the People button). The mod appends a
   "Pregnancy Chance · NPC name" section at the bottom showing:
   - The NPC's cycle and today's conception chance (as receiver);
   - The chance of pregnancy from a single insemination into the NPC (and the chance range when you wear a condom);
   - The NPC's today's fertility as a donor; if the NPC can impregnate you, the chance from a single insemination by the NPC;
   - The NPC's contraception status (oral contraceptives / IUD / implant / vasectomy);
   - When the NPC is pregnant: days pregnant, trimester, due date, and the recorded donor.

3. **Pregnancy check after each insemination (cheat option)**
   The Options → **Cheat** page gets a new "Pregnancy Debug" toggle (enabled by default). When enabled, after each
   **vaginal insemination** (including condom breaks), the check is shown at the end of the passage text:
   - Donor fertility and receiver conception chance;
   - Condom modifier (if applicable);
   - Both rolls and their comparison against the thresholds (pass / fail);
   - Final result (pregnant / not pregnant).

   If conception chance is 0 because pregnancy content is disabled, the receiver is already pregnant, an IUD is present, a vasectomy was performed, etc.,
   the box shows that no check was performed and lists the reasons.

4. **New condom: Zero-Feel™ Condoms**
   - The adult store **Steve's Movie Center and Romantic Supermart** (Sticky Steve's) now stocks **Zero-Feel™ Condoms**
     (shown as 「无感™避孕套」 in Chinese).
   - Its main stats match the Ultra Thin Condoms: $28 / 10 per pack, fertility multiplier ×0.05, pleasure multiplier ×0.95;
     however, its break rate is **85%** (Ultra Thin Condoms are 2%).
   - Using one does not trigger the **Nature Prevails** Composure penalty: no Composure is lost and the "condom feels wrong"
     line is not shown. Other condoms keep the vanilla penalty unchanged.
   - Break checks and pregnancy checks use the vanilla logic; once a condom breaks, its fertility multiplier is not applied.
   - The pregnancy check box, encounter action menu (Wear / Offer to Lend), and shop all display condom names in the current language: Chinese prefers `cn_name` (无感™避孕套) and English prefers `name` (Zero-Feel™ Condom).

5. **Bilingual interface**
   When **ModI18N** is loaded, the interface is displayed in Chinese; when ModI18N is not loaded (for example, in the original English game),
   all panels, check boxes, and cheat options are automatically displayed in English.

6. **Automatic compatibility with CoT-PregnancyOverhaul**
   When **CoT-PregnancyOverhaul** has taken over `setup.Pregnancy`, this mod automatically switches to a
   read-only integration mode: it does not compete for vanilla instant checks or the ovulation-cycle model,
   the character panel shows Overhaul model expectations, and the check box displays the effective sperm
   injection and overnight-settlement conception result. Both load orders work; without Overhaul, the
   original behavior is fully preserved.

### Installation

1. Open the game (this mod was developed and tested against CourseOfTemptation-ModLoader-v0.8.5e-2.101.1).
2. Open the **Mod Manager** (the button in the lower-left corner; Ctrl+M / Alt+M may also work).
3. Select the archive CoT-PregnancyCheat-v1.3.0.zip and click **Add Sideloaded Mod**, then confirm the success message.
4. Click **Reload** to refresh the page and activate the mod.

Uninstall: remove the sideloaded mod in the Mod Manager, then reload.

### Usage

- Enable cheats first: Options → Difficulty → Cheat Mode → **Enable Cheats**.
- Open the Character panel: left **Character** button → bottom of the Essentials tab.
- Open the NPC panel: click an NPC's name in the passage text or People list → bottom of the View Person dialog.
- Buy Zero-Feel™ Condoms: visit Sticky Steve's → Condoms category → Zero-Feel™ Condoms
  (shown as 「无感™避孕套」 when ModI18N is loaded).
- Hide the check display: Options → **Cheat** → uncheck Pregnancy Debug.
  (This toggle is the save variable `$optpregrolldebug`; when unset it defaults to enabled.)
- When CoT-PregnancyOverhaul is installed as well, it has its own separate **Pregnancy Overhaul Debug**
  toggle (save variable `$optpregoverhauldebug`) for its physiology panel; the two toggles do not affect each other.

### Compatibility & Notes

- Only shown while **cheats are enabled**; the Character panel also requires pregnancy content to be enabled (the pregnancy-related options under Options → Content).
- The check display only covers **vaginal insemination** events, because the base game only calls the pregnancy check for those events; anal, oral, and external ejaculation do not produce a check.
- Apart from the new Zero-Feel™ Condoms themselves (85% break rate), this mod **does not change any probabilities**: it reproduces the base game's `setup.Pregnancy.will_become_pregnant` logic and `State.random()` consumption order exactly, and only records values for display.
- If another mod has already modified `will_become_pregnant`, this mod degrades to "delegate the call and only display the result" and does not override the other mod's logic.
- **Compatibility with CoT-PregnancyOverhaul** (detected automatically via `window.CoTPregnancyOverhaul`
  and markers such as `setup.Pregnancy.__cotPregOverhaulWrapped`):
  - Whether Cheat loads before or after Overhaul, both orders converge to the same read-only integration
    mode: Cheat no longer wraps/reproduces `will_become_pregnant` (leaving Overhaul's constant `false` and
    overnight settlement intact) and does not override Overhaul's `inseminated`. It only wraps the outer
    `inseminated` call to compare the sperm pool / last injection record, reading the effective sperm
    amount, condom barrier/break state, spermicide coating, and multiple-ejaculation multiplier, and
    listens to `initiate_pregnancy` to display conception after overnight settlement. Conception is only
    recorded when the receiver went from not-pregnant to pregnant and the pre-call Overhaul state contained
    live sperm from the matching donor plus a viable egg window. Unrelated background NPC conceptions from
    `simulate_npc_sex` are filtered out; only `PC`-related records or receivers/pairs observed live via
    `inseminated` in the current save are shown, avoiding spam and preventing PC notices from being evicted.
  - The Character and View Person panels use Overhaul's `fertility_today(pc, day, false)`,
    `getContraception`, `expectedCycleProbability`, and `is_fertile(donor, true)` APIs to compute model
    expectations. Condom ranges now iterate every condom in `setup.miscitems` and compute each with
    Overhaul's real batch model before taking `[min, max]`: initial batch
    `S0 = BASE_SPERM × donor factor × barrier × (spermicide ? SPERMICIDE_INITIAL_MULT : 1)`, daily survival
    `DAILY_SURVIVAL × (spermicide ? SPERMICIDE_DECAY_MULT : 1)`, batches below `MIN_SPERM` skipped, and
    egg-side `K_BASE × viability × ageFert × opt × factor`. This includes the spermicide initial ×0.5,
    the extra daily ×0.5 decay, and `MIN_SPERM` truncation (cycle day 12 lower bound is about 0.16%, not
    the previous barrier-only 0.61%).
  - The two UI layers and toggles are fully independent: panel classes/IDs use `.cot-pregcheat-*` and
    `.cot-pregov-*`, and toggle save variables are `$optpregrolldebug` and `$optpregoverhauldebug`.
    Repeated scans never overwrite or duplicate each other's panels. The Cheat check box and Overhaul's
    physiology card can be displayed at the same time.
  - **Zero-Feel™ Condoms** and the **Nature Prevails** exemption remain effective: Overhaul reads the
    condom's `fertilityMultiplier` (0.05) dynamically from `setup.miscitems` at injection time, and
    Cheat's `EncounterActs` condition patch still applies.
  - On slot switches / new games, Cheat primarily clears its in-memory pending/last check and live
    insemination-observation records through SugarCube's `Save.onLoad.add`, `:storyinit`, and
    `:enginerestart`, with `State.turns` rollback / `gameday` rollback as fallbacks. It does **not**
    clear pending merely because SugarCube's `Engine.play` deep-clones `State.variables` (changing the
    `V` reference) on every normal passage navigation. Overhaul's persistent state lives under
    `V.cotPregOverhaul` and follows the save.
  - Without Overhaul installed, this mod keeps its original `will_become_pregnant`/`inseminated` wrapping
    path and all original features.
- This mod wraps functions in `setup.Pregnancy` and listens to SugarCube's `:passagerender` event for the check display. The Nature Prevails exemption patches `EncounterActs` at runtime: it only appends a `_doer.condom isnot "zero-feel™ condom"` test to the existing condition, leaving the original penalty text, condom-break message, and pregnancy logic intact. The patch uses `Story.get("EncounterActs").element.textContent` (in SugarCube 2, `Passage.text` is a read-only getter) and is re-checked idempotently on `:storyready` / `:passageinit` / `:passagestart`, so it stays compatible with passages translated or replaced by ModI18N.
- If a game update changes the `#character-dialog` / `setup.Pregnancy` structure, the panels may stop appearing; the check wrapper detects the vanilla check line and automatically degrades to result-only display if detection fails.
- If a game update changes `EncounterActs` so that the Nature Prevails condition cannot be found, this mod leaves the passage untouched; the item, shop, and check-display features keep working.
- The script file starts with a defensive semicolon (`;`): ModLoader concatenates all mod scripts into a single `<script>`. If the previous mod's script is missing a trailing semicolon (for example, `wihscript.js` in WhoIsHere 1.0.0) and the next statement starts with `(`, the browser reports "(intermediate value)(...) is not a function" and aborts the entire story script. This mod guards against that and can coexist with WhoIsHere normally.

### Changelog

- dev (unreleased): Added automatic compatibility with CoT-PregnancyOverhaul v1.0.0 (both load orders
  converge to a read-only integration mode; model-aware panels; sperm injection and overnight-settlement
  conception display; coexistence of both panels/toggles; slot-switch pending cleanup). Behavior without
  Overhaul is unchanged.
- v1.3.0: Added Zero-Feel™ Condoms to Sticky Steve's (main stats match Ultra Thin Condoms, 85% break rate); using one exempts the wearer from the Nature Prevails Composure penalty while other condoms keep the vanilla penalty; added localized names/descriptions via `cn_name` and test coverage; the pregnancy check box and encounter action menu (Wear / Offer to Lend) now display condom names in the current language (Chinese prefers `cn_name`, English prefers `name`); switched license to MITNC-1.1.
- v1.2.0: Implemented a bilingual interface: Chinese when ModI18N is loaded, English otherwise; also supports the Chinese "作弊开关" option label produced by ModI18N.
- v1.1.1: Added the MIT License (LICENSE is distributed with the mod archive).
- v1.1.0: Added pregnancy chance display to the View Person (NPC info) panel.
- v1.0.1: Added a leading defensive semicolon to the script, fixing ASI parsing conflicts when concatenated with mods such as WhoIsHere 1.0.0 whose scripts lack a trailing semicolon (symptoms: browser error pop-up and the entire story script halting).
- v1.0.0: Initial release.

### File Structure

```
.github/workflows/ci.yml      # CI: runs unit tests and builds the mod archive
.github/workflows/release.yml # CD: verifies the tag version, tests, packages, and publishes a GitHub Release
boot.json
README.md
package.json                  # Test dependencies and npm scripts (not packaged in the mod)
scripts/package.py            # Builds dist/CoT-PregnancyCheat-v<version>.zip from the boot.json file lists
src/pregnancy-cheat.js        # Main mod logic
style/pregnancy-cheat.css     # Styles
test/                         # Development-time tests (not packaged in the mod)
```

### Development & CI/CD

Run tests and packaging locally:

```bash
npm ci
npm test
npm run package   # requires python3; outputs dist/CoT-PregnancyCheat-v<version>.zip
```

GitHub Actions workflows (under `.github/workflows/`):

- **CI** (`ci.yml`): on pushes to `master`, pull requests, or manual triggers, runs unit tests on Node 22/24 and builds the mod archive from the file lists declared in `boot.json`, uploading it as a build artifact.
- **Release** (`release.yml`): when a tag such as `v1.3.0` is pushed (or a tag is specified manually), runs tests first, verifies the tag matches `version` in `boot.json`, then packages the mod and creates a GitHub Release with `CoT-PregnancyCheat-v<version>.zip` attached.

When releasing a new version, update `boot.json` (as well as the version in `package.json` and `README.md`) first, commit, then create and push the tag, for example: `git tag v1.3.0 && git push origin v1.3.0`.

### Developer Interface

After loading, you can debug from the browser console:

```js
window.COTPregCheat.version          // '1.3.0'
window.COTPregCheat.shouldShowRoll() // whether the check should currently be shown
window.COTPregCheat.state.mode        // 'vanilla' (standalone) or 'overhaul' (Overhaul integration)
window.COTPregCheat.buildPanelHtml() // builds the Character panel HTML
window.COTPregCheat.state            // internal state (pending / lastRoll / content, etc.)
window.COTPregCheat.isOverhaulActive() // whether the read-only CoT-PregnancyOverhaul integration is active
window.COTPregCheat.zeroFeelCondomKey // 'zero-feel™ condom'
window.COTPregCheat.ensureContent()   // manually run item/shop/EncounterActs injection
window.COTPregCheat.patchNaturePrevailsExemption() // re-check and patch EncounterActs
```

### License

This project (the mod's code, styles, documentation, and archive) is licensed under the **MIT + No Capture License (`MITNC-1.1`)** (`LicenseRef-MITNC-1.1`, source-available); see [LICENSE](LICENSE).

> Note: This mod does not include or license the Course of Temptation game itself or its assets;
> copyright in the game belongs to its original author. Third-party mods such as `WhoIsHere` are not part of this project.
