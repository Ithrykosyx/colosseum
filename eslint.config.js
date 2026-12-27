import js from '@eslint/js';
import next from '@next/eslint-plugin-next';
import prettier from 'eslint-config-prettier';
import jsxA11y from 'eslint-plugin-jsx-a11y';
import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';

const OWN_ICONS = 'Draw it as an SVG in packages/ui/src/icons instead.';
const OWN_STRINGS = 'Text shown to people belongs in packages/core/src/messages/en.json.';

export default tseslint.config(
  { ignores: ['**/.next/', '**/out/', '**/coverage/', '**/next-env.d.ts', '*.local/'] },
  js.configs.recommended,
  tseslint.configs.strictTypeChecked,
  tseslint.configs.stylisticTypeChecked,
  reactHooks.configs.flat['recommended-latest'],
  jsxA11y.flatConfigs.strict,
  {
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    linterOptions: { reportUnusedDisableDirectives: 'error' },
    rules: {
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/no-confusing-void-expression': ['error', { ignoreArrowShorthand: true }],
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            { regex: '^\\.{1,2}/', message: 'Import through @/ or @colosseum/ instead.' },
            {
              regex: 'lucide|fontawesome|font-awesome|heroicons|react-icons|@tabler/icons',
              message: OWN_ICONS,
            },
          ],
        },
      ],
    },
  },
  {
    files: ['apps/**/*.tsx', 'packages/**/*.tsx'],
    ignores: ['**/*.test.tsx'],
    rules: {
      'no-restricted-syntax': [
        'error',
        { selector: 'JSXText[value=/\\p{L}{2,}/u]', message: OWN_STRINGS },
        {
          selector:
            'JSXAttribute[name.name=/^(aria-label|alt|hint|label|legend|placeholder|title)$/] > Literal[value=/./]',
          message: OWN_STRINGS,
        },
      ],
    },
  },
  {
    files: ['apps/**'],
    plugins: { '@next/next': next },
    rules: { ...next.configs.recommended.rules, ...next.configs['core-web-vitals'].rules },
    settings: { next: { rootDir: 'apps/*/' } },
  },
  { files: ['**/*.js'], extends: [tseslint.configs.disableTypeChecked] },
  prettier,
);
