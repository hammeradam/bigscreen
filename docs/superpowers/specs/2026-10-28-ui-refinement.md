# CineSphere UI refinement

Improve discovery and legibility while keeping the existing React/TypeScript TV interface, playback providers, storage and catalog integrations.

Approaches considered: a full navigation redesign would disrupt familiar remote paths; styling alone would leave search usability unchanged. Chosen approach: refine the existing cinematic layout and improve search input and selection feedback together. This is an implementation judgment under the user's request to plan and execute.

Design: compact the home hero enough to reveal the first shelf, add a featured label, readable wordmark and explicit search control, use a restrained warm accent, and distinguish selected controls from keyboard focus. Keep the 80px hero heading at 1080p and proportional 4K scale. Add an editable search field alongside the existing on-screen keyboard. Enter opens the keyboard or moves to results; Escape retains existing one-level behavior. Results report counts; filters expose selection accessibly; continue cards describe resume and episode context.

Constraints: no dependencies, no playback behavior changes, preserve existing uncommitted catalog work, support the current Chromium 76 build target and reduced motion.
