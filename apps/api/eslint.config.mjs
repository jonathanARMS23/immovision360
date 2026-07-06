// @ts-check
import eslint from '@eslint/js';
import eslintPluginPrettierRecommended from 'eslint-plugin-prettier/recommended';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: ['eslint.config.mjs'],
  },
  eslint.configs.recommended,
  ...tseslint.configs.recommendedTypeChecked,
  eslintPluginPrettierRecommended,
  {
    languageOptions: {
      globals: {
        ...globals.node,
        ...globals.jest,
      },
      sourceType: 'commonjs',
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },
  {
    rules: {
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/no-floating-promises': 'warn',
      '@typescript-eslint/no-unsafe-argument': 'warn',
      "prettier/prettier": ["error", { endOfLine: "auto" }],
      // Convention du projet : un identifiant préfixé `_` est intentionnellement
      // inutilisé (params de décorateurs, destructurations partielles). Ce n'est
      // PAS un affaiblissement : on donne juste un sens au préfixe déjà employé.
      '@typescript-eslint/no-unused-vars': [
        'error',
        {
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
          caughtErrorsIgnorePattern: '^_',
          // Idiome « retirer une clé » : `const { drop, ...rest } = obj`.
          ignoreRestSiblings: true,
        },
      ],
    },
  },
  {
    // Fichiers de tests : les mocks Jest (`jest.fn()`, `mock.calls[i][j]`) sont
    // typés `any` par nature. Les règles type-aware `no-unsafe-*` génèrent donc
    // un bruit non pertinent SANS valeur sur du code de test. On les neutralise
    // UNIQUEMENT sur les specs — le code de production reste soumis aux règles
    // strictes. (Pas d'`eslint-disable` dispersés dans les fichiers.)
    files: ['**/*.spec.ts', '**/*.e2e-spec.ts', 'test/**/*.ts'],
    rules: {
      '@typescript-eslint/no-unsafe-assignment': 'off',
      '@typescript-eslint/no-unsafe-member-access': 'off',
      '@typescript-eslint/no-unsafe-call': 'off',
      '@typescript-eslint/no-unsafe-return': 'off',
      '@typescript-eslint/no-unsafe-argument': 'off',
      // Les mocks Jest (`mockImplementation(async () => …)`) sont souvent
      // déclarés `async` pour refléter la signature de la méthode réelle, sans
      // `await` interne : bruit non pertinent en test.
      '@typescript-eslint/require-await': 'off',
    },
  },
);
