/**
 * Configuration Manager - EMR Bloat Scanner Config System
 *
 * Supports multi-source configuration loading:
 * CLI > Environment Variables > Config Files > Defaults
 */

import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import * as yaml from 'yaml';

/**
 * Detection rule configuration
 */
export interface DetectionRuleConfig {
  enabled: boolean;
  minLength?: number;
  threshold: number;
  action: 'alert' | 'highlight' | 'ignore' | 'concatenate';
}

/**
 * File processing configuration
 */
export interface FileProcessingConfig {
  maxFileSize: number; // MB
  maxConcurrency: number;
  includePatterns: string[];
  excludePatterns: string[];
}

/**
 * Risk assessment configuration
 */
export interface RiskAssessmentConfig {
  enabled: boolean;
  criticalSectionWeights: Record<string, number>;
}

/**
 * Reporting configuration
 */
export interface ReportingConfig {
  format: 'json' | 'html';
  includeDetails: boolean;
  includeExamples: boolean;
  includeDocuments: boolean;
  prettyPrint: boolean;
}

/**
 * LLM configuration
 */
export interface LLMConfig {
  provider: 'openai' | 'azure';
  baseUrl: string;
  model: string;
  enabled: boolean;
  maxCalls: number;
  timeout: number;
}

/**
 * Rules configuration
 */
export interface RulesConfig {
  default: string;
  custom: string;
}

/**
 * Output configuration
 */
export interface OutputConfig {
  directory: string;
  filenamePattern: string;
  overwrite: boolean;
}

/**
 * Main configuration interface
 */
export interface Config {
  // Settings
  settings: {
    defaultThreshold: number;
    caseSensitive: boolean;
    verbose: boolean;
    enableLLM: boolean;
    interactive: boolean;
  };

  // File processing
  fileProcessing: FileProcessingConfig;

  // Detection rules
  detection: {
    exactDuplicate: DetectionRuleConfig;
    nearDuplicate: DetectionRuleConfig;
    templateUsage: DetectionRuleConfig;
    longParagraph: DetectionRuleConfig;
    semanticDuplicate: DetectionRuleConfig;
  };

  // Risk assessment
  riskAssessment: RiskAssessmentConfig;

  // Reporting
  reporting: ReportingConfig;

  // LLM
  llm: LLMConfig;

  // Rules
  rules: RulesConfig;

  // Output
  output: OutputConfig;
}

/**
 * Default configuration
 */
export const DEFAULT_CONFIG: Config = {
  settings: {
    defaultThreshold: 70,
    caseSensitive: false,
    verbose: false,
    enableLLM: false,
    interactive: false,
  },
  fileProcessing: {
    maxFileSize: 20,
    maxConcurrency: 4,
    includePatterns: ['*.txt', '*.pdf', '*.html', '*.htm'],
    excludePatterns: ['node_modules/**', '.git/**'],
  },
  detection: {
    exactDuplicate: {
      enabled: true,
      minLength: 50,
      threshold: 100,
      action: 'highlight',
    },
    nearDuplicate: {
      enabled: true,
      minLength: 50,
      threshold: 85,
      action: 'alert',
    },
    templateUsage: {
      enabled: true,
      minLength: 30,
      threshold: 70,
      action: 'highlight',
    },
    longParagraph: {
      enabled: true,
      minLength: 500,
      threshold: 100,
      action: 'alert',
    },
    semanticDuplicate: {
      enabled: false,
      threshold: 80,
      action: 'alert',
    },
  },
  riskAssessment: {
    enabled: true,
    criticalSectionWeights: {
      死亡记录: 3.0,
      死亡讨论: 3.0,
      手术记录: 2.5,
      首次病程: 2.0,
      病程记录: 1.5,
      查体: 1.5,
      诊断: 1.5,
      治疗: 1.2,
    },
  },
  reporting: {
    format: 'html',
    includeDetails: true,
    includeExamples: true,
    includeDocuments: true,
    prettyPrint: true,
  },
  llm: {
    provider: 'openai',
    baseUrl: 'https://api.openai.com/v1',
    model: 'gpt-4o-mini',
    enabled: false,
    maxCalls: 10,
    timeout: 30,
  },
  rules: {
    default: 'rules/default.yaml',
    custom: 'rules/custom-rules.yaml',
  },
  output: {
    directory: 'output',
    filenamePattern: 'report_{timestamp}',
    overwrite: false,
  },
};

/**
 * Configuration sources priority (lower = higher priority)
 */
const CONFIG_SOURCE_PRIORITY = {
  cli: 0,
  env: 1,
  file: 2,
  default: 3,
};

/**
 * Config loader exceptions
 */
export class ConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ConfigError';
  }
}

/**
 * Configuration Manager class
 */
export class ConfigManager {
  private config: Config;
  private sources: Record<string, any> = {};
  private schemaValidated: boolean = false;

  constructor() {
    this.config = DEFAULT_CONFIG;
  }

  /**
   * Load configuration from all sources
   */
  load(opts?: {
    configPath?: string;
    cliConfig?: Record<string, any>;
  }): Config {
    // Load from default (lowest priority)
    this.config = JSON.parse(JSON.stringify(DEFAULT_CONFIG));
    this.sources['default'] = JSON.parse(JSON.stringify(DEFAULT_CONFIG));

    // Load from config file if exists
    const configFile = opts?.configPath || this.findConfigFile();
    if (configFile) {
      try {
        const fileConfig = this.loadConfigFile(configFile);
        this.applyConfig(fileConfig, 'file');
        this.sources['file'] = fileConfig;
      } catch (e) {
        // Config file not found or invalid, continue with defaults
      }
    }

    // Load from environment variables
    const envConfig = this.loadEnvConfig();
    if (Object.keys(envConfig).length > 0) {
      this.applyConfig(envConfig, 'env');
      this.sources['env'] = envConfig;
    }

    // Load from CLI options (highest priority)
    if (opts?.cliConfig) {
      this.applyConfig(opts.cliConfig, 'cli');
      this.sources['cli'] = opts.cliConfig;
    }

    // Validate schema
    this.schemaValidated = this.validateSchema();

    return this.config;
  }

  /**
   * Find config file in search paths
   */
  findConfigFile(): string | null {
    const searchPaths = [
      // Current working directory
      path.join(process.cwd(), '.bloat-scanner.yaml'),
      path.join(process.cwd(), '.bloat-scanner.yml'),
      // User home directory
      path.join(os.homedir(), '.bloat-scanner.yaml'),
      path.join(os.homedir(), '.bloat-scanner.yml'),
    ];

    for (const p of searchPaths) {
      if (fs.existsSync(p)) {
        return p;
      }
    }

    return null;
  }

  /**
   * Load configuration from YAML file
   */
  loadConfigFile(filePath: string): Record<string, any> {
    if (!fs.existsSync(filePath)) {
      throw new ConfigError(`配置文件不存在: ${filePath}`);
    }

    const content = fs.readFileSync(filePath, 'utf-8');
    return this.parseConfig(content);
  }

  /**
   * Parse YAML configuration content
   */
  parseConfig(content: string): Record<string, any> {
    try {
      return yaml.parse(content) || {};
    } catch (e) {
      throw new ConfigError(`配置文件解析失败: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  /**
   * Load configuration from environment variables
   */
  loadEnvConfig(): Record<string, any> {
    const envConfig: Record<string, any> = {};

    // Settings
    const envThreshold = process.env.BLOAT_THRESHOLD;
    if (envThreshold) {
      const threshold = parseInt(envThreshold, 10);
      if (!isNaN(threshold)) {
        envConfig.settings = { defaultThreshold: threshold };
      }
    }

    if (process.env.BLOAT_CASE_SENSITIVE) {
      envConfig.settings = {
        ...envConfig.settings,
        caseSensitive: process.env.BLOAT_CASE_SENSITIVE === 'true',
      };
    }

    if (process.env.BLOAT_VERBOSE) {
      envConfig.settings = {
        ...envConfig.settings,
        verbose: process.env.BLOAT_VERBOSE === 'true',
      };
    }

    if (process.env.BLOAT_ENABLE_LLM) {
      envConfig.settings = {
        ...envConfig.settings,
        enableLLM: process.env.BLOAT_ENABLE_LLM === 'true',
      };
    }

    // LLM
    if (process.env.BLOAT_LLM_ENABLED) {
      envConfig.llm = {
        enabled: process.env.BLOAT_LLM_ENABLED === 'true',
      };
    }

    if (process.env.BLOAT_LLM_MODEL) {
      envConfig.llm = {
        ...envConfig.llm,
        model: process.env.BLOAT_LLM_MODEL,
      };
    }

    if (process.env.BLOAT_LLM_BASE_URL) {
      envConfig.llm = {
        ...envConfig.llm,
        baseUrl: process.env.BLOAT_LLM_BASE_URL,
      };
    }

    // Debug
    if (process.env.BLOAT_DEBUG) {
      envConfig.settings = {
        ...envConfig.settings,
        verbose: process.env.BLOAT_DEBUG === 'true',
      };
    }

    return envConfig;
  }

  /**
   * Apply configuration with priority
   */
  private applyConfig(
    partialConfig: Record<string, any>,
    sourceName: string,
    priority: number = CONFIG_SOURCE_PRIORITY[sourceName as keyof typeof CONFIG_SOURCE_PRIORITY]
  ): void {
    this.config = this.deepMerge(this.config, partialConfig, priority) as Config;
  }

  /**
   * Deep merge configuration objects
   */
  private deepMerge(
    target: Record<string, any>,
    source: Record<string, any>,
    priority: number
  ): Record<string, any> {
    const result = { ...target };

    for (const key of Object.keys(source)) {
      if (
        source[key] !== null &&
        typeof source[key] === 'object' &&
        !Array.isArray(source[key])
      ) {
        if (result[key] === undefined) {
          result[key] = source[key];
        } else {
          result[key] = this.deepMerge(result[key], source[key], priority);
        }
      } else {
        // Higher priority source wins
        result[key] = source[key];
      }
    }

    return result;
  }

  /**
   * Validate configuration schema
   */
  validateSchema(): boolean {
    const errors: string[] = [];

    // Validate settings
    if (
      typeof this.config.settings.defaultThreshold !== 'number' ||
      this.config.settings.defaultThreshold < 0 ||
      this.config.settings.defaultThreshold > 100
    ) {
      errors.push('settings.defaultThreshold must be a number between 0 and 100');
    }

    // Validate file processing
    if (typeof this.config.fileProcessing.maxFileSize !== 'number' || this.config.fileProcessing.maxFileSize <= 0) {
      errors.push('fileProcessing.maxFileSize must be a positive number');
    }

    if (typeof this.config.fileProcessing.maxConcurrency !== 'number' || this.config.fileProcessing.maxConcurrency <= 0) {
      errors.push('fileProcessing.maxConcurrency must be a positive number');
    }

    // Validate detection rules
    for (const [name, rule] of Object.entries(this.config.detection)) {
      if (typeof rule.threshold !== 'number' || rule.threshold < 0 || rule.threshold > 100) {
        errors.push(`detection.${name}.threshold must be between 0 and 100`);
      }
      if (!['alert', 'highlight', 'ignore', 'concatenate'].includes(rule.action)) {
        errors.push(`detection.${name}.action must be one of: alert, highlight, ignore, concatenate`);
      }
    }

    // Validate LLM
    if (this.config.llm.timeout && this.config.llm.timeout < 1) {
      errors.push('llm.timeout must be at least 1 second');
    }

    if (this.config.llm.maxCalls && this.config.llm.maxCalls < 0) {
      errors.push('llm.maxCalls must be non-negative');
    }

    if (errors.length > 0) {
      throw new ConfigError(`配置验证失败:\n- ${errors.join('\n- ')}`);
    }

    return true;
  }

  /**
   * Get current configuration
   */
  getConfig(): Config {
    if (!this.schemaValidated) {
      this.validateSchema();
    }
    return this.config;
  }

  /**
   * Get a specific config path value
   */
  get<T>(path: string): T | undefined {
    const keys = path.split('.');
    let value: any = this.config;

    for (const key of keys) {
      if (value === undefined || value === null) {
        return undefined;
      }
      value = value[key];
    }

    return value as T;
  }

  /**
   * Set a specific config value
   */
  set(path: string, value: any): void {
    const keys = path.split('.');
    let target: any = this.config;

    for (let i = 0; i < keys.length - 1; i++) {
      if (target[keys[i]] === undefined) {
        target[keys[i]] = {};
      }
      target = target[keys[i]];
    }

    target[keys[keys.length - 1]] = value;
  }

  /**
   * Export configuration as YAML
   */
  exportAsYaml(indentation: number = 2): string {
    return yaml.stringify(this.config, {
      indent: indentation,
      lineWidth: -1, // Disable line wrapping
    });
  }

  /**
   * Export configuration as JSON
   */
  exportAsJson(pretty: boolean = true): string {
    return JSON.stringify(this.config, null, pretty ? 2 : 0);
  }

  /**
   * Save configuration to file
   */
  saveToFile(filePath: string): void {
    const yamlContent = this.exportAsYaml();
    fs.writeFileSync(filePath, yamlContent, 'utf-8');
  }

  /**
   * Get rules configuration
   */
  getRulesConfig(): RulesConfig {
    return this.config.rules;
  }

  /**
   * Get hot reload support for rules
   * Reloads rules from configured files
   */
  reloadRulesFromConfig(EngineClass: any): any {
    const { custom, default: defaultPath } = this.config.rules;
    const engine = new EngineClass();
    if (	fs.existsSync(defaultPath)) {
      engine.loadRulesFromFile(defaultPath, 'default');
    }
    if (fs.existsSync(custom)) {
      engine.loadRulesFromFile(custom, 'custom');
    }
    return engine;
  }
}

/**
 * Global configuration manager instance
 */
export const configManager = new ConfigManager();

/**
 * Load configuration convenience function
 */
export function loadConfig(opts?: {
  configPath?: string;
  cliConfig?: Record<string, any>;
}): Config {
  return configManager.load(opts);
}

/**
 * Get current configuration convenience function
 */
export function getConfig(): Config {
  return configManager.getConfig();
}

/**
 * Check if config is loaded
 */
export function isConfigLoaded(): boolean {
  return configManager['sources'] && Object.keys(configManager['sources']).length > 0;
}

/**
 * Get rules configuration convenience function
 */
export function getRulesConfig(): RulesConfig {
  return configManager.getRulesConfig();
}

export default ConfigManager;
