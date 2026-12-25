import { AgentNetwork, validateNetwork } from "./runtime/kernel.js";
const SECRETS = /sk-[A-Za-z0-9_-]{20,}|gh[pousr]_[A-Za-z0-9]{30,}|AIza[0-9A-Za-z_-]{35}|-----BEGIN [A-Z ]*PRIVATE KEY-----/;
export class App {
  static EXAMPLE = {
    metadata: { description: "Answers visitor questions about this site.", sample_queries: ["What can you do?"] },
    llm_config: { model_name: "openai/gpt-oss-120b" },
    tools: [{ name: "front_desk", function: { description: "Answers visitor questions." }, instructions: "Answer the visitor briefly. Say when you do not know." }],
  };
  static report = { checked: false, findings: [] };
  static check(text) {
    const f = [];
    const add = (level, message) => f.push({ level, message });
    if (SECRETS.test(text)) add("error", "Possible secret key in the file. Remove it and revoke it.");
    try {
      const c = JSON.parse(text);
      for (const e of validateNetwork(new AgentNetwork(c, "checked")).errors) add("error", e);
      if (!c.tools?.length) add("error", "No agents found in \"tools\".");
      const agents = Array.isArray(c.tools) ? c.tools : [];
      const seen = new Set();
      for (const a of agents) {
        if (!a?.name) add("error", "Every agent needs a name.");
        else if (seen.has(a.name)) add("error", `Two agents are named "${a.name}".`);
        seen.add(a?.name);
        if (!String(a?.instructions || "").trim() && !a?.class && !a?.toolbox) add("error", `Agent "${a?.name}" has no instructions, class or toolbox.`);
      }
      if (agents.length && !agents.some((a) => String(a?.instructions || "").trim())) add("error", "No agent has instructions, so nothing can run.");
      if (agents[0]?.instructions && !agents[0].function?.description) add("warning", "Give the front agent a function.description.");
      if (!c.metadata?.description) add("warning", "Add metadata.description so visitors and agents know the purpose.");
      if (!c.metadata?.sample_queries?.length) add("warning", "Add metadata.sample_queries.");
      if (!c.llm_config?.model_name) add("warning", "No default llm_config.model_name.");
    } catch (e) { add("error", "Could not read this as a network JSON file: " + e.message); }
    App.report = { checked: true, findings: f };
    if (f.some((x) => x.level === "error")) App.report.example = App.EXAMPLE;
    App.render();
    return App.report;
  }
  static async read(url) {
    const r = await fetch(url);
    if (!r.ok) throw new Error("HTTP " + r.status);
    return r.text();
  }
  static async checkSite(address) {
    const out = [];
    const add = (level, message) => out.push({ level, message });
    let step = "the address";
    try {
      const base = new URL(address);
      if (!base.pathname.endsWith("/") && !base.pathname.split("/").pop().includes(".")) base.pathname += "/";
      if (base.protocol !== "https:") add("warning", "The published site must use https.");
      step = "agent-manifest.json";
      const text = await App.read(new URL("agent-manifest.json", base));
      if (SECRETS.test(text)) add("error", "Possible secret key in agent-manifest.json.");
      const m = JSON.parse(text);
      if (!m.networks?.length) add("error", "The manifest lists no networks.");
      if (!m.llm_router?.base_url) add("warning", "The manifest names no model router.");
      if (!m.peer_policy) add("warning", "The manifest states no peer_policy.");
      for (const n of (m.networks || []).slice(0, 5)) {
        step = n.hocon || `the file for network ${n.name}`;
        const file = await App.read(new URL(n.hocon, new URL("agent-manifest.json", base)));
        for (const x of App.check(file).findings) add(x.level, `${n.name}: ${x.message}`);
        let agents = [];
        try { agents = JSON.parse(file).tools || []; } catch {}
        if (!agents.some((a) => a.name === n.front_man)) add("error", `${n.name}: front_man "${n.front_man}" is not an agent in the network.`);
      }
      if (base.origin === globalThis.location?.origin) add("note", "Same site as this page, so cross-origin access (CORS) was not tested.");
    } catch (e) {
      add("error", `Could not read ${step} (${e.message}). Check that it exists, is valid JSON and allows cross-origin requests.`);
    }
    App.report = { checked: true, site: address, findings: out };
    App.render();
    return App.report;
  }
  static clear() {
    document.querySelector("#input").value = "";
    App.report = { checked: false, findings: [] };
    App.render();
    return { ok: true };
  }
  static render() {
    const { checked, findings } = App.report;
    const lines = findings.map((x) => `${x.level.toUpperCase()}: ${x.message}`);
    document.querySelector("#report").replaceChildren(...(lines.length ? lines : checked ? ["No problems found by these checks."] : []).map((t) =>
      Object.assign(document.createElement("li"), { textContent: t })));
  }
  static async load() {
    const url = document.querySelector("#url").value.trim();
    try {
      const r = await fetch(url);
      if (!r.ok) throw new Error("HTTP " + r.status);
      const text = await r.text();
      document.querySelector("#input").value = text;
      App.check(text);
    } catch (e) {
      App.report = { checked: true, findings: [{ level: "error", message: `Could not fetch the file (${e.message}). Check the address and that the site allows cross-origin requests (CORS).` }] };
      App.render();
    }
  }
}
if (typeof document !== "undefined") {
  document.querySelector("#check").onclick = () => App.check(document.querySelector("#input").value);
  document.querySelector("#load").onclick = App.load;
  document.querySelector("#example").onclick = () => {
    const text = JSON.stringify(App.EXAMPLE, null, 2);
    document.querySelector("#input").value = text;
    App.check(text);
  };
  document.querySelector("#scan").onclick = () => App.checkSite(document.querySelector("#site").value.trim());
}
