import neostandard from 'neostandard'

export default [
  ...neostandard({
    env: ['node', 'vitest'],
    ignores: [
      ...neostandard.resolveIgnoresFromGitignore(),
      '**/.public/**',
      '**/docxs/**',
      '**/confluence-export/**',
      '**/compose/**'
    ],
    noJsx: true,
    noStyle: false
  }),
  {
    rules: {
      '@stylistic/space-before-function-paren': 'off'
    }
  }
]
