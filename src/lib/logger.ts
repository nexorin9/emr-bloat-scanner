/**
 * 日志输出模块
 * 支持多种日志级别、文件输出、友好错误提示和匿名错误统计
 */

import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';

export const LogLevel = {
  DEBUG: 0,
  INFO: 1,
  WARN: 2,
  ERROR: 3,
} as const;

export type LogLevelType = keyof typeof LogLevel;

export let currentLogLevel: number = LogLevel.INFO;

// ============ File Output Support ============
let logFilePath: string | null = null;
let logToFile: boolean = false;
let logFileStream: fs.WriteStream | null = null;

/**
 * 启用日志文件输出
 * @param filePath - 日志文件路径（可选，默认写入系统临时目录）
 */
export function enableFileLog(filePath?: string): void {
  if (filePath) {
    logFilePath = filePath;
  } else {
    // 默认写入系统临时目录
    const logDir = path.join(os.tmpdir(), 'emr-bloat-scanner');
    if (!fs.existsSync(logDir)) {
      fs.mkdirSync(logDir, { recursive: true });
    }
    logFilePath = path.join(logDir, `bloat-scan-${new Date().toISOString().slice(0, 10)}.log`);
  }

  try {
    // 确保目录存在
    const dir = path.dirname(logFilePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    logFileStream = fs.createWriteStream(logFilePath, { flags: 'a', encoding: 'utf-8' });
    logToFile = true;
  } catch (err) {
    console.error(`无法创建日志文件: ${logFilePath}`, err);
  }
}

/**
 * 禁用日志文件输出
 */
export function disableFileLog(): void {
  logToFile = false;
  if (logFileStream) {
    logFileStream.end();
    logFileStream = null;
  }
  logFilePath = null;
}

/**
 * 获取当前日志文件路径
 */
export function getLogFilePath(): string | null {
  return logFilePath;
}

// ============ Anonymous Error Stats ============
interface ErrorStats {
  totalErrors: number;
  errorsByType: Record<string, number>;
  errorsByCode: Record<string, number>;
  lastError: string | null;
  lastErrorTime: string | null;
}

const errorStats: ErrorStats = {
  totalErrors: 0,
  errorsByType: {},
  errorsByCode: {},
  lastError: null,
  lastErrorTime: null,
};

let anonymousStatsEnabled: boolean = false;

/**
 * 启用匿名错误统计（可选）
 */
export function enableAnonymousStats(): void {
  anonymousStatsEnabled = true;
}

/**
 * 禁用匿名错误统计
 */
export function disableAnonymousStats(): void {
  anonymousStatsEnabled = false;
}

/**
 * 获取错误统计信息
 */
export function getErrorStats(): ErrorStats {
  return { ...errorStats };
}

/**
 * 重置错误统计
 */
export function resetErrorStats(): void {
  errorStats.totalErrors = 0;
  errorStats.errorsByType = {};
  errorStats.errorsByCode = {};
  errorStats.lastError = null;
  errorStats.lastErrorTime = null;
}

// ============ Error Tips ============
interface ErrorTip {
  pattern: RegExp;
  tip: string;
}

const errorTips: ErrorTip[] = [
  {
    pattern: /ENOENT|no such file|找不到文件/,
    tip: '请检查文件路径是否正确，确认文件存在且有读取权限。',
  },
  {
    pattern: /EACCES|permission denied|权限不足/,
    tip: '请检查文件/目录权限，或使用管理员权限运行。',
  },
  {
    pattern: /ECONNREFUSED|连接被拒绝/,
    tip: '请检查网络连接，或确认远程服务是否可用。',
  },
  {
    pattern: /ETIMEDOUT|超时/,
    tip: '请检查网络状况，或增加超时时间。',
  },
  {
    pattern: /invalid.*json|JSON.*无效/,
    tip: '请检查配置文件格式是否为有效的 JSON。',
  },
  {
    pattern: /yaml|YAML/,
    tip: '请检查 YAML 配置文件格式是否正确（注意缩进）。',
  },
  {
    pattern: /api.?key|API.?KEY|openai|ANTHROPIC/,
    tip: '请在 .env 文件中配置有效的 API Key，或查看 .env.example 获取示例。',
  },
  {
    pattern: /pdf.*parse|PDF.*解析/,
    tip: '请确认 PDF 文件未损坏且未加密。',
  },
  {
    pattern: /out.?of.?memory|内存不足/,
    tip: '请尝试减少并发处理数（--max-concurrency），或增加系统内存。',
  },
  {
    pattern: /EMFILE|too many open files|打开文件过多/,
    tip: '请关闭不需要的文件，或增加系统文件描述符限制。',
  },
];

/**
 * 根据错误信息获取解决建议
 * @param errorMessage - 错误信息
 * @returns 解决建议字符串
 */
export function getErrorTip(errorMessage: string): string {
  for (const item of errorTips) {
    if (item.pattern.test(errorMessage)) {
      return item.tip;
    }
  }
  return '请查看官方文档或提交 Issue 获取帮助。';
}

/**
 * 格式化友好错误信息
 * @param error - 错误对象或错误信息
 * @returns 格式化后的错误字符串
 */
export function formatFriendlyError(error: Error | string): string {
  const message = typeof error === 'string' ? error : error.message;
  const name = typeof error === 'string' ? 'Error' : error.name;
  const stack = typeof error === 'string' ? null : error.stack;

  const tip = getErrorTip(message);

  let result = `\n❌ ${name}: ${message}\n💡 解决建议: ${tip}`;
  if (stack && currentLogLevel <= LogLevel.DEBUG) {
    result += `\n📋 堆栈信息:\n${stack}`;
  }
  return result;
}

// ============ Log Level Configuration ============
/**
 * 设置日志级别
 * @param level - 日志级别名称 (debug, info, warn, error)
 */
export function setLogLevel(level: LogLevelType | string): void {
  const levelMap: Record<string, number> = {
    debug: LogLevel.DEBUG,
    info: LogLevel.INFO,
    warn: LogLevel.WARN,
    error: LogLevel.ERROR,
  };
  const newLevel = levelMap[level.toLowerCase()];
  currentLogLevel = newLevel ?? LogLevel.INFO;
}

/**
 * 获取当前日志级别名称
 */
export function getCurrentLevelName(): string {
  switch (currentLogLevel) {
    case LogLevel.DEBUG: return 'DEBUG';
    case LogLevel.INFO: return 'INFO';
    case LogLevel.WARN: return 'WARN';
    case LogLevel.ERROR: return 'ERROR';
    default: return 'UNKNOWN';
  }
}

// ============ Timestamp & Formatting ============
/**
 * 获取当前时间戳
 */
function getTimestamp(): string {
  return new Date().toISOString();
}

/**
 * 格式化日志消息
 */
function formatMessage(level: string, message: string): string {
  return `[${getTimestamp()}] [${level}] ${message}`;
}

/**
 * 写入日志到文件
 */
function writeToFile(formatted: string): void {
  if (logToFile && logFileStream) {
    logFileStream.write(formatted + os.EOL);
  }
}

// ============ Core Logging Functions ============
/**
 * 记录错误并收集统计
 */
function recordError(message: string): void {
  if (anonymousStatsEnabled) {
    errorStats.totalErrors++;
    errorStats.lastError = message.slice(0, 200);
    errorStats.lastErrorTime = getTimestamp();

    // 按错误类型分类
    for (const item of errorTips) {
      if (item.pattern.test(message)) {
        errorStats.errorsByType[item.pattern.source] =
          (errorStats.errorsByType[item.pattern.source] || 0) + 1;
        break;
      }
    }

    // 按错误码分类（如果有）
    const codeMatch = message.match(/[A-Z]{2,}_[A-Z0-9]+/);
    if (codeMatch) {
      const code = codeMatch[0];
      errorStats.errorsByCode[code] = (errorStats.errorsByCode[code] || 0) + 1;
    }
  }
}

/**
 * 输出调试日志
 */
export function debug(message: string): void {
  if (currentLogLevel <= LogLevel.DEBUG) {
    const formatted = formatMessage('DEBUG', message);
    console.log(formatted);
    writeToFile(formatted);
  }
}

/**
 * 输出信息日志
 */
export function info(message: string): void {
  if (currentLogLevel <= LogLevel.INFO) {
    const formatted = formatMessage('INFO', message);
    console.log(formatted);
    writeToFile(formatted);
  }
}

/**
 * 输出警告日志
 */
export function warn(message: string): void {
  if (currentLogLevel <= LogLevel.WARN) {
    const formatted = formatMessage('WARN', message);
    console.warn(formatted);
    writeToFile(formatted);
  }
}

/**
 * 输出错误日志
 */
export function error(message: string): void {
  if (currentLogLevel <= LogLevel.ERROR) {
    const formatted = formatMessage('ERROR', message);
    console.error(formatted);
    writeToFile(formatted);
    recordError(message);
  }
}

/**
 * 输出友好错误（带解决建议）
 */
export function friendlyError(error: Error | string): void {
  const formatted = formatFriendlyError(error);
  console.error(formatted);
  const message = typeof error === 'string' ? error : error.message;
  writeToFile(`[${getTimestamp()}] [ERROR] ${message}`);
  recordError(message);
}

/**
 * 记录日志（通用方法）
 */
export function log(level: string, message: string): void {
  const levelMap: Record<string, (msg: string) => void> = {
    debug,
    info,
    warn,
    error,
  };
  const logFn = levelMap[level.toLowerCase()];
  if (logFn) {
    logFn(message);
  } else {
    error(`未知的日志级别: ${level}`);
  }
}

// ============ Progress & Spinner ============
let currentSpinner: NodeJS.Timeout | null = null;
const spinnerChars = ['⠋', '⠙', '⠹', '⠸', '⠼', '⠴', '⠦', '⠧', '⠇', '⠏'];

/**
 * 开始显示旋转动画
 * @param message - 显示的消息
 */
export function startSpinner(message: string): void {
  stopSpinner();
  let index = 0;
  currentSpinner = setInterval(() => {
    process.stderr.write(`\r${spinnerChars[index++ % spinnerChars.length]} ${message}`);
  }, 80);
}

/**
 * 停止旋转动画
 */
export function stopSpinner(): void {
  if (currentSpinner) {
    clearInterval(currentSpinner);
    currentSpinner = null;
    process.stderr.write('\r' + ' '.repeat(50) + '\r');
  }
}

/**
 * 成功提示（带颜色）
 */
export function success(message: string): void {
  const formatted = formatMessage('INFO', `✅ ${message}`);
  console.log(formatted);
  writeToFile(formatted);
}

/**
 * 失败提示（带颜色）
 */
export function fail(message: string): void {
  const formatted = formatMessage('ERROR', `❌ ${message}`);
  console.error(formatted);
  writeToFile(formatted);
}

/**
 * 进度信息
 */
export function progress(current: number, total: number, message?: string): void {
  const pct = total > 0 ? Math.round((current / total) * 100) : 0;
  const barLen = 20;
  const filled = Math.round((pct / 100) * barLen);
  const bar = '█'.repeat(filled) + '░'.repeat(barLen - filled);
  const msg = message ? ` | ${message}` : '';
  const formatted = `\r[${bar}] ${pct}% (${current}/${total})${msg}`;
  process.stderr.write(formatted);
  if (current >= total) {
    process.stderr.write('\n');
  }
}

// ============ Banner & Section ============
/**
 * 打印分隔线
 */
export function divider(): void {
  const line = '─'.repeat(50);
  console.log(line);
  writeToFile(line);
}

/**
 * 打印标题
 */
export function title(text: string): void {
  const line = '─'.repeat(50);
  console.log(`\n${line}\n  ${text}\n${line}`);
}

/**
 * 打印子标题
 */
export function subtitle(text: string): void {
  console.log(`\n▶ ${text}`);
}

// ============ Debug Mode ============
let debugModeEnabled: boolean = false;

/**
 * 启用调试模式（包含更详细信息）
 */
export function enableDebugMode(): void {
  debugModeEnabled = true;
  setLogLevel('debug');
}

/**
 * 禁用调试模式
 */
export function disableDebugMode(): void {
  debugModeEnabled = false;
  setLogLevel('info');
}

/**
 * 是否处于调试模式
 */
export function isDebugMode(): boolean {
  return debugModeEnabled;
}

// ============ Export Logger Object ============
export const logger = {
  // Core logging
  debug,
  info,
  warn,
  error,
  log,
  friendlyError,

  // Log level
  setLogLevel,
  getCurrentLevel: () => currentLogLevel,
  getCurrentLevelName,

  // File output
  enableFileLog,
  disableFileLog,
  getLogFilePath,

  // Debug mode
  enableDebugMode,
  disableDebugMode,
  isDebugMode,

  // Error stats
  enableAnonymousStats,
  disableAnonymousStats,
  getErrorStats,
  resetErrorStats,
  getErrorTip,
  formatFriendlyError,

  // UI helpers
  startSpinner,
  stopSpinner,
  success,
  fail,
  progress,
  divider,
  title,
  subtitle,
};

// ============ Graceful Shutdown ============
/**
 * 关闭日志系统（清理资源）
 */
export function shutdown(): void {
  disableFileLog();
  stopSpinner();
}