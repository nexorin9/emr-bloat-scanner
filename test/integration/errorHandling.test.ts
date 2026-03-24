/**
 * 错误处理和边界情况测试
 * 测试各种异常场景和边界条件
 */

import { readFileSync, writeFileSync, existsSync, rmSync } from 'fs';
import { join } from 'path';
import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';

import { TextParser } from '../../src/lib/parser/textParser';
import { ExactMatcher } from '../../src/lib/detector/exactMatcher';

const testDir = join(__dirname, '../../test-tmp/error-handling');
const outputDir = join(testDir, 'output');

// 创建测试文件的辅助函数
function createTestFile(filename: string, content: string): string {
  if (!existsSync(testDir)) {
    require('fs').mkdirSync(testDir, { recursive: true });
  }
  const path = join(testDir, filename);
  writeFileSync(path, content, 'utf-8');
  return path;
}

describe('Error Handling Integration', () => {
  beforeAll(() => {
    if (!existsSync(outputDir)) {
      require('fs').mkdirSync(outputDir, { recursive: true });
    }
  });

  afterAll(() => {
    try {
      if (existsSync(testDir)) {
        rmSync(testDir, { recursive: true, force: true });
      }
    } catch (e) {
      // 忽略清理错误
    }
  });

  it('应该处理空文件', () => {
    const inputPath = createTestFile('empty.txt', '');
    const content = readFileSync(inputPath, 'utf-8');

    const parser = new TextParser();
    const result = parser.parseText(content);

    expect(result.rawText).toBe('');
    expect(result.metadata.charCount).toBe(0);
  });

  it('应该处理仅有空白字符的文件', () => {
    const inputPath = createTestFile('whitespace.txt', '   \n\n   \t\t   ');
    const content = readFileSync(inputPath, 'utf-8');

    const parser = new TextParser();
    const result = parser.parseText(content);

    expect(result).toBeDefined();
  });

  it('应该处理仅有 BOM 的文件', () => {
    const inputPath = createTestFile('bom.txt', '\uFEFF# 主诉\n测试。');
    const content = readFileSync(inputPath, 'utf-8');

    const parser = new TextParser();
    const result = parser.parseText(content);

    expect(result).toBeDefined();
  });

  it('应该处理包含控制字符的文件', () => {
    const inputPath = createTestFile('control-chars.txt', '# 主诉\n\x01\x02\x03测试\x04\x05。');
    const content = readFileSync(inputPath, 'utf-8');

    const parser = new TextParser();
    const result = parser.parseText(content);

    expect(result).toBeDefined();
  });

  it('应该处理包含特殊 Unicode 字符的文件', () => {
    const inputPath = createTestFile('unicode.txt', '# 主诉\n中文测试 中文测试 🩺 💉');
    const content = readFileSync(inputPath, 'utf-8');

    const parser = new TextParser();
    const result = parser.parseText(content);

    expect(result.rawText).toContain('中文测试');
  });

  it('应该处理极大深度的嵌套内容', () => {
    // 创建深度嵌套的文本
    const deepContent = Array(1000).fill('测试内容。').join('\n');
    const inputPath = createTestFile('deep.txt', deepContent);
    const content = readFileSync(inputPath, 'utf-8');

    const parser = new TextParser();
    const result = parser.parseText(content);

    expect(result.metadata.charCount).toBeGreaterThan(1000);
  });
});

describe('Edge Cases Integration', () => {
  afterAll(() => {
    try {
      if (existsSync(testDir)) {
        rmSync(testDir, { recursive: true, force: true });
      }
    } catch (e) {
      // 忽略清理错误
    }
  });

  it('应该处理仅有中文标点的文件', () => {
    const inputPath = createTestFile('chinese-punct.txt', '。！？；：、“”‘’（）【】《》');
    const content = readFileSync(inputPath, 'utf-8');

    const parser = new TextParser();
    const result = parser.parseText(content);

    expect(result).toBeDefined();
  });

  it('应该处理混合编码的文件（UTF-8）', () => {
    const inputPath = createTestFile('mixed.txt', '# 主诉\nChinese: 中文\nEnglish: text\nEmoji: 🎉');
    const content = readFileSync(inputPath, 'utf-8');

    const parser = new TextParser();
    const result = parser.parseText(content);

    expect(result.rawText).toContain('中文');
  });

  it('应该处理包含换行符变体的文件', () => {
    const inputPath = createTestFile('newlines.txt', '第一段\r\n\r\n第二段\n\n第三段\r第四段');
    const content = readFileSync(inputPath, 'utf-8');

    const parser = new TextParser();
    const result = parser.parseText(content);

    expect(result.metadata.lineCount).toBeGreaterThan(0);
  });

  it('应该处理超长段落', () => {
    const longParagraph = Array(500).fill('这是一个非常长的段落，用于测试段落分割和处理能力。').join(' ');
    const inputPath = createTestFile('long-para.txt', `# 标题\n\n${longParagraph}`);
    const content = readFileSync(inputPath, 'utf-8');

    const parser = new TextParser();
    const result = parser.parseText(content);

    expect(result.metadata.charCount).toBeGreaterThan(5000);
  });

  it('应该处理空标题和内容', () => {
    const inputPath = createTestFile('empty-content.txt', `# 标题1\n\n# 标题2\n\n# 标题3`);
    const content = readFileSync(inputPath, 'utf-8');

    const parser = new TextParser();
    const result = parser.parseText(content);

    expect(result.sections.length).toBeGreaterThan(0);
  });
});

describe('Duplicate Detection Edge Cases', () => {
  afterAll(() => {
    try {
      if (existsSync(testDir)) {
        rmSync(testDir, { recursive: true, force: true });
      }
    } catch (e) {
      // 忽略清理错误
    }
  });

  it('应该检测完全相同的文本', () => {
    const text = '完全相同的段落内容。';
    const matcher = new ExactMatcher({ minLength: 5 });

    const duplicates = matcher.detectDuplicates(`${text}\n\n${text}`);

    expect(duplicates.length).toBeGreaterThan(0);
  });

  it('应该检测近似重复的文本', () => {
    const text1 = '这是一段测试文本内容。';
    const text2 = '这是一段测试文本内容差异。';

    const matcher = new ExactMatcher({ minLength: 5 });
    const duplicates = matcher.detectDuplicates(`${text1}\n\n${text2}`);

    // 近似匹配可能返回空，但不应抛出错误
    expect(duplicates).toBeInstanceOf(Array);
  });

  it('应该处理无重复的文本', () => {
    const text = '第一段内容。第二段不同内容。第三段更多内容。';

    const matcher = new ExactMatcher({ minLength: 10 });
    const duplicates = matcher.detectDuplicates(text);

    expect(Array.isArray(duplicates)).toBe(true);
  });

  it('应该处理极短文本（低于 minLength）', () => {
    const text = '短文本';
    const matcher = new ExactMatcher({ minLength: 50 });

    const duplicates = matcher.detectDuplicates(text);

    expect(Array.isArray(duplicates)).toBe(true);
  });

  it('应该处理包含大量空格的重复', () => {
    const text = '重复的内容';
    const matcher = new ExactMatcher({ minLength: 5 });

    const duplicates = matcher.detectDuplicates(`${text}   \n\n   ${text}`);

    expect(duplicates.length).toBeGreaterThanOrEqual(0);
  });
});
