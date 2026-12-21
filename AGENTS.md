# Agent instructions

## Plans and progress

- Keep plans current as work happens. Whenever a task starts, finishes, changes
  scope, or is abandoned, update the plan or checklist in the same change.
- Never leave a completed item unchecked or an open item marked done. Record the
  evidence (commands run, results) next to the item.
- The single ordered list of open work is [docs/backlog.md](docs/backlog.md).
  Move finished items out of it, renumber the rest, and add newly discovered
  work there rather than creating a competing list.
- If a plan is superseded, say so at the top with the date and a link to the
  replacement instead of deleting the historical record.

## Verification

- Run the relevant checks before claiming work is complete, and state exactly
  which commands ran and what they returned.
- Use the scripts in `package.json` as the source of truth for check commands.
  Choose checks appropriate to the changed behavior:
  - `npm run check:types`, `npm run lint`, and `npm run check:format` for
    TypeScript, lint, and source formatting.
  - `npm test` for unit tests; `npm run test:browser` for browser behavior;
    `npm run test:direct` for the Direct host and phone browser tests.
  - `npm run test:native` for native checks; `npm run build:direct` for the
    web, phone, and native Tizen package build without contacting a TV.
  - `npm run build` for the web build; `npm run build:phone` for the phone
    bundle; `npm run check` for the full automated check pipeline.
- For documentation-only edits, review the diff and run `git diff --check` on
  the changed files. Application builds and tests are not required unless the
  documentation change also affects executable behavior.
- `npm run build:tv` installs and launches on a TV by default. Use
  `npm run build:tv -- --no-deploy` for build-only verification; deploy only
  when authorized by the user.
- Do not mark a physical-device, TV, or provider check as passed without an
  explicit sign-off from the user.

## Shared workspace safety

- Always use a dedicated Git worktree for each task/thread. After its changes
  are confirmed merged into `main`, remove that task's worktree and delete its
  merged local branch, provided no uncommitted or unmerged work remains; never
  force cleanup or remove another thread's worktree.
- In T3 Code, call `t3_worktree_status` before editing. Reuse the dedicated
  worktree if it is already attached to this task. If the thread is unattached,
  call `t3_worktree_handoff` and resume work in the checkout it creates so the
  thread's Diff panel follows the task branch.
- Use `git worktree add` only when native worktree setup is unavailable.
  T3 Code can discover a shell-created worktree, but creating it does not attach
  it to the active thread.
- Before editing, inspect `git status` and existing diffs for the files you
  will touch. Treat unrelated changes as work owned by the user or another
  thread and preserve them.
- Never discard, overwrite, revert, or clean up unrelated changes. Avoid
  destructive Git commands and broad file replacement in a dirty workspace.
- If another thread changes the same file while you work, re-read the current
  contents and reconcile your edit without losing its work. If intent cannot
  be determined safely, ask the user before resolving the conflict.

## Scope control

- Keep changes focused on the requested outcome. Avoid unrelated refactors,
  dependency upgrades, formatting churn, and cleanup.
- Add newly discovered work outside the current scope to `docs/backlog.md`
  instead of silently expanding the task. Include enough context and a clear
  completion condition so a later thread can pick it up.

## End-of-thread commits

- At the end of every thread that changes repository files, commit that
  thread's changes before the final handoff. This is standing authorization
  to create local commits; do not ask for confirmation each time.
- Finish the relevant checks and update plans, verification evidence, and
  backlog entries before committing. A commit does not make unfinished work
  complete; keep remaining work open and record failed or blocked checks.
- Review `git status` and the diff before staging. Stage only the files or
  hunks belonging to the current thread, preserving unrelated user or other
  thread changes. Review `git diff --cached` before committing; avoid blanket
  staging in a shared or dirty workspace.
- Use a descriptive commit message. Do not amend existing commits, rewrite
  history, or push unless the user explicitly requests it.
- In the final response, include the commit hash, a brief summary, and the
  exact verification commands and results. If a commit cannot be created,
  state the blocker and what remains uncommitted.
- Read-only threads and threads with no resulting changes need no empty
  commit. Apply these rules to this instructions file as well.
