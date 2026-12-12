# Free asset pipeline — scoped first release
Owner-approved direction: only main, archive all old branch heads, no automatic merge of unqualified experiments, reuse deterministic core and add free/local adapters.
- Preserve existing Art IR, PNG and Godot cutout tools. New independent asset bundles are content-addressed and carry per-file SHA-256 evidence.
- Produce actual procedural RGBA sprite sheets, frame metadata, Godot SpriteFrames scenes and tileable albedo/normal/roughness textures. Procedural source parameters are retained; technical samples are not artistic approvals.
- Blender: fixed trusted Python generator, validated typed parameters, headless GLB + editable BLEND and animated transform, no caller-supplied Python or path. Bound outputs and execution.
- ComfyUI: explicit operator loopback endpoint + installed checkpoint, fixed stock txt2img graph, bounded dimensions/steps/time/bytes, no model downloads, arbitrary workflow, redirects or paid APIs. No configured provider means unavailable; no fallback substituted. Source rights unverified.
- MCP stdio plus scoped authenticated loopback HTTP transport (review and reuse the transport-only portion of archived V7 with exact-head successful checks). No shell, git, arbitrary project, or network endpoint supplied through tools. A TLS/reverse proxy and ChatGPT custom-app registration are deployment prerequisites, not implicitly enabled.
- Package previews are technical only: artisticReview UNSCORED, rightsVerified false, exportAllowed false. Never claim commercial clearance from rendering or tests.
- Scope: first useful local asset pipeline, not general Blender modeling, rigging, arbitrary game project import, or production art approval; ComfyUI live GPU verification depends on operator's installed model.
