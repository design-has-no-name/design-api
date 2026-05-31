# Security Policy

## Reporting a vulnerability

Do not open a public issue for a security vulnerability. Public disclosure
before a fix puts every user at risk.

Instead, report privately using GitHub's private vulnerability reporting:
go to the **Security** tab of this repository and choose **Report a
vulnerability**. If that is unavailable, contact the maintainers at the address
listed on the organization profile.

Please include enough to reproduce: affected version or commit, steps, expected
versus actual behavior, and any proof of concept. We will acknowledge receipt,
work with you on a fix and a disclosure timeline, and credit you unless you
prefer to remain anonymous.

## Scope

This is the backend for an agentic system design tool. Security-relevant areas
we care most about, mapped to the frameworks we build against
(see ENGINEERING.md §13):

- **Authorization** — object-level and function-level access to designs and
  other resources (OWASP API Security Top 10).
- **Prompt injection and the agent** — untrusted input (canvas content,
  imported issue threads) influencing agent behavior or causing tool misuse
  (OWASP LLM Top 10, OWASP Agentic Applications Top 10).
- **Secret and data handling** — credential exposure, sensitive information
  disclosure, system prompt leakage.
- **Tool blast radius** — any path by which an agent tool affects more than
  canvas state.
- **Resource consumption** — unbounded LLM cost or request loops.

## What is not a vulnerability

- A bad or low-quality agent suggestion that has no security impact. That is a
  quality issue; use a normal issue.
- Findings that require already-compromised infrastructure or a malicious
  maintainer.
- Rate limits being enforced as designed.

## Supported versions

During pre-1.0 development, only the latest `main` is supported. Security fixes
land there first.
