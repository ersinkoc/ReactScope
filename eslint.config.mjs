import reactHooks from 'eslint-plugin-react-hooks'
import { oxogConfig } from './eslint.base.mjs'

export default [
  // Browser globals: the dashboard UI, memory tracker and network correlator run in the page.
  ...oxogConfig({ browser: true }),
  {
    // The classic hooks rules (rules-of-hooks, exhaustive-deps) for the React integration
    files: ['**/*.{ts,tsx}'],
    plugins: { 'react-hooks': reactHooks },
    rules: {
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'error',
    },
  },
]
