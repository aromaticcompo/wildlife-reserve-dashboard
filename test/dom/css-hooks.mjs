export async function load(url, context, nextLoad) {
  const clean = url.split("?")[0];
  if (clean.endsWith(".module.css")) {
    return {
      format: "module",
      shortCircuit: true,
      source:
        'export default new Proxy({}, { get: (_, key) => (key === "__esModule" ? false : typeof key === "string" ? key : undefined) });',
    };
  }
  if (clean.endsWith(".css")) {
    return {
      format: "module",
      shortCircuit: true,
      source: "export default {};",
    };
  }
  return nextLoad(url, context);
}
