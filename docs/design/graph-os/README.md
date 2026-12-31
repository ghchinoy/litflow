# Graph OS Architecture Notes (Unrendered)

> **Status:** Speculative / Exploratory Proposal — **Not** part of the core `@ghchinoy/litflow` runtime and intentionally excluded from the rendered [litflow.dev](https://litflow.dev) Eleventy site (`docs/src/`).

These documents capture early exploratory thinking around pairing LitFlow's visual surface with a full Breadboard-style "Graph Operating System" (runtime, virtual file system, secrets management, cloud sync, and GenAI execution harnesses).

Because `@ghchinoy/litflow` stays focused on being a lightweight, framework-agnostic Web Component graph UI library ("Visual First, Execution Optional"), any full Graph OS runtime built on top of LitFlow should live in a dedicated companion repository rather than inside this core package.
