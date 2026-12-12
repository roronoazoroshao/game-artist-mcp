# Free asset pipeline implementation plan
**Goal:** Extend main without merging draft art or breaking the existing core.
**Architecture:** Node 22 ESM + pngjs, content-addressed private local package store, bounded adapters, tool schemas, stdio and authenticated HTTP.
**Spec:** docs/superpowers/specs/2026-12-12-free-asset-pipeline-design.md
- [x] Verify and archive branch tips; delete only archived matching refs.
- [x] RED: sprite/texture/animation deterministic outputs; exact PNG/atlas/Godot semantics; input rejection and tamper enforcement.
- [x] GREEN: procedural pipeline and atomic immutable publication.
- [x] RED/GREEN: real Blender GLB/BLEND and fixed ComfyUI protocol integration, missing-provider and malformed output errors.
- [x] RED/GREEN: MCP tools and explicit remote allowlist/auth, structured responses, image previews.
- [x] Run legacy regressions, new MCP smoke, direct Godot import/runtime and real Blender; document unavailable live dependencies and verification boundaries.
- [x] Publish tested source to main without force push, verify remote exact HEAD and branch inventory.

Verification boundary: native Blender 4.3.2 and Godot 4.7.2 smoke passed; ComfyUI is protocol-fixture tested, not live inference. The legacy suite pins librsvg 2.58.0; local Debian 2.60.0 causes renderer-version mismatches. The full pinned CI remains authoritative.

The first main CI run passed the pinned legacy unit tests and HTTP/stdio tests; its native job exposed a Blender 4.0.2 distribution failure. The supported floor is 4.3.2, with the official 4.3.2 archive and SHA-256 pinned in native CI.
