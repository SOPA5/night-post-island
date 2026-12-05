# 블렌더로 무거운 모델 줄이기: 겹친 정점 합치기 → 비율만큼 줄이기 → GLB
# blender -b -P tools/decimate.py -- <입력.gltf> <출력.glb> <비율>
import sys
import bpy

src, out, ratio = sys.argv[sys.argv.index("--") + 1:][:3]
ratio = float(ratio)

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
before = after = 0
for ob in [o for o in bpy.context.scene.objects if o.type == "MESH"]:
    before += len(ob.data.polygons)
    bpy.ops.object.select_all(action="DESELECT")
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.remove_doubles(threshold=0.0005)  # 면마다 따로 있던 정점을 합쳐야 줄일 수 있다
    bpy.ops.object.mode_set(mode="OBJECT")
    if ratio < 1:
        mod = ob.modifiers.new("decimate", "DECIMATE")
        mod.ratio = ratio
        bpy.ops.object.modifier_apply(modifier=mod.name)
    after += len(ob.data.polygons)

bpy.ops.export_scene.gltf(filepath=out, export_format="GLB")
print(f"DECIMATE {src} faces {before} -> {after}")
