import Module, { register } from "node:module";
import { JSDOM } from "jsdom";

register("./css-hooks.mjs", import.meta.url);

const cssModuleProxy = new Proxy(
  {},
  {
    get: (_, key) => (key === "__esModule" ? false : typeof key === "string" ? key : undefined),
  },
);

const extensions = Module._extensions;
extensions[".module.css"] = (mod) => {
  mod.exports = cssModuleProxy;
};
extensions[".css"] = (mod, filename) => {
  mod.exports = filename.endsWith(".module.css") ? cssModuleProxy : {};
};

const dom = new JSDOM("<!doctype html><html><body></body></html>", {
  url: "http://localhost/",
  pretendToBeVisual: true,
});

const { window } = dom;

const directGlobals = [
  "window",
  "document",
  "navigator",
  "HTMLElement",
  "Element",
  "Node",
  "Event",
  "KeyboardEvent",
  "FocusEvent",
  "MouseEvent",
  "MutationObserver",
];

for (const name of directGlobals) {
  Object.defineProperty(globalThis, name, {
    value: window[name],
    configurable: true,
    writable: true,
  });
}

const boundGlobals = ["getComputedStyle", "requestAnimationFrame", "cancelAnimationFrame"];

for (const name of boundGlobals) {
  Object.defineProperty(globalThis, name, {
    value: window[name].bind(window),
    configurable: true,
    writable: true,
  });
}

window.setTimeout = (...args) => globalThis.setTimeout(...args);
window.clearTimeout = (...args) => globalThis.clearTimeout(...args);
window.setInterval = (...args) => globalThis.setInterval(...args);
window.clearInterval = (...args) => globalThis.clearInterval(...args);

class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}

const matchMediaStub = (query) => ({
  matches: false,
  media: query,
  onchange: null,
  addListener() {},
  removeListener() {},
  addEventListener() {},
  removeEventListener() {},
  dispatchEvent: () => false,
});

window.ResizeObserver = ResizeObserverStub;
Object.defineProperty(globalThis, "ResizeObserver", {
  value: ResizeObserverStub,
  configurable: true,
  writable: true,
});

window.matchMedia = matchMediaStub;
Object.defineProperty(globalThis, "matchMedia", {
  value: matchMediaStub,
  configurable: true,
  writable: true,
});

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
