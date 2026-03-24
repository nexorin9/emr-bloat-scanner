# 高级主题

本文档涵盖 EMR Bloat Scanner 的高级用法和配置。

## 性能优化

### 并行处理

默认启用并行处理，通过 `--parallel` 选项控制：

```bash
# 启用并行处理（默认）
bloat-scan scan -i ./records/ --parallel

# 禁用并行，顺序处理
bloat-scan scan -i ./records/ --serial
```

### 调整并发数

```bash
# 限制最大并发数为 2
bloat-scan scan -i ./records/ --max-concurrency 2
```

配置文件设置：

```yaml
fileProcessing:
  maxConcurrency: 8
```

### 速率限制

防止 API 限流或系统过载：

```bash
# 限制为每秒处理 5 个文件
bloat-scan scan -i ./records/ --rate-limit 5
```

### 禁用进度显示

在脚本或 CI 环境中禁用进度条：

```bash
bloat-scan scan -i ./records/ --no-progress
```

### 文件大小限制

```yaml
fileProcessing:
  maxFileSize: 20  # 单文件最大 20MB
```

## LLM 集成

### 启用 LLM 功能

LLM 用于语义重复检测和精简建议生成。

1. **设置 API Key**

创建 `.env` 文件：

```bash
OPENAI_API_KEY=your-api-key-here
```

或通过环境变量：

```bash
export OPENAI_API_KEY=your-api-key-here
```

2. **启用 LLM 分析**

```bash
bloat-scan scan -i record.pdf --include-llm
```

配置文件：

```yaml
llm:
  provider: openai
  baseUrl: https://api.openai.com/v1
  model: gpt-4o-mini
  enabled: true
```

### Azure OpenAI 配置

```yaml
llm:
  provider: azure
  baseUrl: https://your-resource.openai.azure.com/v1
  model: your-deployment-name
  enabled: true
```

### LLM 调用限制

```yaml
llm:
  maxCalls: 10      # 最大调用次数
  timeout: 30       # 超时时间（秒）
```

### 降级处理

当 LLM 不可用时，程序自动降级到规则匹配模式：

```
[WARNING] LLM API key not found, semantic analysis disabled
[INFO] Falling back to rule-based detection
```

## 自定义检测规则

### 规则格式

创建 `rules/custom-rules.yaml`：

```yaml
name: custom-exact-rule
type: exact
enabled: true
priority: high

# 检测参数
minLength: 50
threshold: 100
action: highlight

# 匹配模式（可选）
patterns:
  - "患者因.*入院"
  - "既往史："
```

### 规则类型

| 类型 | 说明 |
|------|------|
| `exact` | 精确字符串匹配 |
| `near` | 近似匹配（编辑距离） |
| `semantic` | 语义匹配（需要 LLM） |
| `template` | 模板模式匹配 |
| `pattern` | 正则表达式匹配 |

### 规则动作

| 动作 | 说明 |
|------|------|
| `alert` | 警告并记录 |
| `highlight` | 高亮显示 |
| `ignore` | 忽略不报告 |
| `concatenate` | 合并重复段落 |

### 加载自定义规则

```bash
bloat-scan scan -i record.pdf -r custom-rules.yaml
```

## 风险评估

### 风险等级

| 等级 | 说明 | 条件 |
|------|------|------|
| `low` | 低风险 | 冗余度 < 30% |
| `medium` | 中风险 | 冗余度 30-60% |
| `high` | 高风险 | 冗余度 60-80% |
| `critical` | 严重风险 | 冗余度 > 80% |

### 风险因子

程序会识别以下风险因子：

- **过时诊断**：诊断描述与当前日期不符
- **矛盾信息**：不同部分出现矛盾描述
- **关键段落重复**：重要临床信息重复
- **模板滥用**：过度使用模板文本

### 自定义风险权重

```yaml
riskAssessment:
  enabled: true
  criticalSectionWeights:
    死亡记录: 3.0
    死亡讨论: 3.0
    手术记录: 2.5
    首次病程: 2.0
    病程记录: 1.5
```

## 报告生成

### 输出格式

#### JSON 报告

```bash
bloat-scan scan -i record.pdf -o report.json
```

#### HTML 报告

```bash
bloat-scan scan -i record.pdf -o report.html
```

### 报告内容

```json
{
  "summary": {
    "totalFiles": 10,
    "totalRedundancy": "45%",
    "riskLevel": "medium",
    "scanDate": "2024-01-15T10:30:00Z"
  },
  "details": [
    {
      "type": "exact",
      "source": "首次病程记录",
      "target": "病程记录第3天",
      "overlapRatio": 0.95,
      "confidence": 1.0
    }
  ],
  "examples": [
    {
      "original": "患者因咳嗽入院...",
      "suggested": "患者因咳嗽入院，查体示...",
      "savings": "15字符"
    }
  ]
}
```

## 调试与日志

### 调试模式

```bash
bloat-scan scan -i record.pdf --debug
```

### 详细输出

```bash
bloat-scan scan -i record.pdf --verbose
```

### 日志级别

通过环境变量设置：

```bash
BLOAT_DEBUG=true bloat-scan scan -i record.pdf
```

### 日志输出

程序支持输出到文件：

```yaml
logging:
  level: info
  file: logs/bloat-scan.log
```

## 集成使用

### CI/CD 集成

```yaml
# GitHub Actions 示例
- name: Scan EMR Records
  run: |
    npx bloat-scan scan -i ./records/ -o report.json
    if [ $? -ne 0 ]; then exit 1; fi

- name: Upload Report
  uses: actions/upload-artifact@v3
  with:
    name: bloat-report
    path: report.json
```

### 批量处理脚本

```bash
#!/bin/bash
# batch-scan.sh

INPUT_DIR="./records"
OUTPUT_DIR="./reports"
TIMESTAMP=$(date +%Y%m%d_%H%M%S)

for file in "$INPUT_DIR"/*.pdf; do
  basename=$(basename "$file")
  echo "Processing: $basename"
  npx bloat-scan scan -i "$file" -o "$OUTPUT_DIR/${basename%.pdf}_${TIMESTAMP}.json"
done
```

### 编程调用

```typescript
import { createFileProcessor } from './lib/parser/fileProcessor';

const processor = createFileProcessor({
  parallel: true,
  maxConcurrency: 4,
  onProgress: (current, total, filePath) => {
    console.log(`Progress: ${current}/${total}`);
  }
});

const results = await processor.processFiles(['record1.pdf', 'record2.pdf']);
```

## 文件格式支持

### 支持的格式

| 格式 | 扩展名 | 说明 |
|------|--------|------|
| PDF | `.pdf` | PDF 文档 |
| HTML | `.html`, `.htm` | HTML 网页 |
| 纯文本 | `.txt`, `.text` | UTF-8/GBK 文本 |
| Markdown | `.md`, `.markdown` | Markdown 文档 |

### 编码处理

程序自动检测以下编码：

- UTF-8
- UTF-16
- GBK (GB2312)
- Big5

## 故障排除

### 常见问题

**问题**: 配置文件不生效
**解决**: 使用 `bloat-scan config validate` 验证配置

**问题**: LLM 功能无法使用
**解决**: 检查 API key 是否正确设置

**问题**: 处理速度慢
**解决**: 增加 `--max-concurrency` 或使用 `--serial`

**问题**: 内存占用过高
**解决**: 减小 `maxConcurrency` 或 `maxFileSize`

### 错误代码

| 代码 | 说明 | 解决建议 |
|------|------|----------|
| 1 | 一般错误 | 检查日志输出 |
| ENOENT | 文件不存在 | 检查输入路径 |
| EACCES | 权限不足 | 检查文件权限 |
| EINVAL | 无效参数 | 检查配置和参数 |

## 扩展开发

### 创建自定义检测器

```typescript
import { Detector } from './lib/detector/base';

export class MyDetector extends Detector {
  name = 'my-detector';

  async detect(text: string): Promise<Detection[]> {
    // 实现检测逻辑
    return [];
  }
}
```

### 注册新检测器

```typescript
import { registerDetector } from './lib/detector/registry';

registerDetector(new MyDetector());
```
