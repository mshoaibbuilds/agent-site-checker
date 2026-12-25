import { App } from "./app.js";
const none = { type: "object", properties: {}, additionalProperties: false };
export function registerActions(actions) {
  actions.register({ name: "get_report", effect: "read", inputSchema: none,
    description: "Read the latest check report shown on this page, and the file that was checked.",
    execute: () => ({ ...App.report, file: document.querySelector("#input").value.slice(0, 20000) }) });
  actions.register({ name: "check_network", effect: "write",
    description: "Check an agent network JSON file the visitor gave. Shows the report on the page.",
    inputSchema: { type: "object", additionalProperties: false, required: ["json"], properties: { json: { type: "string", maxLength: 100000 } } },
    execute: ({ json }) => { document.querySelector("#input").value = json; return App.check(json); } });
  actions.register({ name: "clear_report", effect: "irreversible", inputSchema: none,
    description: "Erase the pasted file and its report. Only when the visitor asks.",
    execute: () => App.clear() });
}
