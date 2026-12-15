import { Plugin } from "@opencode/plugin"

// The server part exists only to give the plugin its id; the GUI lives in ./gui-experimental.
export default Plugin.define({
  id: "changes-panel",
  setup() {},
})
