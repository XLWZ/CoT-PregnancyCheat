# CoT 怀孕概率作弊（CoT Pregnancy Cheat）

[![CI](https://github.com/XLWZ/CoT-PregnancyCheat/actions/workflows/ci.yml/badge.svg)](https://github.com/XLWZ/CoT-PregnancyCheat/actions/workflows/ci.yml)

面向 **Course of Temptation**（SugarCube 2 + ModLoader）的小型作弊向 Mod。

开启作弊（Options → Difficulty → **Enable Cheats**）后：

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

## 安装

1. 打开游戏（本 Mod 基于 CourseOfTemptation-ModLoader-v0.8.5e-2.101.1 开发与测试）。
2. 打开 **Mod 管理器**（界面左下角的按钮；也可尝试 Ctrl+M / Alt+M）。
3. 选择压缩包 CoT-PregnancyCheat-v1.1.1.zip，点击 **添加旁加载Mod**，确认结果提示成功。
4. 点击 **重新载入** 刷新页面，使 Mod 生效。

卸载：在 Mod 管理器中移除该旁加载 Mod，然后重新载入。

## 使用

- 先开启作弊：Options → Difficulty → Cheat Mode → **Enable Cheats**。
- 打开人物面板：左侧 **Character** 按钮 → Essentials 页底部。
- 打开 NPC 面板：在正文/People 列表中点击 NPC 名字 → View Person 对话框底部。
- 关闭判定显示：Options → **Cheat** → Pregnancy Debug 取消勾选。
  （该开关是存档变量 $optpregrolldebug，未设置时默认开启。）

## 兼容性与说明

- 仅在**开启作弊**时显示；人物面板还需要开启怀孕内容（Options → Content 中的 pregnancy 相关选项）。
- 判定显示只针对**阴道内射**事件，因为原版只在这些事件中调用怀孕判定；肛交、口交、外射等不会产生判定。
- 本 Mod **不改变任何概率**：它完全复刻原版 setup.Pregnancy.will_become_pregnant
  的判定逻辑与 State.random() 消耗顺序，只把数值记录下来用于显示。
- 如果检测到其他 Mod 已经改写了 will_become_pregnant，本 Mod 会退化为
  「代理调用 + 只显示结果」，不会强行覆盖对方的判定逻辑。
- 本 Mod 通过包装 setup.Pregnancy 的相关函数并监听 SugarCube 的
  :passagerender 事件工作，不改写任何 Passage，理论上兼容绝大多数 Mod。
- 若游戏版本更新导致 #character-dialog / setup.Pregnancy 结构变化，面板可能不再显示；
  判定包装使用原版判定行特征检测，失败时会自动退化为只显示结果。
- 脚本文件以防御性分号（;）开头：ModLoader 会把所有 Mod 脚本首尾拼接到同一个
  <script> 中，若前一个 Mod 的脚本末尾漏写分号（例如 WhoIsHere 1.0.0 的
  wihscript.js），拼接到以 ( 开头的语句时浏览器会报
  “(intermediate value)(...) is not a function” 并中断整段剧情脚本。
  本 Mod 已对此做防御，可与 WhoIsHere 正常共存。

## 更新记录

- v1.1.1：添加 MIT 许可证（LICENSE 随 Mod 压缩包分发）。
- v1.1.0：新增 View Person（NPC 人物信息面板）的怀孕概率显示。
- v1.0.1：增加脚本前置防御性分号，修复与 WhoIsHere 1.0.0 等“脚本末尾缺少分号”
  的 Mod 拼接时的 ASI 解析冲突（表现为浏览器弹窗报错、整段剧情脚本中断）。
- v1.0.0：首个版本。

## 文件结构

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

## 开发与 CI/CD

本地运行测试与打包：

```bash
npm ci
npm test
npm run package   # 需要 python3；输出 dist/CoT-PregnancyCheat-v<版本>.zip
```

GitHub Actions 工作流（位于 `.github/workflows/`）：

- **CI**（`ci.yml`）：推送到 `master`、提交 Pull Request 或手动触发时，在 Node 22/24 上运行单元测试，并按 `boot.json` 声明的文件列表构建 Mod 压缩包，作为构建产物上传。
- **Release**（`release.yml`）：推送形如 `v1.1.1` 的标签（或手动指定标签）时，先运行测试，校验标签与 `boot.json` 中的 `version` 一致，再打包并创建 GitHub Release，附带 `CoT-PregnancyCheat-v<版本>.zip`。

发布新版本时，先同步更新 `boot.json`（以及 `package.json`、`README.md` 中的版本号），提交后创建并推送标签，例如：`git tag v1.1.1 && git push origin v1.1.1`。

## 开发者接口

加载后可通过浏览器控制台调试：

```js
window.COTPregCheat.version          // '1.1.1'
window.COTPregCheat.shouldShowRoll() // 当前是否应显示判定
window.COTPregCheat.buildPanelHtml() // 生成人物面板 HTML
window.COTPregCheat.state            // 内部状态（pending / lastRoll 等）
```

## 许可证

本项目（Mod 的代码、样式、文档与压缩包）采用 **MIT License**，详见 [LICENSE](LICENSE)。

> 注意：本 Mod 不包含、也不授权《Course of Temptation》游戏本体及其素材；
> 游戏本体版权归其原作者所有。`WhoIsHere` 等第三方 Mod 亦不属于本项目。
