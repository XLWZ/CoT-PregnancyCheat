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

## 真实游戏集成验证

开发期还使用无头 Chromium（CDP）加载真实游戏，通过 `window.modDataValueZipList`
注入本 Mod 压缩包，验证：Mod 被 ModLoader 正常加载、包装函数安装、人物面板注入、
`Engine.play` 触发 `:passagerender` 后判定框显示、作弊开关写回存档变量。
v1.3.0 起另在英文原版与加载 ModI18N 两种环境下验证：新避孕套与商店条目注入、
中文名称/描述、`EncounterActs` 条件修补以及原版中文惩罚/破套文本保留。
