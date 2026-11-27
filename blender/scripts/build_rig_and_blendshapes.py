"""
Build the real-time Skeletal Armature (Avatar_Rig) and anatomically driven
Facial Muscle Blendshapes (Full ARKit 52 + 15 Oculus Speech Visemes +
Configurable Gender/Appearance Morphs) for the talking-head avatar.

All shape keys use positive [0.0 .. 1.0] weights and standard naming so
glTF 2.0 / GLB exports work out-of-the-box with Three.js, Babylon.js,
TalkingHead.js, Audio2Face, iOS RealityKit, and Android Filament.
"""
import math
import os
import sys
import bpy
import numpy as np
from mathutils import Vector, Matrix

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

import avatar_anatomy as ana


# ---------------------------------------------------------------------------
# 1. Skeletal Armature Rig (Root -> Chest -> Neck -> Head -> Jaw / Eyes / Tongue)
# ---------------------------------------------------------------------------
def build_armature():
    col_avatar = bpy.data.collections.get("Avatar") or bpy.context.scene.collection

    # Remove old rig if rebuilding
    old_rig = bpy.data.objects.get("Avatar_Rig")
    if old_rig:
        bpy.data.objects.remove(old_rig, do_unlink=True)

    arm_data = bpy.data.armatures.new("Avatar_Rig_Data")
    rig_obj = bpy.data.objects.new("Avatar_Rig", arm_data)
    col_avatar.objects.link(rig_obj)

    bpy.context.view_layer.objects.active = rig_obj
    bpy.ops.object.mode_set(mode='EDIT')
    eb = arm_data.edit_bones

    def add_bone(name, head, tail, parent=None, connect=False):
        b = eb.new(name)
        b.head = Vector(head)
        b.tail = Vector(tail)
        if parent is not None:
            b.parent = parent
            b.use_connect = connect
        b.use_deform = True
        return b

    b_root   = add_bone("Root",       (0.0, 0.012, -0.220), (0.0, 0.012, -0.182))
    b_chest  = add_bone("Chest",      (0.0, 0.012, -0.182), (0.0, 0.014, -0.142), b_root,  connect=True)
    b_neck   = add_bone("Neck",       (0.0, 0.014, -0.142), (0.0, 0.008, -0.084), b_chest, connect=True)
    b_head   = add_bone("Head",       (0.0, 0.008, -0.084), (0.0, 0.008,  0.092), b_neck,  connect=True)

    # Jaw pivots at true anatomical Temporomandibular Joint (TMJ)!
    b_jaw    = add_bone("Jaw",        (0.0, ana.TMJ_Y, ana.TMJ_Z), (0.0, -0.082, -0.078), b_head)

    # Eye bones pivot at exact spherical eyeball centers and point +Z UP (matching Head/Neck axes!)
    # That way local X = pitch (up/down), local Y = yaw (left/right) cleanly in Three.js & glTF!
    b_eye_l  = add_bone("Eye_L",      (+ana.EYE_CENTER_X, ana.EYE_CENTER_Y, ana.EYE_CENTER_Z),
                                      (+ana.EYE_CENTER_X, ana.EYE_CENTER_Y, ana.EYE_CENTER_Z + 0.022), b_head)
    b_eye_r  = add_bone("Eye_R",      (-ana.EYE_CENTER_X, ana.EYE_CENTER_Y, ana.EYE_CENTER_Z),
                                      (-ana.EYE_CENTER_X, ana.EYE_CENTER_Y, ana.EYE_CENTER_Z + 0.022), b_head)

    # Articulated 3-segment tongue chain parented to Jaw
    b_t1     = add_bone("Tongue_01",  (0.0, -0.030, -0.056), (0.0, -0.046, -0.054), b_jaw)
    b_t2     = add_bone("Tongue_02",  (0.0, -0.046, -0.054), (0.0, -0.060, -0.055), b_t1, connect=True)
    b_t3     = add_bone("Tongue_03",  (0.0, -0.060, -0.055), (0.0, -0.074, -0.058), b_t2, connect=True)

    bpy.ops.object.mode_set(mode='OBJECT')
    rig_obj.show_in_front = True

    # --- Assign clean smooth anatomical weights to all avatar meshes ---
    def bind_mesh_to_rig(obj_name, weight_fn):
        obj = bpy.data.objects.get(obj_name)
        if not obj or obj.type != 'MESH':
            return
        # Clear existing armature modifiers & vertex groups
        for m in list(obj.modifiers):
            if m.type == 'ARMATURE':
                obj.modifiers.remove(m)
        obj.vertex_groups.clear()

        obj.parent = rig_obj
        # Keep Armature modifier BEFORE Subsurf so deformation is smooth!
        mod = obj.modifiers.new("Armature", 'ARMATURE')
        mod.object = rig_obj
        # Move Armature to index 0
        try:
            with bpy.context.temp_override(object=obj):
                bpy.ops.object.modifier_move_to_index(modifier=mod.name, index=0)
        except Exception:
            pass

        verts = obj.data.vertices
        n = len(verts)
        coords = np.empty(n * 3, dtype=np.float64)
        verts.foreach_get("co", coords)
        pts = coords.reshape(n, 3)

        weight_dict = weight_fn(pts)
        for bname, w_arr in weight_dict.items():
            vg = obj.vertex_groups.new(name=bname)
            nz_idx = np.nonzero(w_arr > 1e-4)[0]
            for idx in nz_idx:
                vg.add([int(idx)], float(w_arr[idx]), 'REPLACE')

    # Head/Neck/Bust smooth anatomical weights:
    # Keep the ENTIRE bony chin & mandible (z > -0.086 in front of throat) 100% locked to Head
    # so nodding/turning NEVER twists or pinches the chin or detaches facial hair!
    def head_weights(pts):
        x, y, z = pts[:, 0], pts[:, 1], pts[:, 2]
        w_chest = ana.smoothstep(-0.132, -0.168, z)
        w_head_base = ana.smoothstep(-0.106, -0.072, z)
        # Full rigid Head weight across bony mandible & chin (front/sides above submental plane)
        mandible_solid = ana.smoothstep(-0.015, -0.048, y) * ana.smoothstep(-0.098, -0.082, z)
        w_head = np.maximum(w_head_base, mandible_solid)
        w_neck = np.clip(1.0 - w_chest - w_head, 0.0, 1.0)
        s = np.maximum(w_chest + w_neck + w_head, 1e-6)
        return {"Chest": w_chest / s, "Neck": w_neck / s, "Head": w_head / s}

    def rigid_bone(bone_name):
        return lambda pts: {bone_name: np.ones(len(pts), dtype=np.float64)}

    def tongue_weights(pts):
        y = pts[:, 1]
        t = np.clip((-0.030 - y) / 0.044, 0.0, 1.0)
        w1 = ana.smoothstep(0.50, 0.15, t)
        w3 = ana.smoothstep(0.52, 0.85, t)
        w2 = np.clip(1.0 - w1 - w3, 0.0, 1.0)
        s = np.maximum(w1 + w2 + w3, 1e-6)
        return {"Tongue_01": w1 / s, "Tongue_02": w2 / s, "Tongue_03": w3 / s}

    bind_mesh_to_rig("Avatar_Head", head_weights)
    bind_mesh_to_rig("Avatar_Ear_L", rigid_bone("Head"))
    bind_mesh_to_rig("Avatar_Ear_R", rigid_bone("Head"))
    bind_mesh_to_rig("Avatar_Teeth_Upper", rigid_bone("Head"))
    bind_mesh_to_rig("Avatar_Teeth_Lower", rigid_bone("Jaw"))
    bind_mesh_to_rig("Avatar_Tongue", tongue_weights)
    bind_mesh_to_rig("Avatar_Eyebrows", rigid_bone("Head"))
    bind_mesh_to_rig("Avatar_Eyelashes", rigid_bone("Head"))
    bind_mesh_to_rig("Avatar_Caruncles", rigid_bone("Head"))
    bind_mesh_to_rig("Avatar_TearLine", rigid_bone("Head"))
    # Bind facial hair using EXACT SAME head_weights as Avatar_Head so beard/stubble NEVER
    # detaches or sticks out from the chin when nodding, tilting, or turning the head!
    for b_name in ("FacialHair_Beard_Trimmed", "FacialHair_Beard_Goatee", "FacialHair_Beard_Stubble"):
        bind_mesh_to_rig(b_name, head_weights)
    for g_key, g_name in ana.GARMENT_STYLES.items():
        # A turtleneck sits on the neck itself, so it bends with it like the skin does
        bind_mesh_to_rig(g_name, head_weights if g_key == "turtleneck" else rigid_bone("Chest"))
    for h_name in ana.HAIR_OBJECT_NAMES:
        bind_mesh_to_rig(h_name, rigid_bone("Head"))

    # Parent eyes cleanly to Eye_L / Eye_R bones so gaze rotation works directly!
    for side in ("L", "R"):
        eye_obj = bpy.data.objects.get(f"Avatar_Eye_{side}")
        if eye_obj:
            eye_obj.parent = rig_obj
            eye_obj.parent_type = 'BONE'
            eye_obj.parent_bone = f"Eye_{side}"
            # Reset local offset because bone head is ALREADY at exact eyeball center!
            eye_obj.matrix_parent_inverse = Matrix.Identity(4)
            eye_obj.location = Vector((0.0, -0.025, 0.0))  # Wait: BONE parenting attaches to bone TAIL!
            # Compensate bone tail offset cleanly using inverse matrix so eye sits at exact eyeball center:
            eye_ctr = Vector(((1.0 if side == "L" else -1.0) * ana.EYE_CENTER_X, ana.EYE_CENTER_Y, ana.EYE_CENTER_Z))
            eye_obj.location = eye_ctr
            # Use bone constraint COPY_ROTATION or direct vertex weight instead of BONE parent tail quirk!
            eye_obj.parent_type = 'OBJECT'
            eye_obj.location = eye_ctr
            for m in list(eye_obj.modifiers):
                if m.type == 'ARMATURE':
                    eye_obj.modifiers.remove(m)
            eye_obj.vertex_groups.clear()
            vg = eye_obj.vertex_groups.new(name=f"Eye_{side}")
            vg.add(list(range(len(eye_obj.data.vertices))), 1.0, 'REPLACE')
            m = eye_obj.modifiers.new("Armature", 'ARMATURE')
            m.object = rig_obj
            # Also bind cornea to Eye_{side}
            cornea = bpy.data.objects.get(f"Avatar_Cornea_{side}")
            if cornea:
                cornea.parent = rig_obj
                cornea.location = eye_ctr
                for mc in list(cornea.modifiers):
                    if mc.type == 'ARMATURE':
                        cornea.modifiers.remove(mc)
                cornea.vertex_groups.clear()
                vgc = cornea.vertex_groups.new(name=f"Eye_{side}")
                vgc.add(list(range(len(cornea.data.vertices))), 1.0, 'REPLACE')
                mc = cornea.modifiers.new("Armature", 'ARMATURE')
                mc.object = rig_obj

    print("Built skeletal rig Avatar_Rig with 10 bones.")
    return rig_obj


# ---------------------------------------------------------------------------
# 2. Vectorized Facial Muscle & Morph Blendshape Engine
# ---------------------------------------------------------------------------
def _get_base_coords(obj):
    verts = obj.data.vertices
    n = len(verts)
    arr = np.empty(n * 3, dtype=np.float64)
    verts.foreach_get("co", arr)
    return arr.reshape(n, 3)


def _ensure_basis_key(obj):
    if obj.data.shape_keys is None:
        obj.shape_key_add(name="Basis", from_mix=False)


def _add_delta_shapekey(obj, name, base_pts, delta_pts):
    _ensure_basis_key(obj)
    kb = obj.data.shape_keys.key_blocks.get(name)
    if kb is None:
        kb = obj.shape_key_add(name=name, from_mix=False)
    target = base_pts + delta_pts
    kb.data.foreach_set("co", target.ravel())
    kb.slider_min = 0.0
    kb.slider_max = 1.0
    kb.value = 0.0
    return kb


def _tmj_rotate(pts, angle_rad, weight):
    """Rotate vertices around the true Temporomandibular Joint (TMJ) X-axis."""
    cy, cz = ana.TMJ_Y, ana.TMJ_Z
    dy = pts[:, 1] - cy
    dz = pts[:, 2] - cz
    ang = angle_rad * weight
    ca = np.cos(ang)
    sa = np.sin(ang)
    # Positive angle opens jaw downward (rotates front -Y downward toward -Z!)
    ny = cy + dy * ca - dz * sa
    nz = cz + dy * sa + dz * ca
    delta = np.zeros_like(pts)
    delta[:, 1] = ny - pts[:, 1]
    delta[:, 2] = nz - pts[:, 2]
    return delta


def compute_facial_muscle_deltas(pts, is_head=True, mesh_role="head", outer_safe_mask=None):
    """
    Compute anatomically grounded delta arrays (N, 3) for:
      - 10 Configurable Appearance & Gender Morphs
      - 52 ARKit Facial Muscle Blendshapes (FACS-based)
      - 15 Oculus Speech Visemes
    mesh_role:
      - 'head': full soft-tissue skin/brows/lashes/beard deformation
      - 'teeth_lower': strictly RIGID mandible rotation & translation (never rubber-deforms with lip morphs!)
      - 'tongue': rigid mandible motion + articulated tongueOut protrusion
    outer_safe_mask: optional (N,) float array (1.0 on outer facial skin, 0.0 strictly on inner oral cavity).
    """
    x = pts[:, 0]
    y = pts[:, 1]
    z = pts[:, 2]
    ax = np.abs(x)
    # C-infinity smooth odd symmetry factor that vanishes linearly at x=0 so bilateral
    # widening/narrowing morphs NEVER fold inside-out or tear quads across the centerline!
    sx = np.tanh(x / 0.012)
    # Front-of-face spatial weight (face sits at y ~ -0.06..-0.09; anterior neck sits at y ~ -0.022!)
    front = ana.smoothstep(-0.010, -0.055, y)
    neck_front = ana.smoothstep(0.016, -0.014, y)
    neck_lat   = ana.smoothstep(0.044, -0.012, y)
    head_zone = ana.smoothstep(-0.105, -0.075, z)

    # Left (+X) and Right (-X) smooth side masks
    left_m  = ana.smoothstep(-0.005, +0.008, x)
    right_m = ana.smoothstep(+0.005, -0.008, x)

    # Exact mouth & eye anatomical masks
    # CRITICAL: Sharp clean split right at stomion z_lm inside the mouth slit so the upper and lower
    # lips PART CLEANLY without rubber-stretching the lower lip!
    z_lu, z_lm, z_ll = ana.mouth_lip_bounds(ax)
    in_mouth_x = ana.smoothstep(ana.MOUTH_HALF_W + 0.004, ana.MOUTH_HALF_W - 0.002, ax)
    above_slit = np.where(ax < ana.MOUTH_HALF_W, (z >= z_lm).astype(np.float64), ana.smoothstep(z_lm - 0.006, z_lm + 0.006, z))
    below_slit = np.where(ax < ana.MOUTH_HALF_W, (z <  z_lm).astype(np.float64), ana.smoothstep(z_lm + 0.006, z_lm - 0.006, z))

    upper_lip_w = above_slit * ana.smoothstep(-0.015, -0.028, z) * ana.smoothstep(0.038, 0.022, ax) * front
    lower_lip_w = below_slit * ana.smoothstep(-0.075, -0.052, z) * ana.smoothstep(0.038, 0.022, ax) * front
    both_lips_w = np.clip(upper_lip_w + lower_lip_w, 0.0, 1.0)
    # Where the lips can actually travel toward each other: fades out before the corners, where upper and
    # lower lip are one continuous surface (moving them past each other there turns the corner inside out)
    lip_meet = ana.smoothstep(ana.MOUTH_HALF_W + 0.001, ana.MOUTH_HALF_W - 0.009, ax)
    # Where a lip can be pulled back toward the teeth: the red of the lip, fading out over the 6 mm of
    # skin beyond its border. Further out (the fold above the chin, the philtrum) the gums lie only a
    # few millimetres under the skin, and skin drawn back there comes out behind them.
    lip_tuck = np.where(z < z_lm, ana.smoothstep(z_ll - 0.006, z_ll - 0.0005, z), ana.smoothstep(z_lu + 0.006, z_lu + 0.0005, z))
    if outer_safe_mask is not None:
        # The mouth lining behind the lips goes back with them in full, or the lips would pass through it
        lip_tuck = np.where(outer_safe_mask < 0.5, 1.0, lip_tuck)

    # Jaw rotation influence weight:
    # For lower teeth & tongue (is_head=False), move 100% rigidly with the jaw!
    # For head skin: taper gently near the outer mouth corners (corner_arch) so opening the mouth
    # produces a soft, realistic human OVAL instead of a boxy square rectangle!
    if not is_head:
        jaw_w = np.ones(len(pts), dtype=np.float64)
    else:
        t_corner = np.clip(ax / (ana.MOUTH_HALF_W + 0.001), 0.0, 1.0)
        # Smooth organic oval mouth arch: full mandible drop in center, tapering gracefully to 0.10 at
        # mouth corners near the lips (eliminates boxy rectangular open mouth!), while keeping full
        # rigid mandible rotation lower down on the bony chin & jawline!
        near_lip_z = ana.smoothstep(-0.064, -0.042, z)
        oval_env = np.maximum(np.cos(0.5 * np.pi * t_corner), 0.0) ** 0.78
        corner_arch = 1.0 - near_lip_z * (0.86 * (1.0 - oval_env))
        jaw_z_split = (in_mouth_x * below_slit * corner_arch) + (1.0 - in_mouth_x) * ana.smoothstep(-0.026, -0.058, z)
        jaw_y_w = ana.smoothstep(0.008, -0.032, y)
        jaw_bot_w = ana.smoothstep(-0.125, -0.088, z)
        jaw_w = jaw_z_split * jaw_y_w * jaw_bot_w

    # Rigid oral-internal fast path (upper teeth, lower teeth & tongue):
    # Scales dental arch dynamically to match mouth width & jaw structure across appearance morphs,
    # while keeping lower teeth & tongue rigidly TMJ-rotated on jawOpen/visemes (never stretching!)
    if not is_head:
        deltas = {}
        def zeros():
            return np.zeros_like(pts)

        # Synchronized mouth-matching dental arch scaling morphs (centered on dental arch pivot!)
        piv_y, piv_z = -0.0557, ana.MOUTH_Z
        def arch_scale(sx_s=0.0, sy_s=0.0, sz_s=0.0, dy_off=0.0, dz_off=0.0):
            out = zeros()
            out[:, 0] = pts[:, 0] * sx_s
            out[:, 1] = (pts[:, 1] - piv_y) * sy_s + dy_off
            out[:, 2] = (pts[:, 2] - piv_z) * sz_s + dz_off
            return out

        is_lower_oral = mesh_role in ("teeth_lower", "tongue")
        # Note: in Blender +Y is posterior (male reference lips sit ~+2.5mm posterior to female), so shift
        # dental arch cleanly backward (+Y) on morph_masculine to stay flush behind the lips (zero chin clip!)
        deltas["morph_masculine"]     = arch_scale(sx_s=0.10, sy_s=0.02, sz_s=0.04, dy_off=+0.0024, dz_off=-0.0009 if not is_lower_oral else -0.0005)
        deltas["morph_feminine"]      = arch_scale(sx_s=-0.05, sy_s=-0.02, sz_s=-0.03)
        deltas["morph_face_wide"]     = arch_scale(sx_s=0.085)
        deltas["morph_jaw_strong"]    = arch_scale(sx_s=0.055 if is_lower_oral else 0.035)
        deltas["morph_chin_pointed"]  = arch_scale(sx_s=-0.045 if is_lower_oral else -0.025)
        deltas["morph_lips_full"]     = arch_scale(dy_off=-0.0004)

        # Upper teeth stay anchored to the skull/maxilla — only appearance scaling applies!
        if mesh_role == "teeth_upper":
            return deltas

        deltas["jawOpen"] = _tmj_rotate(pts, math.radians(24.0), jaw_w)
        d = zeros(); d[:, 1] -= 0.0095 * jaw_w; deltas["jawForward"] = d
        d = zeros(); d[:, 0] += 0.0090 * jaw_w; deltas["jawLeft"] = d
        d = zeros(); d[:, 0] -= 0.0090 * jaw_w; deltas["jawRight"] = d
        d = zeros()
        if mesh_role == "tongue":
            # Collision-free anatomical tongueOut:
            # 1) Elevates mid/anterior blade UP (+Z) to clear lower incisors & lower lip cleanly!
            # 2) Protrudes forward (-Y) ~25mm smoothly out between the lips!
            # 3) Gently arches & curls tip softly downward over the lower lip + narrows slightly to fit lip aperture!
            t_s = np.clip((-0.038 - y) / 0.036, 0.0, 1.0)
            fwd_env = ana.smoothstep(0.05, 0.92, t_s)
            lift_env = np.sin(np.pi * np.clip(t_s * 0.92, 0.0, 1.0)) * 0.75 + ana.smoothstep(0.25, 0.85, t_s) * 0.55
            tip_curl = ana.smoothstep(0.68, 1.00, t_s)
            d[:, 1] -= 0.0265 * fwd_env
            d[:, 2] += 0.0102 * lift_env - 0.0042 * tip_curl
            d[:, 0] -= x * (0.14 * fwd_env)
        deltas["tongueOut"] = d

        def compose_rigid(**weights):
            out = zeros()
            for k, w in weights.items():
                if k in deltas:
                    out += deltas[k] * w
            return out

        deltas["viseme_sil"] = zeros()
        deltas["viseme_PP"]  = zeros()
        deltas["viseme_FF"]  = compose_rigid(jawOpen=0.10)
        deltas["viseme_TH"]  = compose_rigid(jawOpen=0.22, tongueOut=0.38)
        deltas["viseme_DD"]  = compose_rigid(jawOpen=0.28)
        deltas["viseme_kk"]  = compose_rigid(jawOpen=0.36)
        deltas["viseme_CH"]  = compose_rigid(jawOpen=0.22)
        deltas["viseme_SS"]  = compose_rigid(jawOpen=0.14)
        deltas["viseme_nn"]  = compose_rigid(jawOpen=0.24)
        deltas["viseme_RR"]  = compose_rigid(jawOpen=0.26)
        deltas["viseme_aa"]  = compose_rigid(jawOpen=0.78)
        deltas["viseme_E"]   = compose_rigid(jawOpen=0.42)
        deltas["viseme_I"]   = compose_rigid(jawOpen=0.24)
        deltas["viseme_O"]   = compose_rigid(jawOpen=0.58)
        deltas["viseme_U"]   = compose_rigid(jawOpen=0.28)
        return deltas

    # Eye aperture masks for each side (exact aperture-height-matched for artifact-free eye closing!)
    ax_clamped = np.clip(ax, ana.EYE_INNER_X, ana.EYE_OUTER_X)
    z_eu, z_el, _ = ana.eye_aperture_bounds(ax_clamped)
    eye_mid_z = 0.5 * (z_eu + z_el)
    eye_gap = np.maximum(z_eu - z_el, 0.0)
    # Smooth horizontal envelope spanning inner to outer canthus (matches exact eye width)
    eye_x_w = ana.smoothstep(ana.EYE_INNER_X - 0.005, ana.EYE_INNER_X + 0.0025, ax) * ana.smoothstep(ana.EYE_OUTER_X + 0.006, ana.EYE_OUTER_X - 0.0025, ax)
    # Upper & lower lid masks anchored cleanly to z_eu / z_el (smooth falloff toward brow & under-eye)
    upper_lid_w = eye_x_w * ana.smoothstep(eye_mid_z - 0.0004, eye_mid_z + 0.0018, z) * ana.smoothstep(z_eu + 0.0155, z_eu + 0.0005, z) * front
    lower_lid_w = eye_x_w * ana.smoothstep(eye_mid_z + 0.0004, eye_mid_z - 0.0018, z) * ana.smoothstep(z_el - 0.0110, z_el - 0.0005, z) * front

    deltas = {}

    def zeros():
        return np.zeros_like(pts)

    # =======================================================================
    # A. CONFIGURABLE GENDER & APPEARANCE MORPHS (Artifact-Free, Cavity-Safe!)
    # =======================================================================
    # Protect ONLY true internal oral cavity vertices (passed via outer_safe_mask from material_index==1!)
    # NEVER cut a hard box on outer chin skin (previously y > -0.070 sliced a vertical cliff on the chin!!).
    if outer_safe_mask is not None:
        outer_face_safe = outer_safe_mask
    else:
        outer_face_safe = np.ones(len(pts), dtype=np.float64)
    # Protect eyeball sockets so no morph ever pushes skin inside the eyeballs!
    ex_near = np.where(x >= 0.0, ana.EYE_CENTER_X, -ana.EYE_CENTER_X)
    dist_to_eye = np.sqrt((x - ex_near) ** 2 + (y - ana.EYE_CENTER_Y) ** 2 + (z - ana.EYE_CENTER_Z) ** 2)
    eye_safe = ana.smoothstep(ana.EYE_RADIUS + 0.0025, ana.EYE_RADIUS + 0.010, dist_to_eye)

    # Helper: spherical eye-hugging lid deformation that preserves each vertex's exact radial clearance
    # (NEVER snaps inner conjunctiva/TearLine outward or teleports vertices across the eyeball equator!)
    def _eye_shape_spherical(mask_l, mask_r, dz_delta, dx_delta=0.0):
        out = zeros()
        for sm_m, sgn_m in [(mask_l, +1.0), (mask_r, -1.0)]:
            ec = np.array([sgn_m * ana.EYE_CENTER_X, ana.EYE_CENTER_Y, ana.EYE_CENTER_Z])
            rel = pts - ec[None, :]
            r0 = np.sqrt(np.sum(rel * rel, axis=1))
            # Only slide vertices cleanly on the front hemisphere of the orbit (prevents inner-canthus equator fold!)
            front_hemi = ana.smoothstep(ec[1] - 0.0020, ec[1] - 0.0068, pts[:, 1])
            use_s = sm_m * front_hemi
            # Fade horizontal dx_delta smoothly to zero near medial canthus so inner lid corner never pinches nose!
            if np.any(dx_delta != 0.0):
                outer_dx_safe = ana.smoothstep(ana.EYE_INNER_X + 0.0025, ana.EYE_CENTER_X + 0.0030, ax)
                dx_eff = sgn_m * dx_delta * use_s * outer_dx_safe
            else:
                dx_eff = 0.0
            nx_p = pts[:, 0] + dx_eff
            nz_p = pts[:, 2] + dz_delta * use_s
            nrx = nx_p - ec[0]
            nrz = nz_p - ec[2]
            # Preserve true per-vertex radial distance r0 (keeps conjunctiva & TearLine seated cleanly inside the lid!)
            rad_sq = np.maximum(r0 * r0 - nrx * nrx - nrz * nrz, 1e-6)
            ny_p = ec[1] - np.sqrt(rad_sq)
            # Blend spherical Y projection smoothly so peripheral brow/cheek vertices never jump
            sph_zone = ana.smoothstep(ana.EYE_RADIUS + 0.012, ana.EYE_RADIUS + 0.004, r0)
            dy_sph = (ny_p - pts[:, 1]) * sph_zone
            # Guard against extreme tangent-angle jumps near the silhouette rim of the sphere
            dy_sph = np.clip(dy_sph, -0.0025, +0.0025)
            out[:, 0] += (nx_p - pts[:, 0])
            out[:, 1] += dy_sph * use_s
            out[:, 2] += (nz_p - pts[:, 2])
        return out

    # Dedicated garment morph fast-path: smoothly expands crewneck collar & broadens athletic male shoulders!
    if mesh_role == "garment":
        deltas_g = {}
        d_gm = zeros()
        collar_z = ana.smoothstep(-0.205, -0.155, z)
        sh_x = ana.smoothstep(0.012, 0.048, ax)
        trap_zone = ana.smoothstep(-0.198, -0.146, z) * ana.smoothstep(0.032, 0.088, ax)
        # Generous athletic male collar & shoulder expansion (always clears broadened male neck & shoulders cleanly!)
        d_gm[:, 0] += sx * (0.0085 * sh_x * collar_z + 0.0055 * trap_zone + 0.0090 * sh_x * (1.0 - collar_z))
        front_g = ana.smoothstep(0.015, -0.025, y)
        back_g  = ana.smoothstep(-0.010, 0.032, y)
        d_gm[:, 1] += -0.0045 * front_g + 0.0055 * back_g
        d_gm[:, 2] += 0.0058 * trap_zone
        deltas_g["morph_masculine"] = d_gm
        return deltas_g

    # --- Shared Anatomical Neck Structure Helpers (Thyroid/Cricoid/Hyoid, SCM Tendons, Platysma Fascia) ---
    # 1. Sculpted Laryngeal Prominence (Refined anatomical thyroid cartilage — smooth rounded prominence, zero spike!)
    thyroid_peak   = ana.gauss2(ax, z, 0.0,    -0.1110, 0.0112, 0.0092) * neck_front
    thyroid_lamina = ana.gauss2(ax, z, 0.0110, -0.1130, 0.0095, 0.0098) * neck_front
    thyroid_notch  = ana.gauss2(ax, z, 0.0,    -0.0995, 0.0082, 0.0050) * neck_front
    hyoid_shelf    = ana.gauss2(ax, z, 0.0,    -0.0935, 0.0195, 0.0062) * neck_front
    crico_hollow   = ana.gauss2(ax, z, 0.0,    -0.1225, 0.0100, 0.0046) * neck_front
    cricoid_ring   = ana.gauss2(ax, z, 0.0,    -0.1285, 0.0120, 0.0052) * neck_front
    trachea_col    = ana.gauss2(ax, z, 0.0,    -0.1380, 0.0110, 0.0090) * neck_front
    strap_flank    = ana.gauss2(ax, z, 0.0190, -0.1180, 0.0078, 0.0190) * neck_front

    d_adams = zeros()
    d_adams[:, 1] -= (
        0.0030 * thyroid_peak
        + 0.0016 * thyroid_lamina
        + 0.0010 * hyoid_shelf
        + 0.0012 * cricoid_ring
        + 0.0009 * trachea_col
        + 0.0008 * strap_flank
    )
    d_adams[:, 1] += 0.0008 * thyroid_notch + 0.0008 * crico_hollow
    d_adams[:, 2] += 0.0005 * thyroid_peak - 0.0004 * crico_hollow
    deltas["morph_adams_apple"] = d_adams

    # 2. Neck Connective Tissue, Tendon & Muscle Relief (SCM sternal/clavicular heads, platysma bands, hollows)
    # Keep lower envelope cleanly above garment neckline (Z > -0.156) so collar NEVER clips!
    collar_clear = ana.smoothstep(-0.156, -0.136, z)
    neck_z_span = ana.smoothstep(-0.074, -0.098, z) * collar_clear
    scm_t_b = np.clip((-0.074 - z) / 0.076, 0.0, 1.0)
    scm_x_curve = 0.044 * (1.0 - scm_t_b) + 0.0145 * scm_t_b
    scm_belly_b = ana.gauss(ax, scm_x_curve, 0.0082) * neck_z_span * neck_lat
    scm_sternal_b = ana.gauss2(ax, z, 0.0145 + 0.009 * (1.0 - scm_t_b), -0.136, 0.0055, 0.016) * neck_front * collar_clear
    scm_clav_b = ana.gauss2(ax, z, 0.035, -0.142, 0.0075, 0.011) * neck_front * collar_clear
    # Carotid / anterior triangle hollow medial to SCM + lesser supraclavicular fossa between SCM heads
    carotid_b = ana.gauss(ax, np.maximum(scm_x_curve - 0.014, 0.010), 0.0070) * neck_z_span * neck_front
    lesser_fossa = ana.gauss2(ax, z, 0.025, -0.142, 0.0055, 0.0070) * neck_front * collar_clear
    # Platysma connective fascia bands descending obliquely from jawline toward clavicles
    plat1_x = 0.016 + 0.017 * scm_t_b
    plat2_x = 0.028 + 0.022 * scm_t_b
    plat_env = ana.smoothstep(-0.084, -0.100, z) * collar_clear * neck_front
    platysma_bands = (ana.gauss(ax, plat1_x, 0.0036) + 0.80 * ana.gauss(ax, plat2_x, 0.0038)) * plat_env
    # Deeper suprasternal notch, crisper clavicle ridge & recessed supraclavicular fossa (garment-safe!)
    notch_deep = ana.gauss2(ax, z, 0.0, -0.148, 0.0110, 0.0075) * neck_front * ana.smoothstep(-0.160, -0.146, z)
    clav_z_b = -0.149 + 0.0045 * ana.smoothstep(0.02, 0.10, ax)
    clav_sharp = ana.gauss(z, clav_z_b, 0.0058) * ana.smoothstep(0.012, 0.026, ax) * ana.smoothstep(0.112, 0.072, ax) * neck_front * collar_clear
    supraclav_deep = ana.gauss(z, clav_z_b + 0.0105, 0.0068) * ana.smoothstep(0.024, 0.042, ax) * ana.smoothstep(0.105, 0.072, ax) * neck_lat * collar_clear
    trap_build = ana.smoothstep(-0.098, -0.132, z) * ana.smoothstep(-0.148, -0.130, z) * ana.smoothstep(0.034, 0.062, ax) * ana.smoothstep(-0.008, 0.024, y)

    d_neck_ana = zeros()
    d_neck_ana[:, 1] -= (
        0.0020 * scm_belly_b
        + 0.0022 * scm_sternal_b
        + 0.0012 * scm_clav_b
        + 0.0010 * platysma_bands
        + 0.0018 * clav_sharp
    )
    d_neck_ana[:, 1] += 0.0015 * carotid_b + 0.0016 * lesser_fossa + 0.0026 * notch_deep + 0.0024 * supraclav_deep
    d_neck_ana[:, 0] += sx * (0.0014 * scm_belly_b + 0.0024 * trap_build)
    d_neck_ana[:, 2] += 0.0014 * trap_build - 0.0010 * supraclav_deep
    deltas["morph_neck_anatomy"] = d_neck_ana

    # 1. morph_masculine: cohesive, handsome male craniofacial & athletic bust architecture!
    #    - Straighter, lower supraorbital brow ridge + subtly stronger glabella & broader temples
    #    - Confident relaxed masculine eyes (upper lid slightly lower over upper iris -> ZERO doll stare!)
    #    - Stronger straighter nasal bridge/radix & subtly fuller masculine tip/alae (less upturned!)
    #    - Restrained lateral zygomatic structure (eliminates feminine puff cheeks)
    #    - Continuous architectural mandibular jawline -> broad squared masculine chin (ZERO hexagonal pinch!)
    #    - Wider, flatter natural masculine mouth (less feminine lip pout)
    #    - Straight athletic broader male neck + broader trapezius/shoulders + refined subtle larynx!
    d = zeros()
    eye_safe_soft = ana.smoothstep(ana.EYE_RADIUS + 0.0035, ana.EYE_RADIUS + 0.014, dist_to_eye)

    # Upper face: stronger horizontal supraorbital brow ridge, glabella & slightly squarer temples
    # Keep brow_m cleanly above the upper eyelid crease (z > z_eu + 0.004) so it NEVER folds/creases the eyelid!
    brow_lid_clear = ana.smoothstep(z_eu + 0.0035, z_eu + 0.0110, z)
    brow_m   = ana.gauss2(ax, z, 0.025, 0.0385, 0.031, 0.0095) * front * eye_safe_soft * brow_lid_clear
    glab_m   = ana.gauss2(ax, z, 0.0,   0.0345, 0.015, 0.0085) * front * eye_safe_soft
    temple_m = ana.gauss2(ax, z, 0.056, 0.048,  0.016, 0.022)  * ana.smoothstep(0.012, -0.045, y) * eye_safe_soft

    # Confident masculine eye framing: gently lower upper eyelid (~1.05mm) & subtly lift lower rim (~0.25mm)
    # spherically around the eyeball with zero lateral corner pinch & zero conjunctiva/TearLine protrusion!
    d += _eye_shape_spherical(upper_lid_w * left_m, upper_lid_w * right_m, dz_delta=-0.00105, dx_delta=0.0)
    d += _eye_shape_spherical(lower_lid_w * left_m, lower_lid_w * right_m, dz_delta=+0.00025, dx_delta=0.0)

    # Strong straight masculine nose: higher fuller radix/bridge + slightly straighter less-upturned tip + broader alae
    nose_m   = ana.gauss2(ax, z, 0.004,  0.004, 0.0095, 0.021) * front * eye_safe_soft
    radix_m  = ana.gauss2(ax, z, 0.0,    0.021, 0.0085, 0.012) * front * eye_safe_soft
    tip_m    = ana.gauss2(ax, z, 0.0,   -0.011, 0.0105, 0.009) * front * eye_safe_soft
    ala_m    = ana.gauss2(ax, z, 0.0115,-0.012, 0.0075, 0.0065) * front * eye_safe_soft

    # Restrained lateral zygomatic arch + smooth lower-cheek verticality (replaces bulbous female malar + pinch!)
    zyg_m    = ana.gauss2(ax, z, 0.053,  0.007, 0.018, 0.014) * ana.smoothstep(0.02, -0.045, y) * eye_safe_soft
    malar_de = ana.gauss2(ax, z, 0.036, -0.002, 0.016, 0.012) * front * eye_safe_soft  # flatten feminine apple-cheek puff
    hollow_m = ana.gauss2(ax, z, 0.043, -0.028, 0.015, 0.016) * front * outer_face_safe * eye_safe_soft

    # COHESIVE ARCHITECTURAL JAW & NATURALLY SQUARED MALE CHIN (follows smooth convex mandibular arc!)
    z_mand = -0.0815 + 0.024 * (1.0 - np.cos(np.clip(ax / 0.056, 0.0, 1.0) * (0.5 * np.pi)))
    mand_cont = (
        ana.gauss(z, z_mand, 0.021)
        * ana.smoothstep(0.005, 0.022, ax)
        * ana.smoothstep(0.076, 0.050, ax)
        * ana.smoothstep(0.028, -0.022, y)
        * outer_face_safe
    )
    jaw_m = (
        ana.gauss2(ax, z, 0.050, -0.054, 0.022, 0.024)
        * ana.smoothstep(0.028, -0.028, y)
        * outer_face_safe
    )
    chin_broad = (
        ana.gauss2(ax, z, 0.018, -0.077, 0.022, 0.018)
        * ana.smoothstep(-0.012, -0.050, y)
        * outer_face_safe
    )
    chin_fwd = (
        ana.gauss2(ax, z, 0.0, -0.075, 0.026, 0.017)
        * ana.smoothstep(-0.018, -0.055, y)
        * outer_face_safe
    )
    side_bridge = (
        ana.gauss2(ax, z, 0.056, -0.026, 0.020, 0.028)
        * ana.smoothstep(0.025, -0.032, y)
        * outer_face_safe * eye_safe_soft
    )

    # Flatter, wider natural masculine lips (reduces feminine pout smoothly without overhanging upper ledge!)
    lip_m_x = ana.smoothstep(ana.MOUTH_HALF_W + 0.004, ana.MOUTH_HALF_W - 0.004, ax) * front * outer_face_safe
    seam_lock_m = ana.smoothstep(0.0005, 0.0032, np.abs(z - z_lm))
    lip_m_u = ana.gauss(z, 0.5 * (z_lu + z_lm) + 0.0008, 0.0056) * above_slit * lip_m_x
    lip_m_l = ana.gauss(z, 0.5 * (z_lm + z_ll), 0.0054) * below_slit * lip_m_x
    mouth_w_m = ana.gauss2(ax, z, ana.MOUTH_HALF_W, ana.MOUTH_Z, 0.015, 0.013) * front * outer_face_safe

    # Straight, full athletic masculine neck column & broader upper shoulders/trapezius (ZERO throat pinch!)
    neck_col = ana.smoothstep(-0.056, -0.092, z) * ana.smoothstep(-0.195, -0.145, z)
    shoulder_m = ana.smoothstep(-0.118, -0.165, z) * ana.smoothstep(0.032, 0.082, ax)
    neck_back_m = ana.smoothstep(-0.052, -0.096, z) * ana.smoothstep(-0.185, -0.145, z) * ana.smoothstep(-0.005, 0.030, y)
    # Full anterior upper-throat support so male neck never pinches inward below the chin!
    neck_upper_front = ana.smoothstep(-0.072, -0.096, z) * ana.smoothstep(-0.142, -0.112, z) * neck_front

    # Apply sculpted deltas cleanly (balanced natural male proportions — zero boxy brick corners!)
    d[:, 1] -= (
        0.0044 * brow_m
        + 0.0036 * glab_m
        + 0.0016 * temple_m
        + 0.0012 * zyg_m
        + 0.0036 * chin_fwd
        + 0.0018 * mand_cont
        + 0.0038 * nose_m
        + 0.0024 * radix_m
        + 0.0018 * tip_m
        + 0.0036 * neck_col * neck_front
        + 0.0022 * neck_upper_front
    )
    d[:, 1] += (
        0.0014 * malar_de
        + 0.0014 * hollow_m
        + 0.0011 * (lip_m_u + lip_m_l)
        + 0.0048 * neck_back_m
    )
    d[:, 0] += sx * (
        0.0008 * temple_m
        + 0.0005 * zyg_m
        + 0.0006 * jaw_m
        + 0.0005 * mand_cont
        + 0.0009 * chin_broad
        + 0.0022 * mouth_w_m
        + 0.0015 * nose_m
        + 0.0018 * ala_m
        # Male neck column: kept inside the garment collar's own masculine expansion (8.5 / 4.5 / 5.5 mm)
        + 0.0072 * neck_col * ana.smoothstep(0.012, 0.042, ax)
        + 0.0065 * shoulder_m
    )
    # Lean, sculpted lateral cheek/side-face plane so default masculine faces stay chiseled rather than overly wide!
    d[:, 0] -= sx * (0.0022 * hollow_m + 0.0014 * side_bridge)
    d[:, 2] -= (
        0.0015 * brow_m
        + 0.0012 * tip_m
        + 0.0024 * chin_fwd
        + 0.0016 * mand_cont
        + 0.0012 * jaw_m
        + (0.0009 * lip_m_u - 0.0009 * lip_m_l) * seam_lock_m
    )
    d[:, 2] += 0.0010 * shoulder_m
    # Refined anatomical Adam's apple (smooth, never spiky!) + muscular SCM/neck relief
    d += 0.50 * d_adams + 0.45 * d_neck_ana
    # Across the face, the hand-shaped masculine sculpt gives way to the reference-derived one
    # (male vs female MakeHuman form, see build_reshape_map.py); neck, cranium and lids keep the sculpt.
    masc_ref = ana.reference_masculine_delta(pts)
    if masc_ref is not None:
        # Attenuate lateral X bloat slightly on the MakeHuman male delta while keeping full brow/jaw depth & length!
        m_delta = masc_ref[0].copy()
        m_delta[:, 0] *= 0.62
        d = d * (1.0 - masc_ref[1][:, None]) + m_delta
        # Refine forward chin/mandible projection & crisp jawline height without widening the face!
        mw = masc_ref[1]
        jaw_boost = 0.45 + 0.55 * mw
        d[:, 0] -= sx * mw * (0.0016 * hollow_m + 0.0012 * side_bridge)
        d[:, 1] -= jaw_boost * (0.0018 * chin_fwd + 0.0011 * mand_cont)
        d[:, 2] -= jaw_boost * (0.0008 * jaw_m + 0.0008 * chin_fwd)
    deltas["morph_masculine"] = d

    # 2. morph_feminine: softer lifted brow, higher rounder cheekbones, delicate V-chin, slender neck (never clips teeth/eyes!)
    d = zeros()
    brow_f  = ana.gauss2(ax, z, 0.028, 0.041, 0.024, 0.009) * front * eye_safe
    cheek_f = ana.gauss2(ax, z, 0.042, 0.003, 0.018, 0.014) * front * eye_safe
    jaw_f   = ana.gauss2(ax, z, 0.048, -0.056, 0.018, 0.018) * outer_face_safe
    chin_f  = ana.gauss2(ax, z, 0.012, -0.079, 0.015, 0.011) * front * outer_face_safe
    neck_f  = ana.smoothstep(-0.080, -0.102, z) * ana.smoothstep(-0.155, -0.130, z)
    d[:, 1] -= 0.0034 * cheek_f
    d[:, 2] += 0.0026 * brow_f + 0.0018 * cheek_f + 0.0020 * chin_f
    d[:, 0] -= sx * (0.0036 * jaw_f + 0.0024 * chin_f + 0.0042 * neck_f * ana.smoothstep(0.01, 0.04, ax))
    d[:, 0] += sx * 0.0022 * cheek_f
    deltas["morph_feminine"] = d

    # 3. morph_age_mature: True multi-region anatomical aging (nasolabial folds, forehead furrows,
    #    glabella 11s, tear troughs/eye bags, cheek & temple hollowing, marionette lines, jowls, brow & tip gravity!)
    d = zeros()
    # Nasolabial fold: deep crease + overhanging malar cheek pad above it
    nl_x = 0.017 + 0.44 * np.clip(-0.010 - z, 0.0, 0.042)
    nl_z_env = ana.smoothstep(-0.006, -0.016, z) * ana.smoothstep(-0.050, -0.032, z) * front * outer_face_safe
    nl_crease = ana.gauss(ax, nl_x, 0.0038) * nl_z_env
    nl_overhang = ana.gauss(ax, nl_x + 0.0085, 0.0070) * nl_z_env

    # Marionette lines running down from mouth corners toward lower jaw + jowl descent
    mar_x = ana.MOUTH_HALF_W + 0.001 + 0.14 * np.clip(ana.MOUTH_Z - z, 0.0, 0.038)
    mar_env = ana.smoothstep(-0.036, -0.044, z) * ana.smoothstep(-0.080, -0.064, z) * front * outer_face_safe
    mar_crease = ana.gauss(ax, mar_x, 0.0036) * mar_env
    jowl = ana.gauss2(ax, z, 0.038, -0.068, 0.016, 0.014) * front * outer_face_safe

    # Horizontal forehead furrows (3 subtle sculpted wave grooves) + glabella "11" frown lines
    fh_env = ana.smoothstep(0.038, 0.046, z) * ana.smoothstep(0.078, 0.066, z) * ana.smoothstep(0.052, 0.025, ax) * front
    fh_furrows = (
        ana.gauss(z, 0.049, 0.0022)
        + ana.gauss(z, 0.058, 0.0022)
        + ana.gauss(z, 0.067, 0.0022)
    ) * fh_env
    glabella_11 = ana.gauss2(ax, z, 0.0065, 0.034, 0.0024, 0.0075) * front * eye_safe

    # Under-eye tear trough + subtle eye bag puffiness + temple/buccal cheek fat-pad hollowing
    tear_tr = ana.gauss2(ax, z, 0.027, 0.006, 0.014, 0.0040) * front * eye_safe
    eye_bag = ana.gauss2(ax, z, 0.029, 0.011, 0.013, 0.0032) * front * eye_safe
    cheek_hollow = ana.gauss2(ax, z, 0.046, -0.028, 0.014, 0.016) * front * outer_face_safe
    temple_hollow = ana.gauss2(ax, z, 0.056, 0.040, 0.012, 0.016) * ana.smoothstep(0.02, -0.05, y)

    # Subtle brow hooding, nasal tip gravity droop, lip thinning & submental neck softness
    brow_sag = ana.gauss2(ax, z, 0.032, 0.035, 0.022, 0.008) * front * eye_safe
    tip_droop = ana.gauss2(ax, z, 0.0, ana.NOSE_TIP_Z, 0.008, 0.007) * front
    neck_soft = ana.gauss2(ax, z, 0.0, -0.095, 0.024, 0.014) * front

    # Lip thinning with age (slight inward roll, seam strictly pinned!)
    lip_x_age = ana.smoothstep(ana.MOUTH_HALF_W + 0.002, ana.MOUTH_HALF_W - 0.004, ax) * front * outer_face_safe
    seam_unlock_a = ana.smoothstep(0.0005, 0.0030, np.abs(z - z_lm))
    lip_u_a = ana.gauss(z, 0.5 * (z_lu + z_lm), 0.0038) * above_slit * lip_x_age
    lip_l_a = ana.gauss(z, 0.5 * (z_lm + z_ll), 0.0042) * below_slit * lip_x_age

    d[:, 1] += (
        0.0042 * nl_crease
        - 0.0026 * nl_overhang
        + 0.0036 * mar_crease
        - 0.0032 * jowl
        + 0.0018 * fh_furrows
        + 0.0020 * glabella_11
        + 0.0032 * tear_tr
        - 0.0020 * eye_bag
        + 0.0036 * cheek_hollow
        - 0.0026 * neck_soft
        + 0.0016 * (lip_u_a + lip_l_a)
    )
    d[:, 0] -= sx * (0.0032 * cheek_hollow + 0.0032 * temple_hollow - 0.0028 * jowl)
    d[:, 2] -= (
        0.0052 * jowl
        + 0.0028 * nl_overhang
        + 0.0032 * brow_sag
        + 0.0018 * tip_droop
        + 0.0028 * neck_soft
        + (0.0012 * lip_u_a - 0.0012 * lip_l_a) * seam_unlock_a
    )
    deltas["morph_age_mature"] = d

    # 4. Individual facial feature & soft-tissue shape morphs (bold, unmistakable, cavity-safe & eye-safe!)
    d = zeros()
    # morph_face_wide: visibly broader facial silhouette across cheekbones, temples & jaw!
    wide_safe = head_zone * ana.smoothstep(0.022, 0.050, ax) * outer_face_safe
    d[:, 0] += sx * 0.0115 * wide_safe
    deltas["morph_face_wide"] = d

    d = zeros()
    # morph_jaw_strong: crisp sculpted square mandibular angle & stronger chin breadth!
    chin_sq = ana.gauss2(ax, z, 0.014, -0.072, 0.018, 0.014) * front * outer_face_safe
    d[:, 0] += sx * (0.0082 * jaw_m + 0.0044 * chin_sq)
    d[:, 1] -= 0.0028 * jaw_m + 0.0032 * chin_sq
    d[:, 2] -= 0.0024 * jaw_m
    deltas["morph_jaw_strong"] = d

    d = zeros()
    # morph_chin_pointed: sleek heart/V-line tapered chin & delicate lower jawline (smooth natural curve!)
    chin_lat = ana.gauss2(ax, z, 0.030, -0.062, 0.022, 0.020) * head_zone * outer_face_safe
    chin_tip = ana.gauss2(ax, z, 0.0, -0.076, 0.015, 0.012) * front * outer_face_safe
    d[:, 0] -= sx * 0.0036 * chin_lat
    d[:, 2] -= 0.0024 * chin_tip
    d[:, 1] -= 0.0018 * chin_tip
    deltas["morph_chin_pointed"] = d

    d = zeros()
    # morph_cheekbones_high: graceful sculptural high cheekbones (smooth broad transition, zero eye-rim shelf!)
    cheek_hi_soft = ana.gauss2(ax, z, 0.044, 0.001, 0.022, 0.017) * head_zone * ana.smoothstep(ana.EYE_RADIUS + 0.004, ana.EYE_RADIUS + 0.018, dist_to_eye)
    zyg_hi = ana.gauss2(ax, z, 0.052, 0.007, 0.020, 0.015) * head_zone * ana.smoothstep(ana.EYE_RADIUS + 0.005, ana.EYE_RADIUS + 0.018, dist_to_eye)
    d[:, 1] -= 0.0050 * cheek_hi_soft + 0.0022 * zyg_hi
    d[:, 0] += sx * (0.0044 * cheek_hi_soft + 0.0028 * zyg_hi)
    d[:, 2] += 0.0024 * cheek_hi_soft + 0.0014 * zyg_hi
    deltas["morph_cheekbones_high"] = d

    d = zeros()
    # morph_cheeks_hollow: editorial chiseled buccal hollowing smoothly beneath cheekbones!
    bucc_h = ana.gauss2(ax, z, 0.043, -0.030, 0.018, 0.020) * front * outer_face_safe * eye_safe
    d[:, 1] += 0.0038 * bucc_h
    d[:, 0] -= sx * 0.0032 * bucc_h
    deltas["morph_cheeks_hollow"] = d

    d = zeros()
    # morph_cheeks_full: youthful soft rounded malar & lower-cheek fullness!
    bucc_f = ana.gauss2(ax, z, 0.042, -0.019, 0.023, 0.023) * front * outer_face_safe * ana.smoothstep(ana.EYE_RADIUS + 0.005, ana.EYE_RADIUS + 0.018, dist_to_eye)
    d[:, 1] -= 0.0042 * bucc_f
    d[:, 0] += sx * 0.0042 * bucc_f
    deltas["morph_cheeks_full"] = d

    d = zeros()
    # morph_nose_wide: noticeably broader alar wings, fuller tip & wider nasal bridge!
    ala_w  = ana.gauss2(ax, z, 0.011, -0.011, 0.010, 0.012) * front * eye_safe
    brg_w  = ana.gauss2(ax, z, 0.005,  0.005, 0.008, 0.016) * front * eye_safe
    tip_w  = ana.gauss2(ax, z, 0.0,   ana.NOSE_TIP_Z, 0.010, 0.008) * front * eye_safe
    d[:, 0] += sx * (0.0062 * ala_w + 0.0034 * brg_w)
    d[:, 1] -= 0.0018 * tip_w
    deltas["morph_nose_wide"] = d

    d = zeros()
    # morph_nose_narrow: sleek refined slender bridge, narrower alar base & dainty tip!
    ala_n  = ana.gauss2(ax, z, 0.011, -0.011, 0.009, 0.012) * front * eye_safe
    brg_n  = ana.gauss2(ax, z, 0.005,  0.004, 0.008, 0.017) * front * eye_safe
    d[:, 0] -= sx * (0.0042 * ala_n + 0.0026 * brg_n)
    d[:, 1] -= 0.0012 * ana.gauss2(ax, z, 0.0, 0.002, 0.005, 0.016) * front * eye_safe
    deltas["morph_nose_narrow"] = d

    d = zeros()
    # morph_nose_long: noticeably longer projected nose bridge & lower nasal tip!
    nose_all = ana.gauss2(ax, z, 0.0, -0.006, 0.015, 0.020) * front * eye_safe
    nose_low = ana.gauss2(ax, z, 0.0, -0.011, 0.014, 0.012) * front * eye_safe
    d[:, 1] -= 0.0076 * nose_all
    d[:, 2] -= 0.0054 * nose_low
    deltas["morph_nose_long"] = d

    # 5. morph_lips_full: unmistakable lush anatomical lip fullness (seam-locked, zero duck-lip shelf!)
    d = zeros()
    lip_x_env = ana.smoothstep(ana.MOUTH_HALF_W + 0.002, ana.MOUTH_HALF_W - 0.005, ax) * front * outer_face_safe
    z_mid_u = 0.5 * (z_lu + z_lm)
    z_mid_l = 0.5 * (z_lm + z_ll)
    seam_unlock = ana.smoothstep(0.0005, 0.0030, np.abs(z - z_lm))
    pillow_u = ana.gauss(z, z_mid_u, 0.0042) * above_slit * lip_x_env
    pillow_l = ana.gauss(z, z_mid_l, 0.0046) * below_slit * lip_x_env
    d[:, 1] -= 0.0040 * (pillow_u + pillow_l)
    d[:, 2] += (0.0032 * pillow_u - 0.0034 * pillow_l) * seam_unlock
    deltas["morph_lips_full"] = d

    # 5B. morph_mouth_wide & morph_mouth_narrow: genuine mouth width & Cupid's-bow proportion diversity!
    d = zeros()
    m_lat_env = ana.gauss2(ax, z, ana.MOUTH_HALF_W, ana.MOUTH_Z, 0.016, 0.015) * front * outer_face_safe
    m_lip_str = ana.smoothstep(0.004, ana.MOUTH_HALF_W, ax) * ana.gauss(z, ana.MOUTH_Z, 0.014) * front * outer_face_safe
    d[:, 0] += sx * (0.0058 * m_lat_env + 0.0022 * m_lip_str)
    d[:, 1] += 0.0026 * m_lat_env  # curves cleanly back along dental arch!
    deltas["morph_mouth_wide"] = d

    d = zeros()
    d[:, 0] -= sx * (0.0046 * m_lat_env + 0.0018 * m_lip_str)
    d[:, 1] -= 0.0016 * ana.gauss2(ax, z, 0.0, ana.MOUTH_Z, 0.011, 0.009) * front * outer_face_safe
    deltas["morph_mouth_narrow"] = d

    d = zeros()
    d[:, 1] -= 0.0068 * brow_m
    d[:, 2] -= 0.0028 * brow_m
    deltas["morph_brow_prominent"] = d

    # 6. Additional AAA Character Creator Feature Morphs
    # morph_chin_cleft: sculpted anatomical chin dimple/cleft right at chin center
    d = zeros()
    cleft_w = ana.gauss2(ax, z, 0.0, -0.0745, 0.0038, 0.0072) * front * outer_face_safe
    cleft_flank = ana.gauss2(ax, z, 0.0075, -0.0745, 0.0052, 0.0076) * front * outer_face_safe
    d[:, 1] += 0.0044 * cleft_w - 0.0016 * cleft_flank
    deltas["morph_chin_cleft"] = d

    # morph_nose_upturn: crisp button/ski-slope upturned nose tip & scooped dorsal bridge
    d = zeros()
    tip_up = ana.gauss2(ax, z, 0.0, ana.NOSE_TIP_Z - 0.001, 0.0105, 0.0085) * front * eye_safe
    bridge_sc = ana.gauss2(ax, z, 0.0, 0.007, 0.0065, 0.0105) * front * eye_safe
    d[:, 2] += 0.0054 * tip_up
    d[:, 1] -= 0.0020 * tip_up
    d[:, 1] += 0.0024 * bridge_sc
    deltas["morph_nose_upturn"] = d

    # morph_eyes_large: visibly larger, rounder expressive doe-eyes (spherical eyeball-safe!)
    d = _eye_shape_spherical(upper_lid_w * left_m, upper_lid_w * right_m, +0.0030, dx_delta=0.0008)
    d += _eye_shape_spherical(lower_lid_w * left_m, lower_lid_w * right_m, -0.0022, dx_delta=0.0006)
    d[:, 2] += 0.0028 * ana.gauss2(ax, z, 0.032, 0.039, 0.024, 0.011) * front * eye_safe
    deltas["morph_eyes_large"] = d

    # morph_eyes_almond: sleek feline / fox-eye almond shape (positive canthal tilt + sleek sculpted lid!)
    outer_t_w = ana.smoothstep(ana.EYE_CENTER_X - 0.002, ana.EYE_OUTER_X + 0.002, ax)
    inner_t_w = ana.smoothstep(ana.EYE_CENTER_X + 0.002, ana.EYE_INNER_X, ax)
    almond_up_dz = -0.0014 * (1.0 - outer_t_w) + 0.0024 * outer_t_w - 0.0008 * inner_t_w
    almond_lo_dz = +0.0012 * (1.0 - outer_t_w) + 0.0028 * outer_t_w
    d = _eye_shape_spherical(upper_lid_w * left_m, upper_lid_w * right_m, almond_up_dz, dx_delta=0.0016 * outer_t_w)
    d += _eye_shape_spherical(lower_lid_w * left_m, lower_lid_w * right_m, almond_lo_dz, dx_delta=0.0016 * outer_t_w)
    # Sleek lifted outer brow tail harmonizing with almond cat-eye tilt!
    outer_brow_a = ana.gauss2(ax, z, 0.046, 0.036, 0.014, 0.010) * front * eye_safe
    d[:, 2] += 0.0036 * outer_brow_a
    d[:, 0] += sx * 0.0020 * outer_brow_a
    deltas["morph_eyes_almond"] = d

    # morph_ears_pointed: sleek fantasy/cyber-elf pointed superior-posterior ear helix (applied on Ear meshes!)
    d = zeros()
    if mesh_role == "ear":
        # Upper-posterior ear pole (z > 0.020, y > 0.006) sweeps gracefully outward, upward & back into a crisp point!
        tip_ear = ana.smoothstep(0.014, 0.036, z) * ana.smoothstep(0.004, 0.024, y)
        d[:, 0] += sx * 0.0055 * tip_ear
        d[:, 1] += 0.0135 * tip_ear
        d[:, 2] += 0.0135 * tip_ear
    deltas["morph_ears_pointed"] = d

    # 7. Regional / Craniofacial Heritage Morphs (anatomical diversity across all ethnicities!)
    # (a) morph_eyes_deep_set: visibly deeper supraorbital socket & sculpted brow arch
    d = zeros()
    orb_recess = ana.gauss2(ax, z, 0.029, 0.031, 0.0155, 0.0065) * front * eye_safe
    orb_brow   = ana.gauss2(ax, z, 0.028, 0.041, 0.026, 0.0095) * front * eye_safe
    d[:, 1] += 0.0052 * orb_recess - 0.0042 * orb_brow
    d[:, 2] -= 0.0016 * orb_brow
    deltas["morph_eyes_deep_set"] = d

    # (b) morph_nose_bridge_high: elevated sculpted nasal radix & straight/aquiline dorsum (smooth sidewalls!)
    d = zeros()
    hi_radix = ana.gauss2(ax, z, 0.0, 0.019, 0.0090, 0.014) * front * eye_safe
    hi_dors  = ana.gauss2(ax, z, 0.0, 0.004, 0.0092, 0.017) * front * eye_safe
    d[:, 1] -= 0.0044 * hi_radix + 0.0038 * hi_dors
    d[:, 0] -= sx * 0.0012 * ana.gauss2(ax, z, 0.008, 0.008, 0.007, 0.016) * front * eye_safe
    deltas["morph_nose_bridge_high"] = d

    # (c) morph_eye_fold: authentic softer upper-lid supratarsal fold, gentle outer tilt & softer radix
    d = _eye_shape_spherical(upper_lid_w * left_m, upper_lid_w * right_m, -0.0011 + 0.0018 * outer_t_w, dx_delta=0.0008 * outer_t_w)
    lid_pad = ana.gauss2(ax, z, 0.030, 0.029, 0.017, 0.0072) * front * eye_safe
    soft_radix  = ana.gauss2(ax, z, 0.0, 0.019, 0.0095, 0.011) * front * eye_safe
    malar_ant   = ana.gauss2(ax, z, 0.039, 0.004, 0.019, 0.015) * front * eye_safe
    d[:, 1] -= 0.0038 * lid_pad + 0.0038 * malar_ant
    d[:, 1] += 0.0036 * soft_radix
    d[:, 0] += sx * 0.0032 * malar_ant
    deltas["morph_eye_fold"] = d

    # (d) morph_midface_project: natural lower-midface/alveolar & lip-support projection + softer radix
    d = zeros()
    mid_proj = ana.gauss2(ax, z, 0.018, -0.028, 0.030, 0.028) * front * outer_face_safe * eye_safe
    alar_rnd = ana.gauss2(ax, z, 0.012, -0.012, 0.010, 0.009) * front * eye_safe
    low_rad  = ana.gauss2(ax, z, 0.0, 0.018, 0.010, 0.011) * front * eye_safe
    d[:, 1] -= 0.0052 * mid_proj - 0.0034 * low_rad
    d[:, 0] += sx * 0.0038 * alar_rnd
    deltas["morph_midface_project"] = d

    # (e) morph_face_long: visibly elongates facial oval & forehead/chin vertical proportions
    d = zeros()
    low_face = ana.smoothstep(-0.010, -0.068, z) * head_zone * outer_face_safe
    hi_fore  = ana.smoothstep(0.036, 0.088, z) * front
    d[:, 2] -= 0.0082 * low_face
    d[:, 2] += 0.0052 * hi_fore
    d[:, 0] -= sx * 0.0032 * ana.smoothstep(0.028, 0.058, ax) * ana.smoothstep(-0.080, -0.020, z) * ana.smoothstep(0.025, -0.025, z) * outer_face_safe
    deltas["morph_face_long"] = d

    # =======================================================================
    # B. FULL ARKIT 52 FACIAL MUSCLE BLENDSHAPES (FACS Anatomy!)
    # =======================================================================
    # --- 1. Brows (Frontalis, Corrugator Supercilii, Depressor Supercilii) ---
    brow_inner = ana.gauss2(ax, z, 0.016, 0.043, 0.016, 0.012) * front * eye_safe
    brow_outer = ana.gauss2(ax, z, 0.044, 0.044, 0.018, 0.012) * front * eye_safe
    brow_full  = ana.gauss2(ax, z, 0.030, 0.043, 0.025, 0.013) * front * eye_safe

    d = zeros()
    d[:, 2] += 0.0058 * brow_inner
    d[:, 1] -= 0.0014 * brow_inner
    deltas["browInnerUp"] = d

    for side_str, sm in [("Left", left_m), ("Right", right_m)]:
        d = zeros()
        d[:, 2] -= 0.0046 * brow_full * sm
        d[:, 0] -= sx * 0.0024 * brow_inner * sm  # corrugator pulls brows medially!
        d[:, 1] -= 0.0016 * brow_inner * sm       # subtle glabella furrow
        deltas[f"browDown{side_str}"] = d

        d = zeros()
        d[:, 2] += 0.0062 * brow_outer * sm
        deltas[f"browOuterUp{side_str}"] = d

    # --- 2. Eyes & Eyelids (Orbicularis Oculi, Levator Palpebrae) ---
    # Crucial: blink slides eyelids smoothly ALONG the spherical eyeball curvature!
    for side_str, sm, sgn in [("Left", left_m, +1.0), ("Right", right_m, -1.0)]:
        eye_c = np.array([sgn * ana.EYE_CENTER_X, ana.EYE_CENTER_Y, ana.EYE_CENTER_Z])

        def eyelid_spherical_slide(lid_mask, dz_target, dy_extra=0.0):
            # Move vertices vertically by dz_target while keeping radial distance to eyeball constant!
            out = zeros()
            rel = pts - eye_c[None, :]
            r_orig = np.sqrt(np.sum(rel * rel, axis=1))
            new_z = pts[:, 2] + dz_target * lid_mask
            new_rel_z = new_z - eye_c[2]
            new_rel_x = rel[:, 0]
            # Solve new_rel_y on sphere of radius r_orig (clamped safely)
            rad_sq = np.maximum(r_orig * r_orig - new_rel_x * new_rel_x - new_rel_z * new_rel_z, 1e-6)
            new_y = eye_c[1] - np.sqrt(rad_sq) + dy_extra * lid_mask
            # Only apply spherical projection where vertex is on front hemisphere of orbit
            use_sph = lid_mask * ana.smoothstep(eye_c[1] + 0.002, eye_c[1] - 0.004, pts[:, 1])
            out[:, 2] = (new_z - pts[:, 2]) * use_sph
            out[:, 1] = (new_y - pts[:, 1]) * use_sph
            return out

        # eyeBlink: aperture-height-matched smooth spherical lid closure (zero gaps, zero corner folds!)
        # For Avatar_Head: upper lid drops exactly onto z_close = z_el + 0.16 * eye_gap; lower lid meets seamlessly.
        # For Avatar_TearLine: tucks subtly inward (+1.4mm in Y) behind the closed eyelids so wet rim hides cleanly.
        if mesh_role == "tearline":
            d_blink = eyelid_spherical_slide(lower_lid_w * sm, eye_gap * 0.16, dy_extra=+0.0014)
        else:
            upper_drop = -(eye_gap * 0.87 + 0.0005)
            lower_rise = +(eye_gap * 0.17)
            d_blink = (
                eyelid_spherical_slide(upper_lid_w * sm, upper_drop, dy_extra=-0.0002)
                + eyelid_spherical_slide(lower_lid_w * sm, lower_rise)
            )
        deltas[f"eyeBlink{side_str}"] = d_blink

        # eyeWide: natural human surprise lid lift (+2.4mm — never cartoon googly sclera ring!)
        d_wide = eyelid_spherical_slide(upper_lid_w * sm, +0.0024)
        d_wide[:, 2] += 0.0012 * brow_full * sm
        deltas[f"eyeWide{side_str}"] = d_wide

        # eyeSquint: gentle orbicularis oculi lower-lid curve + soft outer eye warmth
        d_sq = eyelid_spherical_slide(lower_lid_w * sm, +0.0032)
        d_sq += eyelid_spherical_slide(upper_lid_w * sm, -0.0014)
        crows = ana.gauss2(ax, z, 0.052, 0.020, 0.012, 0.011) * front * sm
        d_sq[:, 0] -= sx * 0.0018 * crows
        d_sq[:, 2] += 0.0016 * crows
        deltas[f"eyeSquint{side_str}"] = d_sq

        # Eye-look eyelid coupling (real eyelids subtly follow eye gaze!)
        deltas[f"eyeLookUp{side_str}"]   = eyelid_spherical_slide(upper_lid_w * sm, +0.0028) + eyelid_spherical_slide(lower_lid_w * sm, +0.0015)
        deltas[f"eyeLookDown{side_str}"] = eyelid_spherical_slide(upper_lid_w * sm, -0.0042) + eyelid_spherical_slide(lower_lid_w * sm, -0.0018)
        d_in = zeros()
        d_in[:, 0] -= sx * 0.0012 * (upper_lid_w + lower_lid_w) * sm
        deltas[f"eyeLookIn{side_str}"] = d_in
        d_out = zeros()
        d_out[:, 0] += sx * 0.0012 * (upper_lid_w + lower_lid_w) * sm
        deltas[f"eyeLookOut{side_str}"] = d_out

    # --- 3. Jaw (Masseter, Pterygoids — True TMJ Rotation + Smooth Anatomical Oval Commissure!) ---
    d_jaw = _tmj_rotate(pts, math.radians(24.0), jaw_w)
    # Pull mouth corners gently inward, backward along the dental arch, and slightly downward so an open
    # mouth forms a natural curved human oval rather than a flat boxy rectangle!
    comm_w = ana.gauss2(ax, z, ana.MOUTH_HALF_W, ana.MOUTH_Z, 0.0115, 0.0105) * front
    upper_corner_drop = upper_lip_w * ana.smoothstep(0.011, ana.MOUTH_HALF_W + 0.002, ax)
    d_jaw[:, 1] += 0.0028 * comm_w
    d_jaw[:, 0] -= sx * 0.0026 * comm_w
    d_jaw[:, 2] -= 0.0024 * upper_corner_drop
    deltas["jawOpen"] = d_jaw

    d = zeros()
    d[:, 1] -= 0.0095 * jaw_w
    deltas["jawForward"] = d

    d = zeros()
    d[:, 0] += 0.0090 * jaw_w
    deltas["jawLeft"] = d

    d = zeros()
    d[:, 0] -= 0.0090 * jaw_w
    deltas["jawRight"] = d

    # --- 4. Mouth & Lips (Zygomaticus, Orbicularis Oris, DAO, Risorius, Levator, Mentalis) ---
    # Corner regions (modiolus)
    corner_w = ana.gauss2(ax, z, ana.MOUTH_HALF_W, ana.MOUTH_Z, 0.015, 0.014) * front
    cheek_pad = ana.gauss2(ax, z, 0.042, -0.006, 0.022, 0.018) * front
    mouth_all = ana.gauss2(ax, z, 0.0, ana.MOUTH_Z, 0.032, 0.020) * front

    # mouthClose: counteracts jawOpen lip separation to bring lips sealed when jaw is open
    d = zeros()
    d[:, 2] += 0.0115 * lower_lip_w - 0.0065 * upper_lip_w
    d[:, 1] -= 0.0020 * both_lips_w
    deltas["mouthClose"] = d

    # mouthFunnel: orbicularis oris protrudes lips into a natural O ring ("OO" / "SH" — zero beak!)
    d = zeros()
    funnel_x = ana.smoothstep(0.036, 0.005, ax) * both_lips_w
    d[:, 1] -= 0.0068 * funnel_x
    d[:, 0] -= x * 0.22 * mouth_all
    d[:, 2] += 0.0030 * upper_lip_w - 0.0034 * lower_lip_w
    deltas["mouthFunnel"] = d

    # mouthPucker: soft, natural pursed lips ("W" / kiss — preserves clean side-profile contour!)
    d = zeros()
    d[:, 0] -= x * 0.25 * mouth_all
    d[:, 1] -= 0.0056 * both_lips_w
    d[:, 2] += 0.0008 * lower_lip_w - 0.0008 * upper_lip_w
    deltas["mouthPucker"] = d

    # mouthLeft / mouthRight
    d = zeros()
    d[:, 0] += 0.0110 * mouth_all
    deltas["mouthLeft"] = d
    d = zeros()
    d[:, 0] -= 0.0110 * mouth_all
    deltas["mouthRight"] = d

    # mouthRollUpper / mouthRollLower (rolling lips inward over teeth for "M"/"B"/"P")
    d = zeros()
    d[:, 1] += 0.0075 * upper_lip_w * lip_tuck
    d[:, 2] -= 0.0034 * upper_lip_w * lip_meet
    deltas["mouthRollUpper"] = d

    d = zeros()
    d[:, 1] += 0.0080 * lower_lip_w * lip_tuck
    d[:, 2] += 0.0039 * lower_lip_w * lip_meet
    deltas["mouthRollLower"] = d

    # mouthShrugUpper / mouthShrugLower (mentalis chin-up / upper-lip lift)
    d = zeros()
    d[:, 2] += 0.0062 * upper_lip_w
    d[:, 1] -= 0.0025 * upper_lip_w
    deltas["mouthShrugUpper"] = d

    d = zeros()
    chin_shrug = ana.gauss2(ax, z, 0.0, -0.064, 0.022, 0.016) * front
    d[:, 2] += 0.0048 * np.maximum(lower_lip_w, 0.65 * chin_shrug)
    d[:, 1] -= 0.0024 * lower_lip_w
    deltas["mouthShrugLower"] = d

    # Left / Right unilateral mouth muscle blendshapes (True Anatomical Soft-Tissue Biomechanics!)
    nl_x_dyn = 0.0175 + 0.44 * np.clip(-0.010 - z, 0.0, 0.036)
    nl_env_dyn = ana.smoothstep(-0.007, -0.015, z) * ana.smoothstep(-0.048, -0.030, z) * front * outer_face_safe
    for side_str, sm, sgn in [("Left", left_m, +1.0), ("Right", right_m, -1.0)]:
        cw = corner_w * sm
        ch = cheek_pad * sm
        lip_side = both_lips_w * sm
        # Dynamic nasolabial fold crease + superior-lateral malar soft-tissue bunching + subtle alar flare!
        nl_crease_sm   = ana.gauss(ax, nl_x_dyn, 0.0036) * nl_env_dyn * sm
        nl_overhang_sm = ana.gauss(ax, nl_x_dyn + 0.0085, 0.0085) * nl_env_dyn * sm
        alar_flare_sm  = ana.gauss2(ax, z, 0.0125, -0.0120, 0.0065, 0.0060) * front * sm
        dimple_pit_sm  = ana.gauss2(ax, z, ana.MOUTH_HALF_W + 0.0095, ana.MOUTH_Z + 0.0015, 0.0046, 0.0054) * front * outer_face_safe * sm

        # mouthSmile (Zygomaticus Major + Modiolus + Malar Fat Pad + Dynamic Nasolabial Fold + Alar Flare!):
        # Pulls modiolus cleanly upward & backward around the dental arch, bunches the cheek pad warmly upward
        # above a soft curved nasolabial fold, subtly flares the nostril wing, and tautly stretches the lips!
        d = zeros()
        d[:, 0] += sgn * (0.0074 * cw + 0.0028 * ch + 0.0020 * lip_side + 0.0013 * alar_flare_sm)
        d[:, 2] += (
            0.0078 * cw
            + 0.0052 * ch
            + 0.0024 * nl_overhang_sm
            + 0.0016 * lower_lid_w * sm
            + 0.0016 * lip_side * ana.smoothstep(0.006, 0.024, ax)
            + 0.0009 * alar_flare_sm
        )
        d[:, 1] += (
            0.0068 * cw
            + 0.0024 * lip_side
            + 0.0024 * nl_crease_sm
            - 0.0046 * ch
            - 0.0028 * nl_overhang_sm
        )
        deltas[f"mouthSmile{side_str}"] = d

        # mouthFrown (Depressor Anguli Oris): gentle natural downward corner curve + lower-cheek pull
        d = zeros()
        d[:, 2] -= 0.0064 * cw
        d[:, 1] += 0.0026 * cw
        d[:, 0] -= sgn * 0.0014 * cw
        deltas[f"mouthFrown{side_str}"] = d

        # mouthDimple (Buccinator): draws corner horizontally back & carves a soft natural cheek dimple pocket!
        d = zeros()
        d[:, 0] += sgn * (0.0072 * cw + 0.0016 * lip_side)
        d[:, 1] += 0.0074 * cw + 0.0032 * dimple_pit_sm
        d[:, 2] += 0.0010 * cw
        deltas[f"mouthDimple{side_str}"] = d

        # mouthStretch (Risorius / Platysma): stretches corner laterally & subtly engages cheek fascia
        d = zeros()
        d[:, 0] += sgn * (0.0110 * cw + 0.0022 * lip_side)
        d[:, 2] -= 0.0028 * cw
        d[:, 1] += 0.0050 * cw + 0.0012 * nl_crease_sm
        deltas[f"mouthStretch{side_str}"] = d

        # mouthPress: presses upper & lower lips tightly together on this side
        d = zeros()
        d[:, 2] += (0.0032 * lower_lip_w - 0.0032 * upper_lip_w) * sm * lip_meet
        d[:, 1] += 0.0028 * both_lips_w * sm * lip_tuck
        deltas[f"mouthPress{side_str}"] = d

        # mouthUpperUp (Levator Labii Superioris): arches upper lip smoothly UP along the curved dental arch
        # (graceful Cupid's-bow taper toward corners — ZERO sticking-out horizontal duck-shelf in profile!)
        lip_front_mask = ana.smoothstep(-0.066, -0.082, y)
        lip_arch_x = np.maximum(np.cos(0.5 * np.pi * np.clip(ax / (ana.MOUTH_HALF_W + 0.004), 0.0, 1.0)), 0.0) ** 0.72
        d = zeros()
        ul_side = upper_lip_w * sm * lip_arch_x * lip_front_mask
        d[:, 2] += 0.0068 * ul_side
        d[:, 1] -= 0.0010 * ul_side
        deltas[f"mouthUpperUp{side_str}"] = d

        # mouthLowerDown (Depressor Labii Inferioris): lowers & softly parts lower lip along lower dental arch
        d = zeros()
        ll_side = lower_lip_w * sm * lip_arch_x * lip_front_mask
        d[:, 2] -= 0.0058 * ll_side
        d[:, 1] -= 0.0009 * ll_side
        deltas[f"mouthLowerDown{side_str}"] = d

    # --- 5. Cheeks & Nose (Buccinator Puff, Cheek Squint, Levator Labii Alaeque Nasi) ---
    # cheekPuff: natural rounded buccinator air puff (centered mid-cheek, never saggy chipmunk jowls!)
    d = zeros()
    puff_w = ana.gauss2(ax, z, 0.041, -0.025, 0.018, 0.019) * front
    d[:, 0] += sx * 0.0072 * puff_w
    d[:, 1] -= 0.0062 * puff_w
    deltas["cheekPuff"] = d

    for side_str, sm, sgn in [("Left", left_m, +1.0), ("Right", right_m, -1.0)]:
        # cheekSquint (Orbicularis Oculi Pars Orbitalis + Malar Fat Pad):
        # Authentic Duchenne "smiling eyes" — lifts malar pad warmly upward & forward, swells the
        # lower-lid smile curve (aegyo-sal), and subtly softens outer crow's-feet skin!
        # Keep malar cheek_pad tapered below the lower eyelid rim so cheekSquint NEVER pushes
        # the lower eyelid 3-6mm up through the closed upper eyelid during yawns/winks/sneezes!
        d = zeros()
        ch = cheek_pad * sm * ana.smoothstep(z_el + 0.0010, z_el - 0.0110, z)
        lower_roll = ana.gauss2(ax, z, ana.EYE_CENTER_X, ana.EYE_CENTER_Z - 0.0080, 0.013, 0.0040) * front * sm * ana.smoothstep(z_el + 0.0012, z_el - 0.0025, z)
        d[:, 2] += 0.0064 * ch + 0.0015 * lower_lid_w * sm + 0.0011 * lower_roll
        d[:, 1] -= 0.0054 * ch + 0.0012 * lower_roll
        d[:, 0] -= sgn * 0.0014 * ana.gauss2(ax, z, ana.EYE_OUTER_X + 0.003, ana.EYE_OUTER_Z, 0.009, 0.008) * front * sm
        deltas[f"cheekSquint{side_str}"] = d

        # noseSneer: natural subtle nostril wing lift & nasal sidewall crinkle
        d = zeros()
        sn = ana.gauss2(ax, z, 0.014, -0.013, 0.011, 0.012) * front * sm
        d[:, 2] += 0.0042 * sn + 0.0018 * upper_lip_w * sm
        d[:, 0] += sgn * 0.0016 * sn
        d[:, 1] -= 0.0016 * sn
        deltas[f"noseSneer{side_str}"] = d

    # --- 6. Tongue Out ---
    d = zeros()
    if not is_head:
        # Protrude tongue forward through mouth opening & slightly down
        t_tip = ana.smoothstep(-0.032, -0.068, y)
        d[:, 1] -= 0.032 * t_tip
        d[:, 2] -= 0.005 * t_tip
    deltas["tongueOut"] = d

    # --- 7. Dynamic Neck Biomechanics (Contralateral SCM Tendon Tension + Laryngeal Swallow!) ---
    # neckTurnLeft: turning head LEFT tenses the RIGHT (-X) sternocleidomastoid cord & platysma fascia!
    for turn_name, side_mask in [("neckTurnLeft", right_m), ("neckTurnRight", left_m)]:
        d = zeros()
        d[:, 1] -= (0.0036 * scm_belly_b + 0.0038 * scm_sternal_b + 0.0016 * platysma_bands) * side_mask
        d[:, 1] += (0.0020 * carotid_b + 0.0020 * lesser_fossa) * side_mask
        d[:, 0] += sx * (0.0024 * scm_belly_b + 0.0012 * scm_sternal_b) * side_mask
        deltas[turn_name] = d

    # neckSwallow: anatomical laryngeal elevation (thyroid/Adam's apple + hyoid rise ~5.5mm during swallow/speech!)
    d = zeros()
    larynx_move = np.clip(thyroid_peak + 0.75 * thyroid_lamina + 0.65 * cricoid_ring + 0.55 * hyoid_shelf, 0.0, 1.0)
    submental_lift = ana.gauss2(ax, z, 0.0, -0.088, 0.022, 0.010) * neck_front
    d[:, 2] += 0.0056 * larynx_move + 0.0022 * submental_lift
    d[:, 1] -= 0.0018 * thyroid_peak + 0.0010 * hyoid_shelf
    d[:, 1] += 0.0012 * submental_lift
    deltas["neckSwallow"] = d

    # =======================================================================
    # C. 15 OCULUS / WEB-SPEECH VISEMES (Composed cleanly from muscle anatomy!)
    #    Ready for phoneme/audio-driven full-duplex lip-sync on web & mobile!
    # =======================================================================
    def compose(**weights):
        out = zeros()
        for k, w in weights.items():
            if k in deltas:
                out += deltas[k] * w
        return out

    deltas["viseme_sil"] = zeros()
    # Calibrated conversational human speech visemes (natural jaw excursion, clean bilabial/labiodental seals,
    # rounded orbicularis O/U rings, subtle unexaggerated E/I/S — zero Muppet jaw flap or rectangular grin!)
    deltas["viseme_PP"]  = compose(mouthClose=0.45, mouthRollUpper=0.36, mouthRollLower=0.38, mouthPressLeft=0.58, mouthPressRight=0.58)
    deltas["viseme_FF"]  = compose(mouthRollLower=0.58, mouthShrugLower=0.26, mouthUpperUpLeft=0.16, mouthUpperUpRight=0.16, jawOpen=0.06)
    deltas["viseme_TH"]  = compose(jawOpen=0.15, mouthLowerDownLeft=0.22, mouthLowerDownRight=0.22, mouthUpperUpLeft=0.14, mouthUpperUpRight=0.14, tongueOut=0.28)
    deltas["viseme_DD"]  = compose(jawOpen=0.17, mouthStretchLeft=0.14, mouthStretchRight=0.14, mouthUpperUpLeft=0.12, mouthUpperUpRight=0.12, mouthLowerDownLeft=0.12, mouthLowerDownRight=0.12)
    deltas["viseme_kk"]  = compose(jawOpen=0.24, mouthStretchLeft=0.12, mouthStretchRight=0.12, mouthLowerDownLeft=0.16, mouthLowerDownRight=0.16)
    deltas["viseme_CH"]  = compose(jawOpen=0.16, mouthFunnel=0.56, mouthPucker=0.24)
    deltas["viseme_SS"]  = compose(jawOpen=0.08, mouthStretchLeft=0.24, mouthStretchRight=0.24, mouthUpperUpLeft=0.14, mouthUpperUpRight=0.14, mouthLowerDownLeft=0.14, mouthLowerDownRight=0.14)
    deltas["viseme_nn"]  = compose(jawOpen=0.16, mouthUpperUpLeft=0.10, mouthUpperUpRight=0.10, mouthLowerDownLeft=0.12, mouthLowerDownRight=0.12)
    deltas["viseme_RR"]  = compose(jawOpen=0.18, mouthFunnel=0.34, mouthPucker=0.26)
    deltas["viseme_aa"]  = compose(jawOpen=0.52, mouthLowerDownLeft=0.26, mouthLowerDownRight=0.26, mouthUpperUpLeft=0.12, mouthUpperUpRight=0.12)
    deltas["viseme_E"]   = compose(jawOpen=0.30, mouthSmileLeft=0.16, mouthSmileRight=0.16, mouthStretchLeft=0.22, mouthStretchRight=0.22, mouthUpperUpLeft=0.08, mouthUpperUpRight=0.08)
    deltas["viseme_I"]   = compose(jawOpen=0.16, mouthSmileLeft=0.22, mouthSmileRight=0.22, mouthStretchLeft=0.30, mouthStretchRight=0.30, mouthUpperUpLeft=0.10, mouthUpperUpRight=0.10)
    deltas["viseme_O"]   = compose(jawOpen=0.40, mouthFunnel=0.68, mouthPucker=0.32)
    deltas["viseme_U"]   = compose(jawOpen=0.16, mouthPucker=0.74, mouthFunnel=0.38)

    return deltas


def _oral_follow_appearance(pts, head_pts, head_deltas, head_outer):
    """
    Appearance morphs for the teeth and tongue, fitted to what each morph does to the face they sit in.

    The skin just above the upper lip lies on the maxilla and the skin just below the lower lip on the
    mandible. Whatever a morph does to those two strips, the dental arches behind them do too: they
    move forward or back by the same amount and widen or narrow by the same factor; vertically they
    follow the lip line. Both arches and the tongue take the same fitted move, so the bite never
    opens or shifts sideways, and it holds for every appearance morph however its shape is produced.
    """
    x, y, z = head_pts[:, 0], head_pts[:, 1], head_pts[:, 2]
    front = (y < -0.045) & (head_outer > 0.5)
    above = (z > ana.MOUTH_Z + 0.006) & (z < ana.MOUTH_Z + 0.010)
    below = (z < ana.MOUTH_Z - 0.012) & (z > ana.MOUTH_Z - 0.024)
    lip_line = front & (np.abs(z - ana.MOUTH_Z) > 0.0005) & (np.abs(z - ana.MOUTH_Z) < 0.006) & (np.abs(x) < 0.012)
    out = {}
    strips = [front & band for band in (above, below)]
    centres = [strip & (np.abs(x) < 0.012) for strip in strips]
    sides = [strip & (np.abs(x) > 0.012) & (np.abs(x) < 0.032) for strip in strips]
    if not all(np.any(m) for m in centres + sides) or not np.any(lip_line):
        return out
    for key, d in head_deltas.items():
        if not key.startswith("morph_"):
            continue
        widen = float(np.mean([np.sum(d[m, 0] * x[m]) / np.sum(x[m] * x[m]) for m in sides]))
        delta = np.zeros_like(pts)
        delta[:, 0] = pts[:, 0] * widen
        delta[:, 1] = float(np.mean([d[m, 1].mean() for m in centres]))
        delta[:, 2] = d[lip_line, 2].mean()
        out[key] = delta
    return out


def _keep_skin_off_teeth(head_pts, head_normals, head_deltas, head_outer, teeth_obj, role, skin_fixes, margin=0.002):
    """
    Stop expressions from pushing the lips and the skin around them through the teeth and gums.

    Lip rolls and presses (and the P / B / M / F visemes built from them) slide a lip and the fold next
    to it straight back, further than the few millimetres of flesh that lie over the gum there. Every
    such key is posed at several strengths next to the dental arch (`role`: "teeth_upper" or
    "teeth_lower") in the same pose, also with the jaw part-open and on the masculine face, since that
    is how the keys get used. Skin that ends up inside the arch, or closer to it than it is at rest
    (and than `margin`), is moved back out in front of it by shortening the key's delta.
    Edits `head_deltas` in place and adds what it changed to `skin_fixes` (key -> (N, 3) correction),
    for the meshes that ride on the skin.
    """
    from mathutils.bvhtree import BVHTree

    teeth_pts = _get_base_coords(teeth_obj)
    teeth_deltas = compute_facial_muscle_deltas(teeth_pts, is_head=False, mesh_role=role)
    teeth_deltas.update(_oral_follow_appearance(teeth_pts, head_pts, head_deltas, head_outer))
    polys = [tuple(poly.vertices) for poly in teeth_obj.data.polygons]
    # Lips and chin in front of the arch; for the lower arch also the skin under the chin, which the
    # floor of the mouth swings down toward when the jaw opens
    if role == "teeth_upper":
        y_max, z_lo, z_hi = -0.050, ana.MOUTH_Z - 0.004, ana.MOUTH_Z + 0.034
    else:
        y_max, z_lo, z_hi = -0.028, -0.096, ana.MOUTH_Z + 0.004
    region = np.flatnonzero((head_outer > 0.5) & (head_pts[:, 1] < y_max) & (np.abs(head_pts[:, 0]) < 0.036)
                            & (head_pts[:, 2] > z_lo) & (head_pts[:, 2] < z_hi))
    # Which way is "out": around the lips straight away from a vertical axis inside the dental arch
    # (lip-edge normals point up or down, not out); under the chin along the skin's own normal
    arch_axis_y = -0.045
    radial = np.stack([head_pts[:, 0], head_pts[:, 1] - arch_axis_y, np.zeros(len(head_pts))], axis=1)
    radial /= np.maximum(np.linalg.norm(radial, axis=1, keepdims=True), 1e-9)
    under = np.maximum(ana.smoothstep(-0.066, -0.078, head_pts[:, 2]), ana.smoothstep(-0.056, -0.046, head_pts[:, 1]))[:, None]
    out_dir = radial * (1.0 - under) + head_normals * under
    out_dir /= np.maximum(np.linalg.norm(out_dir, axis=1, keepdims=True), 1e-9)
    no_move = np.zeros_like(teeth_pts)

    def clearance_debt(bvh, p, vi):
        """How far skin vertex vi, now at p, would have to move outward to clear the arch by `margin`."""
        out = Vector(out_dir[vi])
        hit = bvh.ray_cast(p, out, 0.03)
        if hit[0] is not None:
            return hit[3] + margin                          # inside: out through the surface in front of it
        near = bvh.find_nearest(p, margin)
        return margin - near[3] if near[0] is not None else 0.0

    # (what the key is combined with, extra skin offset, extra teeth offset)
    situations = [("alone", np.zeros_like(head_pts), no_move)]
    if "jawOpen" in teeth_deltas:
        situations.append(("jaw part-open", 0.4 * head_deltas["jawOpen"], 0.4 * teeth_deltas["jawOpen"]))
    if "morph_masculine" in head_deltas:
        situations.append(("masculine face", head_deltas["morph_masculine"], teeth_deltas.get("morph_masculine", no_move)))

    fixed = {}
    for name, delta in head_deltas.items():
        if name.startswith("morph_") or float(np.max(np.abs(delta[region]))) < 3e-4:
            continue
        # The lip-sync overdrives lip closure (web/lipsync_align.js), everything else stays within 0..1
        strengths = (0.7, 1.0, 1.4) if name == "viseme_PP" else (0.6, 1.0)
        own = teeth_deltas.get(name, no_move)
        before = delta.copy()
        moved = set()
        for combined_with, skin_extra, teeth_extra in situations:
            if combined_with == "jaw part-open" and name.startswith("jaw"):
                continue
            start_bvh = BVHTree.FromPolygons([tuple(q) for q in teeth_pts + teeth_extra], polys)
            start_debt = {vi: clearance_debt(start_bvh, Vector(head_pts[vi] + skin_extra[vi]), vi) for vi in region}
            for w in strengths:
                bvh = BVHTree.FromPolygons([tuple(q) for q in teeth_pts + teeth_extra + w * own], polys)
                for vi in region:
                    debt = clearance_debt(bvh, Vector(head_pts[vi] + skin_extra[vi] + w * delta[vi]), vi)
                    if debt - start_debt[vi] > 1e-5:
                        delta[vi] += out_dir[vi] * ((debt - start_debt[vi]) / w)
                        moved.add(vi)
        if moved:
            fixed[name] = len(moved)
            skin_fixes[name] = skin_fixes.get(name, 0.0) + (delta - before)
    if fixed:
        print(f"  Avatar_Head: kept skin off {teeth_obj.name} in", ", ".join(f"{k} ({n})" for k, n in fixed.items()))


def _stop_lips_crossing(head_pts, head_deltas, squash=0.55, overlap=0.0004):
    """
    Lip presses and rolls close a mouth that is already closed: each lip travels several millimetres
    toward the other as a block, so the two surfaces pass through each other and the one behind shows
    through the one in front in patches. Here a lip is squashed against the line where the two meet
    instead: no point of it may travel more than `squash` of its distance to that line (or `overlap`,
    right at the line), so the lip gets thinner but keeps its order top to bottom and never crosses its
    partner. The mouth lining just inside each lip obeys the same limit. Edits `head_deltas` in place.
    """
    ax = np.abs(head_pts[:, 0])
    z = head_pts[:, 2]
    _, z_meet, _ = ana.mouth_lip_bounds(np.minimum(ax, ana.MOUTH_HALF_W))
    lips = (ax < ana.MOUTH_HALF_W + 0.002) & (head_pts[:, 1] < -0.060) & (np.abs(z - z_meet) < 0.014)
    lower, upper = lips & (z < z_meet), lips & (z >= z_meet)
    room = np.maximum(squash * np.abs(z_meet - z), overlap)
    # (key, strongest weight it is driven at: the lip-sync overdrives lip closure, see web/lipsync_align.js)
    for name, max_weight in (("mouthRollUpper", 1.0), ("mouthRollLower", 1.0), ("mouthPressLeft", 1.0),
                             ("mouthPressRight", 1.0), ("viseme_PP", 1.4)):
        delta = head_deltas.get(name)
        if delta is None:
            continue
        delta[lower, 2] = np.minimum(delta[lower, 2], room[lower] / max_weight)
        delta[upper, 2] = np.maximum(delta[upper, 2], -room[upper] / max_weight)


def _follow_skin_fixes(pts, deltas, head_pts, skin_fixes):
    """
    Beard meshes take their deltas from the same formulas as the skin under them; where
    _keep_skin_off_teeth changed the skin afterwards they have to move with it, or the skin closes
    over them. Each vertex takes the correction of the nearest skin vertices. Edits `deltas` in place.
    """
    from mathutils.kdtree import KDTree

    touched = np.flatnonzero(np.any([np.any(np.abs(fix) > 1e-7, axis=1) for fix in skin_fixes.values()], axis=0))
    if not len(touched):
        return
    # Skin around the corrected patch too, so the correction fades out the way it does on the skin
    lo, hi = head_pts[touched].min(axis=0) - 0.012, head_pts[touched].max(axis=0) + 0.012
    nearby = np.flatnonzero(np.all((head_pts > lo) & (head_pts < hi), axis=1))
    tree = KDTree(len(nearby))
    for k, vi in enumerate(nearby):
        tree.insert(Vector(head_pts[vi]), k)
    tree.balance()
    for vi, p in enumerate(pts):
        found = tree.find_n(Vector(p), 3)
        if not found or found[0][2] > 0.008:
            continue
        weights = np.array([1.0 / (dist + 1e-4) for _, _, dist in found])
        weights /= weights.sum()
        idx = nearby[[k for _, k, _ in found]]
        for name, fix in skin_fixes.items():
            if name in deltas:
                deltas[name][vi] += weights @ fix[idx]


def build_all_blendshapes():
    head = bpy.data.objects.get("Avatar_Head")
    if not head:
        raise RuntimeError("Avatar_Head not found. Run build_head_mesh.py first.")

    # Clear existing shape keys cleanly on target meshes
    sync_targets = [
        ("Avatar_Head", True, "head"),
        ("Avatar_Ear_L", True, "ear"),
        ("Avatar_Ear_R", True, "ear"),
        ("Avatar_Eyebrows", True, "brows"),
        ("Avatar_Eyelashes", True, "lashes"),
        ("Avatar_TearLine", True, "tearline"),
        ("FacialHair_Beard_Trimmed", True, "head"),
        ("FacialHair_Beard_Goatee", True, "head"),
        ("FacialHair_Beard_Stubble", True, "head"),
        ("Avatar_Teeth_Upper", False, "teeth_upper"),
        ("Avatar_Teeth_Lower", False, "teeth_lower"),
        ("Avatar_Tongue", False, "tongue"),
        *[(g_name, True, "garment") for g_name in ana.GARMENT_OBJECT_NAMES],
    ]

    head_fit = None  # (base points, morph deltas, outer-skin mask) of Avatar_Head, for the oral meshes
    skin_fixes = {}  # what _keep_skin_off_teeth changed on Avatar_Head, for the beard meshes
    for obj_name, is_head_like, role in sync_targets:
        obj = bpy.data.objects.get(obj_name)
        if not obj or obj.type != 'MESH':
            continue
        if obj.data.shape_keys:
            obj.shape_key_clear()

        base_pts = _get_base_coords(obj)
        # Build exact polygon-based outer_safe_mask for Avatar_Head (0.0 strictly on inner oral cavity
        # material_index==1 and inner eye conjunctiva socket material_index==2 vertices -> zero cliff/clip artifacts!)
        outer_safe = None
        if obj_name == "Avatar_Head":
            outer_safe = np.ones(len(base_pts), dtype=np.float64)
            inner_only = set()
            outer_used = set()
            for poly in obj.data.polygons:
                if poly.material_index in (1, 2):
                    inner_only.update(poly.vertices)
                else:
                    outer_used.update(poly.vertices)
            for vi in (inner_only - outer_used):
                outer_safe[vi] = 0.0

        if obj_name.startswith("FacialHair_Beard_"):
            # Evaluate beard morph deltas at each vertex's EXACT nearest skin point on Avatar_Head
            # so beard/stubble stays locked to chin & lips (<0.2mm drift!) during EVERY expression/viseme!
            sample_pts = np.empty_like(base_pts)
            for vi in range(len(base_pts)):
                ok, loc, _, _ = head.closest_point_on_mesh(Vector(base_pts[vi]))
                sample_pts[vi] = (loc.x, loc.y, loc.z) if ok else base_pts[vi]
            deltas = compute_facial_muscle_deltas(sample_pts, is_head=True, mesh_role="head")
        elif obj_name == ana.GARMENT_STYLES["turtleneck"]:
            # The part on the neck moves with the skin under it in every shape (head turns pull tendons
            # up under it, swallowing lifts the larynx, the male neck is thicker); the part on the
            # chest behaves like any other garment. Blended by height across the base of the neck.
            deltas = compute_facial_muscle_deltas(base_pts, is_head=True, mesh_role="garment")
            sample_pts = np.empty_like(base_pts)
            for vi in range(len(base_pts)):
                ok, loc, _, _ = head.closest_point_on_mesh(Vector(base_pts[vi]))
                sample_pts[vi] = (loc.x, loc.y, loc.z) if ok else base_pts[vi]
            on_neck = ana.smoothstep(ana.NECK_BASE_Z - 0.014, ana.NECK_BASE_Z + 0.008, base_pts[:, 2])[:, None]
            for key, skin_delta in compute_facial_muscle_deltas(sample_pts, is_head=True, mesh_role="head").items():
                deltas[key] = deltas.get(key, 0.0) * (1.0 - on_neck) + skin_delta * on_neck
        elif obj_name == "Avatar_Eyebrows":
            deltas = compute_facial_muscle_deltas(base_pts, is_head=True, mesh_role="head")
            # Dedicated Masculine Eyebrow Sculpt: transform thin high-arched feminine brows into
            # thicker (+55%), lower (-3.6mm), straighter (flattened arch!), fuller masculine brows
            # ray-cast flush onto the exact morphed masculine supraorbital brow ridge!
            kb_head_masc = head.data.shape_keys.key_blocks.get("morph_masculine")
            if kb_head_masc is not None:
                prev_v = kb_head_masc.value
                kb_head_masc.value = 1.0
                bpy.context.view_layer.update()
                deps = bpy.context.evaluated_depsgraph_get()
                head_eval_m = head.evaluated_get(deps)
                bm_d = np.zeros_like(base_pts)
                for vi in range(len(base_pts)):
                    px, py, pz = base_pts[vi]
                    sgn = 1.0 if px >= 0.0 else -1.0
                    ax_b = abs(px)
                    t_b = float(np.clip((ax_b - 0.0128) / 0.0418, 0.0, 1.0))
                    # Original feminine centerline & half-height from build_head_mesh.py
                    bz_fem = 0.0372 + 0.0056 * math.sin(math.pi * (t_b ** 0.70)) - 0.0022 * (t_b ** 2.4)
                    half_h_fem = 0.0036 * (1.0 - 0.62 * (t_b ** 1.38)) * (0.86 + 0.14 * math.sin(math.pi * min(t_b * 1.4, 0.95)))
                    tv_rel = float(np.clip((pz - bz_fem) / max(half_h_fem, 1e-5), -1.2, 1.2))
                    # Handsome straighter, lower, fuller masculine eyebrow centerline & full balanced tail!
                    bz_masc = 0.0352 + 0.0022 * math.sin(math.pi * (t_b ** 0.80)) - 0.0010 * (t_b ** 2.0)
                    half_h_masc = 0.0058 * (1.0 - 0.22 * (t_b ** 1.55)) * (0.90 + 0.10 * math.sin(math.pi * min(t_b * 1.3, 0.95)))
                    # Extend medial head slightly closer to glabella (-1.8mm) & outer tail slightly fuller (+1.5mm)
                    ax_new = ax_b - 0.0018 * (1.0 - t_b) + 0.0015 * (t_b ** 1.4)
                    z_new = bz_masc + tv_rel * half_h_masc
                    x_new = sgn * ax_new
                    # Flush surface clearance matched cleanly to morphed masculine brow bone
                    edge_lift = math.sin(math.pi * float(np.clip(0.5 + 0.5 * tv_rel, 0.0, 1.0))) * (math.sin(math.pi * t_b) ** 0.45)
                    off_n = 0.00095 + 0.00055 * edge_lift
                    ok, loc, norm, _ = head_eval_m.ray_cast(Vector((x_new, -0.25, z_new)), Vector((0.0, 1.0, 0.0)))
                    if ok:
                        p_m = loc + norm.normalized() * off_n
                        bm_d[vi] = np.array([p_m.x - px, p_m.y - py, p_m.z - pz])
                    else:
                        bm_d[vi] = deltas["morph_masculine"][vi]
                deltas["morph_masculine"] = bm_d
                kb_head_masc.value = prev_v
                bpy.context.view_layer.update()
        elif obj_name == "Avatar_Eyelashes":
            # Photorealistic per-lash & flush-tightline closed-eye kinematics:
            # 1. Partition mesh into connected islands (individual lashes <=12 verts; tightline bands >12 verts).
            # 2. Evaluate all facial morphs at each lash's exact ROOT on the eyelid rim so lashes NEVER stretch or detach.
            # 3. On eyeBlinkLeft/Right:
            #    - Compute exact closed-lid margin position using the SAME spherical lid-closure curve as Avatar_Head
            #      (with subtle +0.25mm anterior clearance so roots emerge seamlessly from the closed eyelid crease,
            #      eliminating any gap between tightline and lash shafts!).
            #    - Sculpt natural relaxed closed-eye upper lash sweep: softly descending & sweeping laterally outward
            #      in graceful overlapping wispy crescents (zero stiff vertical comb teeth, zero forward-poking tips!).
            #    - Tuck lower lashes softly underneath the closed upper lash fringe (no colliding double-row spikes!).
            #    - Keep the tightline root bed 100% locked onto the exact closed upper lash root seam!
            # 4. On morph_masculine: subtly trim & relax upper lash length/curl for authentic masculine eyes!
            n_v = len(base_pts)
            adj = [[] for _ in range(n_v)]
            for e in obj.data.edges:
                a, b = e.vertices[0], e.vertices[1]
                adj[a].append(b)
                adj[b].append(a)
            visited = [False] * n_v
            components = []
            for vi in range(n_v):
                if visited[vi]:
                    continue
                stack = [vi]
                visited[vi] = True
                comp = []
                while stack:
                    cur = stack.pop()
                    comp.append(cur)
                    for nb in adj[cur]:
                        if not visited[nb]:
                            visited[nb] = True
                            stack.append(nb)
                components.append(comp)

            sample_pts = base_pts.copy()
            lash_info = []      # (comp, p_root, is_upper, side_str, sgn, t_eye)
            tightline_comps = []  # (comp, side_str, sgn)
            for comp in components:
                if len(comp) <= 12:
                    # Root is the 2 vertices closest to eyeball/skin (largest Y_bl)
                    comp_sorted = sorted(comp, key=lambda idx: base_pts[idx, 1], reverse=True)
                    p_root = 0.5 * (base_pts[comp_sorted[0]] + base_pts[comp_sorted[1]])
                    for idx in comp:
                        sample_pts[idx] = p_root
                    ax_r = abs(p_root[0])
                    ax_c = float(np.clip(ax_r, ana.EYE_INNER_X, ana.EYE_OUTER_X))
                    zu_r, zl_r, _ = ana.eye_aperture_bounds(ax_c)
                    is_upper = p_root[2] >= 0.5 * (zu_r + zl_r)
                    side_str = "Left" if p_root[0] >= 0.0 else "Right"
                    sgn = +1.0 if p_root[0] >= 0.0 else -1.0
                    t_eye = (ax_c - ana.EYE_INNER_X) / max(ana.EYE_OUTER_X - ana.EYE_INNER_X, 1e-6)
                    lash_info.append((comp, p_root, is_upper, side_str, sgn, t_eye))
                else:
                    mean_x = float(np.mean(base_pts[comp, 0]))
                    side_str = "Left" if mean_x >= 0.0 else "Right"
                    sgn = +1.0 if mean_x >= 0.0 else -1.0
                    tightline_comps.append((comp, side_str, sgn))

            deltas = compute_facial_muscle_deltas(sample_pts, is_head=True, mesh_role="lashes")

            def closed_lid_point(ax_val, sgn, is_upper, r_clear):
                """Exact closed eyelid margin coordinate matched 1:1 to Avatar_Head's eyeBlink curve."""
                eye_c = np.array([sgn * ana.EYE_CENTER_X, ana.EYE_CENTER_Y, ana.EYE_CENTER_Z])
                ax_c = float(np.clip(ax_val, ana.EYE_INNER_X, ana.EYE_OUTER_X))
                zu_r, zl_r, _ = ana.eye_aperture_bounds(ax_c)
                mid_z = 0.5 * (float(zu_r) + float(zl_r))
                gap_r = max(float(zu_r) - float(zl_r), 0.0)
                eye_x_w_r = float(
                    ana.smoothstep(ana.EYE_INNER_X - 0.005, ana.EYE_INNER_X + 0.0025, ax_val)
                    * ana.smoothstep(ana.EYE_OUTER_X + 0.006, ana.EYE_OUTER_X - 0.0025, ax_val)
                )
                if is_upper:
                    # Match Avatar_Head's upper lid rim closure cleanly across inner/outer corners
                    lid_w = eye_x_w_r * float(ana.smoothstep(mid_z - 0.0004, mid_z + 0.0018, float(zu_r)))
                    new_z = float(zu_r) - (gap_r * 0.87 + 0.0005) * lid_w
                else:
                    lid_w = eye_x_w_r * float(ana.smoothstep(mid_z + 0.0004, mid_z - 0.0018, float(zl_r)))
                    new_z = float(zl_r) + (gap_r * 0.17) * lid_w
                dx_c = sgn * ax_val - eye_c[0]
                dz_c = new_z - eye_c[2]
                rad_sq = max(r_clear * r_clear - dx_c * dx_c - dz_c * dz_c, 1e-6)
                new_y = eye_c[1] - math.sqrt(rad_sq)
                return np.array([sgn * ax_val, new_y, new_z])

            # Extract exact per-vertex UV v-coordinate (true arc-length station s in [0..1])
            # so closed lashes bend smoothly along their true ribbon spine with ZERO C-curl chord kinks!
            vert_uv_v = np.zeros(n_v, dtype=np.float64)
            if obj.data.uv_layers.active:
                uv_data = obj.data.uv_layers.active.data
                for poly in obj.data.polygons:
                    for li in poly.loop_indices:
                        vi_l = obj.data.loops[li].vertex_index
                        vert_uv_v[vi_l] = float(uv_data[li].uv[1])

            # A. Lock tightline root bed flush onto the exact closed upper lid margin (zero protruding black bar!)
            for comp, side_str, sgn in tightline_comps:
                blk = deltas[f"eyeBlink{side_str}"]
                for idx in comp:
                    p_v = base_pts[idx]
                    ax_v = abs(p_v[0])
                    ax_c = float(np.clip(ax_v, ana.EYE_INNER_X, ana.EYE_OUTER_X))
                    zu_v, _, _ = ana.eye_aperture_bounds(ax_c)
                    t_v = (ax_c - ana.EYE_INNER_X) / max(ana.EYE_OUTER_X - ana.EYE_INNER_X, 1e-6)
                    dz_local = p_v[2] - float(zu_v)
                    inner_clr = 0.00035 * float(ana.smoothstep(0.38, 0.06, t_v))
                    p_cl = closed_lid_point(ax_v, sgn, is_upper=True, r_clear=ana.EYE_RADIUS + 0.00265 + inner_clr)
                    p_cl[2] += 0.00038
                    target_p = p_cl + np.array([0.0, -0.00010 if dz_local > 0.0 else +0.00010, dz_local * 0.25])
                    blk[idx] = target_p - p_v

            # B. Sculpt natural, relaxed, outward-sweeping closed-eye lash fringe + tucked lower lashes
            #    AND a real-time 3D Mascara Glam Length/Volume/C-Curl morph (`morph_lash_glam`)!
            masc_d = deltas["morph_masculine"]
            glam_d = np.zeros_like(base_pts)
            deltas["morph_lash_glam"] = glam_d
            for comp, side_str, sgn in tightline_comps:
                for idx in comp:
                    glam_d[idx] = np.array([0.0, -0.00016, +0.00020])
                    masc_d[idx] += np.array([0.0, +0.00010, 0.0])
            for comp, p_root, is_upper, side_str, sgn, t_eye in lash_info:
                ax_r = abs(p_root[0])
                blk = deltas[f"eyeBlink{side_str}"]

                # Group this lash's vertices by exact UV v-station -> true spine midpoints & pure ribbon width!
                stations = {}
                for idx in comp:
                    sk_v = round(float(vert_uv_v[idx]), 2)
                    stations.setdefault(sk_v, []).append(idx)
                sorted_s = sorted(stations.keys())
                station_mids = {sv: np.mean(base_pts[stations[sv]], axis=0) for sv in sorted_s}
                p_root_exact = station_mids[sorted_s[0]]
                p_tip_exact  = station_mids[sorted_s[-1]]

                # Compute true arc-length L_lash along the lash spine (not straight chord distance!)
                L_lash = 0.0
                for k_s in range(len(sorted_s) - 1):
                    L_lash += float(np.linalg.norm(station_mids[sorted_s[k_s + 1]] - station_mids[sorted_s[k_s]]))
                L_lash = max(L_lash, 1e-5)

                if is_upper:
                    zu_r, _, _ = ana.eye_aperture_bounds(float(np.clip(ax_r, ana.EYE_INNER_X, ana.EYE_OUTER_X)))
                    row_z_off = float(np.clip(p_root_exact[2] - float(zu_r), -0.0002, 0.0004))
                    # Seat closed roots cleanly ON the closed upper eyelid crease (zero skin overlap on inner roots!)
                    inner_clr = 0.00048 * float(ana.smoothstep(0.42, 0.06, t_eye))
                    p_root_closed = closed_lid_point(ax_r, sgn, is_upper=True, r_clear=ana.EYE_RADIUS + 0.00282 + inner_clr)
                    p_root_closed[2] += 0.00056 + row_z_off * 0.35

                    orig_fan_x = float(p_tip_exact[0] - p_root_exact[0]) / L_lash
                    outward_sweep = orig_fan_x * 0.80 + sgn * (0.12 + 0.28 * t_eye)
                    cat_wing = 1.0 + 0.32 * float(ana.smoothstep(0.45, 0.92, t_eye))

                    for sv in sorted_s:
                        s = float(np.clip(sv, 0.0, 1.0))
                        p_mid = station_mids[sv]
                        spine_rel = p_mid - p_root_exact
                        dx_cl = outward_sweep * L_lash * (s ** 1.15)
                        # Natural relaxed closed-eye lash crescent: glides smoothly forward & gently down
                        # along the closed lid slope with a soft delicate outward-lifted wispy tip!
                        dy_cl = -L_lash * (0.64 * s + 0.06 * (s ** 1.50))
                        dz_cl = -L_lash * (0.34 * s - 0.16 * (s ** 2.20))
                        for idx in stations[sv]:
                            width_off = base_pts[idx] - p_mid
                            target_p = p_root_closed + np.array([dx_cl, dy_cl, dz_cl]) + width_off
                            blk[idx] = target_p - base_pts[idx]

                            # 3D Mascara Glam Length + Volume + Upward C-Curl (zero root drift at s=0!)
                            glam_ext = 0.42 * cat_wing * (s ** 1.05)
                            glam_curl_z = L_lash * 0.34 * cat_wing * (s ** 1.65)
                            glam_wing_x = sgn * L_lash * 0.18 * float(ana.smoothstep(0.35, 0.95, t_eye)) * (s ** 1.35)
                            glam_d[idx] = (
                                spine_rel * glam_ext
                                + width_off * (0.45 * (0.25 + 0.75 * s))
                                + np.array([glam_wing_x, -L_lash * 0.08 * (s ** 1.2), glam_curl_z])
                            )

                            # On morph_masculine: uniform natural shortening (-32%) along spine WITHOUT extra
                            # downward-Z bias so closed masculine lashes NEVER plunge into the lower eyelid!
                            masc_d[idx] += -spine_rel * 0.32 - width_off * 0.18
                else:
                    # Closed lower lashes: seat cleanly just beneath the closed lid crease pointing softly
                    # forward-downward (NEVER poking UP into the upper eyelid!)
                    p_root_closed = closed_lid_point(ax_r, sgn, is_upper=False, r_clear=ana.EYE_RADIUS + 0.00210)
                    p_root_closed[1] += 0.00030
                    p_root_closed[2] -= 0.00018
                    orig_fan_x = float(p_tip_exact[0] - p_root_exact[0]) / L_lash
                    for sv in sorted_s:
                        s = float(np.clip(sv, 0.0, 1.0))
                        p_mid = station_mids[sv]
                        spine_rel = p_mid - p_root_exact
                        for idx in stations[sv]:
                            width_off = base_pts[idx] - p_mid
                            glam_d[idx] = spine_rel * (0.28 * (s ** 1.05)) + width_off * (0.35 * (0.25 + 0.75 * s))
                            masc_d[idx] += -spine_rel * 0.32 - width_off * 0.18

                            target_p = p_root_closed + np.array([orig_fan_x * 0.55 * L_lash * s, -L_lash * 0.36 * s, -L_lash * 0.18 * s]) + width_off
                            blk[idx] = target_p - base_pts[idx]
        else:
            deltas = compute_facial_muscle_deltas(base_pts, is_head=is_head_like, mesh_role=role, outer_safe_mask=outer_safe)

        if obj_name == "Avatar_Head":
            _stop_lips_crossing(base_pts, deltas)
            head_normals = np.empty(len(base_pts) * 3, dtype=np.float64)
            obj.data.vertices.foreach_get("normal", head_normals)
            head_normals = head_normals.reshape(-1, 3)
            for teeth_name, teeth_role in (("Avatar_Teeth_Upper", "teeth_upper"), ("Avatar_Teeth_Lower", "teeth_lower")):
                teeth_obj = bpy.data.objects.get(teeth_name)
                if teeth_obj is not None:
                    _keep_skin_off_teeth(base_pts, head_normals, deltas, outer_safe, teeth_obj, teeth_role, skin_fixes)
            head_fit = (base_pts, deltas, outer_safe)
        elif obj_name.startswith("FacialHair_Beard_") and head_fit is not None and skin_fixes:
            _follow_skin_fixes(base_pts, deltas, head_fit[0], skin_fixes)
        elif role in ("teeth_upper", "teeth_lower", "tongue") and head_fit is not None:
            # Replaces the hand-set arch scaling: teeth and tongue follow the jaw the face actually has
            deltas.update(_oral_follow_appearance(base_pts, *head_fit))

        _ensure_basis_key(obj)
        added = 0
        for sk_name, delta in deltas.items():
            # For head mesh, create EVERY morph/ARKit/viseme key for a complete unified standard!
            # For secondary meshes (lashes, brows, lower teeth, tongue), add keys that move them (> 0.05mm)
            max_disp = float(np.max(np.abs(delta))) if len(delta) else 0.0
            if obj_name == "Avatar_Head" or max_disp > 5e-5:
                _add_delta_shapekey(obj, sk_name, base_pts, delta)
                added += 1

        print(f"  {obj_name}: built {added} shape keys")

    # Add Blender drivers on secondary meshes so adjusting any shape key on Avatar_Head
    # AUTOMATICALLY drives Eyebrows, Eyelashes, Lower Teeth, and Tongue in real time!
    head_sk = head.data.shape_keys
    for obj_name in (
        "Avatar_Ear_L", "Avatar_Ear_R",
        "Avatar_Eyebrows", "Avatar_Eyelashes", "Avatar_TearLine",
        "FacialHair_Beard_Trimmed", "FacialHair_Beard_Goatee", "FacialHair_Beard_Stubble",
        "Avatar_Teeth_Upper", "Avatar_Teeth_Lower", "Avatar_Tongue", *ana.GARMENT_OBJECT_NAMES,
    ):
        obj = bpy.data.objects.get(obj_name)
        if not obj or not obj.data.shape_keys:
            continue
        for kb in obj.data.shape_keys.key_blocks:
            if kb.name == "Basis" or kb.name not in head_sk.key_blocks:
                continue
            kb.driver_remove("value")
            drv = kb.driver_add("value").driver
            drv.type = 'AVERAGE'
            var = drv.variables.new()
            var.name = "w"
            var.type = 'SINGLE_PROP'
            var.targets[0].id_type = 'KEY'
            var.targets[0].id = head_sk
            var.targets[0].data_path = f'key_blocks["{kb.name}"].value'

    print("All 10 appearance morphs + 52 ARKit muscle blendshapes + 15 Oculus visemes built & synced!")


def build_rig_and_shapes():
    build_armature()
    build_all_blendshapes()


if __name__ == "__main__":
    build_rig_and_shapes()
