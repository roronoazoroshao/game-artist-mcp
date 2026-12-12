"""Trusted procedural Blender generator. Invoked only with validated data."""
import bpy
import json
import math
import sys
from pathlib import Path

cfg = json.loads(sys.argv[sys.argv.index("--") + 1])
out = Path(cfg["directory"])
bpy.ops.wm.read_factory_settings(use_empty=True)

def material(name, rgb, roughness, metallic):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*rgb, 1)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*rgb, 1)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    return mat

def apply_material(obj, mat):
    obj.data.materials.append(mat)
    obj.parent = root

def cube(name, location, scale, mat):
    bpy.ops.mesh.primitive_cube_add(size=2, location=location)
    obj = bpy.context.object
    obj.name = name
    obj.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    bevel = obj.modifiers.new("Small bevel", "BEVEL")
    bevel.width = 0.045
    bevel.segments = 2
    obj.modifiers.new("Weighted normals", "WEIGHTED_NORMAL")
    apply_material(obj, mat)
    return obj

root = bpy.data.objects.new("GameAsset", None)
bpy.context.collection.objects.link(root)
rgb = tuple(int(cfg["color"][i:i+2], 16) / 255 for i in (1, 3, 5))
main = material("Main", rgb, .35, .15)
accent = material("Accent", tuple(min(1, c * 1.35 + .16) for c in rgb), .30, .5)
dark = material("Dark", tuple(c * .32 for c in rgb), .8, 0)
if cfg["kind"] == "crate":
    cube("Body", (0, 0, .48), (.52, .52, .48), dark)
    for x in [-.47,.47]:
        for y in [-.47,.47]:
            cube("Corner", (x,y,.51), (.09,.09,.51), main)
    for z in [.13,.86]:
        cube("BeltX", (0,0,z), (.58,.57,.07), accent)
    cube("Lid", (0,0,1.02), (.57,.57,.08), main)
elif cfg["kind"] == "crystal":
    bpy.ops.mesh.primitive_cone_add(vertices=6, radius1=.43, radius2=.32, depth=.65, location=(0,0,.5))
    apply_material(bpy.context.object, main)
    bpy.ops.mesh.primitive_cone_add(vertices=6, radius1=.32, radius2=0, depth=.52, location=(0,0,1.085))
    apply_material(bpy.context.object, accent)
    bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=.49, depth=.18, location=(0,0,.09))
    apply_material(bpy.context.object, dark)
else:
    bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=8, radius=.5, location=(0,0,.5))
    obj=bpy.context.object
    obj.scale=(.8,.8,1)
    apply_material(obj, main)
    bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=.21, depth=.33, location=(0,0,1.02))
    apply_material(bpy.context.object, accent)
    bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=.19, depth=.16, location=(0,0,1.23))
    apply_material(bpy.context.object,dark)
scene = bpy.context.scene
scene.frame_start = 1
scene.frame_end = 49
scene.render.fps = 24
for frame, angle in [(1,0),(13,math.pi/2),(25,math.pi),(37,math.pi*1.5),(49,math.pi*2)]:
    root.rotation_euler.z = angle
    root.keyframe_insert(data_path="rotation_euler", frame=frame)
if root.animation_data and root.animation_data.action:
    root.animation_data.action.name = "Turntable"
    # Blender 4.x actions expose F-curves; avoid relying on API for versions without it.
    for fc in getattr(root.animation_data.action, "fcurves", []):
        for p in fc.keyframe_points:
            p.interpolation = "LINEAR"
scene.frame_set(1)
bpy.ops.wm.save_as_mainfile(filepath=str(out / "model.blend"))
bpy.ops.export_scene.gltf(filepath=str(out / "model.glb"), export_format="GLB", export_animations=True)
