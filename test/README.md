# 测试说明

本目录仅用于开发期自测，不会被打包进 Mod 压缩包。

## 单元测试（jsdom）

需要 Node.js 22.22.2+ 或 24.15+（jsdom 31 的要求）以及 jsdom、jQuery（3.x）。

在 Mod 项目根目录安装依赖并运行：

```bash
npm ci
npm test
```

也可以继续使用外部依赖目录（例如把依赖装在 `.testdeps` 中）：

```bash
COT_TEST_DEPS=/path/to/node_modules node test/run-tests.mjs
```

覆盖内容：原版判定随机数消耗一致性、判定框内容、开关/作弊门控、无需判定原因、
人物面板数值、DOM 注入与重渲染、作弊选项写回、与其他 Mod 改写判定时的退化行为，
未加载 ModI18N 时的英文默认界面与加载 ModI18N 时的中文界面；
以及「无感™避孕套」的注册数值、中英文名称/描述、Sticky Steve 商店上架与幂等、
`EncounterActs` 的「自然至上」自控惩罚豁免（英文原版与 ModI18N 中文文本、
破套/未破套、其他避孕套保持原版惩罚、延迟覆盖后重新修补）、判定框与动作菜单的
避孕套名称本地化（中文优先 cn_name、英文优先 name、字段缺失时回退）、
`available_acts`/`act_name_for`/`do_act` 动作名解析联动，以及怀孕判定回归。

### CoT-PregnancyOverhaul 兼容性测试

`test/overhaul-mock.mjs` 是高保真 Overhaul 模拟器（自包含、CI 无兄弟仓库时也可运行）。
测试套件对「Cheat 先加载 / Overhaul 先加载」两种顺序分别验证：

- Cheat 收敛到只读 overhaul 集成模式（`state.mode === 'overhaul'`），
  `will_become_pregnant` 保持 Overhaul 的恒 false，`inseminated`/`initiate_pregnancy`
  外层观察包装只读记录结果；
- 人物面板受孕率、避孕套区间（真实精子批次模型，杀精套下界 0.16%、上界 1.8%）
  与供体生育因子与 Overhaul 模型 API 一致；
- 无感™避孕套被 Overhaul 动态读取（注入 5 有效精子量），`EncounterActs` 的
  Nature Prevails 豁免仍生效；
- 内射不即时怀孕、判定框显示注入量/避孕套/不即时判定，换日结算受孕后显示结算供体；
- 两个 Mod 的人物/NPC 面板、作弊开关行、开关存档变量互相独立，重复扫描不重复注入；
- 切档通过 `Save.onLoad` 后 Overhaul 状态随存档切换、现场内射观测记录清空，
  Cheat 面板仍为模型模式；
- 英文（未加载 ModI18N）界面同样正常；全程无 `console.error`/`warn`。

边界回归覆盖（模拟器与真实源码各跑两种顺序）：

- **SugarCube 存档语义**：每次 `Engine.play` 克隆 `V`（引用变化）不会误清链接回调入队的
  判定框；`Save.onLoad` 切档清空 pending；`:storyinit`/`:enginerestart` 清理；
  无 `Save`/`State.turns` 的极简沙盒中克隆 `V` 不误清；`State.turns` 倒退与
  `gameday` 倒退作为回档兜底；
- **NPC 面板与避孕标签**：`buildNpcPanelHtml` 模型数值、N1 文案；口服药漏服 0/1/2+、
  PC 埋植、PC IUD、NPC LARC、紧急避孕 `suppressUntil`/`hostileUntil`；
- **判定框边界**：未注入有效精子（结扎）、普通套破套（全量、不套阻隔）与杀精套破套
  （仍 ×0.5 初始杀精并标记）、`orgasms=2/3` 衰减 ×0.75/×0.55、同日同供体合并、
  多供体批次；
- **受孕识别过滤**：非 Overhaul 结算直接调用 `initiate_pregnancy` 不误报、已孕调用
  不误报、9 名后台 NPC 换日受孕与 `simulate_npc_sex` 后台受孕不刷判定框、8 条现场
  NPC 注入记录占满队列后 PC 自身受孕记录仍保留；
- **第三方包装与延迟初始化**：外层再包一层后重入守卫只入队一次、重复 `scan()` 不继续
  套壳；`setup.Pregnancy` 延迟就绪后经 `:storyready`/`:passageinit` 对账收敛；
- **m2 兼容**：`is_fertile(donor,true)` 返回布尔 `false` 时因子为 `0`；
  Overhaul API 不可用时 `pcToNpc` 回退使用 `pcDon × fert`。

当兄弟仓库 `../CoT-PregnancyOverhaul/src/pregnancy-overhaul.js` 存在时，测试还会
直接加载真实 Overhaul v1.0.0 源码按同样两种顺序再跑一遍；不存在时仅以模拟器覆盖。
未安装 Overhaul 的原版模式与原有 255 项测试也会一并运行。

## 真实游戏集成验证

开发期还使用无头 Chromium（CDP）加载真实游戏，通过 `window.modDataValueZipList`
注入本 Mod 压缩包，验证：Mod 被 ModLoader 正常加载、包装函数安装、人物面板注入、
`Engine.play` 触发 `:passagerender` 后判定框显示、作弊开关写回存档变量。
v1.3.0 起另在英文原版与加载 ModI18N 两种环境下验证：新避孕套与商店条目注入、
中文名称/描述、`EncounterActs` 条件修补以及原版中文惩罚/破套文本保留。
