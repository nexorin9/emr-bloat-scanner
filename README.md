# EMR Bloat Scanner - 病历冗余度扫描仪

**EMR Bloat Scanner** 是一个专门用于检测电子病历（EMR）中过度书写行为的工具。它能够识别复制粘贴、模板滥用、无效重复等冗余内容，生成详细的冗余度报告并提供精简建议。

## 功能特点

- **多格式支持**：支持 PDF、HTML、TXT 等常见病历格式
- **精确检测**：识别完全重复和近似重复的文本段落
- **语义分析**：可选的 LLM 语义级重复检测
- **模板识别**：检测常见的病历模板使用模式
- **智能报告**：生成结构化的 JSON 和 HTML 格式报告
- **CLI 工具**：命令行界面，便于集成到工作流中
- **LLM 辅助**：可选的 LLM 集成，提供智能精简建议
- **批量处理**：支持大规模病历批量扫描
- **性能优化**：支持并行处理和速率限制

## 安装

```bash
cd emr-bloat-scanner
npm install
npm run build
```

## 快速开始

### 5 分钟上手

```bash
# 扫描单个文件
npm run start -- scan -i data/examples/normal.txt -o result.json

# 批量扫描目录
npm run start -- scan -i data/examples/ -o report.html

# 交互式帮助
npm run start -- --help
```

更多示例请参阅 [快速开始教程](./docs/quick-start.md)。

## 使用方法

### 基础用法

```bash
# 扫描单个文件
npm run start -- scan -i patient_record.pdf -o report.json

# 批量扫描目录
npm run start -- scan -i /path/to/records/ -o report.html

# 使用自定义规则
npm run start -- scan -i record.txt -r custom-rules.yaml

# 调整阈值（0-100）
npm run start -- scan -i record.pdf -t 80

# 启用 LLM 辅助分析
npm run start -- scan -i record.pdf --include-llm
```

### scan 命令选项

| 选项 | 说明 | 默认值 |
|------|------|--------|
| `-i, --input <path>` | **必需** 输入文件或目录路径 | - |
| `-o, --output <path>` | 输出报告文件路径 | - |
| `-r, --rules <path>` | 自定义规则文件路径 | - |
| `-c, --config <path>` | 配置文件路径 | - |
| `-t, --threshold <number>` | 冗余度阈值 (0-100) | 70 |
| `--include-llm` | 启用 LLM 辅助分析 | false |
| `--debug` | 启用调试模式 | false |
| `--verbose` | 启用详细输出模式 | false |
| `--parallel` | 启用并行处理 | true |
| `--serial` | 禁用并行，顺序处理 | false |
| `--max-concurrency <number>` | 最大并发数 | 4 |
| `--rate-limit <number>` | 速率限制（文件/秒） | 0 |
| `--no-progress` | 禁用进度显示 | false |

完整命令参考请参阅 [CLI 命令参考](./docs/cli-reference.md)。

### 配置文件

可以创建 `.bloat-scanner.yaml` 配置文件设置默认参数：

```yaml
settings:
  defaultThreshold: 70
  verbose: false
  enableLLM: false

fileProcessing:
  maxConcurrency: 4

detection:
  exactDuplicate:
    enabled: true
    minLength: 50
    threshold: 100
    action: highlight
```

详细配置说明请参阅 [配置说明](./docs/configuration.md)。

### config 命令

```bash
# 输出配置模板
npm run start -- config init

# 显示当前配置
npm run start -- config show

# 验证配置文件
npm run start -- config validate -c .bloat-scanner.yaml
```

## 输出示例

报告包含：

- **总体统计**：冗余度评分、重复段落数量
- **详细列表**：每个重复项的源、目标、相似度
- **风险评估**：临床风险等级（低/中/高/严重）
- **精简建议**：LLM 生成的优化建议

### 风险等级

| 等级 | 说明 | 条件 |
|------|------|------|
| `low` | 低风险 | 冗余度 < 30% |
| `medium` | 中风险 | 冗余度 30-60% |
| `high` | 高风险 | 冗余度 60-80% |
| `critical` | 严重风险 | 冗余度 > 80% |

### CLI 输出示例

**扫描命令执行：**

```
$ npm run start -- scan -i data/examples/severe_bloat.pdf.txt -o result.html

  EMR Bloat Scanner v1.0.0
  ========================

  [INFO] 正在扫描文件: data/examples/severe_bloat.pdf.txt
  [INFO] 解析文件...
  [INFO] 检测重复内容...
  [INFO] 生成报告...

  处理完成！
  =============
  文件: severe_bloat.pdf.txt
  字符数: 15,680
  冗余度: 68.5% [███████████████████████░░░░░░░░] HIGH
  风险等级: high

  重复统计:
    精确匹配: 12 处 (3,420 字符)
    近似匹配: 8 处 (2,156 字符)
    模板使用: 45.2%

  报告已保存至: result.html
```

**进度条显示：**

```
$ npm run start -- scan -i ./records/ --max-concurrency 4

  EMR Bloat Scanner v1.0.0
  ========================

  [1/4] ████████████░░░░░░░░░░░░░  扫描中: record_001.pdf
  [2/4] ██████████████████████░░░  扫描中: record_002.html
  [3/4] ██████████████████████████  扫描中: record_003.txt
  [4/4] ██████████████████████████  完成: record_004.pdf

  吞吐量: 12.5 文件/秒
  总耗时: 0.32 秒
```

**HTML 报告预览：**

```
┌─────────────────────────────────────────────────────────┐
│  EMR Bloat Scanner - 病历冗余度检测报告                   │
├─────────────────────────────────────────────────────────┤
│  生成时间: 2026-03-24 09:30:00                          │
│  输入文件: severe_bloat.pdf.txt (15.3 KB)                │
├─────────────────────────────────────────────────────────┤
│  ┌─────────────────┐  ┌─────────────────┐              │
│  │  冗余度评分      │  │  风险等级        │              │
│  │    68.5%        │  │     HIGH        │              │
│  └─────────────────┘  └─────────────────┘              │
├─────────────────────────────────────────────────────────┤
│  总体统计                                               │
│  ├─ 总字符数: 15,680                                    │
│  ├─ 冗余字符: 10,741 (68.5%)                           │
│  ├─ 精确重复: 12 处 / 3,420 字符                        │
│  ├─ 近似重复: 8 处 / 2,156 字符                         │
│  └─ 模板使用: 45.2%                                    │
├─────────────────────────────────────────────────────────┤
│  重复段落详情                                           │
│  ┌─────────────────────────────────────────────────┐   │
│  │ [精确匹配] 现病史 - 第3段                          │   │
│  │ 相似度: 100% | 位置: 第3页 → 第7页                │   │
│  │ "患者于3天前无明显诱因出现右下腹部疼痛..."         │   │
│  └─────────────────────────────────────────────────┘   │
│  ┌─────────────────────────────────────────────────┐   │
│  │ [近似匹配] 查体 - 第2段                            │   │
│  │ 相似度: 91.2% | 位置: 第2页 → 第5页               │   │
│  │ "神志清，精神可，心肺腹..."                        │   │
│  └─────────────────────────────────────────────────┘   │
├─────────────────────────────────────────────────────────┤
│  精简建议                                               │
│  ⚠ 检测到 3 处可合并的重复段落                          │
│  💡 建议使用变量替代模板占位符                          │
│  📋 查看完整建议请使用 --include-llm 选项               │
└─────────────────────────────────────────────────────────┘
```

## 项目结构

```
emr-bloat-scanner/
├── bin/           # CLI 入口
│   └── cli.ts     # 命令行主文件
├── src/           # 源代码
│   ├── bin/       # CLI 入口模块
│   └── lib/       # 核心库代码
│       ├── analyzer/  # 分析器模块
│       ├── detector/  # 检测器模块
│       ├── parser/    # 文件解析器
│       ├── reporter/  # 报告生成器
│       ├── llm/       # LLM 集成
│       ├── performance/  # 性能监控
│       ├── rules/     # 规则引擎
│       ├── cli/       # 交互式 CLI
│       └── config/    # 配置管理
├── .github/       # GitHub 配置
│   └── ISSUE_TEMPLATE/  # Issue 模板
│       ├── bug_report.md    # Bug 报告模板
│       └── feature_request.md  # 功能请求模板
├── rules/         # 规则配置
├── data/          # 示例数据
├── docs/          # 文档
│   ├── cli-reference.md   # CLI 命令参考
│   ├── configuration.md   # 配置说明
│   ├── advanced-topics.md # 高级主题
│   └── quick-start.md    # 快速开始
├── test/          # 测试
├── Dockerfile.example    # Docker 配置示例
└── buymeacoffee.png     # 打赏图片
```

## 文档

- [快速开始](./docs/quick-start.md) - 5 分钟上手教程
- [CLI 命令参考](./docs/cli-reference.md) - 所有命令完整参考
- [配置说明](./docs/configuration.md) - 配置文件详解
- [高级主题](./docs/advanced-topics.md) - 进阶用法和集成
- [问题反馈](./.github/ISSUE_TEMPLATE) - Bug 报告和功能请求

## 常见问题 (FAQ)

### Q: 如何处理大文件？

A: 默认单文件大小限制为 20MB，可在配置中调整：
```yaml
fileProcessing:
  maxFileSize: 50  # 增加到 50MB
```

### Q: LLM 功能如何使用？

A: 设置 API key 后启用：
```bash
export OPENAI_API_KEY=sk-xxxxx
npm run start -- scan -i record.pdf --include-llm
```

### Q: 支持哪些文件格式？

A: 支持 PDF、HTML、TXT（含 Markdown）。

### Q: 如何提高处理速度？

A: 使用并行处理或增加并发数：
```bash
npm run start -- scan -i ./records/ --max-concurrency 8
```

### Q: 配置文件不生效？

A: 使用验证命令检查：
```bash
npm run start -- config validate -c .bloat-scanner.yaml
```

### Q: 如何集成到 CI/CD？

A: 示例：
```bash
npm run start -- scan -i ./records/ -t 80
if [ $? -ne 0 ]; then echo "高冗余度警告"; fi
```

更多问题请查阅 [高级主题](./docs/advanced-topics.md)。

## 支持作者

如果您觉得这个项目对您有帮助，欢迎打赏支持！
Wechat:gdgdmp
![Buy Me a Coffee](buymeacoffee.png)

**Buy me a coffee (crypto)**

| 币种 | 地址 |
|------|------|
| BTC | `bc1qc0f5tv577z7yt59tw8sqaq3tey98xehy32frzd` |
| ETH / USDT | `0x3b7b6c47491e4778157f0756102f134d05070704` |
| SOL | `6Xuk373zc6x6XWcAAuqvbWW92zabJdCmN3CSwpsVM6sd` |

## 许可证

MIT License
