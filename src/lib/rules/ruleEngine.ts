/**
 * Rule Engine - Configurable Detection Rules for EMR Bloat Scanner
 *
 * Supports YAML format rules for flexible and maintainable detection configuration.
 */

import * as fs from 'fs';
import * as yaml from 'js-yaml';
import { DuplicateResult } from '../detector/exactMatcher';
import { SimilarityResult } from '../detector/nearMatcher';

/**
 * Custom rule error class for rule validation errors
 */
export class CustomRuleError extends Error {
  constructor(message: string, public ruleId?: string) {
    super(message);
    this.name = 'CustomRuleError';
    this.ruleId = ruleId;
  }
}

/**
 * Rule action types
 */
export type RuleAction = 'alert' | 'highlight' | 'ignore' | 'concatenate';

/**
 * Rule types
 */
export type RuleType = 'exact_duplicate' | 'near_duplicate' | 'template_usage' | 'custom';

/**
 * Detection rule interface
 */
export interface DetectionRule {
  id: string;
  name: string;
  type: RuleType;
  threshold: number; // Similarity threshold (0-100)
  minLength?: number;
  action: RuleAction;
  enabled: boolean;
  description?: string;
  patterns?: string[]; // For custom rules
  metadata?: Record<string, any>;
}

/**
 * Rule execution result
 */
export interface RuleResult {
  ruleId: string;
  ruleName: string;
  detected: boolean;
  matches: number;
  results: (DuplicateResult | SimilarityResult)[];
  confidence: number;
}

/**
 * Rule engine options
 */
export interface RuleEngineOptions {
  defaultThreshold?: number; // Default similarity threshold
  caseSensitive?: boolean;
  enableLogging?: boolean;
}

/**
 * Default options
 */
const DEFAULT_OPTIONS: RuleEngineOptions = {
  defaultThreshold: 70,
  caseSensitive: false,
  enableLogging: false,
};

/**
 * Built-in detection rules (default.yaml equivalent)
 */
export const DEFAULT_RULES: DetectionRule[] = [
  {
    id: 'exact_paragraph',
    name: '完全重复段落检测',
    type: 'exact_duplicate',
    threshold: 100,
    minLength: 50,
    action: 'highlight',
    enabled: true,
    description: '检测完全相同的段落（复制粘贴）',
    metadata: { category: 'copy_paste' },
  },
  {
    id: 'near_duplicate',
    name: '近似重复段落检测',
    type: 'near_duplicate',
    threshold: 85,
    minLength: 50,
    action: 'alert',
    enabled: true,
    description: '检测高度相似的段落（细微修改的重复）',
    metadata: { category: 'copy_paste' },
  },
  {
    id: 'template_adios',
    name: '模板化套话检测',
    type: 'template_usage',
    threshold: 70,
    minLength: 30,
    action: 'highlight',
    enabled: true,
    description: '检测常见的模板化表述',
    patterns: [
      '患者因',
      '入院时',
      '神志清',
      '精神可',
      '查体见',
      '诊断明确',
      '建议',
      '随访',
    ],
    metadata: { category: 'template' },
  },
  {
    id: 'long_paragraph',
    name: '超长段落警告',
    type: 'custom',
    threshold: 100,
    minLength: 500,
    action: 'alert',
    enabled: true,
    description: '标记过长的段落（可能包含冗余内容）',
    metadata: { category: 'length' },
  },
];

/**
 * YAML rule format (serialized)
 */
export interface YamlRule {
  id: string;
  name: string;
  type: RuleType;
  threshold: number;
  minLength?: number;
  action: RuleAction;
  enabled: boolean;
  description?: string;
  patterns?: string[];
  metadata?: Record<string, any>;
}

/**
 * Rule Engine class
 */
export class RuleEngine {
  private rules: Map<string, DetectionRule>;
  private options: RuleEngineOptions;
  private ruleFilesLoaded: string[] = [];

  constructor(options: RuleEngineOptions = {}) {
    this.options = { ...DEFAULT_OPTIONS, ...options };
    this.rules = new Map();
    this.loadRules(DEFAULT_RULES);
  }

  /**
   * Get the list of loaded rule files
   */
  getLoadedRuleFiles(): string[] {
    return [...this.ruleFilesLoaded];
  }

  /**
   * Load rules from array
   */
  loadRules(rules: DetectionRule[], priority: 'default' | 'custom' = 'default'): void {
    // Sort rules by priority (lower number = higher priority)
    const sortedRules = [...rules].sort((a, b) => {
      const priorityA = a.metadata?.priority || 3;
      const priorityB = b.metadata?.priority || 3;
      return priorityA - priorityB;
    });

    for (const rule of sortedRules) {
      // Check for conflicts with existing rules
      const existingRule = this.rules.get(rule.id);
      if (existingRule) {
        // Resolve conflict based on priority
        const existingPriority = existingRule.metadata?.priority || 3;
        const newPriority = rule.metadata?.priority || 3;

        if (priority === 'custom' && newPriority <= existingPriority) {
          // Custom rule overrides default with same or higher priority
          this.rules.set(rule.id, {
            ...rule,
            enabled: rule.enabled !== false,
          });
        }
      } else {
        this.rules.set(rule.id, {
          ...rule,
          enabled: rule.enabled !== false,
        });
      }
    }
  }

  /**
   * Load rules from YAML file path
   */
  loadRulesFromFile(filePath: string, priority: 'default' | 'custom' = 'custom'): void {
    const content = fs.readFileSync(filePath, 'utf-8');
    this.loadRulesFromYaml(content, priority);
    this.ruleFilesLoaded.push(filePath);
  }

  /**
   * Load rules from YAML content
   * @param yamlContent YAML format rules content
   * @param priority Rule priority level ('default' or 'custom')
   */
  loadRulesFromYaml(yamlContent: string, priority: 'default' | 'custom' = 'custom'): void {
    const parsed = yaml.load(yamlContent) as YamlRule[];
    this.loadRules(parsed, priority);
  }

  /**
   * Load rules from configuration object
   * @param config Configuration object with rules settings
   * @param defaultPath Default path for custom rules file
   */
  loadRulesFromConfig(config: { custom?: string }, defaultPath: string = 'rules/custom-rules.yaml'): void {
    const customRulesPath = config.custom || defaultPath;

    // Load default rules from default.yaml
    const defaultRulesPath = 'rules/default.yaml';
    if (fs.existsSync(defaultRulesPath)) {
      this.loadRulesFromFile(defaultRulesPath, 'default');
      logger?.debug?.(`Default rules loaded from ${defaultRulesPath}`);
    }

    // Load custom rules if specified
    if (fs.existsSync(customRulesPath)) {
      this.loadRulesFromFile(customRulesPath, 'custom');
      logger?.debug?.(`Custom rules loaded from ${customRulesPath}`);
    } else if (config.custom) {
      // Custom rules path was specified but file not found
      logger?.warn?.(`Custom rules file not found: ${customRulesPath}`);
    }
  }

  /**
   * Save current rules to YAML file
   */
  saveRulesToFile(filePath: string): void {
    const rules = Array.from(this.rules.values());
    const yamlContent = yaml.dump(rules);
    fs.writeFileSync(filePath, yamlContent, 'utf-8');
  }

  /**
   * Add or update a rule
   */
  addRule(rule: DetectionRule): void {
    this.rules.set(rule.id, {
      ...rule,
      enabled: rule.enabled !== false,
    });
  }

  /**
   * Remove a rule by ID
   */
  removeRule(ruleId: string): boolean {
    return this.rules.delete(ruleId);
  }

  /**
   * Get a rule by ID
   */
  getRule(ruleId: string): DetectionRule | undefined {
    return this.rules.get(ruleId);
  }

  /**
   * Enable a rule
   */
  enableRule(ruleId: string): boolean {
    const rule = this.rules.get(ruleId);
    if (rule) {
      rule.enabled = true;
      return true;
    }
    return false;
  }

  /**
   * Disable a rule
   */
  disableRule(ruleId: string): boolean {
    const rule = this.rules.get(ruleId);
    if (rule) {
      rule.enabled = false;
      return true;
    }
    return false;
  }

  /**
   * Get all enabled rules
   */
  getEnabledRules(): DetectionRule[] {
    return Array.from(this.rules.values()).filter(r => r.enabled);
  }

  /**
   * Get all rules
   */
  getAllRules(): DetectionRule[] {
    return Array.from(this.rules.values());
  }

  /**
   * Execute a single rule on text
   */
  executeRule(
    text: string,
    rule: DetectionRule,
    exactMatchResults: DuplicateResult[],
    nearMatchResults: SimilarityResult[]
  ): RuleResult {
    if (!rule.enabled) {
      return {
        ruleId: rule.id,
        ruleName: rule.name,
        detected: false,
        matches: 0,
        results: [],
        confidence: 0,
      };
    }

    let matches = 0;
    const results: (DuplicateResult | SimilarityResult)[] = [];

    switch (rule.type) {
      case 'exact_duplicate':
        results.push(...exactMatchResults.filter(r => r.overlapRatio * 100 >= rule.threshold));
        matches = results.length;
        break;

      case 'near_duplicate':
        results.push(...nearMatchResults.filter(r => r.confidence * 100 >= rule.threshold));
        matches = results.length;
        break;

      case 'template_usage':
        if (rule.patterns) {
          for (const pattern of rule.patterns) {
            const regex = new RegExp(pattern, 'i');
            const matchesInText = text.match(regex);
            if (matchesInText) {
              matches += matchesInText.length;
              // Create synthetic results for template matches
              let pos = 0;
              for (let i = 0; i < matchesInText.length; i++) {
                const index = text.indexOf(pattern, pos);
                if (index !== -1) {
                  results.push({
                    type: 'near',
                    confidence: 100,
                    source: {
                      text: pattern,
                      position: index,
                      length: pattern.length,
                      segment: pattern,
                    },
                    target: {
                      text: pattern,
                      position: index,
                      length: pattern.length,
                      segment: pattern,
                    },
                    editDistance: 0,
                    matchingSubstrings: [],
                  });
                  pos = index + 1;
                }
              }
            }
          }
        }
        break;

      case 'custom':
        // Custom rule - no automatic matching
        break;
    }

    const confidence = matches > 0 ? Math.min((matches / Math.max(1, text.length / rule.minLength || 100)) * 100, 100) : 0;

    return {
      ruleId: rule.id,
      ruleName: rule.name,
      detected: matches > 0,
      matches,
      results,
      confidence,
    };
  }

  /**
   * Execute all enabled rules
   */
  executeAllRules(
    text: string,
    exactMatchResults: DuplicateResult[],
    nearMatchResults: SimilarityResult[]
  ): RuleResult[] {
    const results: RuleResult[] = [];
    const enabledRules = this.getEnabledRules();

    for (const rule of enabledRules) {
      const ruleResult = this.executeRule(text, rule, exactMatchResults, nearMatchResults);
      if (ruleResult.detected || this.options.enableLogging) {
        results.push(ruleResult);
      }
    }

    return results;
  }

  /**
   * Execute rules and aggregate results
   */
  executeWithSummary(
    text: string,
    exactMatchResults: DuplicateResult[],
    nearMatchResults: SimilarityResult[]
  ): {
    summary: {
      totalRules: number;
      enabledRules: number;
      rulesTriggered: number;
      totalMatches: number;
      overallConfidence: number;
    };
    ruleResults: RuleResult[];
  } {
    const enabledRules = this.getEnabledRules();
    let totalMatches = 0;
    let rulesTriggered = 0;
    let aggregatedConfidence = 0;

    const ruleResults = this.executeAllRules(text, exactMatchResults, nearMatchResults);

    for (const result of ruleResults) {
      if (result.detected) {
        rulesTriggered++;
        totalMatches += result.matches;
        aggregatedConfidence += result.confidence;
      }
    }

    const overallConfidence = rulesTriggered > 0 ? aggregatedConfidence / rulesTriggered : 0;

    return {
      summary: {
        totalRules: this.rules.size,
        enabledRules: enabledRules.length,
        rulesTriggered,
        totalMatches,
        overallConfidence,
      },
      ruleResults,
    };
  }

  /**
   * Validate a rule configuration
   */
  validateRule(rule: YamlRule): { valid: boolean; errors?: string[] } {
    const errors: string[] = [];

    if (!rule.id || typeof rule.id !== 'string') {
      errors.push('Rule ID is required and must be a string');
    }

    if (!rule.name || typeof rule.name !== 'string') {
      errors.push('Rule name is required and must be a string');
    }

    if (!['exact_duplicate', 'near_duplicate', 'template_usage', 'custom'].includes(rule.type)) {
      errors.push(`Invalid rule type: ${rule.type}`);
    }

    if (typeof rule.threshold !== 'number' || rule.threshold < 0 || rule.threshold > 100) {
      errors.push('Threshold must be a number between 0 and 100');
    }

    if (rule.minLength && rule.minLength < 1) {
      errors.push('Minimum length must be at least 1');
    }

    if (!['alert', 'highlight', 'ignore', 'concatenate'].includes(rule.action)) {
      errors.push(`Invalid action: ${rule.action}`);
    }

    if (rule.patterns && !Array.isArray(rule.patterns)) {
      errors.push('Patterns must be an array of strings');
    }

    return {
      valid: errors.length === 0,
      errors: errors.length > 0 ? errors : undefined,
    };
  }

  /**
   * Validate all rules and throw if invalid
   */
  validateAllRulesOrThrow(): void {
    const invalidRules: { id: string; errors: string[] }[] = [];

    for (const rule of this.rules.values()) {
      const validation = this.validateRule(rule as YamlRule);
      if (!validation.valid && validation.errors) {
        invalidRules.push({ id: rule.id, errors: validation.errors });
      }
    }

    if (invalidRules.length > 0) {
      const errorMessages = invalidRules.map(
        ({ id, errors }) => `  - Rule '${id}': ${errors.join(', ')}`
      );
      throw new CustomRuleError(
        `Rule validation failed:\n${errorMessages.join('\n')}`,
        invalidRules[0]?.id
      );
    }
  }

  /**
   * Export rules as YAML
   */
  exportRulesAsYaml(): string {
    const rules = Array.from(this.rules.values());
    return yaml.dump(rules, {
      indent: 2,
      lineWidth: -1, // Disable line wrapping
    });
  }

  /**
   * Import rules from YAML
   */
  importRulesFromYaml(yamlContent: string): number {
    const parsed = yaml.load(yamlContent) as YamlRule[];
    if (!Array.isArray(parsed)) {
      throw new Error('YAML content must be an array of rules');
    }

    let loadedCount = 0;
    for (const rule of parsed) {
      const validation = this.validateRule(rule);
      if (validation.valid) {
        this.addRule(rule as DetectionRule);
        loadedCount++;
      }
    }

    return loadedCount;
  }
}

// Logger reference for optional use
// Import logger here when available
// import { logger } from '../bin/logger.js';
let logger: any = undefined;
export function setLogger(l: any): void {
  logger = l;
}

/**
 * Factory function to create rule engine
 */
export function createRuleEngine(options: RuleEngineOptions = {}): RuleEngine {
  return new RuleEngine(options);
}

/**
 * Load default rules (convenience function)
 */
export function loadDefaultRules(): RuleEngine {
  const engine = createRuleEngine();
  return engine;
}

/**
 * Load rules from YAML file (convenience function)
 */
export function loadRulesFromFile(filePath: string): RuleEngine {
  const engine = createRuleEngine();
  engine.loadRulesFromFile(filePath);
  return engine;
}

/**
 * Load rules from configuration (convenience function)
 */
export function loadRulesFromConfig(
  config: { custom?: string },
  defaultPath: string = 'rules/custom-rules.yaml'
): RuleEngine {
  const engine = createRuleEngine();
  engine.loadRulesFromConfig(config, defaultPath);
  return engine;
}

export default RuleEngine;
