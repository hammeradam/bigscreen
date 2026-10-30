# Direct player cursor defaults

Use the existing native Direct provider path automatically when Play is selected. Remove the embedded/fullscreen/native mode choices from the Direct playback screen. Retain the separate browser/WGT preview for environments without the Direct native host. Keep provider selection in Settings.

1. Add failing coverage for automatic Direct launch, no alternative mode controls, and retry/Back on launch failure.
2. Add deterministic native coverage for five seconds of inactivity and wake on new cursor input. Keep the focused native pointer mounted, hiding it with opacity so keyboard focus is preserved.
3. Open the native provider across the whole screen; hide routine top-left instructions and click status. Preserve meaningful load/input errors.
4. Run unit/browser/direct regressions and native build/checks, review, sign/install on the connected TV, and commit the completed work item.

Validation: automatic Direct launch/no mode menu and retry/Back tests failed before implementation, then passed. Seven native fake-clock checks cover the five-second boundary, staying hidden and waking/resetting on input. Review found a delayed parent-focus race on the retry screen; a clock-controlled regression reproduced it and now passes. Final runs passed 25 unit tests, 79 standard browser tests, 6 direct-phone browser tests and 324 native checks (317 HTTP plus 7 cursor idle checks). Release packaging completed with zero warnings/errors. Review found no remaining issues. The signed package was installed and launched on the connected TV.
