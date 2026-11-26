"""
High-level Avatar Appearance Configurator & Web/Mobile glTF 2.0 (.glb) Exporter.

Allows switching gender, facial proportions, skin tone, eye color, hairstyle,
hair color, age, stubble, blush, lip tint, and testing facial expressions,
then saving .blend and exporting mobile/web-optimized .glb files.
"""
import os
import sys
import bpy

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT = os.path.normpath(os.path.join(SCRIPT_DIR, "..", ".."))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

import generate_textures as gentex

HAIR_OBJECTS = {
    "short":  "Hair_Short_Modern",
    "slick":  "Hair_Slick_Back",
    "medium": "Hair_Medium_Layered",
    "long":   "Hair_Long_Flowing",
    "none":   None,
}

BEARD_OBJECTS = {
    "full":    "FacialHair_Beard_Trimmed",
    "goatee":  "FacialHair_Beard_Goatee",
    "stubble": "FacialHair_Beard_Stubble",
    "none":    None,
}


def set_shape_weights(weights_dict, reset_expressions=False):
    """Set shape key weights on Avatar_Head (secondary meshes follow via drivers)."""
    head = bpy.data.objects.get("Avatar_Head")
    if not head or not head.data.shape_keys:
        return
    kbs = head.data.shape_keys.key_blocks
    if reset_expressions:
        for kb in kbs:
            if not kb.name.startswith("morph_") and kb.name != "Basis":
                kb.value = 0.0
    for k, v in weights_dict.items():
        if k in kbs:
            kbs[k].value = float(max(0.0, min(1.0, v)))
    bpy.context.view_layer.update()


def configure_avatar(
    gender="feminine",      # "feminine" (default), "neutral", "masculine", or float in [-1.0 (fem), +1.0 (masc)]
    skin_tone="light_warm", # "fair", "light_warm", "medium_olive", "tan_golden", "brown", "deep_rich"
    eye_color="hazel",      # "hazel", "brown", "blue", "green", "amber", "gray"
    hair_style="long",      # "long" (default), "medium", "short", "none"
    hair_color="dark_brown",# "black", "dark_brown", "chestnut", "auburn", "blonde", "silver_gray"
    facial_hair=None,       # None (auto: False for feminine, True for masculine) or bool
    age=0.0,                # 0.0 .. 1.0
    stubble=None,           # None (auto from gender) or 0.0 .. 1.0
    blush=None,             # None (auto from gender) or 0.0 .. 1.0
    lip_tint=None,          # None (auto from gender) or 0.0 .. 1.0
    freckles=0.10,
    face_wide=0.0,
    jaw_strong=0.0,
    cheekbones_high=0.0,
    nose_wide=0.0,
    nose_long=0.0,
    lips_full=0.0,
    brow_prominent=0.0,
    regenerate_textures=True,
):
    """Configure gender, craniofacial morphs, hairstyle, facial hair, and 2K PBR textures."""
    # Since base mesh is already refined feminine, 0.0 = feminine default, +1.0 = full masculine
    if isinstance(gender, str):
        g_val = {"feminine": 0.0, "neutral": 0.40, "masculine": 1.0}.get(gender.lower(), 0.0)
    else:
        g_val = float(max(-1.0, min(1.0, gender)))

    fem_w  = max(0.0, -g_val)
    masc_w = max(0.0, +g_val)

    if stubble is None:
        stubble = 0.16 * masc_w
    if facial_hair is None:
        facial_hair = (masc_w >= 0.70)
    if blush is None:
        blush = 0.24 * (1.0 - 0.85 * masc_w)
    if lip_tint is None:
        # Male lips keep some natural colour (at 0.92 they vanished into the surrounding skin)
        lip_tint = 0.34 * (1.0 - 0.72 * masc_w)

    # 1. Apply craniofacial appearance morphs
    set_shape_weights({
        "morph_feminine": fem_w,
        "morph_masculine": masc_w,
        "morph_age_mature": age,
        "morph_face_wide": face_wide,
        "morph_jaw_strong": jaw_strong,
        "morph_cheekbones_high": cheekbones_high,
        "morph_nose_wide": nose_wide,
        "morph_nose_long": nose_long,
        "morph_lips_full": lips_full,
        "morph_brow_prominent": brow_prominent,
    })

    # 2. Switch active hairstyle & 3D facial hair visibility
    target_hair = HAIR_OBJECTS.get(hair_style, "Hair_Long_Flowing")
    for h_obj_name in ("Hair_Short_Modern", "Hair_Slick_Back", "Hair_Medium_Layered", "Hair_Long_Flowing"):
        obj = bpy.data.objects.get(h_obj_name)
        if obj:
            vis = (h_obj_name == target_hair)
            obj.hide_viewport = not vis
            obj.hide_render = not vis

    if isinstance(facial_hair, str):
        target_beard = BEARD_OBJECTS.get(facial_hair.lower(), None)
    else:
        target_beard = "FacialHair_Beard_Trimmed" if facial_hair else None

    for b_obj_name in ("FacialHair_Beard_Trimmed", "FacialHair_Beard_Goatee", "FacialHair_Beard_Stubble"):
        obj = bpy.data.objects.get(b_obj_name)
        if obj:
            vis = (b_obj_name == target_beard)
            obj.hide_viewport = not vis
            obj.hide_render = not vis

    # 3. Regenerate 2K PBR textures & update materials
    if regenerate_textures:
        gentex.build_and_assign_materials(
            skin_tone=skin_tone,
            eye_color=eye_color,
            hair_color=hair_color,
            stubble=stubble,
            blush=blush,
            lip_tint=lip_tint,
            freckles=freckles,
            skin_res=2048,
            masculine=masc_w,
        )

    bpy.context.view_layer.update()
    print(f"Configured avatar: gender={gender}, skin={skin_tone}, eyes={eye_color}, hair={hair_style}/{hair_color}")


def save_blend(filepath=None):
    if filepath is None:
        filepath = os.path.join(PROJECT_ROOT, "blender", "avatar_head.blend")
    os.makedirs(os.path.dirname(filepath), exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=filepath)
    print(f"Saved Blender master file: {filepath}")
    return filepath


def export_glb(filepath=None, include_all_hair=True):
    """
    Export web & mobile-ready glTF 2.0 (.glb) with:
    - Embedded PBR textures
    - Skeletal rig (Avatar_Rig)
    - All 52 ARKit muscle blendshapes + 15 Oculus visemes + 10 Appearance/Gender morphs
    - Optionally ALL hairstyles & beard presets included so web/mobile clients can switch live!
    """
    if filepath is None:
        filepath = os.path.join(PROJECT_ROOT, "assets", "avatar_default.glb")
    os.makedirs(os.path.dirname(filepath), exist_ok=True)

    # Temporarily unhide hair/beard presets if exporting all switchable styles!
    hidden_restore = []
    bpy.ops.object.select_all(action='DESELECT')
    col_avatar = bpy.data.collections.get("Avatar")
    to_select = []
    if col_avatar:
        for obj in list(col_avatar.all_objects):
            if include_all_hair and (obj.hide_viewport or obj.hide_render or obj.hide_get()):
                hidden_restore.append((obj, obj.hide_viewport, obj.hide_render, obj.hide_get()))
                obj.hide_viewport = False
                obj.hide_render = False
                obj.hide_set(False)
            if include_all_hair or (not obj.hide_viewport and not obj.hide_get()):
                to_select.append(obj)

    bpy.context.view_layer.update()
    for obj in to_select:
        obj.select_set(True)
    print(f"Exporting {len(bpy.context.selected_objects)} objects:", [o.name for o in bpy.context.selected_objects])

    subsurf_states = []
    for obj in bpy.context.selected_objects:
        for m in obj.modifiers:
            if m.type == 'SUBSURF':
                subsurf_states.append((m, m.show_viewport, m.show_render))
                m.show_viewport = False
                m.show_render = False

    try:
        export_kwargs = dict(
            filepath=filepath,
            export_format='GLB',
            use_selection=True,
            export_apply=False,
            export_texcoords=True,
            export_normals=True,
            export_tangents=False,
            export_materials='EXPORT',
            export_image_format='WEBP',
            # Default quality (75) leaves the 2K skin normal map at ~32 dB PSNR: visible blocking in specular
            export_image_quality=92,
            export_skins=True,
            export_morph=True,
            export_morph_normal=False,
            export_animations=False,
            export_yup=True,
            export_draco_mesh_compression_enable=True,
            export_draco_mesh_compression_level=6,
        )
        try:
            bpy.ops.export_scene.gltf(**export_kwargs)
        except TypeError:
            export_kwargs.pop("export_image_format", None)
            export_kwargs.pop("export_image_quality", None)
            bpy.ops.export_scene.gltf(**export_kwargs)
    finally:
        for m, sv, sr in subsurf_states:
            m.show_viewport = sv
            m.show_render = sr
        for obj, hv, hr, hg in hidden_restore:
            obj.hide_viewport = hv
            obj.hide_render = hr
            obj.hide_set(hg)

    size_mb = os.path.getsize(filepath) / (1024 * 1024)
    print(f"Exported web/mobile GLB: {filepath} ({size_mb:.2f} MB)")
    return filepath
