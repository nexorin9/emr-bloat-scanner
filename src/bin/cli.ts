import { Command } from 'commander';
import { logger, setLogLevel } from '../lib/logger.js';
import { configManager, loadConfig, Config } from '../lib/config/config.js';
import * as fs from 'fs';
import * as path from 'path';
import { createFileProcessor, formatSize, formatDuration, calculateEstimate } from '../lib/parser/fileProcessor.js';
import { isLLMAvailable, getLLMStatus } from '../lib/llm/gptAssistant.js';

// 读取版本号（CommonJS兼容）
const pkg = require('../../package.json');

export const program = new Command();

// 简化的全局选项
program
  .name('bloat-scan')
  .description('EMR Bloat Scanner - 检测电子病历中的过度书写行为')
  .version(pkg.version);

program
  .option('-i, --input <path>', '输入文件或目录路径')
  .option('-o, --output <path>', '输出报告文件路径')
  .option('-r, --rules <path>', '自定义规则文件路径')
  .option('-c, --config <path>', '配置文件路径')
  .option('-t, --threshold <number>', '冗余度阈值 (0-100)', '70')
  .option('--include-llm', '启用 LLM 辅助分析（需要 API key）')
  .option('--llm-output <mode>', 'LLM 输出模式: summary|detailed|suggestions-only|full', 'summary')
  .option('--debug', '启用调试模式')
  .option('--verbose', '启用详细输出模式');

// 扫描命令
program
  .command('scan')
  .description('扫描病历文件的冗余度')
  .requiredOption('-i, --input <path>', '输入文件或目录路径')
  .option('-o, --output <path>', '输出报告文件路径')
  .option('-r, --rules <path>', '自定义规则文件路径')
  .option('-c, --config <path>', '配置文件路径')
  .option('-t, --threshold <number>', '冗余度阈值 (0-100)', '70')
  .option('--include-llm', '启用 LLM 辅助分析')
  .option('--llm-output <mode>', 'LLM 输出模式: summary|detailed|suggestions-only|full', 'summary')
  .option('--debug', '启用调试模式')
  .option('--verbose', '启用详细输出模式')
  .option('--parallel', '启用并行处理（默认：启用）', true)
  .option('--serial', '禁用并行处理，顺序处理文件')
  .option('--max-concurrency <number>', '最大并发数', '4')
  .option('--rate-limit <number>', '速率限制（文件/秒，0=无限制）', '0')
  .option('--no-progress', '禁用进度显示')
  .action(async (options) => {
    if (options.debug) {
      setLogLevel('debug');
    } else if (options.verbose) {
      setLogLevel('info');
    }

    logger.info('开始扫描病历文件...');

    // Load configuration
    let config: Config;
    try {
      config = loadConfig({
        configPath: options.config,
        cliConfig: {
          settings: {
            defaultThreshold: options.threshold,
            enableLLM: options.includeLlm,
            verbose: options.verbose || options.debug,
            interactive: false,
          },
          output: options.output
            ? { directory: undefined, filenamePattern: options.output, overwrite: true }
            : undefined,
          rules: options.rules ? { custom: options.rules } : undefined,
        },
      });
      logger.debug('配置文件加载成功');
    } catch (e) {
      logger.error(`配置加载失败: ${e instanceof Error ? e.message : String(e)}`);
      process.exit(1);
    }

    logger.debug(`输入路径: ${options.input}`);
    logger.debug(`输出路径: ${options.output || '默认输出'}`);
    logger.debug(`阈值: ${options.threshold}%`);
    logger.debug(`LLM 辅助: ${options.includeLlm ? '启用' : '禁用'}`);
    if (options.includeLlm) {
      logger.debug(`LLM 输出模式: ${options.llmOutput}`);
    }

    // Parse file processing options
    const parallel = !options.serial;
    const maxConcurrency = parseInt(options.maxConcurrency, 10);
    const rateLimit = parseFloat(options.rateLimit);
    const showProgress = !options.noProgress;

    logger.debug(`并行处理: ${parallel ? '启用' : '禁用'}`);
    logger.debug(`最大并发数: ${maxConcurrency}`);
    logger.debug(`速率限制: ${rateLimit} 文件/秒`);

    // Show LLM status when --include-llm is used
    if (options.includeLlm) {
      const llmStatus = getLLMStatus();
      if (llmStatus.available) {
        console.log(`\n🤖 LLM 状态: 已启用`);
        console.log(`   模型: ${config.llm.model}`);
        console.log(`   剩余调用次数: ${llmStatus.remainingCalls === Infinity ? '无限' : llmStatus.remainingCalls}`);
        console.log(`   成本限制: $${llmStatus.costLimit.toFixed(2)}`);
        console.log(`   当前预估成本: $${llmStatus.estimatedCost.toFixed(4)}\n`);
      } else {
        console.warn(`\n⚠️ LLM 状态: 未可用`);
        console.warn(`   原因: ${llmStatus.reason || 'API key 未配置'}`);
        console.warn(`   将使用模拟模式进行 LLM 分析\n`);
      }
    }

    let totalFiles = 0;
    let totalSize = 0;

    const collectFiles = (dir: string): string[] => {
      const files: string[] = [];
      try {
        const entries = fs.readdirSync(dir, { withFileTypes: true });
        for (const entry of entries) {
          const fullPath = path.join(dir, entry.name);
          if (entry.isDirectory()) {
            files.push(...collectFiles(fullPath));
          } else if (entry.isFile()) {
            const ext = path.extname(entry.name).toLowerCase();
            if (['.txt', '.text', '.md', '.markdown', '.pdf', '.html', '.htm'].includes(ext)) {
              files.push(fullPath);
              try {
                totalSize += fs.statSync(fullPath).size;
              } catch (err) {
                // Ignore stat errors
              }
            }
          }
        }
      } catch (err) {
        // Ignore read errors
      }
      return files;
    };

    const inputStats = fs.statSync(options.input);
    if (inputStats.isDirectory()) {
      const files = collectFiles(options.input);
      totalFiles = files.length;
    } else if (inputStats.isFile()) {
      const ext = path.extname(options.input).toLowerCase();
      if (['.txt', '.text', '.md', '.markdown', '.pdf', '.html', '.htm'].includes(ext)) {
        totalFiles = 1;
        totalSize = inputStats.size;
      }
    }

    if (totalFiles === 0) {
      logger.warn('未找到匹配的文件');
      return;
    }

    logger.info(`找到 ${totalFiles} 个文件，总计 ${formatSize(totalSize)}`);

    // Record start time for progress calculation
    let processorStartTime = Date.now();

    // Create file processor with performance options
    const processor = createFileProcessor({
      parallel,
      maxConcurrency,
      onProgress: (current, total, filePath) => {
        if (showProgress) {
          const estimate = calculateEstimate(current, total, Date.now() - processorStartTime);
          process.stderr.write(
            `\r[${'='.repeat(Math.min(30, Math.round((current / total) * 30)))}${' '.repeat(30 - Math.min(30, Math.round((current / total) * 30)))}] ` +
            `${Math.round((current / total) * 100)}% | 处理: ${current}/${total} | ` +
            `速度: ${estimate.speed.toFixed(2)} 文件/s | ` +
            `ETA: ${formatDuration(estimate.remainingMs)}`
          );
        }
      },
      onFileStart: (filePath, index, total) => {
        if (options.verbose) {
          logger.info(`开始处理 [${index}/${total}]: ${path.basename(filePath)}`);
        }
      },
    });

    // Process files
    try {
      logger.info('开始处理文件...');
      processorStartTime = Date.now();

      // Simple processing with parallel support
      if (totalFiles === 1) {
        const result = processor.parseFileSync(options.input);
        const elapsed = Date.now() - processorStartTime;

        if (showProgress) {
          process.stderr.write('\n'); // Clear progress line
        }

        logger.info(`处理完成！耗时 ${formatDuration(elapsed)}`);
        console.log(`\n文件: ${result.fileName}`);
        console.log(`大小: ${formatSize(result.fileSize)}`);
        console.log(`状态: ${result.parseError ? '失败: ' + result.parseError : '成功'}`);

        // Print summary
        console.log(`\n=== 处理摘要 ===`);
        console.log(`总文件数: 1`);
        console.log(`成功: 1`);
        console.log(`失败: 0`);
        console.log(`总耗时: ${formatDuration(elapsed)}`);
        console.log(`平均耗时: ${formatDuration(elapsed)}`);
      } else {
        // Multiple files
        const files = collectFiles(options.input);
        const results = await processor.processFiles(files);
        const elapsed = Date.now() - processorStartTime;

        if (showProgress) {
          process.stderr.write('\n'); // Clear progress line
        }

        // Calculate statistics
        const successful = results.filter(r => r.parseResult !== null && !r.parseError).length;
        const failed = results.length - successful;
        const totalTime = results.reduce((sum, r) => sum + r.fileSize, 0);

        logger.info(`处理完成！耗时 ${formatDuration(elapsed)}`);

        // Print summary
        console.log(`\n=== 处理摘要 ===`);
        console.log(`总文件数: ${results.length}`);
        console.log(`成功: ${successful} ✓`);
        console.log(`失败: ${failed} ✗`);
        console.log(`总大小: ${formatSize(totalTime)}`);
        console.log(`总耗时: ${formatDuration(elapsed)}`);
        console.log(`平均耗时: ${results.length > 0 ? formatDuration(elapsed / results.length) : '0ms'}`);
        if (elapsed > 0) {
          console.log(`吞吐量: ${(results.length / (elapsed / 1000)).toFixed(2)} 文件/秒`);
        }

        // Print timing breakdown if verbose
        if (options.verbose && results.length > 0) {
          console.log(`\n=== 详细时间 ===`);
          for (let i = 0; i < Math.min(10, results.length); i++) {
            const r = results[i];
            console.log(`  ${i + 1}. ${r.fileName} - ${formatSize(r.fileSize)}`);
          }
          if (results.length > 10) {
            console.log(`  ... 还有 ${results.length - 10} 个文件`);
          }
        }

        // Save output if specified
        if (options.output) {
          const outputDir = path.dirname(options.output);
          if (outputDir && !fs.existsSync(outputDir)) {
            fs.mkdirSync(outputDir, { recursive: true });
          }
          fs.writeFileSync(options.output, JSON.stringify({
            summary: {
              total: results.length,
              successful,
              failed,
              processingTime: elapsed,
              timestamp: new Date().toISOString(),
            },
            results: results.map(r => ({
              filePath: r.filePath,
              fileName: r.fileName,
              fileSize: r.fileSize,
              extension: r.extension,
              successful: r.parseResult !== null && !r.parseError,
              error: r.parseError,
            })),
          }, null, 2));
          logger.info(`结果已保存到 ${options.output}`);
        }
      }
    } catch (error) {
      if (showProgress) {
        process.stderr.write('\n');
      }
      logger.error(`处理失败: ${error instanceof Error ? error.message : String(error)}`);
      process.exit(1);
    }
  });

// 全局配置管理器实例
const globalConfigManager = configManager;

// LLM 配置命令
program
  .command('llm')
  .description('LLM 配置管理')
  .argument('[command]', '命令: status, config, env')
  .action((command) => {
    switch (command) {
      case 'status':
        // Show LLM status
        {
          const llmStatus = getLLMStatus();
          console.log('\n=== LLM 状态 ===');
          console.log(`API Key: ${llmStatus.apiKeyConfigured ? '✅ 已配置' : '❌ 未配置'}`);
          console.log(`可用性: ${llmStatus.available ? '✅ 可用' : '❌ 不可用'}`);
          if (llmStatus.reason) {
            console.log(`原因: ${llmStatus.reason}`);
          }
          console.log(`剩余调用: ${llmStatus.remainingCalls === Infinity ? '无限' : llmStatus.remainingCalls}`);
          console.log(`成本限制: $${llmStatus.costLimit.toFixed(2)}`);
          console.log(`预估成本: $${llmStatus.estimatedCost.toFixed(4)}`);
          console.log('');
        }
        break;
      case 'config':
        // Show LLM configuration template
        console.log(`
# LLM Configuration (add to .env or .bloat-scanner.yaml)

llm:
  provider: openai
  model: gpt-4o-mini
  baseUrl: https://api.openai.com/v1
  enabled: true
  maxCalls: 10
  timeout: 30

# Or use environment variables:
# BLOAT_LLM_API_KEY=your-api-key-here
# BLOAT_LLM_MODEL=gpt-4o-mini
# BLOAT_LLM_ENABLED=true
# BLOAT_LLM_MAX_CALLS=10
`);
        break;
      case 'env':
        // Show .env.example content
        try {
          const envPath = path.join(process.cwd(), '.env.example');
          if (fs.existsSync(envPath)) {
            console.log(fs.readFileSync(envPath, 'utf-8'));
          } else {
            console.log(`
# EMR Bloat Scanner - Environment Configuration
# Copy this to .env and fill in your values

BLOAT_LLM_PROVIDER=openai
BLOAT_LLM_API_KEY=your-api-key-here
BLOAT_LLM_MODEL=gpt-4o-mini
BLOAT_LLM_BASE_URL=https://api.openai.com/v1
BLOAT_LLM_MAX_CALLS=10
BLOAT_LLM_TIMEOUT=30
BLOAT_ENABLE_LLM=false
`);
          }
        } catch (e) {
          console.error('Error reading .env.example:', e);
        }
        break;
      default:
        // Show LLM status
        {
          const llmStatus = getLLMStatus();
          console.log('\n=== LLM 配置管理 ===');
          console.log('');
          console.log('用法: bloat-scan llm <command>');
          console.log('');
          console.log('命令:');
          console.log('  status   - 显示 LLM 状态和使用统计');
          console.log('  config   - 显示 LLM 配置示例');
          console.log('  env      - 显示环境变量配置模板');
          console.log('');
          console.log('当前状态:');
          console.log(`  API Key: ${llmStatus.apiKeyConfigured ? '✅ 已配置' : '❌ 未配置'}`);
          console.log(`  可用性: ${llmStatus.available ? '✅ 可用' : '❌ 不可用'}`);
          console.log('');
        }
        break;
    }
  });

// 配置命令
program
  .command('config')
  .description('配置文件管理')
  .argument('[command]', '命令: init, show, validate')
  .option('-c, --config <path>', '配置文件路径')
  .action((command, options) => {
    switch (command) {
      case 'init':
        // Output config template
        console.log(configManager.exportAsYaml());
        break;
      case 'show':
        // Show current configuration
        try {
          const config = loadConfig({
            configPath: options.config,
          });
          console.log(configManager.exportAsYaml());
        } catch (e) {
          logger.error(`配置加载失败: ${e instanceof Error ? e.message : String(e)}`);
          process.exit(1);
        }
        break;
      case 'validate':
        // Validate configuration file
        try {
          const config = loadConfig({
            configPath: options.config,
          });
          console.log('配置文件验证通过');
        } catch (e) {
          logger.error(`配置验证失败: ${e instanceof Error ? e.message : String(e)}`);
          process.exit(1);
        }
        break;
      default:
        // Show help
        console.log('配置文件管理');
        console.log('');
        console.log('用法:');
        console.log('  bloat-scan config init    - 输出配置模板');
        console.log('  bloat-scan config show    - 显示当前配置');
        console.log('  bloat-scan config validate - 验证配置文件');
        console.log('');
        console.log('选项:');
        console.log('  -c, --config <path>  配置文件路径');
        break;
    }
  });

// 版本命令
program
  .command('version')
  .description('显示版本信息')
  .action(() => {
    console.log(`EMR Bloat Scanner v${pkg.version}`);
  });

// 默认显示帮助
if (process.argv.length <= 2) {
  program.help();
}
