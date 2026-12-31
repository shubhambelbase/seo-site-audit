# Contributing

Thanks for helping improve this toolkit. Keep changes small, focused, and faithful to the repo's core rules.

## Project rules

- **Zero dependencies.** Node scripts (`.mjs`) may only import `node:*` built-in modules. Browser console scripts (`.js`) must stay self-contained and copy-pasteable with no build step.
- **Node 18+ compatibility.** Only use features available in Node 18 LTS and modern browsers.
- **No site-specific domains or secrets.** Use `example.com` and generic sample keywords in code, comments, tests, and docs. Never commit API keys, IndexNow keys, or audit `.csv`/`.zip` outputs.
- **Safe defaults.** Optional network actions that submit data (like IndexNow) must stay off or dry-run by default.

## Before opening a pull request

Run the automated checks locally (Node 18+):

```bash
node tests/smoke.mjs
```

This checks syntax on every `.js` and `.mjs` file, verifies Node scripts only import `node:*` built-ins, and tests the core CLI scripts and the ZIP-bundling browser toolkit against a local mock server.

## Submitting changes

1. Create a branch from `main` (direct force-pushes and deleting `main` are blocked).
2. Keep pull requests focused on one fix or feature.
3. Update `README.md` or `GUIDE.md` if behavior, flags, or filenames change.
4. Wait for the `check (18)` and `check (22)` CI jobs to pass.
