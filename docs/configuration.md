# 配置说明

EMR Bloat Scanner 支持灵活的配置系统，包括配置文件、环境变量和 CLI 参数。

## 配置文件

### 配置文件位置

程序按以下顺序搜索配置文件：

1. 命令行 `-c, --config` 指定的路径
2. 当前工作目录的 `.bloat-scanner.yaml` 或 `.bloat-scanner.yml`
3. 用户主目录的 `.bloat-scanner.yaml` 或 `.bloat-scanner.yml`

### 配置文件格式

```yaml
# 基本设置
settings:
  defaultThreshold: 70      # 冗余度阈值 (0-100)
  caseSensitive: false      # 是否区分大小写
  verbose: false            # 详细输出模式
  enableLLM: false          # 启用 LLM 辅助分析
  interactive: false        # 交互式模式

# 文件处理
fileProcessing:
  maxFileSize: 20           # 单文件最大大小 (MB)
  maxConcurrency: 4        # 最大并发数
  includePatterns:          # 包含的文件模式
    - "*.txt"
    - "*.pdf"
    - "*.html"
    - "*.htm"
  excludePatterns:          # 排除的文件模式
    - "node_modules/**"
    - ".git/**"

# 检测规则
detection:
  exactDuplicate:           # 精确重复检测
    enabled: true
    minLength: 50           # 最小重复长度
    threshold: 100          # 阈值 (%)
    action: highlight       # alert | highlight | ignore | concatenate
  nearDuplicate:            # 近似重复检测
    enabled: true
    minLength: 50
    threshold: 85
    action: alert
  templateUsage:            # 模板使用检测
    enabled: true
    minLength: 30
    threshold: 70
    action: highlight
  longParagraph:            # 长段落检测
    enabled: true
    minLength: 500
    threshold: 100
    action: alert
  semanticDuplicate:        # 语义重复检测（需要 LLM）
    enabled: false
    threshold: 80
    action: alert

# 风险评估
riskAssessment:
  enabled: true
  criticalSectionWeights:   # 各模块风险权重
    死亡记录: 3.0
    死亡讨论: 3.0
    手术记录: 2.5
    首次病程: 2.0
    病程记录: 1.5
    查体: 1.5
    诊断: 1.5
    治疗: 1.2

# 报告设置
reporting:
  format: html              # json | html
  includeDetails: true      # 包含详细信息
  includeExamples: true     # 包含典型示例
  includeDocuments: true     # 包含文档列表
  prettyPrint: true         # 格式化输出

# LLM 设置
llm:
  provider: openai           # openai | azure
  baseUrl: https://api.openai.com/v1
  model: gpt-4o-mini
  enabled: false
  maxCalls: 10              # 最大调用次数
  timeout: 30               # 超时时间 (秒)

# 规则文件
rules:
  default: rules/default.yaml
  custom: rules/custom-rules.yaml

# 输出设置
output:
  directory: output
  filenamePattern: "report_{timestamp}"
  overwrite: false
```

## 配置生成命令

### 输出配置模板

```bash
bloat-scan config init
```

### 显示当前配置

```bash
bloat-scan config show
```

### 验证配置文件

```bash
bloat-scan config validate -c .bloat-scanner.yaml
```

## 环境变量

除了配置文件，还可以通过环境变量设置：

| 环境变量 | 说明 | 示例 |
|----------|------|------|
| `BLOAT_THRESHOLD` | 默认阈值 | `80` |
| `BLOAT_CASE_SENSITIVE` | 区分大小写 | `true` / `false` |
| `BLOAT_VERBOSE` | 详细输出 | `true` / `false` |
| `BLOAT_ENABLE_LLM` | 启用 LLM | `true` / `false` |
| `BLOAT_LLM_ENABLED` | LLM 启用状态 | `true` / `false` |
| `BLOAT_LLM_MODEL` | LLM 模型 | `gpt-4o-mini` |
| `BLOAT_LLM_BASE_URL` | API 地址 | `https://api.openai.com/v1` |
| `BLOAT_DEBUG` | 调试模式 | `true` / `false` |

## 配置优先级

配置来源优先级（高 → 低）：

1. **CLI 参数** - 命令行直接指定
2. **环境变量** - 系统环境变量
3. **配置文件** - `.bloat-scanner.yaml`
4. **默认值** - 内置默认配置

示例：如果 CLI 指定 `--threshold 80`，同时环境变量为 `BLOAT_THRESHOLD=90`，则使用 80。

## 自定义规则

### 规则格式 (YAML)

```yaml
name: my-custom-rule
description: 自定义冗余检测规则
type: pattern          # pattern | semantic | template
enabled: true
priority: high         # high | medium | low

# 模式匹配规则
patterns:
  - "患者因.*入院"
  - "查体：.*"
  - "既往史："

# 检测动作
action: highlight      # alert | highlight | ignore | concatenate
threshold: 70          # 触发阈值
```

### 使用自定义规则

```bash
bloat-scan scan -i record.pdf -r custom-rules.yaml
```

## 配置示例

### 最小配置

仅设置阈值：

```yaml
settings:
  defaultThreshold: 80
```

### 完整配置

```yaml
settings:
  defaultThreshold: 70
  caseSensitive: false
  verbose: true
  enableLLM: true
  interactive: false

fileProcessing:
  maxFileSize: 20
  maxConcurrency: 4
  includePatterns:
    - "*.txt"
    - "*.pdf"
    - "*.html"
  excludePatterns:
    - "node_modules/**"

detection:
  exactDuplicate:
    enabled: true
    minLength: 50
    threshold: 100
    action: highlight
  nearDuplicate:
    enabled: true
    minLength: 50
    threshold: 85
    action: alert

llm:
  provider: openai
  baseUrl: https://api.openai.com/v1
  model: gpt-4o-mini
  enabled: true
  maxCalls: 10
  timeout: 30
```

### LLM 专用配置

```yaml
llm:
  provider: openai
  baseUrl: https://api.openai.com/v1
  model: gpt-4o-mini
  enabled: true
  maxCalls: 10
  timeout: 30

detection:
  semanticDuplicate:
    enabled: true
    threshold: 80
    action: alert
```

## 常见问题

### Q: 配置文件不生效？

1. 检查文件路径是否正确
2. 确认文件格式为有效的 YAML
3. 使用 `bloat-scan config validate` 验证
4. 使用 `bloat-scan config show` 查看实际加载的配置

### Q: 如何禁用某个检测规则？

```yaml
detection:
  exactDuplicate:
    enabled: false
```

### Q: 如何提高处理速度？

```yaml
fileProcessing:
  maxConcurrency: 8  # 增加并发数
```

命令行：

```bash
bloat-scan scan -i ./records/ --max-concurrency 8
```
