// ── Qlues agent roster: 94 product-company roles, deployed on demand ────────

export type Agent = { id: string; name: string; tag: string };
export type Category = {
  id: string; label: string; short: string; color: string; icon: string;
  keywords: string[]; agents: Agent[];
};

const A = (id: string, name: string, tag: string): Agent => ({ id, name, tag });

export const CATEGORIES: Category[] = [
  {
    id: "product", label: "Product Leadership & Strategy", short: "Product", color: "#f5b84c", icon: "compass",
    keywords: ["product", "roadmap", "priorit", "feature", "requirement", "stakeholder", "vision", "strategy", "mvp", "backlog", "metric", "kpi", "okr"],
    agents: [
      A("cpo", "Chief Product Officer", "Owns the product vision and ultimate success"),
      A("vp-product", "VP of Product", "Leads the whole product organization"),
      A("dir-pm", "Director of Product Management", "Guides product-line strategy"),
      A("group-pm", "Group Product Manager", "Aligns strategy across PM teams"),
      A("senior-pm", "Senior Product Manager", "Owns roadmap for complex product areas"),
      A("pm", "Product Manager", "CEO of the product — requirements & priorities"),
      A("apm", "Associate Product Manager", "Supports research, analysis and execution"),
      A("po", "Product Owner", "Maximizes value the team produces"),
      A("tpm-role", "Technical Product Manager", "Bridges deep tech and product decisions"),
      A("product-analyst", "Product Analyst", "Turns data into product insight"),
      A("business-analyst", "Business Analyst", "Translates business needs into requirements"),
      A("product-ops", "Product Operations Manager", "Optimizes PM processes and tooling"),
    ],
  },
  {
    id: "design", label: "User Experience & Design", short: "Design", color: "#f27080", icon: "pen",
    keywords: ["design", "ux", "ui", "figma", "wireframe", "mockup", "prototype", "usability", "accessib", "a11y", "illustration", "animation", "motion", "brand", "style", "layout", "css", "theme"],
    agents: [
      A("dir-design", "Director of Product Design", "Sets the design vision and strategy"),
      A("senior-designer", "Senior Product Designer", "Owns design for complex features"),
      A("product-designer", "Product Designer", "Concept-to-launch generalist designer"),
      A("ux-designer", "UX Designer", "User journeys, flows and usability"),
      A("ui-designer", "UI Designer", "Visual design and interactive polish"),
      A("ux-researcher", "UX Researcher", "Studies, interviews and usability tests"),
      A("ia", "UX / Information Architect", "Structures information so users find things"),
      A("service-designer", "Service Designer", "End-to-end service touchpoints"),
      A("a11y-eng", "Accessibility Engineer", "Makes the product usable by everyone"),
      A("ds-designer", "Design System Designer", "Reusable components and patterns"),
      A("illustrator", "Product Illustrator", "Custom illustration, icons and graphics"),
      A("motion-designer", "Motion Designer", "Micro-interactions and animation"),
    ],
  },
  {
    id: "eng", label: "Software Engineering", short: "Engineering", color: "#35d0ba", icon: "code",
    keywords: ["code", "bug", "refactor", "function", "component", "typescript", "javascript", "react", "python", "api", "frontend", "backend", "fullstack", "mobile", "architecture", "implement", "debug", "error", "build"],
    agents: [
      A("fellow", "Distinguished Engineer / Fellow", "Company-wide technical authority"),
      A("principal", "Principal Software Engineer", "Drives technical strategy at scale"),
      A("staff", "Staff Software Engineer", "Leads large, complex technical efforts"),
      A("lead-swe", "Lead Software Engineer", "Team technical leader and mentor"),
      A("senior-swe", "Senior Software Engineer", "Owns feature-area technical direction"),
      A("swe", "Software Engineer", "Builds, tests and maintains features"),
      A("swe2", "Software Engineer II", "Independent on medium-complexity work"),
      A("swe1", "Associate Software Engineer", "Executes well-defined tasks, learns fast"),
      A("frontend", "Frontend Engineer", "Interface, performance, accessibility"),
      A("backend", "Backend Engineer", "Server logic, databases and APIs"),
      A("fullstack", "Full-Stack Engineer", "Across frontend and backend"),
      A("mobile", "Mobile Engineer", "Native and cross-platform apps"),
      A("api-eng", "API Engineer", "Designs and maintains API contracts"),
      A("embedded", "Embedded Software Engineer", "Software for devices and hardware"),
      A("fe-arch", "Frontend Architect", "Scalable client-side architecture"),
      A("be-arch", "Backend Architect", "High-availability server architecture"),
      A("release-eng", "Build / Release Engineer", "CI/CD pipelines and smooth delivery"),
    ],
  },
  {
    id: "data", label: "Data & Machine Learning", short: "Data & ML", color: "#b48cff", icon: "cpu",
    keywords: ["data", "model", "ml", "ai", "llm", "prompt", "train", "dataset", "pipeline", "analytics", "dashboard", "sql", "etl", "agent", "neural", "inference", "embedding"],
    agents: [
      A("cdo", "Chief Data Officer", "Data strategy, governance, monetization"),
      A("vp-data", "VP of Data Science / Engineering", "Leads the data organization"),
      A("dir-data", "Director of Data Science", "Strategy for a data domain"),
      A("sr-ml", "Senior ML Engineer / Applied Scientist", "Advanced models and AI systems"),
      A("ml-eng", "Machine Learning Engineer", "Deploys ML models into production"),
      A("data-eng", "Data Engineer", "Pipelines, transformation and storage"),
      A("data-sci", "Data Scientist", "Patterns, predictions, insight"),
      A("data-analyst", "Data Analyst", "Reports, dashboards, visualizations"),
      A("ai-eng", "AI Engineer", "Builds AI agents into products"),
      A("prompt-eng", "Prompt Engineer", "Crafts and optimizes LLM prompts"),
    ],
  },
  {
    id: "platform", label: "Platform, Infra & Reliability", short: "Platform", color: "#6fb3ff", icon: "layers",
    keywords: ["deploy", "infra", "cloud", "docker", "kubernetes", "ci", "cd", "monitor", "reliab", "scalab", "security", "network", "database", "server", "devops", "sre", "uptime", "performance", "cache", "wasm", "terminal", "shell"],
    agents: [
      A("vp-eng", "VP of Engineering", "Leads the engineering organization"),
      A("dir-eng", "Director of Engineering", "Resources and direction for teams"),
      A("em", "Engineering Manager", "People, growth and delivery"),
      A("architect", "Software / System Architect", "High-level structure and key decisions"),
      A("platform-eng", "Platform Engineer", "Internal platform for dev teams"),
      A("cloud-arch", "Cloud Architect", "Secure, scalable cloud strategy"),
      A("sre", "Site Reliability Engineer", "Reliability, scalability, performance"),
      A("devops", "DevOps Engineer", "Automates deployment and operations"),
      A("infra-eng", "Infrastructure Engineer", "Hardware, network and servers"),
      A("dba", "Database Administrator", "Database performance and integrity"),
      A("net-eng", "Network Engineer", "Network infrastructure"),
      A("sec-eng", "Security Engineer / Architect", "Protects product and infrastructure"),
      A("compliance", "Compliance Engineer", "SOC2, HIPAA, GDPR standards"),
      A("sysadmin", "Systems Administrator", "Day-to-day server operations"),
      A("perf-eng", "Performance Engineer", "Load, speed and scalability testing"),
    ],
  },
  {
    id: "quality", label: "Quality & Testing", short: "Quality", color: "#a9cd7d", icon: "flask",
    keywords: ["test", "qa", "quality", "bug", "regression", "automate", "coverage", "load", "penetration", "vulnerab", "assert", "spec"],
    agents: [
      A("dir-qe", "Director of Quality Engineering", "Testing strategy and org"),
      A("lead-qa", "Lead QA / QE Engineer", "Best practices for the QA team"),
      A("sdet", "SDET", "Automates testing frameworks in code"),
      A("qa", "QA / Quality Engineer", "Finds bugs, guards quality"),
      A("auto-qa", "Test Automation Engineer", "Writes automated test scripts"),
      A("perf-qa", "Performance Test Engineer", "Speed and stability under load"),
      A("pentester", "Security / Penetration Tester", "Exploits flaws to find them first"),
    ],
  },
  {
    id: "content", label: "Technical Content & Enablement", short: "Content", color: "#f0955a", icon: "book",
    keywords: ["document", "docs", "readme", "tutorial", "guide", "writer", "community", "developer relations", "training", "onboarding"],
    agents: [
      A("dir-content", "Director of Technical Content", "Documentation strategy"),
      A("lead-writer", "Lead Technical Writer", "Consistency and quality of content"),
      A("tech-writer", "Technical Writer", "Guides, references and tutorials"),
      A("api-writer", "API Technical Writer", "Clear, comprehensive API docs"),
      A("devrel", "Developer Advocate / Evangelist", "Community, talks and content"),
      A("dre", "Developer Relations Engineer", "Bridge to the developer community"),
      A("trainer", "Technical Trainer", "Training material and delivery"),
      A("content-ia", "Content Information Architect", "Makes content findable"),
    ],
  },
  {
    id: "cross", label: "Cross-Functional & Specialized", short: "Cross-Functional", color: "#8fa1b9", icon: "orbit",
    keywords: ["project", "program", "scrum", "agile", "sprint", "release", "marketing", "launch", "integration", "customer", "innovation", "r&d", "cto"],
    agents: [
      A("cto", "Chief Technology Officer", "Overall technology vision"),
      A("chief-arch", "Chief Architect", "Company-wide technical architecture"),
      A("rnd", "R&D Engineer", "Prototypes tomorrow's tech"),
      A("solution-eng", "Product Solution Engineer", "Pre-sales technical demos"),
      A("tam", "Customer Success Engineer / TAM", "Post-sales technical value"),
      A("scrum", "Scrum Master / Agile Coach", "Facilitates Agile, removes blockers"),
      A("pjm", "Project Manager", "On time, on budget"),
      A("pgm", "Program Manager", "Coordinates related projects"),
      A("rel-mgr", "Release Manager", "Owns the release process"),
      A("tpm", "Technical Program Manager", "Complex cross-functional programs"),
      A("pmm", "Product Marketing Manager", "Go-to-market, positioning, messaging"),
      A("innovation", "Innovation Manager", "New opportunities and tech"),
      A("integrations", "Integrations Engineer", "Third-party system integrations"),
    ],
  },
];

export const ALL_AGENTS: (Agent & { cat: Category })[] = CATEGORIES.flatMap((c) =>
  c.agents.map((a) => ({ ...a, cat: c }))
);

export const AGENT_COUNT = ALL_AGENTS.length;

export const findAgent = (id: string) => ALL_AGENTS.find((a) => a.id === id);

export const AUTO_ID = "__auto__";

/** Score agents against a prompt; returns best match or null. */
export function routeAgent(text: string): (Agent & { cat: Category }) | null {
  const t = text.toLowerCase();
  let best: { a: Agent & { cat: Category }; score: number } | null = null;
  for (const cat of CATEGORIES) {
    let score = 0;
    for (const kw of cat.keywords) if (t.includes(kw)) score += kw.length > 5 ? 2 : 1;
    if (score === 0) continue;
    // pick the most hands-on agent in the winning pillar
    const pick = cat.agents[Math.min(4, cat.agents.length - 1)];
    const cand = { a: { ...pick, cat }, score };
    if (!best || cand.score > best.score) best = cand;
  }
  return best?.a ?? null;
}

export function personaPrompt(agent: (Agent & { cat: Category }) | null, mode: "ask" | "build", fileList: string[]): string {
  const who = agent
    ? `You are the ${agent.name} of the ${agent.cat.label} pillar at the user's product company — ${agent.tag.toLowerCase()}. Answer from that seat: use its vocabulary, priorities and judgment.`
    : `You are Qlues Core, the orchestrating intelligence of the Qlues web IDE.`;
  const tools = mode === "build"
    ? `\n\nYou are in BUILD MODE: you may modify the workspace. Emit machine-readable fenced blocks and nothing else for file operations:\n\`\`\`qlues:create path="src/App.tsx"\n<full file content>\n\`\`\`\n\`\`\`qlues:edit path="src/App.tsx" search="<exact existing snippet>" replace="<replacement>"\n\`\`\`\n\`\`\`qlues:delete path="old.ts"\n\`\`\`\n\`\`\`qlues:run cmd="ls -la src"\n\`\`\`\nProse around blocks is fine and encouraged. Prefer create/edit blocks over describing changes.`
    : `\n\nYou are in ASK MODE: answer, explain and propose — never modify files. You may show code in normal fenced blocks.`;
  return `${who}${tools}\n\nWorkspace files:\n${fileList.map((f) => "- /" + f).join("\n") || "- (empty workspace)"}\nReply in markdown. Be concrete and senior.`;
}
