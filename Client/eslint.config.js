import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  globalIgnores([
    'dist',
    'supabase/functions',
    'custom-backend/dist',
    'node_modules',
    '*.config.js',
    '*.config.ts',
  ]),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs['recommended-latest'],
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
    },
    rules: {
      // Allow unused vars that start with underscore (common pattern for intentionally unused)
      '@typescript-eslint/no-unused-vars': [
        'error',
        {
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
          caughtErrorsIgnorePattern: '^_',
        },
      ],
    },
  },
  {
    files: ['src/modules/crm/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            '@hrms',
            '@hrms/*',
            '@accounts',
            '@accounts/*',
            '@admin',
            '@admin/*',
            '@hospital',
            '@hospital/*',
            '@app',
            '@app/*',
            '**/modules/hrms/**',
            '**/modules/accounts/**',
            '**/modules/admin/**',
            '**/modules/hospital/**',
            '**/src/app/**',
          ],
        },
      ],
    },
  },
  {
    files: ['src/modules/hrms/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            '@crm',
            '@crm/*',
            '@accounts',
            '@accounts/*',
            '@admin',
            '@admin/*',
            '@hospital',
            '@hospital/*',
            '@app',
            '@app/*',
            '**/modules/crm/**',
            '**/modules/accounts/**',
            '**/modules/admin/**',
            '**/modules/hospital/**',
            '**/src/app/**',
          ],
        },
      ],
    },
  },
  {
    files: ['src/modules/accounts/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            '@crm',
            '@crm/*',
            '@hrms',
            '@hrms/*',
            '@admin',
            '@admin/*',
            '@hospital',
            '@hospital/*',
            '@app',
            '@app/*',
            '**/modules/crm/**',
            '**/modules/hrms/**',
            '**/modules/admin/**',
            '**/modules/hospital/**',
            '**/src/app/**',
          ],
        },
      ],
    },
  },
  {
    files: ['src/modules/admin/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            '@crm',
            '@crm/*',
            '@hrms',
            '@hrms/*',
            '@accounts',
            '@accounts/*',
            '@hospital',
            '@hospital/*',
            '@app',
            '@app/*',
            '**/modules/crm/**',
            '**/modules/hrms/**',
            '**/modules/accounts/**',
            '**/modules/hospital/**',
            '**/src/app/**',
          ],
        },
      ],
    },
  },
  {
    files: ['src/modules/hospital/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            '@crm',
            '@crm/*',
            '@hrms',
            '@hrms/*',
            '@accounts',
            '@accounts/*',
            '@admin',
            '@admin/*',
            '@app',
            '@app/*',
            '**/modules/crm/**',
            '**/modules/hrms/**',
            '**/modules/accounts/**',
            '**/modules/admin/**',
            '**/src/app/**',
          ],
        },
      ],
    },
  },
])
