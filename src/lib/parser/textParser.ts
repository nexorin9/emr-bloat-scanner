/**
 * Text Parser - Pure Text and Markdown EMR File Parser
 *
 * Parses plain text and Markdown formatted medical records,
 * extracting structure including headings and paragraphs.
 */

import * as fs from 'fs';
import * as path from 'path';

/**
 * Text section interface
 */
export interface TextSection {
  level: number;
  title: string;
  content: string;
  startPos: number;
  endPos: number;
}

/**
 * Parsed text result interface
 */
export interface ParsedTextResult {
  rawText: string;
  sections: TextSection[];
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

/**
 * Encoding detection result
 */
export interface EncodingDetection {
  encoding: 'utf-8' | 'gbk' | 'gb2312' | 'utf-16le' | 'utf-16be';
  bom: boolean;
  confidence: number;
}

/**
 * Text parser options
 */
export interface TextParserOptions {
  defaultEncoding?: 'utf-8' | 'gbk' | 'auto';
  minHeadingLevel?: number;
  maxHeadingLevel?: number;
  detectHeadings?: boolean;
  splitParagraphs?: boolean;
}

/**
 * Default options
 */
const DEFAULT_OPTIONS: TextParserOptions = {
  defaultEncoding: 'auto',
  minHeadingLevel: 1,
  maxHeadingLevel: 6,
  detectHeadings: true,
  splitParagraphs: true,
};

/**
 * Encoding detection patterns
 */
const ENCODING_PATTERNS = {
  'utf-8-bom': { bytes: [0xef, 0xbb, 0xbf], name: 'utf-8', confidence: 0.95 },
  'utf-16le-bom': { bytes: [0xff, 0xfe], name: 'utf-16le', confidence: 0.95 },
  'utf-16be-bom': { bytes: [0xfe, 0xff], name: 'utf-16be', confidence: 0.95 },
  'gbk-common': { bytes: [0xa1, 0xa4], name: 'gbk', confidence: 0.8 }, // Chinese punctuation
};

/**
 * Detect text encoding from buffer
 */
export function detectEncoding(buffer: Buffer, fallback: string = 'utf-8'): EncodingDetection {
  // Check BOM
  if (buffer.length >= 3) {
    const utf8Bom = buffer[0] === 0xef && buffer[1] === 0xbb && buffer[2] === 0xbf;
    if (utf8Bom) {
      return { encoding: 'utf-8', bom: true, confidence: 0.98 };
    }
  }

  if (buffer.length >= 2) {
    const utf16leBom = buffer[0] === 0xff && buffer[1] === 0xfe;
    if (utf16leBom) {
      return { encoding: 'utf-16le', bom: true, confidence: 0.98 };
    }

    const utf16beBom = buffer[0] === 0xfe && buffer[1] === 0xff;
    if (utf16beBom) {
      return { encoding: 'utf-16be', bom: true, confidence: 0.98 };
    }
  }

  // No BOM, try to detect based on content patterns
  if (buffer.length > 10) {
    // Check for Chinese characters (common in gbk/gb2312)
    let chineseByteCount = 0;
    let totalTextBytes = 0;

    for (let i = 0; i < Math.min(buffer.length, 1000); i++) {
      const byte = buffer[i];
      // Skip ASCII
      if (byte < 128) {
        totalTextBytes++;
        continue;
      }
      // Check for GBK range (high byte)
      if (byte >= 0x81 && byte <= 0xfe) {
        chineseByteCount++;
        totalTextBytes += 2;
        i++; // Skip next byte
      } else {
        totalTextBytes++;
      }
    }

    // If significant Chinese content, prefer GBK
    if (chineseByteCount > 10 && totalTextBytes > 0) {
      const ratio = chineseByteCount / totalTextBytes;
      if (ratio > 0.1) {
        return { encoding: 'gbk', bom: false, confidence: Math.min(ratio * 2, 0.9) };
      }
    }
  }

  // Default to UTF-8
  return { encoding: 'utf-8', bom: false, confidence: 0.5 };
}

/**
 * Read file with auto-detected encoding
 */
export function readTextFile(filePath: string, encoding: 'auto' | string = 'auto'): { text: string; detectedEncoding: string } {
  const buffer = fs.readFileSync(filePath);

  const detected = encoding === 'auto' ? detectEncoding(buffer) : { encoding: encoding as any, bom: false, confidence: 1 };
  const actualEncoding = detected.encoding === 'gbk' ? 'gb18030' : detected.encoding;

  // Remove BOM if present
  let contentBuffer = buffer;
  if (detected.bom) {
    if (detected.encoding === 'utf-8') {
      contentBuffer = buffer.slice(3);
    } else if (detected.encoding === 'utf-16le') {
      contentBuffer = buffer.slice(2);
    } else if (detected.encoding === 'utf-16be') {
      contentBuffer = buffer.slice(2);
    }
  }

  const text = contentBuffer.toString(actualEncoding as BufferEncoding);

  return {
    text,
    detectedEncoding: detected.encoding,
  };
}

/**
 * Detect heading from text line
 */
export function detectHeading(line: string): { level: number; title: string } | null {
  // Markdown style headings
  const markdownHeading = line.match(/^(#{1,6})\s+(.+)$/);
  if (markdownHeading) {
    return {
      level: markdownHeading[1].length,
      title: markdownHeading[2].trim(),
    };
  }

  // Chinese document style (e.g., "一、患者主诉", "1. 现病史")
  const cnHeading = line.match(/^([一二三四五六七八九十\d]+)[、\.]\s*(.+)$/);
  if (cnHeading) {
    let level = 1;
    if (cnHeading[1].match(/^[一二三四五六七八九十]+$/)) {
      // Chinese numbered
      level = Math.min(['一', '二', '三', '四', '五', '六', '七', '八', '九', '十'].indexOf(cnHeading[1]) + 1, 6);
    } else if (cnHeading[1].match(/^\d+$/)) {
      level = Math.min(parseInt(cnHeading[1], 10), 6);
    }
    return { level, title: cnHeading[2].trim() };
  }

  // Uppercase Roman numerals (e.g., "I. Patien")
  const romanHeading = line.match(/^([IVX]+)\.\s+(.+)$/);
  if (romanHeading) {
    return {
      level: 1,
      title: romanHeading[2].trim(),
    };
  }

  // Indented headings (common in clinical notes)
  const indentedHeading = line.match(/^(\s{2,})[^\s]/);
  if (indentedHeading && line.length > 10) {
    const indentLevel = Math.min(Math.floor(indentedHeading[1].length / 2), 5);
    return { level: indentLevel + 1, title: line.trim() };
  }

  // All uppercase or mixed case long lines might be headings
  // 注意：正则使用非捕获组而非字符类来匹配关键词列表
  const potentialHeading = line.match(/^[A-Z\u4e00-\u9fa5][^!?,;]*(?:病史|主诉|诊断|治疗|建议|备注|说明).*$/);
  if (potentialHeading && line.length > 15 && line.length < 100) {
    return { level: 1, title: line.trim() };
  }

  return null;
}

/**
 * Split text into paragraphs
 */
export function splitIntoParagraphs(text: string): string[] {
  // Split by double newlines or newlines with whitespace
  const rawParagraphs = text
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split(/\n\s*\n/);

  // Clean up paragraphs
  return rawParagraphs
    .map(p => p.trim())
    .filter(p => p.length > 0);
}

/**
 * Extract sections from text
 */
export function extractSections(text: string, options: TextParserOptions = {}): TextSection[] {
  const opts = { ...DEFAULT_OPTIONS, ...options };
  const lines = text.split('\n');
  const sections: TextSection[] = [];
  let currentSection: TextSection | null = null;
  let sectionContent: string[] = [];

  const pushCurrentSection = () => {
    if (currentSection && sectionContent.length > 0) {
      currentSection.content = sectionContent.join('\n').trim();
      sections.push({ ...currentSection });
    }
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    // 尝试检测标题（先 trim 再检测）
    const trimmedLine = line.trim();
    const heading = detectHeading(trimmedLine);

    if (heading) {
      // Save current section
      pushCurrentSection();

      // Start new section
      sectionContent = [];
      currentSection = {
        level: heading.level,
        title: heading.title,
        content: '',
        startPos: i,
        endPos: i,
      };
    } else if (currentSection) {
      sectionContent.push(line);
      currentSection.endPos = i;
    }
  }

  // Push last section
  pushCurrentSection();

  return sections;
}

/**
 * TextParser class
 */
export class TextParser {
  private options: TextParserOptions;

  constructor(options: TextParserOptions = {}) {
    this.options = { ...DEFAULT_OPTIONS, ...options };
  }

  /**
   * Parse text file
   */
  parseFile(filePath: string): ParsedTextResult {
    const { text, detectedEncoding } = readTextFile(filePath, this.options.defaultEncoding);

    return this.parseText(text);
  }

  /**
   * Parse text content
   */
  parseText(text: string): ParsedTextResult {
    // Calculate metadata
    const charCount = text.length;
    const wordCount = text.trim().split(/\s+/).filter(w => w.length > 0).length;
    const lineCount = text.split('\n').length;

    // Split into paragraphs
    const paragraphs = this.options.splitParagraphs ? splitIntoParagraphs(text) : [text];

    // Detect headings
    let headings: { level: number; text: string; position: number }[] = [];
    if (this.options.detectHeadings) {
      const lines = text.split('\n');
      lines.forEach((line, index) => {
        const heading = detectHeading(line);
        if (heading) {
          headings.push({
            level: heading.level,
            text: heading.title,
            position: index,
          });
        }
      });
    }

    // Extract sections
    const sections = extractSections(text, this.options);

    return {
      rawText: text,
      sections,
      headings,
      paragraphs,
      metadata: {
        encoding: this.options.defaultEncoding || 'utf-8',
        charCount,
        wordCount,
        lineCount,
        headingCount: headings.length,
      },
    };
  }

  /**
   * Parse from buffer
   */
  parseBuffer(buffer: Buffer): ParsedTextResult {
    // Re-read with actual buffer
    const contentBuffer = buffer;
    let actualText = '';
    try {
      actualText = contentBuffer.toString('utf-8');
    } catch (e) {
      actualText = contentBuffer.toString('utf-8');
    }
    return this.parseText(actualText);
  }

  /**
   * Validate text file
   */
  validateFile(filePath: string): { valid: boolean; error?: string } {
    try {
      if (!fs.existsSync(filePath)) {
        return { valid: false, error: `File not found: ${filePath}` };
      }

      const stats = fs.statSync(filePath);
      if (stats.size === 0) {
        return { valid: false, error: 'File is empty' };
      }

      if (stats.size > 100 * 1024 * 1024) {
        return { valid: false, error: 'File too large (max 100MB)' };
      }

      return { valid: true };
    } catch (err: any) {
      return { valid: false, error: err.message };
    }
  }
}

/**
 * Factory function to create parser
 */
export function createTextParser(options: TextParserOptions = {}): TextParser {
  return new TextParser(options);
}

/**
 * Parse a single text file (convenience function)
 */
export function parseTextFile(filePath: string, options: TextParserOptions = {}): ParsedTextResult {
  const parser = createTextParser(options);
  return parser.parseFile(filePath);
}

export default TextParser;
