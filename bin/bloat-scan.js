#!/usr/bin/env node

import { Command } from 'commander';

// 读取版本号
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const pkg = require('../package.json');

// Logger 模块（内联）
const LogLevel = {
  DEBUG: 0,
  INFO: 1,
  WARN: 2,
  ERROR: 3,
};

let currentLogLevel = LogLevel.INFO;

function getTimestamp() {
  return new Date().toISOString();
}

function formatMessage(level, message) {
  return `[${getTimestamp()}] [${level}] ${message}`;
}

function setLogLevel(level) {
  const levelMap = {
    debug: LogLevel.DEBUG,
    info: LogLevel.INFO,
    warn: LogLevel.WARN,
    error: LogLevel.ERROR,
  };
  currentLogLevel = levelMap[level.toLowerCase()] ?? LogLevel.INFO;
}

function debug(message) {
  if (currentLogLevel <= LogLevel.DEBUG) {
    console.log(formatMessage('DEBUG', message));
  }
}

function info(message) {
  if (currentLogLevel <= LogLevel.INFO) {
    console.log(formatMessage('INFO', message));
  }
}

function warn(message) {
  if (currentLogLevel <= LogLevel.WARN) {
    console.warn(formatMessage('WARN', message));
  }
}

function error(message) {
  if (currentLogLevel <= LogLevel.ERROR) {
    console.error(formatMessage('ERROR', message));
  }
}

const logger = {
  debug,
  info,
  warn,
  error,
  setLogLevel,
  getCurrentLevel: () => currentLogLevel,
};

// 主程序
export const program = new Command();

program
  .name('bloat-scan')
  .description('EMR Bloat Scanner - 检测电子病历中的过度书写行为')
  .version(pkg.version);

program
  .option('-i, --input <path>', '输入文件或目录路径')
  .option('-o, --output <path>', '输出报告文件路径')
  .option('-r, --rules <path>', '自定义规则文件路径')
  .option('-t, --threshold <number>', '冗余度阈值 (0-100)', '70')
  .option('--include-llm', '启用 LLM 辅助分析（需要 API key）')
  .option('--debug', '启用调试模式')
  .option('--verbose', '启用详细输出模式');

program
  .command('scan')
  .description('扫描病历文件的冗余度')
  .requiredOption('-i, --input <path>', '输入文件或目录路径')
  .option('-o, --output <path>', '输出报告文件路径')
  .option('-r, --rules <path>', '自定义规则文件路径')
  .option('-t, --threshold <number>', '冗余度阈值 (0-100)', '70')
  .option('--include-llm', '启用 LLM 辅助分析')
  .option('--debug', '启用调试模式')
  .option('--verbose', '启用详细输出模式')
  .action(async (options) => {
    if (options.debug) {
      setLogLevel('debug');
    } else if (options.verbose) {
      setLogLevel('info');
    }

    logger.info('开始扫描病历文件...');
    logger.debug(`输入路径: ${options.input}`);
    logger.debug(`输出路径: ${options.output || '默认输出'}`);
    logger.debug(`阈值: ${options.threshold}%`);
    logger.debug(`LLM 辅助: ${options.includeLlm ? '启用' : '禁用'}`);

    // TODO: 实现扫描逻辑
    logger.info('扫描功能开发中...');
  });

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
