# taste-kit

Taste 人味配置包（`taste-v1`）的规范、转换器、DSH 插件与 Coo 侧 Cortico World 扩展。

- 规范：[SPEC.md](SPEC.md)（规范性文档，MUST/SHOULD/MAY 与 23 条校验规则）
- 核心：`lib/taste/`（纯 ESM，无依赖；zip 读写自己实现）
- CLI：`bin/taste.js`
- DSH 插件：`lib/index.js`（宿主半边）+ `lib/client.js`（客户端半边）
- Coo 扩展：`coo/cortico-world-taste/`

## 快速开始

```sh
# 生成
node bin/taste.js generate fixtures/req.json -o demo.zip

# 校验 / 概览
node bin/taste.js validate demo.zip
node bin/taste.js inspect demo.zip

# 转换：flos 四件套、旧人味包、散装提示词/语料/角色卡
node bin/taste.js import /path/to/flos-taste -o converted.zip --report converted.report.json

# 从人味运行配置导出（口风只输出统计）
node bin/taste.js export /path/to/humanlike -o exported.zip

# 按场合拼装
node bin/taste.js compose demo.zip --scene group --state state.json
```

转换会同时产出报告：来源 → 落点映射、冲突表（同一对象一禁一允）、提示。

## DSH 插件

`package.json` 的 `dsh.client` 声明了 web 客户端半边。宿主半边注册 5 个工具（`taste_validate`、`taste_inspect`、`taste_convert`、`taste_generate`、`taste_export`）和只读路由 `GET /taste`，客户端半边注册一个 `settings.section` 设置卡。

安装到 DSH（会改运行实例的插件树，先确认）：

```sh
dsh plugin add E:/Users/54301/Downloads/taste-kit
```

## Coo 侧 World 扩展

`coo/cortico-world-taste/` 是 Cortico World 扩展，与核心共用 `lib/taste`，所以要从 taste-kit 里链接安装，不能单独拷走。它把拼装结果作为 `{{taste.block}}` 等提示词变量交给模板，并提供导入/导出/校验/拼装工具。详见其 README。

## 测试

```sh
node --test test/*.test.js
```

覆盖：zip 往返与确定性、23 条校验规则的代表项、场景拼装与占位符、四类来源转换、插件契约、Coo World 形状与工具。

## 目录

```
SPEC.md                 规范
bin/taste.js            CLI
lib/index.js            DSH 插件宿主半边
lib/client.js           DSH 插件客户端半边
lib/taste/              核心（模型、校验、拼装、生成、导出、导入适配器）
coo/cortico-world-taste Cortico World 扩展（Coo 侧）
test/                   node --test
fixtures/               最小 flos 四件套、人味数据、角色卡、需求
```
