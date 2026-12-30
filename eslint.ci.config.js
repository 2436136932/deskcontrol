import pluginTypeScript from '@typescript-eslint/eslint-plugin';
import parserTypeScript from '@typescript-eslint/parser';
import pluginVue from 'eslint-plugin-vue';
import parserVue from 'vue-eslint-parser';

// CI 使用只检查确定性与运行时错误的轻量规则集；完整格式与风格规则仍由主 eslint.config.js 管理。
const correctnessRules = {
  'no-debugger': 'error',
  'no-dupe-keys': 'error',
  'no-dupe-class-members': 'error',
  'no-dupe-args': 'error',
  'no-duplicate-case': 'error',
  'no-unreachable': 'error',
  'no-const-assign': 'error',
  'no-func-assign': 'error',
  'no-import-assign': 'error',
  'no-unsafe-negation': 'error',
  'valid-typeof': 'error',
  'no-cond-assign': 'error',
  'no-obj-calls': 'error',
  'no-unexpected-multiline': 'error',
  'no-sparse-arrays': 'error',
  'use-isnan': 'error',
};

export default [
  {
    ignores: [
      '**/node_modules/**',
      'dist/**',
      'dist-admin/**',
      'dist-mobile/**',
      'electron-dist/**',
      'electron-release/**',
      'deploy/**',
      'doc/**',
      'build/**',
      'public/**',
      'server/**',
    ],
  },
  {
    files: ['**/*.js', '**/*.mjs', '**/*.cjs'],
    rules: correctnessRules,
  },
  {
    files: ['**/*.ts', '**/*.tsx'],
    languageOptions: {
      parser: parserTypeScript,
      parserOptions: { sourceType: 'module' },
    },
    plugins: { '@typescript-eslint': pluginTypeScript },
    rules: {
      ...correctnessRules,
      'no-undef': 'off',
      'no-unused-vars': 'off',
      '@typescript-eslint/no-unused-vars': 'off',
      '@typescript-eslint/no-unused-expressions': 'off',
      '@typescript-eslint/no-this-alias': 'off',
      '@typescript-eslint/no-empty-object-type': 'off',
      '@typescript-eslint/no-unsafe-function-type': 'off',
      '@typescript-eslint/no-require-imports': 'off',
    },
  },
  {
    files: ['**/*.vue'],
    languageOptions: {
      parser: parserVue,
      parserOptions: {
        parser: parserTypeScript,
        sourceType: 'module',
        extraFileExtensions: ['.vue'],
      },
    },
    plugins: { vue: pluginVue },
    rules: correctnessRules,
  },
];
