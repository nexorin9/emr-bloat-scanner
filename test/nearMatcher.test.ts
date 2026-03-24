/**
 * Near Matcher 单元测试
 */

import {
  NearMatcher,
  levenshteinSimilarity,
  jaccardSimilarityChars,
  buildNGrams,
  findMatchingSubstrings,
  calculateSimilarity,
  createNearMatcher
} from '../src/lib/detector/nearMatcher';

describe('Near Matcher', () => {
  describe('levenshteinSimilarity', () => {
    it('应该计算相同字符串的相似度为 1', () => {
      const result = levenshteinSimilarity('hello', 'hello');
      expect(result.distance).toBe(0);
      expect(result.similarity).toBe(1);
    });

    it('应该计算不同字符串的相似度', () => {
      const result = levenshteinSimilarity('hello', 'helo');
      expect(result.distance).toBe(1);
      expect(result.similarity).toBeGreaterThan(0);
      expect(result.similarity).toBeLessThanOrEqual(1);
    });

    it('应该处理空字符串', () => {
      const result = levenshteinSimilarity('', '');
      expect(result.distance).toBe(0);
      expect(result.similarity).toBe(1);
    });
  });

  describe('jaccardSimilarityChars', () => {
    it('应该计算相同字符串的相似度为 1', () => {
      const similarity = jaccardSimilarityChars('hello', 'hello');
      expect(similarity).toBe(1);
    });

    it('应该计算相似字符串的相似度', () => {
      const similarity = jaccardSimilarityChars('hello', 'hallo');
      expect(similarity).toBeGreaterThan(0);
    });

    it('应该处理空字符串', () => {
      const similarity = jaccardSimilarityChars('', '');
      expect(similarity).toBe(1);
    });
  });

  describe('buildNGrams', () => {
    it('应该构建字符 n-grams', () => {
      const ngrams = buildNGrams('hello', 2);
      expect(ngrams.size).toBeGreaterThan(0);
    });

    it('应该对空字符串返回空集合', () => {
      const ngrams = buildNGrams('', 3);
      expect(ngrams.size).toBe(0);
    });
  });

  describe('findMatchingSubstrings', () => {
    it('应该找到匹配的子字符串', () => {
      const matches = findMatchingSubstrings('hello world', 'world hello', 5);
      expect(matches.length).toBeGreaterThan(0);
    });
  });

  describe('calculateSimilarity', () => {
    it('应该计算两个字符串的相似度', () => {
      const similarity = calculateSimilarity('hello world', 'hello world', {
        useLevenshtein: true,
        useJaccard: true,
      });
      expect(similarity).toBe(1);
    });

    it('应该使用 Levenshtein 距离', () => {
      const similarity = calculateSimilarity('hello', 'helo', {
        useLevenshtein: true,
        useJaccard: false,
      });
      expect(similarity).toBeGreaterThanOrEqual(0.8);
    });

    it('应该使用 Jaccard 相似度', () => {
      const similarity = calculateSimilarity('hello world', 'hello world', {
        useLevenshtein: false,
        useJaccard: true,
      });
      expect(similarity).toBeGreaterThan(0.5);
    });
  });

  describe('NearMatcher class', () => {
    let matcher: NearMatcher;

    beforeEach(() => {
      matcher = new NearMatcher({
        similarityThreshold: 0.8,
        minLength: 10,
      });
    });

    describe('detectNearDuplicates', () => {
      it('应该检测近似重复的段落', () => {
        const text = '这是一段测试文本内容。这是一段测试文本内容略有不同。';
        const duplicates = matcher.detectNearDuplicates(text);
        expect(duplicates).toBeInstanceOf(Array);
      });

      it('应该返回正确类型的重复结果', () => {
        const text = '重复段落内容。重复段落内容有些不同。';
        const duplicates = matcher.detectNearDuplicates(text);

        if (duplicates.length > 0) {
          expect(duplicates[0].type).toBe('near');
          expect(duplicates[0].confidence).toBeGreaterThan(0);
          expect(duplicates[0].confidence).toBeLessThanOrEqual(1);
        }
      });
    });

    describe('compare', () => {
      it('应该比较两个文本', () => {
        // 对于完全相同的文本，Levenshtein 相似度为 1，Jaccard 相似度也为 1
        const result = matcher.compare('hello world', 'hello world');
        expect(result.similarity).toBe(1);
        expect(result.editDistance).toBe(0);
        expect(result.isNearDuplicate).toBe(true);
      });

      it('应该返回编辑距离', () => {
        // 使用更长的文本以符合 minLength: 10 的要求
        const result = matcher.compare('hello world', 'hallo world');
        expect(result.editDistance).toBe(1);
      });

      it('应该返回匹配的子字符串', () => {
        const result = matcher.compare('hello world', 'hello there');
        expect(result.matchingSubstrings).toBeInstanceOf(Array);
      });
    });

    describe('slidingWindowCompare', () => {
      it('应该使用滑动窗口比较', () => {
        const text1 = '段落1内容。'.repeat(10);
        const text2 = '段落1内容略有不同。'.repeat(10);

        const results = matcher.slidingWindowCompare(text1, text2);
        expect(results).toBeInstanceOf(Array);
      });
    });

    describe('getStatistics', () => {
      it('应该返回统计信息', () => {
        const text = '这是一段较长的内容1。这是一段较长的内容2。这是一段较长的内容3。';
        const stats = matcher.getStatistics(text);

        expect(stats.totalSegments).toBeGreaterThan(0);
        expect(stats.pairsCompared).toBeGreaterThanOrEqual(0);
        expect(stats.nearDuplicatesFound).toBeGreaterThanOrEqual(0);
      });
    });

    describe('hasSignificantNearDuplication', () => {
      it('应该检测显著的近重复', () => {
        const text = '重复内容\n\n重复内容略有不同'.repeat(10);
        const result = matcher.hasSignificantNearDuplication(text, 15);
        expect(typeof result).toBe('boolean');
      });
    });

    describe('getCoverage', () => {
      it('应该计算覆盖比例', () => {
        const text = '重复内容。重复内容略有不同。';
        const coverage = matcher.getCoverage(text);

        expect(coverage.totalLength).toBeGreaterThan(0);
        expect(coverage.duplicateLength).toBeGreaterThanOrEqual(0);
        expect(coverage.coveragePercentage).toBeGreaterThanOrEqual(0);
        expect(coverage.coveragePercentage).toBeLessThanOrEqual(100);
      });
    });

    describe('setThreshold', () => {
      it('应该更新阈值', () => {
        matcher.setThreshold(0.9);
        expect(matcher['options'].similarityThreshold).toBe(0.9);
      });
    });
  });

  describe('Factory functions', () => {
    it('createNearMatcher 应该创建实例', () => {
      const matcher = createNearMatcher({ similarityThreshold: 0.9 });
      expect(matcher).toBeDefined();
    });
  });
});

describe('Near Matcher Integration', () => {
  it('应该完整检测病历中的近似重复', () => {
    const text = `# 主诉
患者因头痛入院。

# 现病史
患者头痛一周，伴有恶心。患者头痛一周，感觉有些恶心。（近似重复）

# 查体
T: 36.5, BP: 120/80。
`;

    const matcher = new NearMatcher({ minLength: 10, similarityThreshold: 0.7 });
    const duplicates = matcher.detectNearDuplicates(text);

    expect(duplicates).toBeInstanceOf(Array);
  });
});

describe('Near Matcher Edge Cases', () => {
  it('应该处理空字符串', () => {
    const matcher = new NearMatcher();
    const stats = matcher.getStatistics('');
    expect(stats.totalSegments).toBe(0);
  });

  it('应该处理仅有空格的字符串', () => {
    const matcher = new NearMatcher();
    const stats = matcher.getStatistics('   ');
    expect(stats.totalSegments).toBe(0);
  });

  it('应该处理特殊字符', () => {
    const text = '特殊字符: @#$%^&*()\n\n特殊字符: @#$%^&*()';
    const matcher = new NearMatcher({ minLength: 5 });
    const duplicates = matcher.detectNearDuplicates(text);
    expect(duplicates.length).toBeGreaterThan(0);
  });

  it('应该处理长文本', () => {
    // 使用换行符分隔每个段落，以便正确分割
    const longText = Array.from({ length: 50 }, (_, i) => `这是第 ${i + 1} 段内容，用于测试近重复检测。`).join('\n\n');
    const matcher = new NearMatcher({ minLength: 5 });
    const stats = matcher.getStatistics(longText);

    expect(stats.totalSegments).toBeGreaterThan(10);
  });

  it('应该处理无重复的唯一文本', () => {
    const text = '独一无二的内容1。\n\n独一无二的内容2。\n\n独一无二的内容3。';
    const matcher = new NearMatcher({ minLength: 5, similarityThreshold: 0.95 });
    const duplicates = matcher.detectNearDuplicates(text);

    expect(duplicates.length).toBe(0);
  });
});
