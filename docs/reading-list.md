# Reading list

Curated resources for building this product, ordered by the gaps between the
[PRD](prd.md) and where the codebase is today. Each cluster maps to one of the
v1 wedges or a foundational gap. A `★` marks the single best starting point in
each cluster. Links verified May 2026; where a link rots, search the title.

---

## 1. The philosophy (what the whole product teaches)

Read this first. The product exists to teach deep modules and narrow
interfaces, so we have to understand it cold.

- ★ **John Ousterhout, _A Philosophy of Software Design_** (the book). Deep vs
  shallow modules, information hiding, interface design. His Stanford talks on
  YouTube are a free primer.
- **David Parnas, "On the Criteria To Be Used in Decomposing Systems into
  Modules" (1972).** The original information-hiding paper. Short.
- **Simon Brown, the C4 model — https://c4model.com.** The thinking behind our
  zoom levels and boundary mapping (context, container, component, code).

## 2. The agent (wedge 2, our biggest gap)

No agent exists yet. This is the differentiator. Start here when we build the
thin slice behind `app/agent/runner.py`.

- ★ **Anthropic, "Building Effective Agents" —
  https://www.anthropic.com/engineering/building-effective-agents.** The mental
  model for the push-back agent (workflows vs agents, when to use each).
- **Anthropic, "Writing Effective Tools for AI Agents" —
  https://www.anthropic.com/engineering/writing-tools-for-agents.** Directly
  shapes our `canvas_*` tool design and descriptions.
- **Anthropic, "Effective Context Engineering for AI Agents" —
  https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents.**
  What "pass the relevant slice" in `runner.py` should actually mean.
- **Anthropic, "Building agents with the Claude Agent SDK" —
  https://www.anthropic.com/engineering/building-agents-with-the-claude-agent-sdk.**
- **Google ADK docs — https://google.github.io/adk-docs/** and the code
  toolkit **https://github.com/google/adk-python.** The framework we committed
  to: agents, tools, sessions, evals.
- **ADK evaluation criteria —
  https://google.github.io/adk-docs/evaluate/criteria/.** `ResponseEvaluator`
  and `TrajectoryEvaluator`, which our §6 eval-driven gate relies on.
- **LiteLLM docs — https://docs.litellm.ai.** The model-agnostic adapter
  (BYOK, local models) behind our adapter Protocol.

## 3. The canvas and multiplayer (wedge 1, plus a named risk)

The initial structured canvas exists; "fast as Excalidraw" and multiplayer are not.

- ★ **React Flow (xyflow) — https://reactflow.dev** ; custom nodes
  https://reactflow.dev/learn/customization/custom-nodes ; examples
  https://reactflow.dev/examples. The helper-lines example
  (https://reactflow.dev/examples/interaction/helper-lines) is a Pro example,
  which is why we reimplemented alignment ourselves.
- **Excalidraw source — https://github.com/excalidraw/excalidraw.** Study the
  fast-creation UX and keyboard shortcuts. This is our speed benchmark.
- **tldraw docs — https://tldraw.dev.** Canvas patterns and the
  select-region-then-ask-AI interaction (prior art for ghost edits).
- **Yjs docs — https://docs.yjs.dev** and **https://github.com/yjs/yjs.** The
  CRDT multiplayer we committed to; `y-websocket` for the server. The
  interactive "Learn Yjs" tutorial is worth doing.
- **"How Figma's multiplayer technology works" —
  https://www.figma.com/blog/how-figmas-multiplayer-technology-works/** (mirror:
  https://madebyevan.com/figma/how-figmas-multiplayer-technology-works/). The
  canonical real-world multiplayer-canvas read.

## 4. Pattern library and grounded content (wedge 3, the moat)

The "tradeoffs grounded in real systems" content does not exist yet.

- ★ **ByteByteGo / Alex Xu — https://bytebytego.com** and the _System Design
  Interview_ books (vol 1 and 2). Closest existing corpus to our ~50 patterns
  and the URL-shortener-style designs.
- **System Design Primer — https://github.com/donnemartin/system-design-primer.**
  Free and huge.
- **High Scalability — https://highscalability.com** and **The Architecture of
  Open Source Applications — https://aosabook.org.** Real, citable, named
  examples (the grounding AI tools lack).

## 5. Backend and persistence (the scaffold to fill)

The unlock for save / load / fork, and therefore for the library.

- ★ **zhanymkanov/fastapi-best-practices —
  https://github.com/zhanymkanov/fastapi-best-practices.** The structure we
  adopted; re-read it as we fill `app/`.
- **FastAPI docs — https://fastapi.tiangolo.com.**
- **SQLAlchemy 2.0 async — https://docs.sqlalchemy.org** and **Alembic —
  https://alembic.sqlalchemy.org.** The async ORM and migrations.

## 6. Voice (the risky v1 differentiator)

- ★ **Pipecat — https://github.com/pipecat-ai/pipecat.** Open-source real-time
  voice-agent framework; the most practical starting point.
- **OpenAI Realtime API docs**, **Deepgram** (speech-to-text), **ElevenLabs**
  (text-to-speech) for the pipeline.

## 7. Eval-driven development (our hard gate for the agent)

- **Langfuse — https://langfuse.com**, **Confident AI / DeepEval —
  https://github.com/confident-ai/deepeval**, **Braintrust —
  https://braintrust.dev.** Regression and trajectory evaluation.
- **DeepTeam** (Confident AI) for the OWASP red-teaming in §10.

## 8. Security (our §13 leans on these)

- **OWASP GenAI Security Project — https://genai.owasp.org**: the LLM Top 10
  (2025) and the Agentic Applications Top 10.
- **OWASP API Security Top 10 — https://owasp.org/API-Security/.**

## 9. Open-source product and business model (our stated playbook)

- ★ **PostHog handbook — https://posthog.com/handbook.** Unusually candid on
  open-core go-to-market and pricing, the model we copied.
- **Supabase blog — https://supabase.com/blog.**
