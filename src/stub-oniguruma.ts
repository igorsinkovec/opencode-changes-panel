// Only the JavaScript regex engine is used, so the Oniguruma WebAssembly engine and its inlined binary are replaced
// by this stub, which is never reached.
const unused = (): never => {
  throw new Error("opencode-changes-panel: the Oniguruma engine is not bundled")
}

export const createOnigurumaEngine = unused
export const loadWasm = unused
export default unused
