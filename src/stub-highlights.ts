// The plugin never selects Pierre's "highlights" tokenizer backend: the diff is drawn with the same Shiki
// JavaScript engine the app uses. The backend is only reachable through a dynamic import that would otherwise
// inline a WebAssembly tokenizer and its whole lexer table, so it is replaced by this stub.
const unused = (): never => {
  throw new Error("opencode-changes-panel: the highlights backend is not bundled")
}

export const codeToTokens = unused
export const isSupportedLanguage = unused
export const registerLanguages = unused
export class LiveTokenizer {
  constructor() {
    unused()
  }
}
