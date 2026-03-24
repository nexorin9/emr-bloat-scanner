# 快速开始教程

本教程帮助您快速上手 EMR Bloat Scanner。

## 安装

### 前置要求

- Node.js 18+
- npm 或 yarn

### 安装步骤

```bash
# 克隆项目
git clone <repository-url>
cd emr-bloat-scanner

# 安装依赖
npm install

# 构建项目
npm run build
```

## 5 分钟上手

### 1. 基本扫描

扫描单个病历文件：

```bash
npm run start -- scan -i data/examples/normal.txt -o result.json
```

### 2. 批量扫描目录

```bash
npm run start -- scan -i data/examples/ -o report.html
```

### 3. 查看结果

生成的 HTML 报告可以直接在浏览器中打开查看。

## 典型工作流

### 单文件分析

```mermaid
graph LR
    A[输入病历文件] --> B[解析文本]
    B --> C[检测冗余]
    C --> D[生成报告]
    D --> E[查看结果]
```

```bash
# 步骤 1: 准备病历文件
cp data/examples/normal.txt ./my_record.txt

# 步骤 2: 执行扫描
npm run start -- scan -i my_record.txt -o my_report.html

# 步骤 3: 查看报告
open my_report.html  # macOS
start my_report.html # Windows
```

### 批量分析

```bash
# 创建输出目录
mkdir -p reports

# 批量扫描
npm run start -- scan -i ./records/ -o reports/batch_report.html

# 查看汇总
cat reports/batch_report.json | jq '.summary'
```

### 集成 LLM 分析

```bash
# 设置 API Key
export OPENAI_API_KEY=sk-xxxxx

# 启用 LLM 辅助
npm run start -- scan -i record.pdf --include-llm -o llm_report.html
```

## 使用示例

### 示例 1：基本用法

```bash
# 扫描 PDF 文件
npm run start -- scan -i patient_001.pdf -o report.json

# 扫描并生成 HTML 报告
npm run start -- scan -i patient_001.pdf -o report.html

# 使用更高阈值（更严格）
npm run start -- scan -i patient_001.pdf -t 90 -o strict_report.html
```

### 示例 2：批量处理

```bash
# 扫描整个目录
npm run start -- scan -i ./records/ -o batch_report.html

# 顺序处理（降低系统负载）
npm run start -- scan -i ./records/ --serial -o batch_report.html

# 限制并发数
npm run start -- scan -i ./records/ --max-concurrency 2 -o batch_report.html
```

### 示例 3：自定义规则

```bash
# 使用默认规则
npm run start -- scan -i record.pdf

# 使用自定义规则
npm run start -- scan -i record.pdf -r my-rules.yaml

# 组合使用
npm run start -- scan -i record.pdf -r custom.yaml -t 80
```

### 示例 4：调试和问题排查

```bash
# 启用详细输出
npm run start -- scan -i record.pdf --verbose

# 调试模式
npm run start -- scan -i record.pdf --debug

# 禁用进度条
npm run start -- scan -i record.pdf --no-progress
```

## 配置示例

### 快速配置

创建 `.bloat-scanner.yaml`：

```yaml
settings:
  defaultThreshold: 70
  verbose: true
```

### 完整配置

```yaml
settings:
  defaultThreshold: 70
  caseSensitive: false
  verbose: false
  enableLLM: false
  interactive: false

fileProcessing:
  maxFileSize: 20
  maxConcurrency: 4
  includePatterns:
    - "*.txt"
    - "*.pdf"
    - "*.html"
    - "*.htm"
  excludePatterns:
    - "node_modules/**"
    - ".git/**"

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

reporting:
  format: html
  includeDetails: true
  includeExamples: true
```

## 常见场景

### 场景 1：日常病历审核

```bash
# 扫描新病历
npm run start -- scan -i new_record.pdf -o review.html

# 如果发现高冗余度，生成精简建议
npm run start -- scan -i new_record.pdf --include-llm -o suggestion.html
```

### 场景 2：批量质控

```bash
# 扫描整个科室的病历
npm run start -- scan -i ./department_records/ -o dept_report.html

# 生成统计摘要
npm run start -- scan -i ./department_records/ -o stats.json

# CI/CD 集成检查
npm run start -- scan -i ./records/ -t 80
if [ $? -eq 0 ]; then echo "PASS"; else echo "FAIL"; fi
```

### 场景 3：问题病历复查

```bash
# 使用严格阈值
npm run start -- scan -i problem_record.pdf -t 50 -o strict_review.html

# 启用所有检测器
npm run start -- scan -i problem_record.pdf --verbose -o detailed.html
```

## 下一步

- 阅读 [CLI 命令参考](./cli-reference.md) 了解所有命令
- 阅读 [配置说明](./configuration.md) 了解配置选项
- 阅读 [高级主题](./advanced-topics.md) 了解进阶用法
