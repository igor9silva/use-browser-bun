## LLM Integration Guide (CLI over Bash)

This guide is written for LLM agents that can execute shell commands. It explains how to control the browser via the `use-browser` CLI and the daemon HTTP API. There is **no built-in LLM** here; you orchestrate the commands externally.

### Concepts
- **Daemon**: A Bun process that hosts Playwright and manages browser sessions over HTTP (default: `http://127.0.0.1:3030`).
- **Session**: An isolated browser context with its own page. Sessions are addressed by `sessionId`.
- **Actions**: Stateless HTTP commands (`navigate`, `click`, `input`, `scroll`, `wait`, `snapshot`, `close`) executed against a session.
- **Snapshot**: A DOM-first description (URL, tabs, pagination hints, indexed interactive elements, text preview) suitable for LLM planning without screenshots.

### Environment variables
- `USE_BROWSER_PORT` – Port for the daemon (default `3030`).
- `USE_BROWSER_API` – Base URL the CLI uses to reach the daemon (default `http://127.0.0.1:3030`).

### Start the daemon
```bash
bunx use-browser daemon
```

### Create and list sessions
```bash
# Start a headless session (default)
bunx use-browser session start
# Start with visible UI
bunx use-browser session start --headful

# List active sessions
bunx use-browser session list
```

### Drive the browser
Replace `<sid>` with the returned sessionId.

```bash
# Navigate
bunx use-browser navigate <sid> https://example.com

# Click element by index (indices come from snapshots)
bunx use-browser click <sid> 0

# Type into an input by index
bunx use-browser input <sid> 1 "hello world"

# Scroll (pages ~= viewports)
bunx use-browser scroll <sid> --pages 1.5 --direction down

# Wait
bunx use-browser wait <sid> --seconds 2

# Snapshot current page state
bunx use-browser snapshot <sid>
```

### Run commands in parallel (speed boost)
CLI calls are stateless and fast. When commands are independent, run them in parallel to reduce total latency. Use this whenever possible, but keep ordering for dependent steps.

Guidelines:
- Parallelize only independent commands (different sessions or unrelated actions).
- Keep dependent actions sequential (e.g. navigate -> wait -> snapshot).
- Use `&` to run in background and `wait` to sync, or group with subshells.

```bash
# Start multiple sessions at once
bunx use-browser session start &
bunx use-browser session start &
bunx use-browser session start &
wait

# Run independent snapshots in parallel (different sessions)
bunx use-browser snapshot <sid1> &
bunx use-browser snapshot <sid2> &
wait

# Keep dependent steps sequential
bunx use-browser navigate <sid> https://example.com && \
  bunx use-browser wait <sid> --seconds 2 && \
  bunx use-browser snapshot <sid>
```

### Snapshot shape (abridged)
```json
{
  "snapshot": {
    "url": "https://example.com",
    "title": "Example Domain",
    "tabs": [{ "url": "...", "title": "...", "isActive": true }],
    "pageInfo": { "pagesAbove": 0, "pagesBelow": 0.4, "totalPages": 1.4 },
    "elements": [
      {
        "index": 0,
        "tag": "a",
        "role": "link",
        "text": "More information...",
        "href": "...",
        "attributes": { "aria-label": "More information link", "title": "More info" },
        "dataAttributes": { "data-code": "ABC123" }
      }
    ],
    "contentPreview": "Example Domain..."
  }
}
```

Notes for planners:
- Interactive elements are indexed and tagged directly in the DOM (`data-use-browser-index`), so reference actions by `index`.
- `pageInfo` shows how much content is above/below the viewport to decide on scrolling.
- Use `contentPreview` for semantic extraction instead of screenshots.

### Close a session
```bash
bunx use-browser session close <sid>
```

### Why this project is small
- This project only exposes the browser control plane and DOM-first snapshots over a minimal HTTP/CLI surface so you can plug in any external orchestrator or LLM.
- Keeping the surface minimal reduces dependencies and startup time while preserving the indexed-navigation format.
