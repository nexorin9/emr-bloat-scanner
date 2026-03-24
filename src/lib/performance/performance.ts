/**
 * Performance Optimizer - Batch Processing Performance Module
 *
 * Provides:
 * - Progress display with progress bar and timing
 * - Concurrency control with configurable limits
 * - Memory optimization hints
 * - Processing statistics and timing
 * - Rate limiting support
 */

import { logger } from '../logger.js';

// Processing statistics interface
export interface ProcessingStats {
  totalFiles: number;
  processedFiles: number;
  successfulFiles: number;
  failedFiles: number;
  skippedFiles: number;
  totalSize: number;
  processedSize: number;
  startTime: Date;
  lastUpdate: Date;
  avgSpeed: number; // Files per second
  estimatedTotalTime: number; // Seconds
  estimatedRemainingTime: number; // Seconds
}

// Concurrency control settings
export interface ConcurrencySettings {
  maxConcurrent: number;
  rateLimit: number; // Requests per second (0 = unlimited)
  batchDelay: number; // Delay between batches in ms
}

// Default settings
const DEFAULT_CONCURRENCY: ConcurrencySettings = {
  maxConcurrent: 4,
  rateLimit: 0,
  batchDelay: 0,
};

// Processing result summary
export interface ProcessingSummary {
  total: number;
  successful: number;
  failed: number;
  skipped: number;
  totalSize: number;
  processingTime: number; // ms
  avgTimePerFile: number; // ms
}

/**
 * Performance monitor class for tracking processing progress
 */
export class PerformanceMonitor {
  private stats: ProcessingStats;
  private rateLimitTimer: NodeJS.Timeout | null = null;
  private requestCount: number = 0;
  private lastBatchTime: number = 0;

  constructor(totalFiles: number, totalSize: number = 0) {
    const now = new Date();
    this.stats = {
      totalFiles,
      processedFiles: 0,
      successfulFiles: 0,
      failedFiles: 0,
      skippedFiles: 0,
      totalSize,
      processedSize: 0,
      startTime: now,
      lastUpdate: now,
      avgSpeed: 0,
      estimatedTotalTime: 0,
      estimatedRemainingTime: 0,
    };
    this.lastBatchTime = Date.now();
  }

  /**
   * Record successful file processing
   */
  recordSuccess(fileSize: number = 0): void {
    this.stats.processedFiles++;
    this.stats.successfulFiles++;
    this.stats.processedSize += fileSize;
    this.stats.lastUpdate = new Date();
    this.updateSpeedStats();
  }

  /**
   * Record failed file processing
   */
  recordFailure(fileSize: number = 0): void {
    this.stats.processedFiles++;
    this.stats.failedFiles++;
    this.stats.processedSize += fileSize;
    this.stats.lastUpdate = new Date();
    this.updateSpeedStats();
  }

  /**
   * Record skipped file
   */
  recordSkipped(fileSize: number = 0): void {
    this.stats.processedFiles++;
    this.stats.skippedFiles++;
    this.stats.processedSize += fileSize;
    this.stats.lastUpdate = new Date();
    this.updateSpeedStats();
  }

  /**
   * Update speed statistics
   */
  private updateSpeedStats(): void {
    const elapsed = (Date.now() - this.stats.startTime.getTime()) / 1000; // seconds
    if (elapsed > 0) {
      this.stats.avgSpeed = this.stats.processedFiles / elapsed;
    }

    // Estimate total time
    if (this.stats.avgSpeed > 0) {
      this.stats.estimatedTotalTime = this.stats.totalFiles / this.stats.avgSpeed;
      this.stats.estimatedRemainingTime = this.stats.estimatedTotalTime - elapsed;
    }
  }

  /**
   * Get current statistics
   */
  getStats(): ProcessingStats {
    this.updateSpeedStats();
    return { ...this.stats };
  }

  /**
   * Get processing summary
   */
  getSummary(): ProcessingSummary {
    const processingTime = Date.now() - this.stats.startTime.getTime();
    return {
      total: this.stats.totalFiles,
      successful: this.stats.successfulFiles,
      failed: this.stats.failedFiles,
      skipped: this.stats.skippedFiles,
      totalSize: this.stats.processedSize,
      processingTime,
      avgTimePerFile: this.stats.successfulFiles > 0
        ? processingTime / this.stats.successfulFiles
        : 0,
    };
  }

  /**
   * Format time duration to human readable string
   */
  formatDuration(ms: number): string {
    if (ms < 1000) return `${ms}ms`;
    const seconds = Math.floor(ms / 1000);
    if (seconds < 60) return `${seconds}s`;
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;
    if (minutes < 60) return `${minutes}m ${remainingSeconds}s`;
    const hours = Math.floor(minutes / 60);
    const remainingMinutes = minutes % 60;
    return `${hours}h ${remainingMinutes}m ${remainingSeconds}s`;
  }

  /**
   * Format size to human readable string
   */
  formatSize(bytes: number): string {
    if (bytes < 1024) return `${bytes}B`;
    const kb = bytes / 1024;
    if (kb < 1024) return `${kb.toFixed(1)}KB`;
    const mb = kb / 1024;
    if (mb < 1024) return `${mb.toFixed(1)}MB`;
    const gb = mb / 1024;
    return `${gb.toFixed(2)}GB`;
  }

  /**
   * Print progress bar to console
   */
  printProgress(current: number, total: number, message?: string): void {
    const width = 40;
    const percentage = total > 0 ? Math.round((current / total) * 100) : 0;
    const filled = Math.round((width * current) / total);
    const empty = width - filled;

    const stats = this.getStats();
    const speedText = stats.avgSpeed >= 1
      ? `${stats.avgSpeed.toFixed(2)} files/s`
      : `${(1 / stats.avgSpeed).toFixed(1)} s/file`;

    const remainingText = stats.estimatedRemainingTime > 0
      ? `ETA: ${this.formatDuration(stats.estimatedRemainingTime * 1000)}`
      : '';

    const progressBar = `[${'='.repeat(filled)}${' '.repeat(empty)}] ${percentage}%`;
    const statsText = `${current}/${total} files (${this.formatSize(stats.processedSize)})`;

    let output = `\r${progressBar} ${statsText} | ${speedText}`;
    if (remainingText) {
      output += ` | ${remainingText}`;
    }
    if (message) {
      output += ` | ${message}`;
    }

    process.stderr.write(output);
  }

  /**
   * Print final summary
   */
  printSummary(summary: ProcessingSummary): void {
    const timeStr = this.formatDuration(summary.processingTime);
    console.log('\n');
    console.log('=' .repeat(50));
    console.log('Processing Summary');
    console.log('=' .repeat(50));
    console.log(`Total files:      ${summary.total}`);
    console.log(`Successful:       ${summary.successful} ✓`);
    console.log(`Failed:           ${summary.failed} ✗`);
    console.log(`Skipped:          ${summary.skipped}`);
    console.log(`Total size:       ${this.formatSize(summary.totalSize)}`);
    console.log(`Processing time:  ${timeStr}`);
    console.log(`Avg time/file:    ${summary.avgTimePerFile.toFixed(0)}ms`);
    if (summary.processingTime > 0) {
      const fps = (summary.successful / (summary.processingTime / 1000)).toFixed(2);
      console.log(`Effective speed:  ${fps} files/s`);
    }
    console.log('=' .repeat(50));
  }
}

/**
 * Concurrency limiter class
 */
export class ConcurrencyLimiter {
  private maxConcurrent: number;
  private rateLimit: number;
  private batchDelay: number;
  private activeCount: number = 0;
  private queue: (() => Promise<void>)[] = [];
  private lastRequestTime: number = 0;

  constructor(settings: ConcurrencySettings = DEFAULT_CONCURRENCY) {
    this.maxConcurrent = settings.maxConcurrent;
    this.rateLimit = settings.rateLimit || 0;
    this.batchDelay = settings.batchDelay || 0;
  }

  /**
   * Execute task with concurrency control
   */
  async execute<T>(task: () => Promise<T>): Promise<T> {
    // Wait if at capacity
    while (this.activeCount >= this.maxConcurrent) {
      await new Promise(resolve => setTimeout(resolve, 10));
    }

    // Rate limiting
    if (this.rateLimit > 0) {
      const now = Date.now();
      const minInterval = 1000 / this.rateLimit;
      const elapsed = now - this.lastRequestTime;

      if (elapsed < minInterval) {
        await new Promise(resolve => setTimeout(resolve, minInterval - elapsed));
      }
      this.lastRequestTime = Date.now();
    }

    this.activeCount++;
    try {
      const result = await task();
      return result;
    } finally {
      this.activeCount--;
    }
  }

  /**
   * Execute batch with concurrency control
   */
  async executeBatch<T>(tasks: (() => Promise<T>)[]): Promise<T[]> {
    const results: T[] = [];
    const batchDelay = this.batchDelay > 0 ? this.batchDelay : 0;

    for (let i = 0; i < tasks.length; i++) {
      const result = await this.execute(tasks[i]);
      results.push(result);

      // Delay after batch if configured
      if (batchDelay > 0 && (i + 1) % this.maxConcurrent === 0) {
        await new Promise(resolve => setTimeout(resolve, batchDelay));
      }
    }

    return results;
  }

  /**
   * Get current active count
   */
  getActiveCount(): number {
    return this.activeCount;
  }

  /**
   * Reset limiter state
   */
  reset(): void {
    this.activeCount = 0;
    this.lastRequestTime = 0;
  }
}

/**
 * Memory optimization helper
 */
export class MemoryOptimizer {
  private maxMemoryUsage: number;
  private cleanupCallbacks: Array<() => void> = [];

  constructor(maxMemoryMB: number = 500) {
    this.maxMemoryUsage = maxMemoryMB * 1024 * 1024;
  }

  /**
   * Register cleanup callback
   */
  onCleanup(callback: () => void): void {
    this.cleanupCallbacks.push(callback);
  }

  /**
   * Get current memory usage
   */
  getMemoryUsage(): number {
    if (typeof process !== 'undefined' && process.memoryUsage) {
      return process.memoryUsage().heapUsed;
    }
    return 0;
  }

  /**
   * Check if memory usage is within limits
   */
  isMemorySafe(): boolean {
    return this.getMemoryUsage() < this.maxMemoryUsage;
  }

  /**
   * Trigger cleanup callbacks if memory is tight
   */
  possiblyCleanup(): void {
    if (!this.isMemorySafe()) {
      this.cleanup();
    }
  }

  /**
   * Force cleanup
   */
  cleanup(): void {
    logger.debug('Running memory cleanup...');
    for (const callback of this.cleanupCallbacks) {
      try {
        callback();
      } catch (err) {
        logger.error(`Cleanup callback failed: ${err}`);
      }
    }
    // Force garbage collection if available
    if (typeof global !== 'undefined' && (global as any).gc) {
      (global as any).gc();
    }
  }

  /**
   * Create memory-safe wrapper for a function
   */
  wrapMemorySafe<T extends (...args: any[]) => any>(fn: T): T {
    return ((...args: any[]) => {
      this.possiblyCleanup();
      return fn(...args);
    }) as T;
  }
}

/**
 * Timing utility for performance measurement
 */
export class TimingUtil {
  private timers: Map<string, number> = new Map();
  private cumulative: Map<string, number> = new Map();

  /**
   * Start timing a named operation
   */
  start(name: string): void {
    this.timers.set(name, performance.now());
  }

  /**
   * Stop timing and return elapsed time
   */
  stop(name: string): number {
    const start = this.timers.get(name);
    if (start === undefined) {
      throw new Error(`Timer "${name}" not started`);
    }
    const elapsed = performance.now() - start;
    this.timers.delete(name);

    // Accumulate for average calculation
    const current = this.cumulative.get(name) || 0;
    this.cumulative.set(name, current + elapsed);

    return elapsed;
  }

  /**
   * Get average time for an operation
   */
  getAverage(name: string): number {
    const total = this.cumulative.get(name) || 0;
    // We don't track count, so return total for now
    return total;
  }

  /**
   * Reset a timer
   */
  reset(name: string): void {
    this.timers.delete(name);
    this.cumulative.delete(name);
  }

  /**
   * Reset all timers
   */
  resetAll(): void {
    this.timers.clear();
    this.cumulative.clear();
  }

  /**
   * Get timing report
   */
  getReport(): Record<string, number> {
    const report: Record<string, number> = {};
    for (const [name, total] of this.cumulative.entries()) {
      report[name] = total;
    }
    return report;
  }
}

// Export utility functions
/**
 * Create a new performance monitor
 */
export function createPerformanceMonitor(totalFiles: number, totalSize: number = 0): PerformanceMonitor {
  return new PerformanceMonitor(totalFiles, totalSize);
}

/**
 * Create a new concurrency limiter
 */
export function createConcurrencyLimiter(settings?: ConcurrencySettings): ConcurrencyLimiter {
  return new ConcurrencyLimiter(settings);
}

/**
 * Create a new memory optimizer
 */
export function createMemoryOptimizer(maxMemoryMB?: number): MemoryOptimizer {
  return new MemoryOptimizer(maxMemoryMB);
}

/**
 * Create a new timing utility
 */
export function createTimingUtil(): TimingUtil {
  return new TimingUtil();
}

// Memoization helper for expensive computations
const memoCache = new Map<string, any>();

/**
 * Memoize a function result
 */
export function memoize<T>(key: string, compute: () => T): T {
  if (memoCache.has(key)) {
    return memoCache.get(key) as T;
  }
  const result = compute();
  memoCache.set(key, result);
  return result;
}

/**
 * Clear memoization cache
 */
export function clearMemoCache(): void {
  memoCache.clear();
}

/**
 * Calculate processing estimate
 */
export function calculateEstimate(
  processed: number,
  total: number,
  elapsedMs: number
): { remainingMs: number; totalTimeMs: number; percentage: number } {
  const percentage = total > 0 ? (processed / total) * 100 : 0;
  const timePerItem = processed > 0 ? elapsedMs / processed : 0;
  const remainingItems = total - processed;
  const remainingMs = remainingItems * timePerItem;
  const totalTimeMs = elapsedMs + remainingMs;

  return {
    remainingMs,
    totalTimeMs,
    percentage,
  };
}

export default {
  PerformanceMonitor,
  ConcurrencyLimiter,
  MemoryOptimizer,
  TimingUtil,
  createPerformanceMonitor,
  createConcurrencyLimiter,
  createMemoryOptimizer,
  createTimingUtil,
  memoize,
  clearMemoCache,
  calculateEstimate,
};
