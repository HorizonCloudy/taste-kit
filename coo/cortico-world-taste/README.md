# Taste · 人味配置包（Cortico World）

把 TASTE.zip 管进 Coo：导入、校验、拼装、导出，并把结果作为提示词变量交给模板。

这是 `taste-kit` 的一部分，**与核心共用代码**（`../../lib/taste`），所以只能从 taste-kit 里链接安装，不能把这个目录单独拷走。

## 安装

在 Cortico 的扩展工作区里链接本目录（保留 taste-kit 的目录结构，把 `<taste-kit>` 换成你的实际路径）：

```sh
pnpm add --offline --ignore-scripts "file:<taste-kit>/coo/cortico-world-taste"
```

重启 Coo，在「World 总览」加载「Taste · 人味配置包」。

## 配置

```json
{
  "worlds": {
    "taste": {
      "enabled": true,
      "packageName": "问问-基础人味",
      "scene": "private",
      "stateJson": "{\"nickname\":\"小满\",\"scene\":\"私聊\"}"
    }
  }
}
```

提示词模板里引用 `{{taste.block}}`（另有 `{{taste.package}}`、`{{taste.chars}}`、`{{taste.error}}`）。

## 工具

| 工具 | 作用 |
| --- | --- |
| `taste_validate` | 按 taste-v1 规范校验一个 TASTE.zip |
| `taste_inspect` | 逐段概览：字数、常驻/场景、透明字段、删除方式 |
| `taste_import` | 导入 TASTE.zip，或把 flos 四件套 / 旧人味包 / 散装语料转换后入库 |
| `taste_export` | 从 `humanlike/` 数据目录导出 Taste 包（口风只统计） |
| `taste_compose` | 按场合拼装当前包，返回提示词文本 |

## 数据与边界

- 包仓库在 `<dataDir>/taste/packages/*.zip`；删除即撤销。
- 不写 `humanlike/` 数据目录，只读。
- 不联网：转换与拼装全在本地。
- 口风样本不会被复制：导出只写聚合统计，voice 段需人工原创例句。
