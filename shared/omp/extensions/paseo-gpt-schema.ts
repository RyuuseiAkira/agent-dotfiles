// Oh My Pi extension for Paseo's GPT tool definitions.
// JSON object keys are always strings. Some GPT schema compilers reject
// the redundant propertyNames keyword emitted for Paseo's map fields.
const paseoTools = new Set([
  "create_agent", "create_workspace", "inspect_provider", "list_agents",
  "respond_to_permission", "update_agent", "update_workspace",
]);

function normalize(schema) {
  if (!schema || typeof schema !== "object") return;
  const names = schema.propertyNames;
  if (schema.type === "object" && names?.type === "string" &&
      Object.keys(names).length === 1) {
    delete schema.propertyNames;
  }
  for (const child of Object.values(schema.properties ?? {})) normalize(child);
  for (const key of ["items", "additionalProperties"]) normalize(schema[key]);
  for (const key of ["oneOf", "anyOf", "allOf", "prefixItems"]) {
    if (Array.isArray(schema[key])) schema[key].forEach(normalize);
  }
}

export default function paseoGptSchema(pi) {
  pi.on("before_provider_request", ({ payload }, ctx) => {
    const model = payload?.model ?? ctx?.model?.id;
    if (!/(?:^|[/:])gpt(?:[-.\d]|$)/i.test(model) || !Array.isArray(payload?.tools)) return;

    let found = false;
    const tools = payload.tools.map(tool => {
      const fn = tool?.function ?? tool;
      if (!paseoTools.has(fn?.name) || !fn.parameters) return tool;
      found = true;
      const parameters = structuredClone(fn.parameters);
      normalize(parameters);
      const next = { ...fn, parameters };
      return tool.function ? { ...tool, function: next } : next;
    });
    if (found) return { ...payload, tools };
  });
}
