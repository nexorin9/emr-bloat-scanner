/**
 * Performance CLI - Performance Optimization CLI Interface
 *
 * Integrates performance monitoring into the CLI workflow
 */

import * as fs from 'fs';
import * as path from 'path';
import { logger } from '../logger.js';
import { createFileProcessor } from '../parser/fileProcessor.js';
import { PerformanceMonitor, ConcurrencyLimiter, createConcurrencyLimiter, calculateEstimate, ConcurrencySettings } from '../performance/performance.js';

// Extension type
type Extension = '.txt' | '.text' | '.md' | '.markdown' | '.pdf' | '.html' | '.htm';

/**
 * Create concurrency limiter with defaults
 */
function createLimiterWithDefaults(settings: Partial<ConcurrencySettings>): ConcurrencyLimiter {
  return createConcurrencyLimiter({
    maxConcurrent: settings.maxConcurrent || 4,
    rateLimit: settings.rateLimit || 0,
    batchDelay: settings.batchDelay || 0,
  });
}

/**
 * Count files in directory
 */
function countFiles(sourcePath: string, includePatterns: string[]): number {
  let count = 0;

  const traverse = (dir: string) => {
    try {
      const entries = fs.readdirSync(dir, { withFileTypes: true });
      for (const entry of entries) {
        const fullPath = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          traverse(fullPath);
        } else if (entry.isFile()) {
          const ext = path.extname(entry.name).toLowerCase() as Extension;
          if (includePatterns.includes(ext)) {
            count++;
          }
        }
      }
    } catch (err) {
      // Skip directories we can't read
    }
  };

  if (fs.existsSync(sourcePath)) {
    const stats = fs.statSync(sourcePath);
    if (stats.isDirectory()) {
      traverse(sourcePath);
    } else if (stats.isFile()) {
      const ext = path.extname(sourcePath).toLowerCase() as Extension;
      if (includePatterns.includes(ext)) {
        count = 1;
      }
    }
  }

  return count;
}

/**
 * Process files with progress display
 */
export async function processWithProgress(
  sourcePath: string,
  options: {
    output?: string;
    threshold?: number;
    maxConcurrency?: number;
    rateLimit?: number;
    verbose?: boolean;
    quiet?: boolean;
    debug?: boolean;
    parallel?: boolean;
  }
): Promise<void> {
  const includePatterns: Extension[] = ['.txt', '.text', '.md', '.markdown', '.pdf', '.html', '.htm'];
  const verbose = options.verbose || options.debug;
  const quiet = options.quiet;

  // Count files
  const totalFiles = countFiles(sourcePath, includePatterns);

  if (totalFiles === 0) {
    logger.warn('No files found matching the patterns');
    return;
  }

  logger.info(`Found ${totalFiles} file(s) to process`);

  // Create performance monitor
  const monitor = new PerformanceMonitor(totalFiles);

  // Create concurrency limiter
  const limiter = createLimiterWithDefaults({
    maxConcurrent: options.maxConcurrency || 4,
    rateLimit: options.rateLimit || 0,
  });

  // Create file processor
  const processor = createFileProcessor({
    parallel: options.parallel !== false,
    maxConcurrency: options.maxConcurrency || 4,
    onError: (filePath, error) => {
      monitor.recordFailure();
      if (verbose) {
        logger.error(`Failed to process ${filePath}: ${error.message}`);
      }
    },
    onProgress: (current, total, filePath) => {
      if (!quiet && !verbose) {
        monitor.printProgress(current, total);
      } else if (verbose) {
        logger.info(`Processed: ${filePath}`);
      }
    },
  });

  // List files to process
  let files: string[] = [];
  const stats = fs.statSync(sourcePath);
  if (stats.isDirectory()) {
    const traverse = (dir: string) => {
      try {
        const entries = fs.readdirSync(dir, { withFileTypes: true });
        for (const entry of entries) {
          const fullPath = path.join(dir, entry.name);
          if (entry.isDirectory()) {
            traverse(fullPath);
          } else if (entry.isFile()) {
            const ext = path.extname(entry.name).toLowerCase() as Extension;
            if (includePatterns.includes(ext)) {
              files.push(fullPath);
            }
          }
        }
      } catch (err) {
        // Skip directories we can't read
      }
    };
    traverse(sourcePath);
  } else if (stats.isFile()) {
    const ext = path.extname(sourcePath).toLowerCase() as Extension;
    if (includePatterns.includes(ext)) {
      files = [sourcePath];
    }
  }

  // Process files with progress
  logger.info('Starting processing...');
  monitor.printProgress(0, totalFiles);

  const startTime = Date.now();

  try {
    const results = await processor.processFiles(files);

    const elapsed = Date.now() - startTime;
    const summary = monitor.getSummary();

    // Print final summary
    monitor.printSummary(summary);

    // Calculate and display timing breakdown
    const avgTime = results.length > 0 ? elapsed / results.length : 0;
    if (verbose) {
      console.log('\nDetailed timing:');
      for (let i = 0; i < Math.min(10, results.length); i++) {
        console.log(`  File ${i + 1}: ${results[i].fileName} - ${(results[i].fileSize / 1024).toFixed(2)}KB`);
      }
    }

    // Save results if output specified
    if (options.output) {
      const outputDir = path.dirname(options.output);
      if (!fs.existsSync(outputDir)) {
        fs.mkdirSync(outputDir, { recursive: true });
      }

      const report = {
        summary: {
          total: results.length,
          processedAt: new Date().toISOString(),
          processingTime: elapsed,
        },
        results: results.map(r => ({
          filePath: r.filePath,
          fileName: r.fileName,
          fileSize: r.fileSize,
          extension: r.extension,
          successful: r.parseResult !== null && !r.parseError,
          error: r.parseError,
        })),
      };

      fs.writeFileSync(options.output, JSON.stringify(report, null, 2));
      logger.info(`Results saved to ${options.output}`);
    }
  } catch (error) {
    logger.error(`Processing failed: ${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  }
}

/**
 * batch process directory with concurrency control
 */
export async function batchProcess(
  sourcePath: string,
  processor: any,
  options: {
    maxConcurrency?: number;
    rateLimit?: number;
    onFile?: (filePath: string, index: number, total: number) => void;
    onError?: (filePath: string, error: Error) => void;
  }
): Promise<any[]> {
  const limiter = createLimiterWithDefaults({
    maxConcurrent: options.maxConcurrency || 4,
    rateLimit: options.rateLimit || 0,
  });

  // Collect files
  const files: string[] = [];
  const stats = fs.statSync(sourcePath);
  if (stats.isDirectory()) {
    const traverse = (dir: string) => {
      try {
        const entries = fs.readdirSync(dir, { withFileTypes: true });
        for (const entry of entries) {
          const fullPath = path.join(dir, entry.name);
          if (entry.isDirectory()) {
            traverse(fullPath);
          } else if (entry.isFile()) {
            files.push(fullPath);
          }
        }
      } catch (err) {
        // Skip directories we can't read
      }
    };
    traverse(sourcePath);
  } else if (stats.isFile()) {
    files.push(sourcePath);
  }

  // Create tasks
  const tasks = files.map((filePath, index) => {
    return () => limiter.execute(() => processor(filePath, index));
  });

  // Execute with progress
  const results: any[] = [];
  for (let i = 0; i < tasks.length; i++) {
    const result = await tasks[i]();
    results.push(result);

    if (options.onFile) {
      options.onFile(files[i], i + 1, files.length);
    }
  }

  return results;
}

/**
 * throttled iteration over files
 */
export async function* throttledFileIterator(
  sourcePath: string,
  options: {
    rateLimit?: number;
    batchSize?: number;
    delayBetweenBatches?: number;
  } = {}
): AsyncGenerator<string> {
  const { rateLimit = 0, batchSize = 10, delayBetweenBatches = 0 } = options;

  const files: string[] = [];
  const stats = fs.statSync(sourcePath);
  if (stats.isDirectory()) {
    const traverse = (dir: string) => {
      try {
        const entries = fs.readdirSync(dir, { withFileTypes: true });
        for (const entry of entries) {
          const fullPath = path.join(dir, entry.name);
          if (entry.isDirectory()) {
            traverse(fullPath);
          } else if (entry.isFile()) {
            files.push(fullPath);
          }
        }
      } catch (err) {
        // Skip directories we can't read
      }
    };
    traverse(sourcePath);
  } else if (stats.isFile()) {
    files.push(sourcePath);
  }

  for (let i = 0; i < files.length; i++) {
    if (rateLimit > 0) {
      const minInterval = 1000 / rateLimit;
      await new Promise(resolve => setTimeout(resolve, minInterval));
    }

    yield files[i];

    // Delay after batch
    if ((i + 1) % batchSize === 0 && delayBetweenBatches > 0) {
      await new Promise(resolve => setTimeout(resolve, delayBetweenBatches));
    }
  }
}

/**
 * Get file size estimate
 */
export function getFileSizeEstimate(sourcePath: string): number {
  let totalSize = 0;

  const traverse = (dir: string) => {
    try {
      const entries = fs.readdirSync(dir, { withFileTypes: true });
      for (const entry of entries) {
        const fullPath = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          traverse(fullPath);
        } else if (entry.isFile()) {
          try {
            totalSize += fs.statSync(fullPath).size;
          } catch (err) {
            // Skip files we can't stat
          }
        }
      }
    } catch (err) {
      // Skip directories we can't read
    }
  };

  if (fs.existsSync(sourcePath)) {
    const stats = fs.statSync(sourcePath);
    if (stats.isDirectory()) {
      traverse(sourcePath);
    } else if (stats.isFile()) {
      try {
        totalSize = stats.size;
      } catch (err) {
        // Ignore
      }
    }
  }

  return totalSize;
}

export default {
  processWithProgress,
  batchProcess,
  throttledFileIterator,
  getFileSizeEstimate,
  countFiles,
};
