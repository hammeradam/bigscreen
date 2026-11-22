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
- Do not mark a physical-device, TV, or provider check as passed without an
  explicit sign-off from the user.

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
