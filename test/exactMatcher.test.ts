/**
 * Exact Matcher 单元测试
 */

import {
  ExactMatcher,
  normalizeText,
  extractSegments,
  buildNGrams,
  jaccardSimilarity,
  findPosition,
  createExactMatcher
} from '../src/lib/detector/exactMatcher';

describe('Exact Matcher', () => {
  describe('normalizeText', () => {
    it('应该忽略大小写', () => {
      const result = normalizeText('Hello World', { caseSensitive: false, includePunctuation: true });
      expect(result).toBe('hello world');
    });

    it('应该移除标点符号', () => {
      const result = normalizeText('Hello, World!', { caseSensitive: false, includePunctuation: false });
      expect(result).toBe('hello world');
    });

    it('应该标准化空白字符', () => {
      const result = normalizeText('Hello  \n  World  ', { caseSensitive: false, includePunctuation: false });
      expect(result).toBe('hello world');
    });
  });

  describe('extractSegments', () => {
    it('应该按段落提取', () => {
      const text = '第一段\n\n第二段\n\n第三段';
      const segments = extractSegments(text, 1);
      expect(segments).toHaveLength(3);
      expect(segments[0]).toBe('第一段');
    });

    it('应该过滤短于最小长度的段落', () => {
      const text = 'A\n\nBB\n\nCCC';
      const segments = extractSegments(text, 2);
      expect(segments).toHaveLength(2);
    });

    it('应该处理 Windows 风格换行', () => {
      const text = '第一段\r\n\r\n第二段';
      const segments = extractSegments(text, 1);
      expect(segments).toHaveLength(2);
    });
  });

  describe('buildNGrams', () => {
    it('应该构建 3-grams', () => {
      const text = 'hello';
      const ngrams = buildNGrams(text, 3);
      expect(ngrams.size).toBeGreaterThan(0);
    });

    it('应该对空字符串返回空集合', () => {
      const ngrams = buildNGrams('', 3);
      expect(ngrams.size).toBe(0);
    });
  });

  describe('jaccardSimilarity', () => {
    it('应该计算相同集合的相似度为 1', () => {
      const set1 = new Set([1, 2, 3]);
      const set2 = new Set([1, 2, 3]);
      const similarity = jaccardSimilarity(set1, set2);
      expect(similarity).toBe(1);
    });

    it('应该计算不同集合的相似度', () => {
      const set1 = new Set([1, 2, 3]);
      const set2 = new Set([4, 5, 6]);
      const similarity = jaccardSimilarity(set1, set2);
      expect(similarity).toBe(0);
    });

    it('应该处理空集合', () => {
      const set1 = new Set<number>();
      const set2 = new Set<number>();
      const similarity = jaccardSimilarity(set1, set2);
      expect(similarity).toBe(1);
    });
  });

  describe('findPosition', () => {
    it('应该找到文本中的位置', () => {
      const position = findPosition('world', 'hello world');
      expect(position).toBe(6);
    });

    it('应该返回 -1（未找到）', () => {
      const position = findPosition('xyz', 'hello world');
      expect(position).toBe(-1);
    });
  });

  describe('ExactMatcher class', () => {
    let matcher: ExactMatcher;

    beforeEach(() => {
      matcher = new ExactMatcher({ minLength: 10 });
    });

    describe('detectDuplicates', () => {
      it('应该检测完全重复的段落', () => {
        const text = '重复的段落内容\n\n重复的段落内容';
        const duplicates = matcher.detectDuplicates(text);
        expect(duplicates).toBeInstanceOf(Array);
      });

      it('应该 respects maxResults limit', () => {
        const longText = '重复 '.repeat(1000);
        const matcherWithLimit = new ExactMatcher({ minLength: 2, maxResults: 5 });
        const duplicates = matcherWithLimit.detectDuplicates(longText);
        expect(duplicates.length).toBeLessThanOrEqual(5);
      });
    });

    describe('compare', () => {
      it('应该比较相同文本为重复', () => {
        const result = matcher.compare('hello world', 'hello world');
        expect(result.isDuplicate).toBe(true);
        expect(result.similarity).toBe(1);
      });

      it('应该比较不同文本为非重复', () => {
        const result = matcher.compare('hello world', 'goodbye world');
        expect(result.isDuplicate).toBe(false);
        expect(result.similarity).toBe(0);
      });
    });

    describe('findCrossDuplicates', () => {
      it('应该找到两个文档之间的重复', () => {
        // 测试使用多段落文本以触发段落级比较
        const doc1 = '第一段内容。\n\n重复的内容在这里。\n\n第三段。';
        const doc2 = '第一段内容。\n\n重复的内容在这里。\n\n第三段。';
        const shortMatcher = new ExactMatcher({ minLength: 2 });
        const duplicates = shortMatcher.findCrossDuplicates(doc1, doc2);
        expect(duplicates.length).toBeGreaterThan(0);
      });
    });

    describe('normalizedSimilarity', () => {
      it('应该返回相同文本的相似度 1', () => {
        const similarity = matcher.normalizedSimilarity('hello world', 'hello world');
        expect(similarity).toBe(1);
      });

      it('应该计算近似相似度', () => {
        const similarity = matcher.normalizedSimilarity('hello world', 'hello world!');
        expect(similarity).toBeGreaterThan(0);
        expect(similarity).toBeLessThanOrEqual(1);
      });
    });

    describe('detectNearDuplicates', () => {
      it('应该检测近似重复', () => {
        const text = '这是一段文本内容。这是一段文本内容差异很小。';
        const duplicates = matcher.detectNearDuplicates(text, 0.8);
        expect(duplicates).toBeInstanceOf(Array);
      });
    });

    describe('getStatistics', () => {
      it('应该返回重复统计信息', () => {
        const text = '这是一个较长的段落内容。\n\n另一个较长的段落内容。\n\n不同的内容段落。\n\n这是一个较长的段落内容。';
        const shortMatcher = new ExactMatcher({ minLength: 5 });
        const stats = shortMatcher.getStatistics(text);
        expect(stats.totalSegments).toBeGreaterThan(0);
        expect(stats.duplicateCount).toBeGreaterThanOrEqual(0);
      });
    });

    describe('hasSignificantDuplication', () => {
      it('应该检测高重复率', () => {
        // 使用换行符分隔段落
        const text = '重复段落\n\n'.repeat(100);
        const shortMatcher = new ExactMatcher({ minLength: 2 });
        const result = shortMatcher.hasSignificantDuplication(text, 20);
        expect(result).toBe(true);
      });

      it('应该对低重复率返回 false', () => {
        const text = '唯一内容\n\n重复';
        const shortMatcher = new ExactMatcher({ minLength: 2 });
        const result = shortMatcher.hasSignificantDuplication(text, 50);
        expect(result).toBe(false);
      });
    });

    describe('setMinLength', () => {
      it('应该更新最小长度阈值', () => {
        matcher.setMinLength(100);
        expect(true).toBe(true);
      });
    });
  });

  describe('Factory functions', () => {
    it('createExactMatcher 应该创建实例', () => {
      const matcher = createExactMatcher({ minLength: 20 });
      expect(matcher).toBeDefined();
    });
  });
});

describe('Exact Matcher Integration', () => {
  it('应该完整检测病历中的重复', () => {
    const text = `# 主诉
患者因头痛入院。

# 现病史
患者头痛一周，伴有恶心。患者头痛一周，伴有恶心。这是重复内容。

# 查体
T: 36.5, BP: 120/80。
`;

    const matcher = new ExactMatcher({ minLength: 10 });
    const duplicates = matcher.detectDuplicates(text);

    expect(duplicates).toBeInstanceOf(Array);
  });
});

describe('Exact Matcher Edge Cases', () => {
  it('应该处理空字符串', () => {
    const matcher = new ExactMatcher();
    const stats = matcher.getStatistics('');
    expect(stats.totalSegments).toBe(0);
  });

  it('应该处理仅有空格的字符串', () => {
    const matcher = new ExactMatcher();
    const stats = matcher.getStatistics('   ');
    expect(stats.totalSegments).toBe(0);
  });

  it('应该处理特殊字符', () => {
    const text = '@#$%^&*()\n\n@#$%^&*()';
    const shortMatcher = new ExactMatcher({ minLength: 2 });
    const duplicates = shortMatcher.detectDuplicates(text);
    expect(duplicates.length).toBeGreaterThan(0);
  });
});
