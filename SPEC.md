# Taste 包规范 v1（TASTE.zip）

- 状态：规范（normative）
- 标识：`taste-v1`
- 适用范围：可导入、可审查、可撤销的「人味」配置包
- 关键词：**必须**（MUST）、**不得**（MUST NOT）、**应当**（SHOULD）、**不应当**（SHOULD NOT）、**可以**（MAY），含义按 RFC 2119。

## 1. 范围与术语

Taste 包是一份纯文本配置包，用来让 AI 助手说话像一个具体的人，而不是客服。它不锁定模型，不携带训练语料，不写隐藏状态。

- **包**：一个 zip 文件，扩展名建议 `.zip`，根目录直接包含 `manifest.json`。
- **段（segment）**：manifest 声明的一份文件及其加载方式（常驻或按场景）。
- **场景（scene）**：`group`、`private`、`work` 三者之一。
- **字**：Unicode 码点（code point）计数，换行算一个字。
- **字节**：UTF-8 编码后的字节数。

## 2. 一致性

一个包满足以下条件时是**一致的**：结构符合第 3 节，文件符合第 4 节，manifest 符合第 5 节，预算符合第 6 节，且不存在第 11 节中任意一条 `error` 级问题。`warning` 级问题不破坏一致性，但导入方**应当**展示给用户。

## 3. 包结构

```
TASTE.zip
├── manifest.json          # 必须，且位于根目录
├── identity.md            # 必须
├── rules/
│   ├── style.md           # 必须
│   ├── questions.md       # 必须
│   ├── facts.md           # 必须
│   └── boundaries.md      # 必须
├── voice/
│   ├── group.md           # 建议
│   ├── private.md         # 建议
│   └── work.md            # 建议
├── state/
│   └── template.md        # 必须
├── references/
│   └── index.md           # 必须
└── README.md              # 必须（给人看）
```

- 包**必须**是 zip，**不得**加密，**不得**含可执行文件。
- 除 `manifest.json`、`README.md`、`references/index.md` 外的每个文件**应当**被 manifest 声明为段；未声明的文件不参与拼装（T-023）。
- 路径**必须**使用 `/` 分隔且为相对路径；**不得**包含 `..` 段。

## 4. 文件规格

### 4.1 identity.md

- 内容：她是谁、怎么自称、和用户是什么关系。
- 上限：**不超过 200 字**（T-011）。
- **只写事实**，不堆形容词。禁止「温柔而强大」这类无法判定的描述。

### 4.2 rules/*.md

四份都必须存在，职责固定：

| 文件 | 管什么 |
| --- | --- |
| style.md | 语气禁令与要求 |
| questions.md | 提问纪律 |
| facts.md | 事实与来源纪律（没做过不说成亲历、计划不等于完成） |
| boundaries.md | 边界与停止（对方说停就停） |

- 每份**不超过 1024 字节**（T-012）。
- **一条一行**，以动词开头，能判对错（T-016 为启发式警告）。
- **不得**出现「自然一点」「有温度」「更像人」这类只给形容词、无法判定的要求。

### 4.3 voice/*.md

- 分场合的真实短句样本，**只校准节奏**，不加评注。
- 每份**应当**包含 **10–15 句**（T-013）。
- 样本**必须原创**：**不得**照抄聊天记录、他人原文或语料库原文。转换器只输出统计与检索建议，不复制原句。
- 每份**不超过 2048 字节**。

### 4.4 state/template.md

- 本轮状态的骨架，用 `{{占位符}}` 表示要填的字段。
- 上限：**不超过 300 字**（T-014），且**必须**至少包含一个占位符。
- 每轮填完后拼在输入最末（T-020）。

### 4.5 references/index.md

- 大语料**不得**打包体。这里只写「文件在哪、怎么按关键词取」。
- 建议格式：每行 `- <相对或外部定位> · <内容> · <检索方式>（如按标题 grep / 关键词）`。
- **不得**内联大段语料正文（T-021）。

### 4.6 README.md

给人看：这是什么、怎么用、怎么删。**应当**写明删除方式。

## 5. manifest.json

```json
{
  "format": "taste-v1",
  "name": "问问·基础人味",
  "version": "1.0.0",
  "author": "",
  "compatible": ["any-chat-model"],
  "segments": [
    { "file": "identity.md", "always": true, "maxBytes": 600 },
    { "file": "rules/style.md", "always": true, "maxBytes": 1024 },
    { "file": "voice/group.md", "scene": "group", "maxBytes": 2048 },
    { "file": "state/template.md", "always": true, "maxBytes": 300 }
  ],
  "transparency": {
    "extraModelCalls": false,
    "network": false,
    "stores": ["无"],
    "delete": "删掉 TASTE.zip 导入目录即可完全移除"
  }
}
```

字段：

| 字段 | 要求 |
| --- | --- |
| `format` | **必须**等于 `taste-v1`（T-002） |
| `name` | 非空字符串（T-003） |
| `version` | 语义化版本 `MAJOR.MINOR.PATCH`（T-003） |
| `author` | 可选 |
| `compatible` | 可选，字符串数组 |
| `segments` | 非空数组，按拼装顺序排列 |
| `segments[].file` | 包内相对路径，**必须**存在（T-004），**不得**重复（T-005） |
| `segments[].always` | 与 `scene` **恰好二选一**（T-006） |
| `segments[].scene` | `group` / `private` / `work`（T-007） |
| `segments[].maxBytes` | 正整数，文件字节数**不得超过**它（T-008、T-009） |
| `transparency.extraModelCalls` | **必须**是布尔 |
| `transparency.network` | **必须**是布尔 |
| `transparency.stores` | **必须**是字符串数组 |
| `transparency.delete` | **必须**是非空字符串 |

- `state/template.md` **必须**是最后一个段且为 `always`（T-020）。
- 未在 `segments` 中声明的文件**不参与拼装**。

## 6. 预算与计数

- 所有 `always` 段的正文合计 **不超过 3500 字**（T-010）。这是硬上限，超出即不一致。
- 单文件上限见第 4 节与 manifest 的 `maxBytes`；两者同时生效，取更严格者。
- 计数口径：字数按 Unicode 码点；字节按 UTF-8。实现**不得**用 UTF-16 长度代替码点数。

## 7. 拼装

给定场景 `s` 与状态对象 `st`，渲染顺序：

1. 按 `segments` 的声明顺序遍历。
2. `always` 段始终加入；`scene` 段仅当等于 `s` 时加入。
3. `state/template.md` 最后加入；把 `{{key}}` 替换为 `st[key]`。未提供的占位符替换为空串并报告。
4. 各段之间以两个换行（`\n\n`）连接。

渲染结果**不包含** `references/index.md` 与 `README.md`。

## 8. 安全、隐私与撤销

- 包**必须**是纯文本；**不得**含二进制、脚本、本机绝对路径（T-017）、凭据或密钥（T-018）。
- 包内容**不得**被执行，只作为提示词文本。
- 包**不得**写入包外状态；导入方如需缓存，**应当**写在可删除的导入目录中。
- **删除即撤销**：删除导入目录后不留下任何生效配置。
- `transparency` **必须**如实填写：是否额外调用模型、是否联网、存了什么、怎么删。

## 9. 转换（C）

把其他格式转成 Taste 包时：

1. **先归类**：常驻规则 → `rules/`；风格例句 → `voice/`（仅当原创）；长语料 → `references/index.md` 索引，不打包体；身份事实 → `identity.md`；本轮状态 → `state/template.md`。
2. **去重**：同一意思只留一条；两条都留着就合并，并在报告里记「合并」。
3. **去专有**：原包的称呼、世界观、他人身份设定一律剥掉，换成通用表述。
4. **冲突如实标出**：两条规则互相矛盾时，列一张冲突表（两边原文摘要 + 来源 + 建议），**不得**偷偷二选一。
5. **对照表**：转换完给出「来源文件 → 落到哪个 Taste 文件」，以及每条内容的处置（保留 / 合并 / 移到 references / 丢弃及原因）。

转换结果**必须**通过第 11 节的全部 `error` 级校验。

## 10. 导入与导出（B）

导入：

- 读 `manifest.json`，逐段报告：占多少字/字节、常驻还是按场景、是否联网或存储。
- 展示 `transparency` 四项。
- 展示所有 `warning` 级校验结果。

导出：

- 把当前生效的配置反向打包成 Taste 包。
- `transparency` 按实际情况填写：额外模型调用、联网、存储位置、删除方式。
- 口风样本**不得**从真实聊天记录复制；导出器只输出统计和人工例句，缺原创样本时留待人工补写并报告。

## 11. 校验规则

| 编号 | 级别 | 规则 |
| --- | --- | --- |
| T-001 | error | zip 无法读取，或根目录缺少 manifest.json |
| T-002 | error | `format` 不是 `taste-v1` |
| T-003 | error | `name` 为空或 `version` 不是语义化版本 |
| T-004 | error | 段引用的文件不在包内 |
| T-005 | error | 同一文件被重复声明 |
| T-006 | error | 段没有恰好二选一的 `always` / `scene` |
| T-007 | error | `scene` 不在 group/private/work 中 |
| T-008 | error | `maxBytes` 不是正整数 |
| T-009 | error | 文件字节数超过 `maxBytes` |
| T-010 | error | always 段合计超过 3500 字 |
| T-011 | error | identity.md 超过 200 字 |
| T-012 | error | rules 文件超过 1024 字节 |
| T-013 | warning | voice 文件句数不在 10–15 |
| T-014 | error | state/template.md 超过 300 字或没有占位符 |
| T-015 | error | transparency 缺字段或类型错误 |
| T-016 | warning | 规则行疑似不可判对错（纯形容词要求） |
| T-017 | error | 文本含本机绝对路径 |
| T-018 | error | 文本疑似含凭据/密钥 |
| T-019 | error | 非 UTF-8 文本或二进制内容 |
| T-020 | error | state/template.md 不是最后一个段或不是 always |
| T-021 | warning | references/index.md 疑似内联大段语料 |
| T-022 | warning | 缺少 README.md |
| T-023 | warning | 包内有未声明的文件 |

## 12. 兼容来源

转换器**应当**至少支持：

| 来源 | 识别方式 | 主要去向 |
| --- | --- | --- |
| flos 四件套 | 目录含 `CONSTITUTION.md`、`RUNTIME_PROTOCOLS.md`、`B表达参考.md`、`对话语感参考.md` | 常驻规则 → rules；协议 → references 索引；语感语料 → references（不打包体） |
| 旧人味包 / 运行数据 | 含 `voice.json`、`custom.json`、`affinity.json` 等 | 身份与规则 → identity/rules；状态 → state 模板；只输出聚合统计，不搬原文 |
| 散装提示词 + 语料 | `.md` `.txt` `.json` `.jsonl` `.csv` | 按内容分类 |
| 角色卡 | Character Card V1/V2（JSON 或 PNG 的 tEXt/iTXt） | 人设 → identity/rules；示例对话 → voice（需原创化）或 references |
| 世界书 | SillyTavern World Info / Lorebook JSON | references/index.md |

无法识别的内容**必须**原样报告并跳过，不得静默丢弃。

## 13. 附录

### A. 最小合法包

```
manifest.json
identity.md
rules/style.md rules/questions.md rules/facts.md rules/boundaries.md
state/template.md
references/index.md
README.md
```

`voice/*.md` 可以缺省，但会失去按场景的节奏校准。

### B. 反例

- 几千字的人格散文：不可审查、不可复用。
- 把训练语料打包进去：体积大、授权不清。
- 规则写成诗：无法判断是否遵守。
- 把聊天原文直接当口风样本：侵犯隐私且违反原创要求。
