# Product Requirements Document

**An opinionated, agentic system design tool built to win.**

Status: Draft v0.3
Author: Claret Ibeawuchi
Last updated: 1 June 2026
Phased rollout from v1 (MVP) through v6 (category-defining).

---

## 1. Why this exists, grounded in evidence

At a recent system design event, a clear pattern emerged: most engineers — including senior ones — do not actually do design. They skip it, hand-wave through it, or copy patterns they don't understand. This isn't anecdote. The literature confirms it.

The Stack Overflow Developer Survey reported 72% of senior backend engineers waste 4+ hours per sprint on misaligned architecture diagrams. The HN thread "Devs need system design tools, not diagramming tools" (215 points, July 2024) is full of senior engineers describing the same gap: they want a tool purpose-built for architecture, not a drawing tool. Simon Brown, creator of the C4 model, has been arguing for almost a decade that "diagrams are not useful for architectural improvement if they are not connected to the code." Ilograph's analysis of ChatGPT and Claude generating architecture diagrams found both produce vague, generic, and sometimes hallucinated output — "even less valuable than the generic diagrams we started with." A recent post comparing AI-generated code to human-guided architecture found a 26-point quality gap that came entirely from architectural decisions, not implementation. The article concludes: "AI lays bricks faster than any human, but cannot draw blueprints."

The market has noticed. Multiplayer.app, Eraser.io, Tldraw, Lucid Copilot, Miro AI, GitDiagram, and a dozen Claude/Cursor skills have all taken swings at this. None has won. The Eraser community feedback is representative: "It actually nailed most of it. Clean readable layout, the flow made sense out of the box. Some of the visual balance felt a bit off and the services were super generic, but for quickly sketching out an idea, it definitely helped." That's the ceiling of the current category: a passable first draft that still requires a senior engineer to fix.

The gap is real, the demand is loud, and nobody has built the thing senior engineers actually want: a tool that helps them think, not just draw. That is what this product is.

## 2. Competitive landscape and where each falls short

The category is crowded. Winning requires understanding exactly where each existing tool stops and why.

**Excalidraw** is the loved one. It's free, fast, and sketchy. Its limitations are well documented: no structure beyond shapes, no link between diagram and reality, no opinionation. As one alternatives review put it, "Drawing vs. building: You have to draw a button (rectangle + text) every time, rather than dragging in a pre-made Button component." Excalidraw is excellent for whiteboarding, useless for thinking through a system rigorously. Its AI integration is via MCP and feels bolted on — engineers use Excalidraw because it stays out of the way, not because it helps them design.

**draw.io / Lucid / Visio** are the enterprise drawing tools. Simon Brown's 2020 critique still holds: "Some people really like the freedom that general purpose diagramming tools give you, but this freedom is exactly what gets most people into trouble." They produce diagrams that drift from reality and impose no discipline. Lucid's Copilot is reviewed as helpful for layout, useless for thought.

**Eraser.io** is the closest direct competitor. DiagramGPT generates a passable first draft from a prompt. Limitations from user feedback: services are "super generic," "no support for code or image inputs" (in some modes), "no custom icons or templates," "no API extensibility," and "drag-and-drop editing is not interoperable with AI prompt editing." It's a generator, not a thinking partner.

**Multiplayer.app** is the OpenTelemetry-grounded incumbent. They auto-generate diagrams from runtime traces, which is genuinely valuable for understanding existing systems. But their wedge is "diagrams that match production reality" — not "help me design something new." They serve architects of large existing systems, not senior engineers doing greenfield design. They're also enterprise-priced and require OTel instrumentation. As the founder himself acknowledged on HN: "It's early days for us."

**Tldraw** has Make Real and an embeddable SDK. Powerful for prototyping UIs from sketches. Not a system design tool — it's a creative canvas with a sketch-to-code feature.

**Structurizr / IcePanel / Ilograph** are the C4-model rigor tools. They are correct and unloved. Adoption is low because they require buying into a methodology before they help. As one HN commenter said about modeling tools generally: "Developers promptly stop using these tools as soon as their use is no longer enforced."

**GitDiagram / Adrenaline Vision / Mermaid generators** are read-only reverse engineering. Point at a repo, get a diagram. Useful for onboarding, not for designing.

**The pattern:** every existing tool either (a) draws but doesn't think, (b) thinks but requires methodology buy-in, or (c) reads code but doesn't help you design new systems. The unclaimed territory is *a thinking tool that helps senior engineers design new systems, grounded in real tradeoffs, opinionated about quality, and usable without learning anything first.*

## 3. The wedge: what we win on

Five pillars, all v1:

1. **A canvas as fast as Excalidraw, with structure that actually helps.** Boxes and arrows the user can sketch in seconds, but each one is also a *thing* — a module with an interface contract, a connection with a data shape — without forcing the user to fill anything in upfront. Structure is opt-in but rewarded.

2. **An agent that pushes back, not a generator that drafts.** Existing AI tools produce generic first drafts. We do the opposite: the agent asks clarifying questions, surfaces tradeoffs the user didn't ask about, and refuses to let "deep modules" stay hand-waved. The agent is a senior staff engineer doing a design review with the user, not a junior dev producing diagrams.

3. **Tradeoffs grounded in real systems.** Every suggestion the agent makes is backed by a named pattern, a real-world example, or a documented tradeoff. "You're using object storage. Three things to consider: presigned URLs for direct upload, lifecycle policies for cost, and read-after-write consistency for your access pattern. Notion handles this with X; Figma with Y." This is the content moat — built on a curated, expanding library.

4. **A library of designs you can fork, not just view.** Every system in the library — URL shortener, real-time chat, payment ledger, social feed, vessel tracking, AI agent platform — is a live design you fork into your workspace, modify, and ship. Not a screenshot. Not a blog post. A working artifact.

5. **Interfaces that become testable contracts.** The canvas is not only explanatory. A module interface can export a contract kit: OpenAPI where the interface is HTTP, Postman collections for manual testing, examples for RPC/events, and lightweight mock servers engineers can run locally. This turns design review into something closer to contract review.

What we deliberately do not try to win on, in v1:

- Runtime-truth diagrams from OTel. That's Multiplayer's wedge, and they'll be better at it for years.
- C4 methodology purity. C4 export is supported; C4 evangelism is not the product.
- General-purpose diagramming. Excalidraw is excellent at this. We are not trying to be it.
- Sketch-to-code UI generation. Tldraw and v0 own that space. We may attach Figma/screenshots as artifacts, but we do not generate UI code from them.
- Auto-generating finished designs from one prompt. The Ilograph analysis proves this is a dead end. We do the opposite.

## 4. Target user

**Primary:** Senior engineers (5+ years), engineering leads, and staff engineers who design systems regularly — for RFCs, architecture reviews, interview prep, or genuine greenfield work. They are fluent in code, have tried Lucid and given up, use Excalidraw under protest, and are skeptical of AI tools that produce slop. They have given up on the category, not the problem.

**Secondary:** Product-minded engineers, design engineers, and technical product partners who need to line up user flows with the systems that support them. They are not here to make generic flowcharts; they are here to make process flows, artifacts, and interface contracts visible to engineering.

**Later phases:** Mid-level engineers being trained into design responsibility. The tool's agent and library serve as scaffolding. Designed for in v5 — building for newcomers first produces a tool that serves neither group well.

**Not the user:** PMs making generic flowcharts. Execs who want pretty pictures. Enterprise architects producing C4 deliverables.

## 5. Design principles

- **Opinionated, but never preachy.** The tool teaches a way of thinking through use, not through tutorials. It refuses to let deep modules stay undefined, but it doesn't lecture about why.
- **The agent pushes back.** Asks one good question at a time. Surfaces tradeoffs unprompted but unobtrusively. Produces skeletons when the user skips dialogue — never finished designs. A finished design invites rubber-stamping; a skeleton invites thinking.
- **Senior-engineer ergonomics.** Keyboard-first. Fast. Dismissible hints. No modal walls. Nothing condescending. Cmd-K command palette for everything.
- **Real-system grounding.** Every tradeoff suggestion is named, with at least one real-world example. No generic "consider scalability" advice.
- **Open by default.** Apache 2.0, self-hostable, model-agnostic, BYOK for everything.
- **Forkable.** Every design in the library is a starting point, not a static reference.
- **Executable where useful.** Interfaces, examples, mocks, and artifact links should make a design easier to test and discuss. The product is still a thinking tool, not a code generator.

## 6. Core features — v1 (MVP)

### 6.1 The canvas

Clean and professional, not sketchy. The Excalidraw hand-drawn aesthetic signals "throwaway," which conflicts with the artifact use case (designs that ship in RFCs and PRs). Influences: Linear's clarity, Tldraw's clean mode, Figma's keyboard responsiveness.

- Boxes, arrows, bounded contexts, text labels, artifacts, and swimlanes for sequence flows. Snap-to-grid optional.
- Monospace labels by default (engineering, not posters).
- Keyboard-first with full Excalidraw-grade shortcuts. Cmd-K command palette.
- Real-time multiplayer via CRDT (Yjs). Cursors, presence, concurrent edits, comments anchored to boxes and arrows.
- Pan/zoom with progressive disclosure: zoom out for HLD, zoom in to enter a module or bounded context and see its internals on the same canvas. Same artifact, multiple resolutions.
- Drag-only alignment and spacing guides: when moving boxes, show per-gap spacing so users can quickly clean up layouts without turning measurement into visual clutter.
- Export: PNG, SVG, Mermaid, PlantUML, C4 (Structurizr DSL), JSON for AI-tool ingestion, and contract kits for mockable interfaces.

Explicitly not in v1: version history, branching designs, sketchy aesthetic mode, mobile editing (viewing only on tablets).

### 6.2 Modules and interfaces (the APOSD core)

A box on the canvas is not just a shape. In architecture mode, it is usually a *module*. In flow mode, it may be a user/process step. Both have optional structured metadata:

- A one-line responsibility statement.
- An interface specification: inputs, outputs, errors, invariants. Free-form or structured (JSON Schema, TypeScript types, Pydantic, Go structs).
- A depth indicator: shallow or deep. Deep modules require interface definition before they can be marked complete. Hand-waving is refused, gently, with a hint.
- An internals view, accessed by zooming in. Internals are themselves boxes and arrows, recursively.

Arrows carry interface contracts. Hovering shows the example payload. Inline edit.

Interfaces are mockable. A well-defined HTTP interface can export OpenAPI and a Postman collection. Any provided interface can export examples and a lightweight mock server script. Manual examples work first; the agent can later propose examples and edge cases for user approval.

Structure is opt-in. Users can sketch boxes-and-arrows without filling in any of this — the tool stays out of the way. But the moment they ask the agent for tradeoff advice, attach engineering artifacts, or export a contract kit, undefined interfaces become friction the agent helps resolve.

### 6.3 Bounded contexts and levels

Users need to represent systems at multiple levels without creating divergent diagrams. Bounded contexts are the mechanism.

- Users can draw a bounded context region around related boxes.
- Users can select nearby boxes and convert them into a bounded context.
- A bounded context is visible on the parent board as an opaque or translucent region/card.
- Zooming into a bounded context opens an internal board containing its modules, interfaces, artifacts, and decisions.
- The product warns when selected boxes are too far apart to form a coherent bounded context.

This supports both architecture decomposition and flow decomposition. A checkout flow can be one high-level context with internal steps, artifacts, API boundaries, and backend modules.

### 6.4 Flow artifacts

Architecture does not live alone. Product flows, Figma frames, screenshots, specs, tickets, and API examples are part of the design conversation.

- Users can attach image and link artifacts to anything: a board, module, interface, connection, bounded context, or flow step.
- Artifacts show at a glance what external material supports a design decision.
- Initial artifact support is metadata plus URL/data URL. Durable uploads and object storage come later with user accounts and storage policy.
- Flow canvases let designers and engineers line up a process end to end: user-facing steps, Figma/screenshots, system boundaries, and the interfaces each step depends on.

### 6.5 The agent and HITL conversation

A persistent panel alongside the canvas. The agent has read access to the design and edit access to the canvas (proposed changes appear as ghost shapes the user accepts, rejects, or modifies).

Interaction modes:

- **Open conversation.** User describes what they're building. The agent asks one clarifying question at a time — not a checklist, a conversation. Voice input and output supported from v1 (the "speak to the software" requirement).
- **Structured interview.** For common contexts (web service, data pipeline, real-time system, AI agent), the agent runs a checklist: read/write ratio, latency budget, consistency requirements, failure modes, growth assumptions. User can switch between open and structured mid-conversation.
- **Skip dialogue.** A button. Agent produces a *skeleton* — boxes with placeholder names, contentious decisions flagged as open questions, no interface specs filled in. The skeleton is deliberately incomplete. This is the anti-Ilograph-failure feature: we refuse to produce confident slop.

The conversation history is preserved as part of the design artifact. Decisions are linked back to the conversation turn that produced them. Exported designs include an auto-generated "why" section.

Model-agnostic via a thin adapter. Hosted version defaults to Claude with bundled credits at cost-plus. Self-hosted users configure their own provider — Ollama, vLLM, OpenAI, Gemini, anything. BYOK on both tiers.

### 6.6 Tradeoffs and the pattern library

Every common component on the canvas — object storage, queue, cache, database, load balancer, API gateway, embedding index — has a tradeoff badge. Click the badge to see 2–4 named alternatives with real-world examples:

- "You're using S3-style object storage. Consider:
  - **Presigned URLs** for direct browser upload (used by Notion, Figma, Loom)
  - **CDN-fronted reads** for hot files (used by GitHub, npm)
  - **Lifecycle policies** for cost (used by Dropbox)
  - **Multi-region replication** for resilience (used by Cloudflare R2)"

Each entry links to a one-page reference: when to use, when not to use, common failure modes, one real-world example with a citation.

The pattern library is the content moat. v1 ships with ~50 patterns covering the common cases. Curated by us, contributed by the community via GitHub PRs against a public repo. Community signal — "users replaced suggestion X with Y in context Z" — improves ranking over time. Opt-in, anonymized; default off for self-hosted, default on for hosted with a clear toggle.

Suggestions are reactive but not aggressive: small badge on the box, dismissible, surfaces once per pattern per design.

### 6.7 The design library (forkable, not just viewable)

A gallery of real system designs. Not screenshots. Not blog posts. Live designs in our format that users fork into their workspace and modify.

Launch set (v1, ~15 designs):

- URL shortener (TinyURL)
- Pastebin
- Real-time chat (WhatsApp-style)
- Social feed (Twitter-style timeline)
- Video streaming (YouTube-style)
- Ride-sharing dispatch (Uber-style)
- Payment ledger (Stripe-style)
- Object storage service (S3-style)
- Search and indexing (Elasticsearch-backed)
- Vector search and RAG (modern AI pattern)
- Multi-tenant SaaS (B2B SaaS pattern)
- Distributed task queue (Celery-style)
- Notification fan-out
- AI agent platform with tool use
- Real-time vehicle/vessel tracking (Dockie-style maritime OSINT)

Each design ships with:
- The diagram, with all modules and interfaces specified.
- Any relevant flow artifacts, screenshots, specs, or links.
- Contract exports or examples for key interfaces.
- The agent's conversation history showing how the design was derived.
- A markdown "why" doc.
- Tradeoffs called out at each major decision.
- Tags for forkability ("starts from here for: X, Y, Z").

Library is open-source on GitHub. Community contributes new designs via PR. Curation by us until community is large enough to self-curate.

### 6.8 Real-time hints

Hints appear as small dismissible badges. Once per pattern per design. Never blocking.

Examples:
- Deep module with no interface for >60s of active editing: "Define what comes in and out."
- Arrow with no contract: "What passes through here?"
- Flow step with no artifact or owning module: "What proves this step exists, and what system owns it?"
- Bounded context with scattered children: "These boxes may be too far apart to be one context."
- No failure modes considered in the design: "What happens when [X] fails?"
- Common pattern detected (object storage, queue, etc.): tradeoff badge appears.
- Design has no scale/latency assumptions: "What's the target latency? Reads per second?"

This is the feature that answers the original event problem: people get stuck because they don't know what to think about next. Hints are tuned for senior-engineer tolerance, not tutorial mode.

## 7. Phasing

Aggressive phasing on purpose. v1 must be a coherent product on its own. If the project stalls after v1, what ships is still useful and defensible.

**v1 — MVP (4–6 months).** Sections 6.1–6.8. Self-hostable, multiplayer, voice in and out, model-agnostic, 15+ designs in the library, ~50 patterns in the tradeoff catalog. Apache 2.0. Launch on Show HN, ProductHunt, Hacker News, r/ExperiencedDevs.

**v1.5 — Polish and pattern depth (2 months).** Library grows to 30+ designs, 100+ patterns. Sequence diagram auto-generation as a view. Export to ADR/RFC markdown templates. Onboarding flow refinement based on launch feedback.

**v2 — Codebase connection, read-only (3 months).** Point at a GitHub repo, get a file-package dependency graph. User collapses files into logical modules on the canvas. No auto-module-detection — the human curates, the tool provides raw structure. Single language at launch (Python or TypeScript, decided by user demand at v1), expand to JS/TS/Go in v2.5. This unlocks the "extend my design from existing code" use case from the original brief.

**v3 — GitHub App integration (2 months).** Bidirectional issue/PR sync. Subscribe a design to a GitHub issue and the agent reads the conversation. Comment back on the issue when the design changes materially. Opt-in per design, not per repo.

**v4 — Hosted SaaS launch (3 months).** Team workspaces, SSO, bundled Claude credits at cost-plus, BYOK still supported. Pricing: free tier matching self-hosted feature set, $20/user/month for teams, custom enterprise. Self-hosted remains feature-equivalent except for managed infra concerns (no SSO, no support SLA — same pattern as PostHog).

**v5 — Newcomer mode and learning surfaces (3 months).** Guided flows for the design library ("walk me through how this design was made"). Tutorial templates. More verbose hint mode. Bootcamp/course partnerships. This expands the audience beyond senior engineers without diluting the senior-engineer experience.

**v6 — Living designs (6 months).** Bidirectional codebase sync. Design changes propose PRs. New PRs that violate stated module boundaries are flagged in CI. Architecture decisions enforced, not just documented. This is the long-term moat — by v6, the tool is the source of truth for a system's architecture, not a diagram of it.

Beyond v6: branching designs, version history, advanced sequence diagram authoring, durable artifact upload/storage, deeper code generation, multi-language stub export. All explicitly later.

## 8. Open source, licensing, and business model

**License:** Apache 2.0. Permissive plus patent protection. MIT lacks patent grant; AGPL scares enterprise adopters and isn't needed yet.

**Self-hosted:** First-class from day one. Docker Compose for solo and small team use, Helm chart for larger deployments. All features work self-hosted, including multiplayer (Yjs server bundled). LLM provider is user-configured. Pattern library and design library sync from a public CDN with the option to override.

**Hosted SaaS (v4):** Managed infra, team workspaces, SSO (v4.5), audit logs (v5), bundled Claude credits with cost-plus markup, optional priority support. BYOK supported on both tiers — users are never locked in.

**Pricing model (proposed for v4):** Following the PostHog/Supabase pattern.
- **Free:** Self-hosted, unlimited. Hosted: 3 designs, 1 collaborator, BYOK only.
- **Pro: $20/user/month.** Unlimited designs and collaborators. Bundled Claude credits ($5 of usage included). Email support.
- **Team: $80/user/month.** SSO, audit logs, priority support, custom pattern libraries.
- **Enterprise:** Custom. Self-hosted with support, training, custom integrations.

This pricing is conservative for the category — Lucid charges $9/user/mo for a worse product, Multiplayer is enterprise-only. Underpricing on launch is fine; we're buying market share against a fragmented field.

**Community learning signal:** Opt-in and anonymized. The signal is "user replaced suggestion X with Y in context Z" — stored without design content. Improves the suggestion ranking over time. Self-hosted: default off. Hosted: default on with visible toggle. If implementation turns out to be a hassle, cut without affecting the core product.

## 9. Success metrics

12-month targets after v1 launch, ordered by importance:

1. **Designs reaching "complete" state per active user per month.** Complete = all deep modules have interfaces defined. This is the metric that proves the opinionated workflow works. Target: 2+/month for active users.
2. **Library forks.** Designs forked from the library and modified. Validates the library as a real product, not a gallery. Target: 30% of active users fork at least one design per month.
3. **Contract kits exported.** OpenAPI, Postman, or mock-kit exports generated from real designs. Validates that interfaces are useful beyond the canvas. Target: 25% of completed designs export at least one kit.
4. **Artifacts attached to flows/designs.** Validates that the product captures real context, not just boxes. Target: 40% of completed designs include at least one artifact.
5. **Patterns viewed and clicked-through.** Tradeoff badges clicked, full pattern pages read. Validates the content moat. Target: 5+ pattern interactions per active user per month.
6. **Designs created per active user per month.** Engagement floor. Target: 4+.
7. **GitHub stars on the core repo.** Distribution signal for OSS. Target: 8k in 12 months — aggressive, but Excalidraw hit 80k+ and we're going after a more specific audience.
8. **Self-hosted deployments.** Counted via opt-in telemetry. Target: 1,000+.
9. **Named adopters publicly testifying.** Bootcamps teaching with the tool, companies running architecture reviews on it, conference talks mentioning it. Target: 5.

Not a metric: time spent in the tool, number of boxes drawn. Both are anti-signals for a thinking tool.

## 10. Non-goals

- Runtime-truth diagrams from OTel. That's Multiplayer's wedge; we don't compete there.
- Replacing UML. We generate some diagram types as views, not as primary artifacts.
- Serving non-engineers with generic flowcharts. Product flows are supported when they are tied to engineering artifacts, interfaces, and ownership.
- Auto-generating finished designs from one prompt. Documented to produce slop. The agent works the other direction.
- Code generation as a primary feature. Stubs support the workflow; this is not Copilot.
- General-purpose whiteboarding. Excalidraw exists.
- Mobile editing in v1. Read-only on tablets, no phones.

## 11. Open questions

- **Naming.** Deferred. The product name has to do real work: signal "thinking tool" not "diagram tool," avoid AI-tool clichés, evoke engineering. Candidate naming sprint at v1 - 4 weeks.
- **Single-language stub export priority for v1.** Python (your strength) or TypeScript (largest senior engineer audience)? Lean Python for v1, TS for v1.5.
- **Artifact storage.** v1 supports URL/data URL metadata. Durable upload storage needs an explicit object-storage decision before production.
- **Contract export depth.** OpenAPI/Postman/mock-kit are first. Multi-language generated stubs remain later unless user demand is overwhelming.
- **How aggressive should the agent be?** Needs user testing. Start conservative, loosen if users say it's too passive.
- **Pattern library curation policy.** When does community PR get accepted? Need contributor guidelines before v1 ship.
- **Voice quality.** Voice in v1 is a differentiator from every competitor. But voice UI is hard. Budget needs to be set early or it slips.
- **Accessibility for the canvas.** Voice helps. Full screen-reader support is a known hard problem (Figma still hasn't solved it). Treat as known gap, address post-v1.

## 12. Risks and mitigations

- **Agent quality at launch.** If the agent is generic, we look like Eraser. Mitigation: invest heavily in the pattern library content and the system prompts that ground the agent in it. Pattern library quality is more important than agent cleverness.
- **Library cold-start.** A 15-design library is small. Mitigation: each design is high-quality with full conversation history, not just diagrams. Quality over quantity at launch.
- **Multiplayer engineering cost.** Yjs solves most of it but the integration is non-trivial. Mitigation: ship multiplayer in v1 but be ready to flag-gate it if quality slips. Single-player + comments is the minimum.
- **Voice in v1 is ambitious.** Mitigation: text chat is the default; voice is opt-in. If voice quality is shaky at launch, ship as beta.
- **AI cost for hosted users.** Mitigation: BYOK as default, bundled credits as upsell. Don't subsidize generously until pricing model is validated.
- **Competing with Multiplayer at the enterprise tier.** Mitigation: don't try to. They serve a different user. Stay focused on senior engineers doing greenfield design.

---

## Appendix A — Research-grounded decisions

These are calls made during PRD drafting, with the research signal that supports each.

- **Senior engineers as primary.** HN thread (215 points) and Stack Overflow Developer Survey both confirm senior engineers are the underserved segment. Designing for them with newcomers as a phase-5 add-on avoids the dilution trap.
- **Agentic capabilities as the wedge.** Ilograph and NGINX architecture analyses both confirm current AI tools fail at design-quality output. The opportunity is not "another AI generator" but "the AI tool that pushes back."
- **Clean aesthetic, not sketchy.** Excalidraw alternatives reviews universally cite the hand-drawn look as a barrier for artifact use (RFCs, slides). Sketchy is a v2 mode, not v1.
- **Tradeoffs grounded in real systems.** The Ilograph blog post documents that AI generates "generic" diagrams because it has seen mostly generic examples. The pattern library with named real-world systems is the antidote.
- **Library as forkable, not gallery.** ByteByteGo and the 106 Patterns book prove there's demand for pattern reference, but neither is interactive. Forkable designs is the unclaimed territory.
- **Same canvas with zoom for HLD/LLD.** The HN "single model, multiple views" thread is overwhelmingly in favor of this approach. Two artifacts diverge and rot.
- **Skip-dialogue produces skeletons.** The "AI lays bricks faster than humans but cannot draw blueprints" analysis explicitly warns against confident AI-generated designs. Skeleton output is the safer default.
- **Apache 2.0.** PostHog uses MIT, Supabase uses Apache 2.0. Apache 2.0 is the safer choice because of the explicit patent grant.
- **Pricing.** PostHog and Supabase both start free tiers very generous and charge for team/SSO/support. We follow that model.
- **Model-agnostic.** "AI cost" came up as the largest objection in OSS dev tool reviews. BYOK and self-host with local models are non-negotiable for community trust.
- **GitHub App in v3, not v1.** OAuth, webhooks, and PR workflows are significant scope. Better to ship the core thinking tool and add GitHub once it's proven.

## Appendix B — Why each existing tool doesn't already do this

Quick reference for explaining the positioning to investors, contributors, or skeptics.

- **Excalidraw:** Drawing tool, no structure, no agent, no tradeoffs, no library. Excellent at being itself; not a system design tool.
- **draw.io / Lucid / Visio:** Generic diagramming, no structure, weak AI, no opinionation.
- **Eraser.io:** Closest direct competitor. Generates passable first drafts but no opinionation, no agent dialogue, no tradeoff library, no forkable designs. Output is generic.
- **Multiplayer.app:** Different user (large existing systems, OTel-instrumented). Enterprise-priced. Diagrams from runtime, not design help for greenfield.
- **Tldraw + Make Real:** UI prototyping, not system design.
- **Structurizr / IcePanel / Ilograph:** C4 methodology required. Correct and unloved. Adoption suffers from methodology overhead.
- **GitDiagram / Adrenaline / Mermaid generators:** Read-only reverse engineering. Useful for onboarding, not design.
- **ChatGPT / Claude alone:** Documented to produce generic slop without a canvas, structure, or tradeoff library to ground them.

We sit in unclaimed territory: opinionated agentic thinking tool + clean canvas + forkable design library + grounded tradeoffs. No existing tool offers all four. That's the wedge.
