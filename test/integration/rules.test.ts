/**
 * 自定义规则集成测试
 * 测试规则加载、执行和配置功能
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach } from '@jest/globals';
import * as fs from 'fs';
import { join } from 'path';

import { RuleEngine, createRuleEngine, DetectionRule } from '../../src/lib/rules/ruleEngine';
import { DuplicateResult } from '../../src/lib/detector/exactMatcher';
import { SimilarityResult } from '../../src/lib/detector/nearMatcher';

describe('Custom Rules Integration', () => {
  const testDir = join(__dirname, '../../rules');
  const testOutputDir = join(testDir, 'output');

  beforeAll(() => {
    if (!fs.existsSync(testDir)) {
      fs.mkdirSync(testDir, { recursive: true });
    }
    if (!fs.existsSync(testOutputDir)) {
      fs.mkdirSync(testOutputDir, { recursive: true });
    }
  });

  afterAll(() => {
    try {
      if (fs.existsSync(testDir)) {
        fs.rmSync(testDir, { recursive: true, force: true });
      }
    } catch (e) {
      // 忽略清理错误
    }
  });

  const createTestRulesFile = (filename: string, rules: DetectionRule[]): string => {
    const filePath = join(testDir, filename);
    const yamlContent = `rules:
- id: ${rules[0].id}
  name: ${rules[0].name}
  type: ${rules[0].type}
  threshold: ${rules[0].threshold}
  minLength: ${rules[0].minLength || 50}
  action: ${rules[0].action}
  enabled: ${rules[0].enabled}
`;
    fs.writeFileSync(filePath, yamlContent, 'utf-8');
    return filePath;
  };

  describe('Rule Engine Basic Operations', () => {
    it('应该创建 RuleEngine 实例', () => {
      const engine = new RuleEngine();
      expect(engine).toBeInstanceOf(RuleEngine);
    });

    it('createRuleEngine 应该创建实例', () => {
      const engine = createRuleEngine();
      expect(engine).toBeInstanceOf(RuleEngine);
    });

    it('应该加载自定义规则', () => {
      const customRules: DetectionRule[] = [
        {
          id: 'test_custom_rule',
          name: '测试自定义规则',
          type: 'exact_duplicate' as any,
          threshold: 80,
          minLength: 30,
          action: 'alert' as any,
          enabled: true,
          description: '用于测试的自定义规则',
        },
      ];

      const engine = new RuleEngine();
      engine.loadRules(customRules);

      const rule = engine.getRule('test_custom_rule');
      expect(rule).toBeDefined();
      expect(rule?.name).toBe('测试自定义规则');
    });

    it('应该加载默认规则', () => {
      const engine = new RuleEngine();
      const enabledRules = engine.getEnabledRules();

      expect(enabledRules.length).toBeGreaterThan(0);
      expect(enabledRules.some(r => r.id === 'exact_paragraph')).toBe(true);
    });
  });

  describe('Rule Configuration', () => {
    it('应该启用和禁用规则', () => {
      const engine = new RuleEngine();
      const ruleId = 'exact_paragraph';

      const initialRule = engine.getRule(ruleId);
      expect(initialRule?.enabled).toBe(true);

      const disabled = engine.disableRule(ruleId);
      expect(disabled).toBe(true);

      const disabledRule = engine.getRule(ruleId);
      expect(disabledRule?.enabled).toBe(false);

      const enabled = engine.enableRule(ruleId);
      expect(enabled).toBe(true);
    });

    it('应该添加和删除规则', () => {
      const engine = new RuleEngine();

      const newRule: DetectionRule = {
        id: 'add_remove_test',
        name: '添加删除测试',
        type: 'custom' as any,
        threshold: 50,
        minLength: 20,
        action: 'ignore' as any,
        enabled: true,
        description: '测试添加和删除',
      };

      engine.addRule(newRule);
      expect(engine.getRule('add_remove_test')).toBeDefined();

      const deleted = engine.removeRule('add_remove_test');
      expect(deleted).toBe(true);
      expect(engine.getRule('add_remove_test')).toBeUndefined();
    });

    it('应该获取所有规则统计', () => {
      const engine = new RuleEngine();

      const enabledRules = engine.getEnabledRules();
      const allRules = engine.getAllRules();

      expect(allRules.length).toBeGreaterThan(0);
      expect(enabledRules.length).toBeGreaterThan(0);
    });
  });

  describe('Rule Validation', () => {
    it('应该验证有效规则', () => {
      const engine = new RuleEngine();

      const validRule = {
        id: 'valid_test',
        name: '有效测试规则',
        type: 'exact_duplicate' as any,
        threshold: 80,
        minLength: 30,
        action: 'alert' as any,
        enabled: true,
      };

      const validation = engine.validateRule(validRule as any);
      expect(validation.valid).toBe(true);
      expect(validation.errors).toBeUndefined();
    });

    it('应该拒绝无效规则类型', () => {
      const engine = new RuleEngine();

      const invalidRule = {
        id: 'invalid_test',
        name: '无效测试',
        type: 'invalid_type' as any,
        threshold: 80,
        minLength: 30,
        action: 'alert' as any,
        enabled: true,
      };

      const validation = engine.validateRule(invalidRule);
      expect(validation.valid).toBe(false);
      expect(validation.errors).toBeDefined();
    });

    it('应该拒绝无效阈值', () => {
      const engine = new RuleEngine();

      const invalidRule = {
        id: 'threshold_test',
        name: '阈值测试',
        type: 'exact_duplicate' as any,
        threshold: 150 as any,
        minLength: 30,
        action: 'alert' as any,
        enabled: true,
      };

      const validation = engine.validateRule(invalidRule);
      expect(validation.valid).toBe(false);
    });

    it('应该拒绝无效动作', () => {
      const engine = new RuleEngine();

      const invalidRule = {
        id: 'action_test',
        name: '动作测试',
        type: 'exact_duplicate' as any,
        threshold: 80,
        minLength: 30,
        action: 'invalid_action' as any,
        enabled: true,
      };

      const validation = engine.validateRule(invalidRule);
      expect(validation.valid).toBe(false);
    });
  });

  describe('Rule Execution', () => {
    let engine: RuleEngine;

    beforeEach(() => {
      engine = new RuleEngine();
    });

    it('应该执行模板使用检测规则', () => {
      const rule = engine.getRule('template_adios');
      expect(rule).toBeDefined();

      const text = '患者因头痛入院。神志清，精神可。';
      const result = engine.executeRule(text, rule!, [], []);

      expect(result).toBeDefined();
    });

    it('应该处理无匹配的情况', () => {
      const rule = engine.getRule('exact_paragraph');
      expect(rule).toBeDefined();

      const duplicates: DuplicateResult[] = [];
      const result = engine.executeRule('完全不同的文本内容', rule!, duplicates, []);

      expect(result.detected).toBe(false);
      expect(result.confidence).toBe(0);
    });
  });

  describe('Custom Rules YAML Format', () => {
    it('应该导出规则为 YAML 格式', () => {
      const engine = new RuleEngine();
      const yamlContent = engine.exportRulesAsYaml();

      expect(yamlContent).toContain('id:');
      expect(yamlContent).toContain('name:');
    });

    it('应该从 YAML 导入规则', () => {
      const engine = new RuleEngine();

      const yamlContent = `
- id: imported_rule
  name: 导入规则
  type: exact_duplicate
  threshold: 95
  minLength: 40
  action: alert
  enabled: true
`;

      const count = engine.importRulesFromYaml(yamlContent);
      expect(count).toBeGreaterThan(0);

      const rule = engine.getRule('imported_rule');
      expect(rule).toBeDefined();
    });
  });

  describe('Rule Actions', () => {
    it('应该支持所有动作类型', () => {
      const engine = new RuleEngine();

      const actions: ('alert' | 'highlight' | 'ignore' | 'concatenate')[] = [
        'alert', 'highlight', 'ignore', 'concatenate'
      ];

      for (const action of actions) {
        const rule: DetectionRule = {
          id: `action_${action}`,
          name: `动作${action}`,
          type: 'exact_duplicate' as any,
          threshold: 100,
          minLength: 30,
          action: action,
          enabled: true,
        };

        engine.addRule(rule);

        const loadedRule = engine.getRule(`action_${action}`);
        expect(loadedRule?.action).toBe(action);
      }
    });
  });
});
