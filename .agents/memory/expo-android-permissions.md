---
name: Expo Android permission blocks
description: How Expo represents blocked Android permissions during prebuild.
---

Expo's `android.blockedPermissions` can leave `<uses-permission>` entries in the generated app manifest with `tools:node="remove"`. These are manifest-merger removal directives, not permission grants.

**Why:** A plain text search of the generated main manifest can falsely suggest blocked media permissions remain enabled.

**How to apply:** Check the `tools:node` attribute when inspecting prebuild output. Confirm the merged manifest when Android build tooling is available; without it, report that limitation rather than claiming a Gradle merge was run.
