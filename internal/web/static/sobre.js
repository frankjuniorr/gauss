import { DCLogic, mount, store } from "./runtime.js";

class Component extends DCLogic {
  renderVals() { return { version: store.data.version }; }
}

mount(Component);
