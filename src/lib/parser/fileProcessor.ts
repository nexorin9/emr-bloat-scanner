/**
 * File Processor - Batch File Processing Framework
 *
 * Handles file traversal, parsing scheduling, and result aggregation
 * for EMR files in various formats.
 */

import * as fs from 'fs';
import * as path from 'path';
import { TextParser, parseTextFile, createTextParser, ParsedTextResult as TextResult } from './textParser';

// Interfaces for parsed results
export interface ParsedPDFResult {
  rawText: string;
  pages: { page: number; width: number; height: number; text: string }[];
  sections: { title: string; startPage: number; endPage: number; content: string }[];
}

export interface ParsedHTMLResult {
  rawText: string;
  domTree: any;
  sections: { title: string; content: string; level: number }[];
}

export interface ParsedTextResult {
  rawText: string;
  sections: { level: number; title: string; content: string }[];
  headings: { level: number; text: string; position: number }[];
  paragraphs: string[];
  metadata: {
    encoding: string;
    charCount: number;
    wordCount: number;
    lineCount: number;
    headingCount: number;
  };
}

// Unified parsed result type
export interface ParsedDocument {
  filePath: string;
  fileName: string;
  extension: string;
  fileSize: number;
  parsedAt: Date;
  parseResult: TextResult | null;
  parseError?: string;
}

// File processor options
export interface FileProcessorOptions {
  parallel?: boolean;
  maxConcurrency?: number;
  includePatterns?: string[];
  excludePatterns?: string[];
  onError?: (filePath: string, error: Error) => void;
  onProgress?: (current: number, total: number, filePath: string) => void;
  onFileStart?: (filePath: string, index: number, total: number) => void;
  onFileEnd?: (filePath: string, index: number, total: number, duration: number) => void;
}

// Processing timing for each file
export interface FileTiming {
  filePath: string;
  fileSize: number;
  duration: number; // ms
  startTime: Date;
  endTime: Date;
}

// Processing performance summary
export interface ProcessingPerformance {
  totalFiles: number;
  processingTime: number; // ms
  avgTimePerFile: number; // ms
  minTime: number; // ms
  maxTime: number; // ms
  timings: FileTiming[];
}

// Default options
const DEFAULT_OPTIONS: FileProcessorOptions = {
  parallel: true,
  maxConcurrency: 4,
  includePatterns: ['.txt', '.pdf', '.html', '.htm'],
  excludePatterns: ['node_modules', '.git', 'temp', 'tmp'],
  onError: () => {},
  onProgress: () => {},
};

// File extension to parser mapping
const EXTENSION_MAP: Record<string, 'text' | 'pdf' | 'html'> = {
  '.txt': 'text',
  '.text': 'text',
  '.md': 'text',
  '.markdown': 'text',
  '.pdf': 'pdf',
  '.html': 'html',
  '.htm': 'html',
};

/**
 * Check if file should be processed based on patterns
 */
export function shouldProcessFile(filePath: string, options: FileProcessorOptions): boolean {
  const ext = path.extname(filePath).toLowerCase();
  const fileName = path.basename(filePath).toLowerCase();

  // Check include patterns
  if (options.includePatterns && !options.includePatterns.some(p => p.toLowerCase() === ext)) {
    return false;
  }

  // Check exclude patterns
  const fullPathLower = filePath.toLowerCase();
  if (options.excludePatterns && options.excludePatterns.some(p => fullPathLower.includes('/' + p + '/') || fullPathLower.includes('\\' + p + '\\'))) {
    return false;
  }

  // Skip hidden files
  if (fileName.startsWith('.')) {
    return false;
  }

  return true;
}

/**
 * Get file parser type based on extension
 */
export function getParserType(filePath: string): 'text' | 'pdf' | 'html' | 'unknown' {
  const ext = path.extname(filePath).toLowerCase();
  return EXTENSION_MAP[ext] || 'unknown';
}

/**
 * Simple text file parser (fallback for text content)
 */
function parseTextFileSimple(filePath: string): TextResult {
  return parseTextFile(filePath);
}

/**
 * FileProcessor class with performance tracking
 */
export class FileProcessor {
  private options: FileProcessorOptions;
  private parser: TextParser;
  private timings: FileTiming[] = [];
  private startTime: number = 0;
  private endTime: number = 0;

  constructor(options: FileProcessorOptions = {}) {
    this.options = { ...DEFAULT_OPTIONS, ...options };
    this.parser = createTextParser();
  }

  /**
   * Start processing timestamp
   */
  private startTimer(): void {
    this.startTime = Date.now();
    this.timings = [];
  }

  /**
   * End processing and calculate performance statistics
   */
  private endTimer(): ProcessingPerformance {
    this.endTime = Date.now();
    const processingTime = this.endTime - this.startTime;
    const times = this.timings.map(t => t.duration);

    return {
      totalFiles: this.timings.length,
      processingTime,
      avgTimePerFile: this.timings.length > 0 ? processingTime / this.timings.length : 0,
      minTime: times.length > 0 ? Math.min(...times) : 0,
      maxTime: times.length > 0 ? Math.max(...times) : 0,
      timings: this.timings,
    };
  }

  /**
   * Record timing for a processed file
   */
  private recordTiming(filePath: string, fileSize: number, startTime: number, endTime: number): void {
    this.timings.push({
      filePath,
      fileSize,
      duration: endTime - startTime,
      startTime: new Date(startTime),
      endTime: new Date(endTime),
    });
  }

  /**
   * recursively traverse directory and collect files
   */
  async collectFiles(sourcePath: string): Promise<string[]> {
    const files: string[] = [];

    const traverse = async (dir: string) => {
      try {
        const entries = await fs.promises.readdir(dir, { withFileTypes: true });

        for (const entry of entries) {
          const fullPath = path.join(dir, entry.name);

          if (entry.isDirectory()) {
            // Skip excluded directories
            if (!this.options.excludePatterns?.some(p => entry.name.toLowerCase() === p.toLowerCase())) {
              await traverse(fullPath);
            }
          } else if (entry.isFile()) {
            if (shouldProcessFile(fullPath, this.options)) {
              files.push(fullPath);
            }
          }
        }
      } catch (err: any) {
        this.options.onError?.(dir, err);
      }
    };

    const stats = fs.statSync(sourcePath);
    if (stats.isDirectory()) {
      await traverse(sourcePath);
    } else if (stats.isFile()) {
      if (shouldProcessFile(sourcePath, this.options)) {
        files.push(sourcePath);
      }
    }

    return files;
  }

  /**
   * Parse a single file
   */
  async parseFile(filePath: string): Promise<ParsedDocument> {
    const stats = fs.statSync(filePath);
    const ext = path.extname(filePath).toLowerCase();
    const parserType = getParserType(filePath);

    try {
      let result: TextResult | null = null;
      let parseError: string | undefined = undefined;

      switch (parserType) {
        case 'text':
          result = parseTextFileSimple(filePath);
          break;

        case 'pdf':
          // PDF parsing not implemented yet, use text parser as fallback
          result = parseTextFileSimple(filePath);
          break;

        case 'html':
          // HTML parsing not implemented yet, extract text content
          const htmlContent = fs.readFileSync(filePath, 'utf-8');
          // Simple HTML text extraction (remove tags)
          const plainText = htmlContent.replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
            .replace(/<style[\s\S]*?>[\s\S]*?<\/style>/gi, '')
            .replace(/<[^>]+>/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();
          result = this.parser.parseText(plainText);
          break;

        default:
          parseError = `Unsupported file type: ${ext}`;
          this.options.onError?.(filePath, new Error(parseError));
      }

      return {
        filePath,
        fileName: path.basename(filePath),
        extension: ext,
        fileSize: stats.size,
        parsedAt: new Date(),
        parseResult: result,
        parseError,
      };
    } catch (err: any) {
      const errorMsg = err.message || 'Unknown error';
      this.options.onError?.(filePath, err);
      return {
        filePath,
        fileName: path.basename(filePath),
        extension: ext,
        fileSize: stats.size,
        parsedAt: new Date(),
        parseResult: null,
        parseError: errorMsg,
      };
    }
  }

  /**
   * Process single file (synchronous)
   */
  parseFileSync(filePath: string): ParsedDocument {
    const stats = fs.statSync(filePath);
    const ext = path.extname(filePath).toLowerCase();
    const parserType = getParserType(filePath);

    try {
      let result: TextResult | null = null;
      let parseError: string | undefined = undefined;

      switch (parserType) {
        case 'text':
          result = parseTextFileSimple(filePath);
          break;

        case 'pdf':
          result = parseTextFileSimple(filePath);
          break;

        case 'html':
          const htmlContent = fs.readFileSync(filePath, 'utf-8');
          const plainText = htmlContent.replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
            .replace(/<style[\s\S]*?>[\s\S]*?<\/style>/gi, '')
            .replace(/<[^>]+>/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();
          result = this.parser.parseText(plainText);
          break;

        default:
          parseError = `Unsupported file type: ${ext}`;
          this.options.onError?.(filePath, new Error(parseError));
      }

      return {
        filePath,
        fileName: path.basename(filePath),
        extension: ext,
        fileSize: stats.size,
        parsedAt: new Date(),
        parseResult: result,
        parseError,
      };
    } catch (err: any) {
      const errorMsg = err.message || 'Unknown error';
      this.options.onError?.(filePath, err);
      return {
        filePath,
        fileName: path.basename(filePath),
        extension: ext,
        fileSize: stats.size,
        parsedAt: new Date(),
        parseResult: null,
        parseError: errorMsg,
      };
    }
  }

  /**
   * Process files in parallel
   */
  async processFiles(files: string[]): Promise<ParsedDocument[]> {
    const results: ParsedDocument[] = [];
    const total = files.length;
    let processed = 0;

    const processWithConcurrency = async (fileList: string[], concurrency: number) => {
      const chunks: string[][] = [];
      for (let i = 0; i < fileList.length; i += concurrency) {
        chunks.push(fileList.slice(i, i + concurrency));
      }

      for (const chunk of chunks) {
        const chunkResults = await Promise.all(chunk.map(file => this.parseFile(file)));
        results.push(...chunkResults);
        processed += chunk.length;

        // Report progress
        chunkResults.forEach((r, index) => {
          this.options.onProgress?.(processed - chunk.length + index + 1, total, r.filePath);
        });
      }
    };

    await processWithConcurrency(files, this.options.maxConcurrency);

    return results;
  }

  /**
   * Process files in sequence
   */
  async processFilesSequential(files: string[]): Promise<ParsedDocument[]> {
    const results: ParsedDocument[] = [];
    const total = files.length;

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const result = await this.parseFile(file);
      results.push(result);
      this.options.onProgress?.(i + 1, total, file);
    }

    return results;
  }

  /**
   * Process directory
   */
  async processDirectory(sourcePath: string): Promise<ParsedDocument[]> {
    const files = await this.collectFiles(sourcePath);

    if (this.options.parallel) {
      return this.processFiles(files);
    } else {
      return this.processFilesSequential(files);
    }
  }

  /**
   * Get summary of processed documents
   */
  getSummary(documents: ParsedDocument[]): { total: number; succeeded: number; failed: number; avgSize: number } {
    const succeeded = documents.filter(d => d.parseResult !== null && !d.parseError).length;
    const failed = documents.length - succeeded;
    const totalSize = documents.reduce((sum, d) => sum + d.fileSize, 0);

    return {
      total: documents.length,
      succeeded,
      failed,
      avgSize: documents.length > 0 ? totalSize / documents.length : 0,
    };
  }

  /**
   * Filter documents by extension
   */
  filterByExtension(documents: ParsedDocument[], extension: string): ParsedDocument[] {
    return documents.filter(d => d.extension.toLowerCase() === extension.toLowerCase());
  }

  /**
 * Filter successful parses only
   */
  filterSuccessful(documents: ParsedDocument[]): ParsedDocument[] {
    return documents.filter(d => d.parseResult !== null && !d.parseError);
  }

  /**
   * Get processing performance statistics
   */
  getPerformance(): ProcessingPerformance | null {
    if (this.timings.length === 0) {
      return null;
    }
    return this.endTimer();
  }

  /**
   * Reset performance timing
   */
  resetPerformance(): void {
    this.timings = [];
    this.startTime = 0;
    this.endTime = 0;
  }
}

/**
 * Factory function to create file processor
 */
export function createFileProcessor(options: FileProcessorOptions = {}): FileProcessor {
  return new FileProcessor(options);
}

/**
 * Process single file (convenience function)
 */
export function processFile(filePath: string, options: FileProcessorOptions = {}): ParsedDocument {
  const processor = createFileProcessor(options);
  return processor.parseFileSync(filePath);
}

/**
 * Process directory (convenience function)
 */
export async function processDirectory(sourcePath: string, options: FileProcessorOptions = {}): Promise<ParsedDocument[]> {
  const processor = createFileProcessor(options);
  return processor.processDirectory(sourcePath);
}

/**
 * Format size to human readable string
 */
export function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes}B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)}KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(1)}MB`;
  const gb = mb / 1024;
  return `${gb.toFixed(2)}GB`;
}

/**
 * Format duration to human readable string
 */
export function formatDuration(ms: number): string {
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
 * Calculate processing estimate
 */
export function calculateEstimate(
  processed: number,
  total: number,
  elapsedMs: number
): { remainingMs: number; totalTimeMs: number; percentage: number; speed: number } {
  const percentage = total > 0 ? (processed / total) * 100 : 0;
  const timePerItem = processed > 0 ? elapsedMs / processed : 0;
  const remainingItems = total - processed;
  const remainingMs = remainingItems * timePerItem;
  const totalTimeMs = elapsedMs + remainingMs;
  const speed = elapsedMs > 0 ? processed / (elapsedMs / 1000) : 0;

  return {
    remainingMs,
    totalTimeMs,
    percentage,
    speed,
  };
}

export default FileProcessor;
