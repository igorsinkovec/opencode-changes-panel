// The panel draws its diff with Pierre's own themes (pierre-light and pierre-dark), so none of Shiki's bundled theme
// files are needed. Each one is a dynamic import the bundle would otherwise inline.
const theme = { name: "opencode-changes-panel-unused", type: "dark", colors: {}, tokenColors: [] }

export default theme
