// Focused safety check: inconsistent hook ordering crashes interactive screens.
import { ESLint } from 'eslint';
import parser from '@typescript-eslint/parser';
import hooks from 'eslint-plugin-react-hooks';
const lint = new ESLint({
  overrideConfigFile: true,
  allowInlineConfig: false,
  overrideConfig: [{
    files: ['**/*.{ts,tsx}'],
    languageOptions: { parser },
    plugins: { 'react-hooks': hooks },
    rules: { 'react-hooks/rules-of-hooks': 'error' },
  }],
});
const results = await lint.lintFiles(['src']);
const errors = results.reduce((sum, result) => sum + result.errorCount, 0);
if (errors) console.error(await (await lint.loadFormatter('stylish')).format(results));
else console.log(`Hooks: ${results.length} arquivos verificados, sem violações.`);
process.exitCode = errors ? 1 : 0;
