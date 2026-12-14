# 测试说明

本目录仅用于开发期自测，不会被打包进 Mod 压缩包。

## 单元测试（jsdom）

需要 Node.js 以及 jsdom、jQuery（3.x）。例如：

```bash
mkdir -p .testdeps && cd .testdeps
npm init -y
npm install jsdom jquery@3.7.1
```

然后运行：

```bash
COT_TEST_DEPS=/path/to/node_modules node mods/CoT-PregnancyCheat/test/run-tests.mjs
```

覆盖内容：原版判定随机数消耗一致性、判定框内容、开关/作弊门控、无需判定原因、
人物面板数值、DOM 注入与重渲染、作弊选项写回、与其他 Mod 改写判定时的退化行为。

## 真实游戏集成验证

开发期还使用无头 Chromium（CDP）加载真实游戏，通过 `window.modDataValueZipList`
注入本 Mod 压缩包，验证：Mod 被 ModLoader 正常加载、包装函数安装、人物面板注入、
`Engine.play` 触发 `:passagerender` 后判定框显示、作弊开关写回存档变量。
