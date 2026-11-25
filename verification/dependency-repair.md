# Source-folder and dependency repair — 25 November 2026

- Confirmed real source files at `src/App.tsx`, `src/main.tsx`, `src/portal/Portal.tsx`, `server/index.ts`, `server/service.ts` and `server/schema.sql`.
- Identified Node PID 44700 running this project's Vite entry point and holding the exact `@rolldown/binding-win32-x64-msvc/rolldown-binding.win32-x64-msvc.node` file reported by npm.
- Revalidated its command line and stopped only that Vite process. Unrelated Node applications, database containers and the Radiant API on port 5283 were not stopped.
- Restored dependencies with `npm.cmd ci --include=dev --cache .npm-cache --prefer-offline`. Result: 174 packages installed, 175 audited, zero reported vulnerabilities. Restricted-tool filesystem failures were resolved by running this project-scoped install outside the tool sandbox; no broad directory permission changes or antivirus changes were made.
- `npm.cmd ls --depth=0 --include=dev`: passed, all declared direct dependencies present.
- `npm.cmd run check`: lint, 615/615 tests, TypeScript and Vite production build passed. Existing bundle-size warning remains; no build error.
- Created the parent-level `Radiant Terra.code-workspace` and launched it in VS Code with `src/App.tsx` selected. It hides dependency/cache/generated-build folders from Explorer, not source.
- Moved 45 release files into the parent `releases/` folder: 19 ZIPs, 18 SHA-256 files and 8 JSON verification files. No release was deleted. Paths were validated inside the workspace before moving, and destination collisions were rejected.
- Latest DB-R01 archive hash after moving is unchanged: `a5351d51f0e16d4a577349e517aff223372248daa4170f9b995c5dfc6ddbacfa`.
- Added parent `START-HERE.md` explaining source locations, startup and release-file purpose. No new release archive was generated for this housekeeping repair.

Vite is deliberately left stopped after the repair, so another immediate `npm ci` is not blocked again. To launch the UI, run `npm.cmd run dev` from the source folder. The PostgreSQL/API configuration and saved business records were not changed.
