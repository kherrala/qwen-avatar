"""
Full avatar rebuild in one go: geometry -> rig + blendshapes -> textures -> both GLB presets ->
face calibration model -> .blend.

Run headless so it never touches a Blender session you have open:

    Blender -b --factory-startup --python blender/scripts/build_pipeline.py [-- --bake-reshape]

--bake-reshape first regenerates ../data/head_reshape.npz from the MakeHuman reference
(see build_reshape_map.py); without it the existing map is used as is.
"""
import os
import sys
import time

import bpy

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT = os.path.normpath(os.path.join(SCRIPT_DIR, "..", ".."))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

# Mask and detail maps the web renderer loads as WebP next to the PNG masters
WEB_TEXTURES = [
    "skin_makeup_masks", "skin_details_masks", "skin_scars_masks", "skin_scars_normal",
    "skin_tattoos_masks", "skin_cyberware_masks", "skin_cyberware_normal",
    "skin_wrinkles_normal", "skin_tension_masks", "skin_micropore_normal", "skin_hairline_masks",
]


def export_web_textures(quality=92):
    """Raw (no colour management) PNG -> WebP conversion of the runtime mask textures."""
    assets = os.path.join(PROJECT_ROOT, "assets")
    for name in WEB_TEXTURES:
        src = os.path.join(assets, name + ".png")
        if not os.path.isfile(src):
            continue
        img = bpy.data.images.load(src, check_existing=False)
        img.colorspace_settings.name = "Non-Color"
        img.pixels[0]  # images load lazily; saving needs the buffer in memory
        img.file_format = "WEBP"
        img.filepath_raw = os.path.join(assets, name + ".webp")
        img.save(quality=quality)
        bpy.data.images.remove(img)


def build(bake_reshape=False):
    t0 = time.time()

    def step(label):
        print(f"PIPELINE {label} ({time.time() - t0:.0f}s)")

    if bake_reshape:
        import build_reshape_map
        build_reshape_map.bake()
        step("reshape map baked")

    import build_head_mesh
    import build_rig_and_blendshapes
    import configure_avatar

    build_head_mesh.build_all()
    step("geometry")
    build_rig_and_blendshapes.build_rig_and_shapes()
    step("rig + blendshapes")

    configure_avatar.configure_avatar(gender="masculine")
    configure_avatar.export_glb(os.path.join(PROJECT_ROOT, "assets", "avatar_masculine.glb"))
    step("masculine preset exported")

    # Feminine last: its textures and masks are the ones left on disk and in the saved .blend
    configure_avatar.configure_avatar()
    configure_avatar.export_glb(os.path.join(PROJECT_ROOT, "assets", "avatar_default.glb"))
    step("feminine preset exported")

    export_web_textures()
    step("web textures")
    import build_face_metrics
    build_face_metrics.write()
    step("face calibration model")
    configure_avatar.save_blend()
    step("done")


if __name__ == "__main__":
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    build(bake_reshape="--bake-reshape" in argv)
