import parser from '@typescript-eslint/parser'
import next from '@next/eslint-plugin-next'
export default [
 {ignores:['.next/**','node_modules/**','legacy-apps-script/**','patches/**']},
 {plugins:{'@next/next':next},rules:{'@next/next/no-sync-scripts':'error'}},
 {files:['app/**/*.{ts,tsx}','lib/**/*.ts'],languageOptions:{parser},rules:{
    'no-debugger':'error','no-dupe-else-if':'warn','no-unreachable':'warn',
    '@next/next/no-async-client-component':'error',
    '@next/next/no-document-import-in-page':'error',
    '@next/next/no-head-import-in-document':'error',
 }}
]
