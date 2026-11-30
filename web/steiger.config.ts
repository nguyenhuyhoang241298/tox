import fsd from '@feature-sliced/steiger-plugin'
import { defineConfig } from 'steiger'

export default defineConfig([
  ...fsd.configs.recommended,
  {
    // A feature is one user action with its own model/ui; it is fine for a single page to use it.
    files: ['./src/features/**'],
    rules: { 'fsd/insignificant-slice': 'off' },
  },
])
