# CLI 命令参考

本文档提供 EMR Bloat Scanner 所有 CLI 命令的完整参考。

## 命令概述

```
bloat-scan [command] [options]
```

### 全局选项

| 选项 | 说明 | 默认值 |
|------|------|--------|
| `-i, --input <path>` | 输入文件或目录路径 | - |
| `-o, --output <path>` | 输出报告文件路径 | - |
| `-r, --rules <path>` | 自定义规则文件路径 | - |
| `-c, --config <path>` | 配置文件路径 | - |
| `-t, --threshold <number>` | 冗余度阈值 (0-100) | 70 |
| `--include-llm` | 启用 LLM 辅助分析（需要 API key） | false |
| `--debug` | 启用调试模式 | false |
| `--verbose` | 启用详细输出模式 | false |
| `-h, --help` | 显示帮助信息 | - |
| `-V, --version` | 显示版本号 | - |

---

## scan 命令

扫描病历文件的冗余度。

### 用法

```bash
bloat-scan scan -i <path> [options]
bloat-scan -i <path> [options]  # scan 可省略
```

### 选项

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
| `--serial` | 禁用并行处理，顺序处理 | false |
| `--max-concurrency <number>` | 最大并发数 | 4 |
| `--rate-limit <number>` | 速率限制（文件/秒，0=无限制） | 0 |
| `--no-progress` | 禁用进度显示 | false |

### 示例

```bash
# 扫描单个文件
bloat-scan scan -i patient_record.pdf -o report.json

# 扫描目录（批量处理）
bloat-scan scan -i ./records/ -o report.html

# 使用自定义阈值
bloat-scan scan -i record.txt -t 80

# 使用自定义规则
bloat-scan scan -i record.pdf -r custom-rules.yaml

# 启用 LLM 辅助分析
bloat-scan scan -i record.pdf --include-llm

# 顺序处理文件（禁用并行）
bloat-scan scan -i ./records/ --serial

# 限制最大并发数
bloat-scan scan -i ./records/ --max-concurrency 2

# 启用速率限制
bloat-scan scan -i ./records/ --rate-limit 5

# 禁用进度显示
bloat-scan scan -i ./records/ --no-progress

# 调试模式
bloat-scan scan -i record.pdf --debug
```

---

## config 命令

配置文件管理。

### 用法

```bash
bloat-scan config [subcommand] [options]
```

### 子命令

#### init - 输出配置模板

```bash
bloat-scan config init
```

输出默认配置模板（YAML 格式）。

#### show - 显示当前配置

```bash
bloat-scan config show
bloat-scan config show -c <config-path>
```

显示当前加载的配置。

#### validate - 验证配置文件

```bash
bloat-scan config validate
bloat-scan config validate -c <config-path>
```

验证配置文件的格式和内容。

### 选项

| 选项 | 说明 |
|------|------|
| `-c, --config <path>` | 配置文件路径 |

### 示例

```bash
# 输出配置模板
bloat-scan config init

# 显示当前配置
bloat-scan config show

# 验证特定配置文件
bloat-scan config validate -c .bloat-scanner.yaml
```

---

## version 命令

显示版本信息。

### 用法

```bash
bloat-scan version
bloat-scan -V
```

### 示例输出

```
EMR Bloat Scanner v1.0.0
```

---

## exit codes

| Code | 说明 |
|------|------|
| 0 | 成功执行 |
| 1 | 执行失败（配置错误、文件处理错误等） |

---

## 环境变量

以下环境变量可影响程序行为：

| 变量 | 说明 | 示例 |
|------|------|------|
| `BLOAT_THRESHOLD` | 默认冗余度阈值 | `80` |
| `BLOAT_CASE_SENSITIVE` | 区分大小写 | `true` / `false` |
| `BLOAT_VERBOSE` | 详细输出模式 | `true` / `false` |
| `BLOAT_ENABLE_LLM` | 启用 LLM | `true` / `false` |
| `BLOAT_LLM_ENABLED` | LLM 功能启用 | `true` / `false` |
| `BLOAT_LLM_MODEL` | LLM 模型名称 | `gpt-4o-mini` |
| `BLOAT_LLM_BASE_URL` | LLM API 地址 | `https://api.openai.com/v1` |
| `BLOAT_DEBUG` | 调试模式 | `true` / `false` |

---

## 配置文件搜索顺序

程序按以下顺序搜索配置文件：

1. 命令行指定的配置文件 (`-c, --config`)
2. 当前工作目录的 `.bloat-scanner.yaml` 或 `.bloat-scanner.yml`
3. 用户主目录的 `.bloat-scanner.yaml` 或 `.bloat-scanner.yml`

---

## 优先级

配置来源优先级（高 → 低）：

1. **CLI 参数**
2. **环境变量**
3. **配置文件**
4. **默认值**
