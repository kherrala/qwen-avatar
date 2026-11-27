"""
Build the realistic 3D talking-head avatar base geometry (attractive feminine
default), sub-anatomy (eyes, teeth, gums, tongue, delicate ears, arched brows,
curled lashes, 3 configurable hairstyles, configurable 3D facial hair for
masculine presets, minimal bust collar), and portrait studio lighting/camera.
"""
import math
import os
import sys
import bpy
import bmesh
import numpy as np
from mathutils import Vector, Matrix

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

import avatar_anatomy as ana


# ---------------------------------------------------------------------------
# Safe Scene Reset (NEVER calls read_factory_settings, preserves MCP addon!)
# ---------------------------------------------------------------------------
def reset_scene():
    scene = bpy.context.scene
    for obj in list(bpy.data.objects):
        bpy.data.objects.remove(obj, do_unlink=True)
    for col in list(bpy.data.collections):
        bpy.data.collections.remove(col)
    for block_coll in (
        bpy.data.meshes,
        bpy.data.materials,
        bpy.data.lights,
        bpy.data.cameras,
        bpy.data.armatures,
        bpy.data.actions,
        bpy.data.images,
    ):
        for blk in list(block_coll):
            try:
                block_coll.remove(blk, do_unlink=True)
            except Exception:
                pass
    for w in list(bpy.data.worlds):
        if w != scene.world:
            try:
                bpy.data.worlds.remove(w, do_unlink=True)
            except Exception:
                pass

    scene.unit_settings.system = 'METRIC'
    scene.unit_settings.scale_length = 1.0

    try:
        scene.render.engine = 'BLENDER_EEVEE'
    except TypeError:
        scene.render.engine = 'CYCLES'

    scene.render.resolution_x = 1080
    scene.render.resolution_y = 1350
    scene.render.resolution_percentage = 100

    try:
        scene.view_settings.view_transform = 'AgX'
        for look_name in ('AgX - Medium High Contrast', 'AgX - Base Contrast', 'None'):
            try:
                scene.view_settings.look = look_name
                break
            except TypeError:
                continue
    except TypeError:
        pass
    scene.view_settings.exposure = -0.10

    if hasattr(scene, "eevee"):
        ee = scene.eevee
        for attr, val in [("taa_render_samples", 64), ("taa_samples", 32), ("use_raytracing", True)]:
            if hasattr(ee, attr):
                try:
                    setattr(ee, attr, val)
                except Exception:
                    pass


def setup_studio_world_and_lighting():
    scene = bpy.context.scene
    world = bpy.data.worlds.new("Studio_World")
    scene.world = world
    world.use_nodes = True
    nt = world.node_tree
    bg = next((n for n in nt.nodes if n.type == 'BACKGROUND'), None)
    if bg:
        bg.inputs[0].default_value = (0.045, 0.052, 0.068, 1.0)
        bg.inputs[1].default_value = 0.28

    col_studio = bpy.data.collections.new("Studio")
    scene.collection.children.link(col_studio)

    def add_area_light(name, loc, target, energy, color, size, size_y=None):
        ld = bpy.data.lights.new(name, type='AREA')
        ld.energy = energy
        ld.color = color
        ld.shape = 'RECTANGLE' if size_y else 'DISK'
        ld.size = size
        if size_y:
            ld.size_y = size_y
        obj = bpy.data.objects.new(name, ld)
        col_studio.objects.link(obj)
        obj.location = Vector(loc)
        direction = Vector(target) - obj.location
        obj.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()
        return obj

    face_target = (0.0, -0.05, 0.005)
    # Physically calibrated studio beauty lighting for 0.85m distance (no blowout!)
    add_area_light("Key_Light",   (-0.55, -0.88, 0.42), face_target,
                   energy=15.5, color=(1.0, 0.94, 0.88), size=0.70, size_y=0.90)
    add_area_light("Fill_Light",  (0.75, -0.78, 0.10), face_target,
                   energy=5.2, color=(0.84, 0.91, 1.0), size=0.95, size_y=0.95)
    add_area_light("Eye_Catch",   (-0.28, -0.92, 0.28), face_target,
                   energy=3.2, color=(1.0, 0.97, 0.94), size=0.14)
    add_area_light("Rim_Light_R", (0.58, 0.70, 0.44), (0.0, 0.0, 0.04),
                   energy=12.5, color=(0.94, 0.97, 1.0), size=0.45, size_y=0.65)
    add_area_light("Rim_Light_L", (-0.56, 0.65, 0.22), (0.0, 0.0, 0.0),
                   energy=6.0, color=(1.0, 0.93, 0.86), size=0.42)

    # 85mm Beauty Portrait Camera
    cam_data = bpy.data.cameras.new("Portrait_Camera")
    cam_data.lens = 85.0
    cam_data.clip_start = 0.02
    cam_data.clip_end = 50.0
    cam_data.dof.use_dof = True
    cam_data.dof.focus_distance = 0.80
    cam_data.dof.aperture_fstop = 4.0
    cam_obj = bpy.data.objects.new("Portrait_Camera", cam_data)
    col_studio.objects.link(cam_obj)
    cam_obj.location = Vector((0.0, -0.86, -0.012))
    direction = Vector((0.0, -0.04, -0.015)) - cam_obj.location
    cam_obj.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()
    scene.camera = cam_obj
    return col_studio


def ensure_collection(name, parent=None):
    if name in bpy.data.collections:
        return bpy.data.collections[name]
    col = bpy.data.collections.new(name)
    (parent or bpy.context.scene.collection).children.link(col)
    return col


# ---------------------------------------------------------------------------
# 1. Head, Neck & Upper Bust Mesh (Clean Smooth Eyelids + Oral Cavity)
# ---------------------------------------------------------------------------
def build_head_bust_mesh(col_avatar, n_cols=160, n_rows=164):
    angles = ana.theta_grid_nonuniform(n_cols)
    v_vals = np.linspace(0.0, 1.0, n_rows)

    TH, VV = np.meshgrid(angles, v_vals)
    X, Y, Z = ana.evaluate_head_surface(TH, VV)

    # Smoothly align the single mouth-slit grid row `r_mouth` onto the exact curved stomion line zm(x)
    # BEFORE building faces so the mouth slit follows ONE continuous constant-row edge chain
    # (100% eliminates staircase notches, folded triangles & corner spikes during smiles/speech!).
    c_mid = n_cols // 2
    r_mouth = int(np.argmin(np.abs(Z[:, c_mid] - ana.MOUTH_Z)))
    front_row = Y[r_mouth, :] < -0.045
    ax_row = np.abs(X[r_mouth, :])
    _, zm_row, _ = ana.mouth_lip_bounds(np.minimum(ax_row, ana.MOUTH_HALF_W))
    wx_mouth = ana.smoothstep(ana.MOUTH_HALF_W + 0.016, ana.MOUTH_HALF_W - 0.002, ax_row) * front_row.astype(np.float64)
    dz_mouth = (zm_row - Z[r_mouth, :]) * wx_mouth
    row_ids = np.arange(n_rows, dtype=np.float64)[:, None]
    wr_mouth = np.exp(-0.5 * (((row_ids - r_mouth) / 3.8) ** 2))
    Z = Z + wr_mouth * dz_mouth[None, :]

    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")

    verts_grid = [[None] * n_cols for _ in range(n_rows - 1)]
    for r in range(n_rows - 1):
        for c in range(n_cols):
            verts_grid[r][c] = bm.verts.new((float(X[r, c]), float(Y[r, c]), float(Z[r, c])))

    # Create a clean split seam strictly along row `r_mouth` between left & right mouth corners:
    # interior slit columns get separate upper-lip and lower-lip vertices meeting at two shared corner vertices!
    slit_cols = [
        c for c in range(n_cols)
        if Y[r_mouth, c] < -0.055 and abs(X[r_mouth, c]) < (ana.MOUTH_HALF_W - 0.0012)
    ]
    slit_col_set = set(slit_cols)
    verts_mouth_lower = {}
    for c in slit_cols:
        vu = verts_grid[r_mouth][c]
        _, zm_c, _ = ana.mouth_lip_bounds(min(abs(vu.co.x), ana.MOUTH_HALF_W))
        zm_f = float(zm_c)
        vu.co.z = zm_f + 0.00005
        vu.co.y += 0.0003
        verts_mouth_lower[c] = bm.verts.new((vu.co.x, vu.co.y, zm_f - 0.00005))

    crown_v = bm.verts.new((0.0, 0.008, ana.HEAD_TOP_Z))

    u_cols = np.linspace(0.0, 1.0, n_cols + 1)
    v_rows = 0.04 + 0.93 * v_vals

    eye_faces_L = []
    eye_faces_R = []
    nostril_faces_L = []
    nostril_faces_R = []

    for r in range(n_rows - 2):
        for c in range(n_cols):
            cn = (c + 1) % n_cols
            v00 = verts_grid[r][c]
            v01 = verts_grid[r][cn]
            # Row directly BELOW the mouth slit connects to `verts_mouth_lower` along its top edge;
            # Row directly ABOVE (`r == r_mouth`) connects to `verts_grid[r_mouth]` along its bottom edge!
            if r == r_mouth - 1:
                v10 = verts_mouth_lower.get(c, verts_grid[r + 1][c])
                v11 = verts_mouth_lower.get(cn, verts_grid[r + 1][cn])
            else:
                v10 = verts_grid[r + 1][c]
                v11 = verts_grid[r + 1][cn]

            co = (v00.co + v01.co + v11.co + v10.co) * 0.25
            ax = abs(co.x)
            is_front = co.y < -0.045

            # Select strictly inner almond aperture faces so the surrounding boundary ring
            # hugs the smooth almond eyelid contour cleanly!
            in_eye = False
            if is_front and (ana.EYE_INNER_X + 0.0012) < ax < (ana.EYE_OUTER_X - 0.0012):
                zu, zl, _ = ana.eye_aperture_bounds(ax)
                if (float(zl) + 0.0006) < co.z < (float(zu) - 0.0006):
                    in_eye = True

            # Select inner nostril opening faces on underside of nose (preserves solid center columella & alar wings!)
            in_nostril = False
            if is_front and co.y < -0.086 and 0.0024 < ax < 0.0094 and -0.0206 < co.z < -0.0138:
                ndx = (ax - 0.0057) * 0.88 + (co.z + 0.0170) * 0.47
                ndz = -(ax - 0.0057) * 0.47 + (co.z + 0.0170) * 0.88
                if (ndx / 0.0033) ** 2 + (ndz / 0.0022) ** 2 < 1.0:
                    in_nostril = True

            f = bm.faces.new((v00, v01, v11, v10))
            f.smooth = True

            u0, u1 = float(u_cols[c]), float(u_cols[c + 1])
            vr0, vr1 = float(v_rows[r]), float(v_rows[r + 1])
            for loop, uv in zip(f.loops, [(u0, vr0), (u1, vr0), (u1, vr1), (u0, vr1)]):
                loop[uv_layer].uv = uv

            if in_eye:
                (eye_faces_L if co.x > 0 else eye_faces_R).append(f)
            elif in_nostril:
                (nostril_faces_L if co.x > 0 else nostril_faces_R).append(f)

    # Crown cap
    top_r = n_rows - 2
    for c in range(n_cols):
        cn = (c + 1) % n_cols
        f = bm.faces.new((verts_grid[top_r][c], verts_grid[top_r][cn], crown_v))
        f.smooth = True
        u0, u1 = float(u_cols[c]), float(u_cols[c + 1])
        for loop, uv in zip(f.loops, [(u0, float(v_rows[top_r])), (u1, float(v_rows[top_r])), (0.5 * (u0 + u1), 0.99)]):
            loop[uv_layer].uv = uv

    bm.verts.ensure_lookup_table()
    bm.faces.ensure_lookup_table()

    # -----------------------------------------------------------------------
    # Sculpt Smooth Almond Eyelid Margins Wrapping Tightly Over Eyeballs!
    # -----------------------------------------------------------------------
    def carve_eyelid_socket(eye_faces, side_sign):
        if not eye_faces:
            return
        bmesh.ops.delete(bm, geom=eye_faces, context='FACES')
        bm.edges.ensure_lookup_table()

        eye_ctr = Vector((side_sign * ana.EYE_CENTER_X, ana.EYE_CENTER_Y, ana.EYE_CENTER_Z))
        boundary_edges = []
        for e in bm.edges:
            if e.is_boundary:
                mid = 0.5 * (e.verts[0].co + e.verts[1].co)
                if mid.y < -0.045 and mid.z > 0.004 and (mid.x * side_sign > 0.005):
                    boundary_edges.append(e)
        if not boundary_edges:
            return

        # Order boundary vertices around the eye loop and project cleanly onto smooth almond contour
        b_verts = list({v for e in boundary_edges for v in e.verts})
        # First gently smooth tangentially along the boundary loop (eliminates any staircase zig-zags!)
        for _ in range(3):
            new_pos = {}
            for v in b_verts:
                nbrs = [e.other_vert(v) for e in v.link_edges if e.is_boundary]
                if len(nbrs) == 2:
                    new_pos[v] = v.co * 0.50 + (nbrs[0].co + nbrs[1].co) * 0.25
            for v, p in new_pos.items():
                v.co = p

        # Snap boundary loop cleanly onto exact almond curve wrapped tightly over eyeball (+2.2mm lid rim!)
        # Because EYE_INNER_X..EYE_OUTER_X is anatomically matched to EYE_RADIUS, dy stays smoothly in front of
        # EYE_CENTER_Y even right at the inner & outer canthi — eliminating hollow corner voids!
        r_outer_lid = ana.EYE_RADIUS + 0.0022
        for v in b_verts:
            ax = float(np.clip(abs(v.co.x), ana.EYE_INNER_X, ana.EYE_OUTER_X))
            zu, zl, _ = ana.eye_aperture_bounds(ax)
            z_mid = 0.5 * (float(zu) + float(zl))
            # Check inner/outer corner clamping so canthi stay sharp, snug, and cleanly sealed
            t_x = (ax - ana.EYE_INNER_X) / (ana.EYE_OUTER_X - ana.EYE_INNER_X)
            if t_x < 0.07:
                tz = ana.EYE_INNER_Z
                ax = ana.EYE_INNER_X
            elif t_x > 0.93:
                tz = ana.EYE_OUTER_Z
                ax = ana.EYE_OUTER_X
            else:
                tz = float(zu) if v.co.z >= z_mid else float(zl)

            dx = side_sign * ax - eye_ctr.x
            dz = tz - eye_ctr.z
            r_use = max(r_outer_lid, math.hypot(dx, dz) + 0.0005)
            dy_sq = max(r_use * r_use - dx * dx - dz * dz, 1e-6)
            v.co = Vector((side_sign * ax, eye_ctr.y - math.sqrt(dy_sq), tz))

        # Relax the 1-ring outer neighbor vertices gently so lid skin flows seamlessly into the almond rim!
        b_set = set(b_verts)
        ring1 = list({e.other_vert(v) for v in b_verts for e in v.link_edges if e.other_vert(v) not in b_set})
        for v in ring1:
            rel = v.co - eye_ctr
            if rel.length < ana.EYE_RADIUS + 0.0024:
                v.co = eye_ctr + rel.normalized() * (ana.EYE_RADIUS + 0.0025)

        # Extrude 4 smooth inward concentric eyelid & conjunctival socket rings hugging the eyeball tightly,
        # then seal the rear orbital conjunctival cup so ZERO dark gaps or hollow voids can ever show!
        cur_edges = boundary_edges
        ring_specs = [
            # (r_target, dy_back, shrink, mat_idx)
            (ana.EYE_RADIUS + 0.00125, 0.0011, 0.985, 0),  # rounded outer lid margin / grey line (skin)
            (ana.EYE_RADIUS + 0.00028, 0.0026, 0.955, 2),  # wet pink inner palpebral waterline touching sclera!
            (ana.EYE_RADIUS + 0.00060, 0.0068, 0.915, 2),  # conjunctival fornix curving behind eyeball equator
            (ana.EYE_RADIUS + 0.00140, 0.0115, 0.720, 2),  # closed rear orbital tissue cup behind eyeball
        ]
        for r_target, dy_back, shrink, mat_idx in ring_specs:
            res = bmesh.ops.extrude_edge_only(bm, edges=cur_edges)
            new_verts = [g for g in res["geom"] if isinstance(g, bmesh.types.BMVert)]
            new_edges = [g for g in res["geom"] if isinstance(g, bmesh.types.BMEdge)]
            new_faces = [g for g in res["geom"] if isinstance(g, bmesh.types.BMFace)]
            for f in new_faces:
                f.smooth = True
                f.material_index = mat_idx
            for v in new_verts:
                rel = v.co - eye_ctr
                rel.y += dy_back
                rel.x *= shrink
                rel.z *= shrink
                if rel.length > 1e-6:
                    rel = rel.normalized() * r_target
                v.co = eye_ctr + rel
            cur_edges = new_edges

        # Seal the back of the orbital socket cleanly behind the eyeball (100% watertight!)
        try:
            res_cap = bmesh.ops.contextual_create(bm, geom=cur_edges)
            ngons = [f for f in res_cap.get("faces", []) if len(f.verts) > 4]
            if ngons:
                res_tri = bmesh.ops.triangulate(bm, faces=ngons)
                for f in res_tri.get("faces", []):
                    f.smooth = True
                    f.material_index = 2
            for f in res_cap.get("faces", []):
                if f.is_valid:
                    f.smooth = True
                    f.material_index = 2
        except Exception:
            pass

    carve_eyelid_socket(eye_faces_L, +1.0)
    carve_eyelid_socket(eye_faces_R, -1.0)

    # -----------------------------------------------------------------------
    # Carve Real 3D Teardrop Nostrils & Deep Recessed Nasal Cavities (Vestibules)
    # -----------------------------------------------------------------------
    def carve_nostril_cavity(nostril_faces, side_sign):
        if not nostril_faces:
            return
        bmesh.ops.delete(bm, geom=nostril_faces, context='FACES')
        bm.edges.ensure_lookup_table()
        b_edges = []
        for e in bm.edges:
            if e.is_boundary:
                mid = 0.5 * (e.verts[0].co + e.verts[1].co)
                if mid.y < -0.082 and -0.0235 < mid.z < -0.0110 and 0.0008 < (mid.x * side_sign) < 0.0135:
                    b_edges.append(e)
        if not b_edges:
            return

        b_verts = list({v for e in b_edges for v in e.verts})
        # Gently smooth the rim loop into a clean organic teardrop aperture
        for _ in range(2):
            new_pos = {}
            for v in b_verts:
                nbrs = [e.other_vert(v) for e in v.link_edges if e.is_boundary]
                if len(nbrs) == 2:
                    new_pos[v] = v.co * 0.56 + (nbrs[0].co + nbrs[1].co) * 0.22
            for v, p in new_pos.items():
                v.co = p

        # Compute centroid of nostril opening for clean concentric cavity extrusion up & back into nose
        ctr = sum((v.co for v in b_verts), Vector((0.0, 0.0, 0.0))) / max(len(b_verts), 1)
        cur_edges = b_edges
        # 4 inward rings: rounded outer alar skin lip -> dark vestibule -> deep nasal passage -> sealed vault
        cavity_rings = [
            # (dy_back, dz_up, shrink, dx_inward, mat_idx)
            (0.0016, 0.0015, 0.88, -0.0002, 0),  # rounded outer alar rim turning into nostril (skin)
            (0.0036, 0.0034, 0.78, -0.0004, 1),  # dark nasal vestibule entrance (mucosa)
            (0.0052, 0.0046, 0.62, -0.0006, 1),  # deep nasal cavity interior
            (0.0034, 0.0030, 0.34, -0.0004, 1),  # upper inner nasal vault
        ]
        cur_ctr = ctr.copy()
        for dy_b, dz_u, shrink, dx_in, mat_idx in cavity_rings:
            res = bmesh.ops.extrude_edge_only(bm, edges=cur_edges)
            new_verts = [g for g in res["geom"] if isinstance(g, bmesh.types.BMVert)]
            new_edges = [g for g in res["geom"] if isinstance(g, bmesh.types.BMEdge)]
            new_faces = [g for g in res["geom"] if isinstance(g, bmesh.types.BMFace)]
            for f in new_faces:
                f.smooth = True
                f.material_index = mat_idx
            next_ctr = cur_ctr + Vector((side_sign * dx_in, dy_b, dz_u))
            for v in new_verts:
                rel = v.co - cur_ctr
                v.co = next_ctr + Vector((rel.x * shrink, rel.y * shrink, rel.z * shrink))
            cur_ctr = next_ctr
            cur_edges = new_edges

        # Seal inner roof of nasal cavity watertight!
        try:
            res_cap = bmesh.ops.contextual_create(bm, geom=cur_edges)
            ngons = [f for f in res_cap.get("faces", []) if len(f.verts) > 4]
            if ngons:
                res_tri = bmesh.ops.triangulate(bm, faces=ngons)
                for f in res_tri.get("faces", []):
                    f.smooth = True
                    f.material_index = 1
            for f in res_cap.get("faces", []):
                if f.is_valid:
                    f.smooth = True
                    f.material_index = 1
        except Exception:
            pass

    carve_nostril_cavity(nostril_faces_L, +1.0)
    carve_nostril_cavity(nostril_faces_R, -1.0)

    # -----------------------------------------------------------------------
    # Extrude Deep Oral Cavity From the Clean Zero-Staircase Conformal Lip Slit!
    # -----------------------------------------------------------------------
    if slit_cols:
        bm.edges.ensure_lookup_table()
        mouth_b_edges = []
        for e in bm.edges:
            if e.is_boundary:
                mid = 0.5 * (e.verts[0].co + e.verts[1].co)
                if mid.y < -0.050 and -0.052 < mid.z < -0.024 and abs(mid.x) < ana.MOUTH_HALF_W + 0.006:
                    mouth_b_edges.append(e)

        if mouth_b_edges:
            cur_edges = mouth_b_edges
            # Asymmetric anatomical oral vestibule rings: (dy_back, z_exp_upper, z_exp_lower, x_sc)
            # Ring 0: tight wet-dry lip border (keeps skin/lip mat for seamless closed-mouth seal)
            # Ring 1: inner labial mucosa curving UP into upper vestibule & DOWN behind lower lip (clears gums!)
            # Ring 2: deep gingivolabial sulcus BELOW the lower gum root so floor NEVER slices across lower gums!
            # Ring 3: rear pharynx cavity wall
            oral_rings = [
                (0.0022, 0.00008, 0.00008, 0.988),
                (0.0105, 0.0095,  0.0155,  0.955),
                (0.0100, 0.0155,  0.0235,  0.910),
                (0.0200, 0.0170,  0.0210,  0.840),
            ]
            for ring_i, (dy_back, z_exp_up, z_exp_dn, x_sc) in enumerate(oral_rings):
                res = bmesh.ops.extrude_edge_only(bm, edges=cur_edges)
                new_verts = [g for g in res["geom"] if isinstance(g, bmesh.types.BMVert)]
                new_edges = [g for g in res["geom"] if isinstance(g, bmesh.types.BMEdge)]
                new_faces = [g for g in res["geom"] if isinstance(g, bmesh.types.BMFace)]
                for f in new_faces:
                    f.smooth = True
                    # Assign warm moist oral-mucosa material immediately past the wet-dry lip border (ring 1+)
                    # so inner lower/upper lip NEVER renders with the dark matte skin lip-seam texture!
                    if ring_i >= 1:
                        f.material_index = 1
                for v in new_verts:
                    ax_v = min(abs(v.co.x), ana.MOUTH_HALF_W)
                    _, zm, _ = ana.mouth_lip_bounds(ax_v)
                    sign_z = 1.0 if v.co.z >= float(zm) else -1.0
                    # Taper vertical vestibule expansion gently toward mouth corners so cheeks never bulge/clip
                    corner_t = 0.28 + 0.72 * float(ana.smoothstep(ana.MOUTH_HALF_W, 0.006, ax_v))
                    z_exp = (z_exp_up if sign_z > 0.0 else z_exp_dn) * corner_t
                    v.co.y += dy_back
                    v.co.z = float(zm) + sign_z * max(abs(v.co.z - float(zm)), z_exp)
                    v.co.x *= x_sc
                cur_edges = new_edges
            try:
                res_cap = bmesh.ops.contextual_create(bm, geom=cur_edges)
                ngons = [f for f in res_cap.get("faces", []) if len(f.verts) > 4]
                if ngons:
                    res_tri = bmesh.ops.triangulate(bm, faces=ngons)
                    for f in res_tri.get("faces", []):
                        f.material_index = 1
                for f in res_cap.get("faces", []):
                    if f.is_valid:
                        f.material_index = 1
            except Exception:
                pass

    # Smooth outer facial planes gently while preserving crisp sculpted eyelid, nostril & lip pillow contours!
    smooth_verts = []
    for v in bm.verts:
        if v.is_boundary:
            continue
        ax = abs(v.co.x)
        near_lid_rim = (ana.EYE_INNER_X - 0.002 < ax < ana.EYE_OUTER_X + 0.002) and (0.013 < v.co.z < 0.029) and v.co.y < -0.055
        near_nostril = (ax < 0.0125) and (-0.022 < v.co.z < -0.004) and v.co.y < -0.080
        z_lu_s, _, z_ll_s = ana.mouth_lip_bounds(min(ax, ana.MOUTH_HALF_W))
        near_lips = (ax < ana.MOUTH_HALF_W + 0.004) and (float(z_ll_s) - 0.003 < v.co.z < float(z_lu_s) + 0.003) and v.co.y < -0.058
        if not near_lid_rim and not near_nostril and not near_lips:
            smooth_verts.append(v)
    bmesh.ops.smooth_vert(bm, verts=smooth_verts, factor=0.30, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    bmesh.ops.smooth_vert(bm, verts=smooth_verts, factor=0.18, use_axis_x=True, use_axis_y=True, use_axis_z=True)

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)

    mesh = bpy.data.meshes.new("Avatar_Head_Mesh")
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new("Avatar_Head", mesh)
    col_avatar.objects.link(obj)
    sub = obj.modifiers.new("Subsurf", 'SUBSURF')
    sub.levels = 1
    sub.render_levels = 1
    return obj


# ---------------------------------------------------------------------------
# 2. Anatomically Sculpted Realistic 3D Human Ears (Pinna / Auricle)
# ---------------------------------------------------------------------------
def build_ears(col_avatar):
    """
    Build realistic 3D human ears (auricle/pinna) seated cleanly over the cranial auditory recess:
      - Authentic classical human ear proportions (~56mm tall x ~30mm wide, brow-to-nose-base alignment)
      - Rolled 3D outer Helix rim + Crus of Helix curving into the upper concha
      - Recessed Scapha groove & Triangular Fossa
      - Crisp Y-shaped Antihelix (main stem + superior & inferior crura)
      - Deep Concha bowl & recessed external ear canal (meatus) clearing the skull cleanly (ZERO skull poke-through!)
      - Distinct Tragus, Antitragus & Intertragic Notch
      - Soft naturally attached rounded earlobe (zero protruding stub!)
      - Clean planar [0..1]^2 UV coordinates matching dedicated ear_albedo.png & ear_normal.png!
    """
    objs = []

    def ear_outline_radius(ang):
        """
        Return (ry_scale, rz_scale) silhouette in ear-local (y, z)
        where +y = posterior (back of ear), -y = anterior (attached to cheek), +z = up.
        ang = 0 is +y (posterior), pi/2 is +z (top), pi is -y (front/tragus), 3pi/2 is -z (lobe).
        """
        ca, sa = math.cos(ang), math.sin(ang)
        # Smooth continuous blend between anterior & posterior radii (no C1 jump at ca=0!)
        w_pos = ana.smoothstep(-0.25, 0.25, ca)
        ry = 0.0112 * (1.0 - w_pos) + 0.0180 * w_pos
        w_top = ana.smoothstep(-0.25, 0.25, sa)
        rz = 0.0255 * (1.0 - w_top) + 0.0290 * w_top

        # Classic full rounded superior-posterior helix sweep
        top_full = math.exp(-0.5 * (((ang - 0.40 * math.pi) / 0.56) ** 2))
        ry += 0.0020 * top_full
        rz += 0.0014 * top_full

        # Gentle anatomical taper from mid-posterior down into the rounded earlobe
        ang_w = ((ang + math.pi) % (2.0 * math.pi)) - math.pi
        lower_taper = math.exp(-0.5 * (((ang_w + 0.32 * math.pi) / 0.42) ** 2))
        ry -= 0.0042 * lower_taper

        # Soft rounded attached earlobe at bottom-anterior (never pointy or sticking backward!)
        lobe = math.exp(-0.5 * (((ang - 1.48 * math.pi) / 0.36) ** 2))
        rz += 0.0018 * lobe
        ry -= 0.0012 * lobe
        return ry, rz

    def g2(y, z, my, mz, sy, sz):
        dy = (y - my) / sy
        dz = (z - mz) / sz
        return math.exp(-0.5 * (dy * dy + dz * dz))

    def dist_to_polyline(py, pz, pts):
        best_d2 = 1e9
        best_t = 0.0
        n_seg = len(pts) - 1
        for i in range(n_seg):
            ay, az = pts[i]
            by, bz = pts[i + 1]
            vy, vz = by - ay, bz - az
            l2 = vy * vy + vz * vz + 1e-12
            t = max(0.0, min(1.0, ((py - ay) * vy + (pz - az) * vz) / l2))
            cy, cz = ay + t * vy, az + t * vz
            d2 = (py - cy) ** 2 + (pz - cz) ** 2
            if d2 < best_d2:
                best_d2 = d2
                best_t = (i + t) / n_seg
        return math.sqrt(best_d2), best_t

    # Anatomical feature polylines in normalized ear-local (ny, nz) coords:
    # ny in [-1 (front/cheek), +1 (back/helix)], nz in [-1 (earlobe), +1 (top helix)]
    helix_curve = [
        (-0.24,  0.14),  # crus of helix sweeping into upper concha
        (-0.54,  0.46),  # anterior ascending helix root
        (-0.34,  0.80),  # supero-anterior arch
        ( 0.12,  0.94),  # apex of superior helix
        ( 0.66,  0.76),  # supero-posterior curve
        ( 0.88,  0.22),  # mid-posterior helix
        ( 0.72, -0.34),  # lower-posterior helix tail
        ( 0.32, -0.74),  # merges smoothly into rounded earlobe
    ]
    antihelix_stem = [
        ( 0.14, -0.44),  # antitragus junction
        ( 0.40, -0.16),  # lower antihelix ridge
        ( 0.46,  0.18),  # mid antihelix ridge
        ( 0.28,  0.50),  # bifurcation -> superior crus
        ( 0.04,  0.72),  # superior crus top
    ]
    antihelix_inf_crus = [
        ( 0.32,  0.38),  # bifurcation
        (-0.04,  0.48),  # inferior crus curving anteriorly under helix
        (-0.40,  0.42),
    ]
    scapha_curve = [
        (-0.20,  0.74),
        ( 0.34,  0.74),
        ( 0.66,  0.40),
        ( 0.68, -0.02),
        ( 0.52, -0.38),
    ]

    ear_wy_c = 0.0110
    ear_wz_c = 0.0075
    tilt = math.radians(-14.0)
    # Sample the actual reshaped cranial breadth right around the ear margin so ears seat flush!
    _ek_v = np.array([0.00, 0.12, 0.22, 0.30, 0.38, 0.50, 0.64, 0.79, 0.90, 1.00])
    _ek_z = np.array([ana.BUST_BOT_Z, ana.NECK_BASE_Z, -0.090, -0.072, -0.048, -0.014, 0.021, 0.066, 0.106, ana.HEAD_TOP_Z])
    _ear_x_ref = float(abs(ana.evaluate_head_surface(
        np.array([1.36]), np.array([np.interp(ear_wz_c + 0.018, _ek_z, _ek_v)])
    )[0][0]))
    _ear_x_base = max(0.0680, _ear_x_ref - 0.0022)

    for side_name, sx in [("Avatar_Ear_L", +1.0), ("Avatar_Ear_R", -1.0)]:
        nu, nv = 56, 28
        bm = bmesh.new()
        uv_layer = bm.loops.layers.uv.new("UVMap")
        verts = [[None] * nu for _ in range(nv)]

        # Front surface (rv in 0..0.74), rolled outer helix rim (0.74..0.85),
        # back of auricle curving cleanly into mastoid/skull (0.85..1.00)
        for iv in range(nv):
            rv = iv / (nv - 1)
            for iu in range(nu):
                ang = 2.0 * math.pi * iu / nu
                ca, sa = math.cos(ang), math.sin(ang)
                ry, rz = ear_outline_radius(ang)

                if rv <= 0.74:
                    rad = 0.05 + 0.95 * (rv / 0.74)
                    is_back = 0.0
                elif rv <= 0.85:
                    t_rim = (rv - 0.74) / 0.11
                    rad = 1.00 + 0.022 * math.sin(math.pi * t_rim)
                    is_back = 0.5 * t_rim
                else:
                    t_bk = (rv - 0.85) / 0.15
                    rad = 1.00 - 0.64 * (t_bk ** 1.15)
                    is_back = 0.5 + 0.5 * t_bk

                ly = rad * ry * ca
                lz = rad * rz * sa

                ny = ly / 0.0180
                nz = lz / 0.0285

                # Natural backward tilt (~14 degrees)
                ly_t = ly * math.cos(tilt) - lz * math.sin(tilt)
                lz_t = ly * math.sin(tilt) + lz * math.cos(tilt)
                wy = ear_wy_c + ly_t
                wz = ear_wz_c + lz_t

                # Local cranial surface X at this (wy, wz) anchored to the actual reshaped skull breadth!
                x_skull = _ear_x_base - 0.0016 * ((wy - 0.010) / 0.015) + 0.0014 * ((wz - 0.008) / 0.025)

                # 1. Natural auriculocephalic angle (~23 deg): tucked flush anteriorly, ~11mm posterior flare,
                #    tapering neatly inward at the earlobe & upper helix (zero jug-ear or sticking-out lobe!)
                lobe_tuck = ana.smoothstep(-0.30, -0.88, nz)
                top_tuck  = ana.smoothstep(0.45, 0.96, nz)
                base_flare = (0.0012 + 0.0110 * (max(0.0, (ny + 0.55) / 1.55) ** 1.12)) * (1.0 - 0.42 * lobe_tuck - 0.18 * top_tuck)

                ant_clear = ana.smoothstep(-0.75, -0.28, ny)

                # 2. Rolled tubular outer Helix rim + Crus of Helix
                d_hel, t_hel = dist_to_polyline(ny, nz, helix_curve)
                helix_env = (0.55 + 0.45 * math.sin(math.pi * min(t_hel * 1.04, 0.98))) * (1.0 - 0.72 * max(0.0, t_hel - 0.70) / 0.30)
                helix_h = 0.0046 * math.exp(-0.5 * ((d_hel / 0.125) ** 2)) * helix_env * (0.25 + 0.75 * ant_clear)

                # 3. Crisp recessed Scapha groove tucked behind outer helix rim
                d_sca, _ = dist_to_polyline(ny, nz, scapha_curve)
                scapha_d = -0.0034 * math.exp(-0.5 * ((d_sca / 0.125) ** 2))

                # 4. Crisp Y-shaped Antihelix ridge (main stem + superior & inferior crura)
                d_ah1, _ = dist_to_polyline(ny, nz, antihelix_stem)
                d_ah2, _ = dist_to_polyline(ny, nz, antihelix_inf_crus)
                antihelix_h = (
                    0.0042 * math.exp(-0.5 * ((d_ah1 / 0.135) ** 2))
                    + 0.0032 * math.exp(-0.5 * ((d_ah2 / 0.125) ** 2))
                )

                # 5. Triangular Fossa (distinct pocket between superior & inferior crura)
                tri_fossa = -0.0030 * g2(ny, nz, -0.08, 0.56, 0.18, 0.12)

                # 6. Deep Concha Bowl & Recessed External Ear Canal (sits inside cranial ear_recess — zero skull clip!)
                concha_bowl = -0.0056 * g2(ny, nz, -0.08, -0.04, 0.27, 0.30)
                ear_canal   = -0.0058 * g2(ny, nz, -0.32, -0.14, 0.14, 0.15)

                # 7. Distinct Tragus (shielding canal), Antitragus & Intertragic Notch
                tragus     = 0.0042 * g2(ny, nz, -0.58, -0.14, 0.14, 0.16)
                antitragus = 0.0030 * g2(ny, nz,  0.02, -0.42, 0.15, 0.12)
                inter_not  = -0.0028 * g2(ny, nz, -0.26, -0.44, 0.12, 0.10)

                # 8. Soft plump rounded attached Earlobe
                lobe_pad = 0.0024 * g2(ny, nz, -0.06, -0.76, 0.34, 0.22)

                front_relief = (
                    helix_h + scapha_d + antihelix_h + tri_fossa
                    + concha_bowl + ear_canal + tragus + antitragus + inter_not + lobe_pad
                )

                # Posterior shell thickness curving cleanly back into skull
                if rv <= 0.74:
                    lx = base_flare + front_relief
                elif rv <= 0.85:
                    t_rim = (rv - 0.74) / 0.11
                    rim_thick = 0.0034 * ant_clear * (1.0 - 0.45 * lobe_tuck)
                    lx = (base_flare + front_relief * (1.0 - 0.42 * t_rim)) - rim_thick * t_rim
                else:
                    t_bk = (rv - 0.85) / 0.15
                    lx_rim_end = (base_flare + front_relief * 0.58) - 0.0034 * ant_clear * (1.0 - 0.45 * lobe_tuck)
                    lx_skull = -0.0065  # embedded smoothly into mastoid/skull
                    lx = lx_rim_end * (1.0 - t_bk) + lx_skull * (t_bk ** 0.85)

                # Embed anterior attachment margin smoothly into preauricular cheek/temple
                ant_tuck = ana.smoothstep(-0.48, -0.92, ny)
                lx = lx * (1.0 - 0.80 * ant_tuck) - 0.0032 * ant_tuck

                wx = sx * (x_skull + lx)
                verts[iv][iu] = bm.verts.new((wx, wy, wz))

        # Center vertex deep inside the concha bowl / ear canal (well clear of the indented cranial recess!)
        center_v = bm.verts.new((sx * 0.0615, ear_wy_c - 0.0020, ear_wz_c - 0.0015))

        def ear_uv(co):
            dy = co.y - ear_wy_c
            dz = co.z - ear_wz_c
            tilt_inv = -tilt
            ly = dy * math.cos(tilt_inv) - dz * math.sin(tilt_inv)
            lz = dy * math.sin(tilt_inv) + dz * math.cos(tilt_inv)
            u = float(np.clip(0.50 + (ly / 0.043), 0.04, 0.96))
            v = float(np.clip(0.50 + (lz / 0.066), 0.04, 0.96))
            return (u, v)

        for iv in range(nv - 1):
            for iu in range(nu):
                iun = (iu + 1) % nu
                v00, v01, v11, v10 = verts[iv][iu], verts[iv][iun], verts[iv + 1][iun], verts[iv + 1][iu]
                f = bm.faces.new((v00, v01, v11, v10) if sx > 0 else (v00, v10, v11, v01))
                f.smooth = True
                for loop in f.loops:
                    loop[uv_layer].uv = ear_uv(loop.vert.co)
        for iu in range(nu):
            iun = (iu + 1) % nu
            f = bm.faces.new((center_v, verts[0][iun], verts[0][iu]) if sx > 0 else (center_v, verts[0][iu], verts[0][iun]))
            f.smooth = True
            for loop in f.loops:
                loop[uv_layer].uv = ear_uv(loop.vert.co)

        inner_verts = [v for v in bm.verts if not v.is_boundary]
        bmesh.ops.smooth_vert(bm, verts=inner_verts, factor=0.06, use_axis_x=True, use_axis_y=True, use_axis_z=True)

        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        mesh = bpy.data.meshes.new(side_name + "_Mesh")
        bm.to_mesh(mesh)
        bm.free()
        obj = bpy.data.objects.new(side_name, mesh)
        col_avatar.objects.link(obj)
        sub = obj.modifiers.new("Subsurf", 'SUBSURF')
        sub.levels = 1
        sub.render_levels = 1
        objs.append(obj)
    return objs


# ---------------------------------------------------------------------------
# 3. Realistic Dual-Surface Eyeballs (Smooth Sclera+Concave Iris + Convex Optical Cornea Dome)
# ---------------------------------------------------------------------------
def build_eyes(col_avatar):
    eye_objs = []
    PHI_IRIS = 0.54  # Exact anatomical limbus angle (~12.3mm iris diameter on 24mm eyeball!)
    for side, sx in [("L", +1.0), ("R", -1.0)]:
        ctr = Vector((sx * ana.EYE_CENTER_X, ana.EYE_CENTER_Y, ana.EYE_CENTER_Z))
        bm = bmesh.new()
        uv_layer = bm.loops.layers.uv.new("UVMap")
        n_ring = 40
        R = ana.EYE_RADIUS
        # Dense smooth sampling across iris bowl + limbus transition + sclera sphere (ZERO sharp kink!)
        phis_iris = np.linspace(0.025, PHI_IRIS, 14, endpoint=False)
        phis_limb = np.linspace(PHI_IRIS, 0.72, 6, endpoint=False)
        phis_scl  = np.linspace(0.72, math.pi - 0.04, 14)
        phis = np.concatenate([phis_iris, phis_limb, phis_scl])
        n_seg = len(phis)

        ring_verts = []
        for phi in phis:
            r_xy = R * math.sin(phi)
            if phi < PHI_IRIS:
                # Smooth C1-continuous gently concave fibrous iris bowl seated behind the corneal chamber
                # (NO sharp crease at limbus and NO crater dent at pupil -> zero distorted specular rings!)
                t_i = phi / PHI_IRIS
                smooth_bowl = 0.5 * (1.0 + math.cos(math.pi * t_i))  # 1 at center -> 0 at limbus (zero slope at both!)
                y_limb = -R * math.cos(PHI_IRIS)
                y_local = y_limb + 0.00055 * smooth_bowl
            else:
                y_local = -R * math.cos(phi)
            row = []
            for j in range(n_ring):
                th = 2.0 * math.pi * j / n_ring
                row.append(bm.verts.new((r_xy * math.cos(th), y_local, r_xy * math.sin(th))))
            ring_verts.append(row)

        v_front = bm.verts.new((0.0, -R * math.cos(PHI_IRIS) + 0.00055, 0.0))
        v_back = bm.verts.new((0.0, R, 0.0))

        def vert_uv(phi, th):
            # Pixel-exact 1:1 registration: geometric limbus (PHI_IRIS) == texture limbus (r_uv = 0.260)!
            r_uv = (0.260 * (phi / PHI_IRIS)) if phi <= PHI_IRIS else (0.260 + 0.230 * ((phi - PHI_IRIS) / (math.pi - PHI_IRIS)))
            return (0.5 + r_uv * math.cos(th), 0.5 + r_uv * math.sin(th))

        for i in range(n_seg - 1):
            for j in range(n_ring):
                jn = (j + 1) % n_ring
                f = bm.faces.new((ring_verts[i][j], ring_verts[i + 1][j], ring_verts[i + 1][jn], ring_verts[i][jn]))
                f.smooth = True
                th0, th1 = 2.0 * math.pi * j / n_ring, 2.0 * math.pi * jn / n_ring
                for loop, uv in zip(f.loops, [vert_uv(phis[i], th0), vert_uv(phis[i + 1], th0), vert_uv(phis[i + 1], th1), vert_uv(phis[i], th1)]):
                    loop[uv_layer].uv = uv
        for j in range(n_ring):
            jn = (j + 1) % n_ring
            f1 = bm.faces.new((v_front, ring_verts[0][j], ring_verts[0][jn]))
            f1.smooth = True
            th0, th1 = 2.0 * math.pi * j / n_ring, 2.0 * math.pi * jn / n_ring
            for loop, uv in zip(f1.loops, [(0.5, 0.5), vert_uv(phis[0], th0), vert_uv(phis[0], th1)]):
                loop[uv_layer].uv = uv
            f2 = bm.faces.new((v_back, ring_verts[-1][jn], ring_verts[-1][j]))
            f2.smooth = True

        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        mesh = bpy.data.meshes.new(f"Avatar_Eye_{side}_Mesh")
        bm.to_mesh(mesh)
        bm.free()
        eye_obj = bpy.data.objects.new(f"Avatar_Eye_{side}", mesh)
        eye_obj.location = ctr
        col_avatar.objects.link(eye_obj)

        # Outer smooth optical convex Cornea Dome & anterior wet tear film (real ~8mm corneal curvature!)
        # Sits cleanly in front of the concave iris so catchlights reflect off a true smooth convex optical dome!
        bm_c = bmesh.new()
        uv_c = bm_c.loops.layers.uv.new("UVMap")
        phis_c = np.linspace(0.03, 1.05, 22)
        c_rings = []
        R_c = R + 0.00018
        for phi in phis_c:
            # Smooth anatomically raised convex corneal dome peaking +1.20mm in front of the sphere apex
            t_c = min(phi / (PHI_IRIS * 1.15), 1.0)
            dome = 0.00120 * (0.5 * (1.0 + math.cos(math.pi * t_c))) ** 1.35
            r_xy = R_c * math.sin(phi)
            y_local = -(R_c * math.cos(phi) + dome)
            c_rings.append([bm_c.verts.new((r_xy * math.cos(2.0 * math.pi * j / n_ring), y_local, r_xy * math.sin(2.0 * math.pi * j / n_ring))) for j in range(n_ring)])
        vc_front = bm_c.verts.new((0.0, -(R_c + 0.00120), 0.0))

        def cornea_uv(phi, th):
            r_uv = 0.48 * (phi / 1.05)
            return (0.5 + r_uv * math.cos(th), 0.5 + r_uv * math.sin(th))

        for i in range(len(phis_c) - 1):
            for j in range(n_ring):
                jn = (j + 1) % n_ring
                f = bm_c.faces.new((c_rings[i][j], c_rings[i + 1][j], c_rings[i + 1][jn], c_rings[i][jn]))
                f.smooth = True
                th0, th1 = 2.0 * math.pi * j / n_ring, 2.0 * math.pi * jn / n_ring
                for loop, uv in zip(f.loops, [cornea_uv(phis_c[i], th0), cornea_uv(phis_c[i + 1], th0), cornea_uv(phis_c[i + 1], th1), cornea_uv(phis_c[i], th1)]):
                    loop[uv_c].uv = uv
        for j in range(n_ring):
            jn = (j + 1) % n_ring
            f = bm_c.faces.new((vc_front, c_rings[0][j], c_rings[0][jn]))
            f.smooth = True
            th0, th1 = 2.0 * math.pi * j / n_ring, 2.0 * math.pi * jn / n_ring
            for loop, uv in zip(f.loops, [(0.5, 0.5), cornea_uv(phis_c[0], th0), cornea_uv(phis_c[0], th1)]):
                loop[uv_c].uv = uv
        bmesh.ops.recalc_face_normals(bm_c, faces=bm_c.faces)
        c_mesh = bpy.data.meshes.new(f"Avatar_Cornea_{side}_Mesh")
        bm_c.to_mesh(c_mesh)
        bm_c.free()
        cornea_obj = bpy.data.objects.new(f"Avatar_Cornea_{side}", c_mesh)
        cornea_obj.parent = eye_obj
        # Visible & exported! Pure optical specular-only glass cornea (zero milkiness over pupil!)
        cornea_obj.hide_viewport = False
        cornea_obj.hide_render = False
        col_avatar.objects.link(cornea_obj)
        eye_objs.append((eye_obj, cornea_obj))
    return eye_objs


# ---------------------------------------------------------------------------
# 3B. Photorealistic Eye Corner & Connective Tissue Anatomy:
#     Lacrimal Caruncle + Plica Semilunaris + Lateral Canthal Conjunctiva + Tear Meniscus
# ---------------------------------------------------------------------------
def build_eye_anatomy(col_avatar):
    # 1. Sculpted anatomical pink connective tissue bridging eyeballs to sockets in BOTH canthi:
    #    - Medial Lacrimal Caruncle (fleshy pink triangular cushion filling inner tear lake)
    #    - Medial Plica Semilunaris (crescent conjunctival fold hugging medial sclera from upper to lower lid)
    #    - Lateral Canthal Conjunctival Bed (curved pink mucosal tissue sealing outer eye corner flush onto sclera)
    bm_c = bmesh.new()
    for sx in (+1.0, -1.0):
        eye_ctr = Vector((sx * ana.EYE_CENTER_X, ana.EYE_CENTER_Y, ana.EYE_CENTER_Z))

        # (a) Medial Lacrimal Caruncle — soft fleshy teardrop cushion filling inner canthus lake snugly
        ax_c = ana.EYE_INNER_X + 0.0010
        dx_c = sx * ax_c - eye_ctr.x
        dz_c = ana.EYE_INNER_Z - eye_ctr.z
        r_car = max(ana.EYE_RADIUS + 0.00040, math.hypot(dx_c, dz_c) + 0.0004)
        dy_c = -math.sqrt(max(r_car * r_car - dx_c * dx_c - dz_c * dz_c, 1e-6))
        c_pos = eye_ctr + Vector((dx_c, dy_c + 0.0001, dz_c))
        res_car = bmesh.ops.create_uvsphere(bm_c, u_segments=16, v_segments=12, radius=1.0)
        for v in res_car["verts"]:
            # Teardrop taper toward medial canthus corner so it nests flush inside the inner V-angle
            taper_x = 1.0 - 0.32 * max(0.0, -sx * v.co.x)
            p_loc = Vector((
                v.co.x * 0.0020,
                v.co.y * 0.0018,
                v.co.z * 0.0016 * taper_x,
            )) + c_pos
            # Keep posterior surface tucked cleanly against eyeball curvature
            rel_e = p_loc - eye_ctr
            if rel_e.length < ana.EYE_RADIUS + 0.00012:
                p_loc = eye_ctr + rel_e.normalized() * (ana.EYE_RADIUS + 0.00012)
            v.co = p_loc

        # Helper: curved spherical-hugging conjunctival tissue crescent (connects canthus lid fold -> sclera!)
        def add_canthal_conjunctiva_fold(t_start, t_end, is_medial):
            nu_f, nv_f = 12, 10
            grid = [[None] * nu_f for _ in range(nv_f)]
            for iu in range(nu_f):
                fu = iu / (nu_f - 1)  # 0 = deep corner tip -> 1 = sclera contact edge
                t_eye = t_start + (t_end - t_start) * fu
                ax = ana.EYE_INNER_X + t_eye * (ana.EYE_OUTER_X - ana.EYE_INNER_X)
                zu, zl, _ = ana.eye_aperture_bounds(float(np.clip(ax, ana.EYE_INNER_X, ana.EYE_OUTER_X)))
                # Extend slightly above/below visible aperture so upper & lower lids overlap tissue with ZERO gap!
                z_lo_f = float(zl) - 0.0012
                z_hi_f = float(zu) + 0.0012
                # Smooth fleshy thickness: plump in corner & plica ridge, feathering cleanly under sclera at fu=1!
                bulge = (0.00070 if is_medial else 0.00048) * math.sin(math.pi * min(fu * 0.90 + 0.05, 1.0))
                # Feather tip gently inward (-0.15mm) right at fu=1 so the edge melts smoothly into the sclera!
                r_surf = ana.EYE_RADIUS + 0.00014 + bulge * (1.0 - 0.72 * fu) - 0.00028 * (fu ** 3.0)
                for iv in range(nv_f):
                    fv = iv / (nv_f - 1)
                    z_v = z_lo_f + (z_hi_f - z_lo_f) * fv
                    # Crescent arch: medial plica curves concavely toward iris; lateral fold curves symmetrically
                    z_n = (fv - 0.5) * 2.0  # -1..+1
                    crescent_x = (0.0010 if is_medial else -0.0009) * (z_n * z_n) * fu
                    x_v = sx * (ax + crescent_x)
                    dx = x_v - eye_ctr.x
                    dz = z_v - eye_ctr.z
                    # Wrap smoothly around sphere; if outside sphere radius in extreme corner, tuck cleanly behind corner lid
                    r_eff = max(r_surf, math.hypot(dx, dz) + 0.0002)
                    dy = -math.sqrt(max(r_eff * r_eff - dx * dx - dz * dz, 1e-6))
                    # Push extreme corner edge (fu=0) gently backward so it seats seamlessly inside eyelid commissure
                    dy_tuck = (1.0 - fu) * 0.0010
                    grid[iv][iu] = bm_c.verts.new(eye_ctr + Vector((dx, dy + dy_tuck, dz)))

            for iv in range(nv_f - 1):
                for iu in range(nu_f - 1):
                    v00, v01 = grid[iv][iu], grid[iv][iu + 1]
                    v11, v10 = grid[iv + 1][iu + 1], grid[iv + 1][iu]
                    flip = (sx < 0) ^ (not is_medial)
                    f = bm_c.faces.new((v00, v01, v11, v10) if not flip else (v00, v10, v11, v01))
                    f.smooth = True

        # (b) Medial Plica Semilunaris (compact anatomical ~3mm crescent leaving crisp white sclera beside iris!)
        add_canthal_conjunctiva_fold(-0.02, 0.115, is_medial=True)
        # (c) Lateral Canthal Conjunctival Bed (compact outer corner seal behind lateral canthus!)
        add_canthal_conjunctiva_fold(1.02, 0.905, is_medial=False)

    for f in bm_c.faces:
        f.smooth = True
    bmesh.ops.recalc_face_normals(bm_c, faces=bm_c.faces)
    mesh_c = bpy.data.meshes.new("Avatar_Caruncles_Mesh")
    bm_c.to_mesh(mesh_c)
    bm_c.free()
    caruncle_obj = bpy.data.objects.new("Avatar_Caruncles", mesh_c)
    col_avatar.objects.link(caruncle_obj)

    # 2. Delicate glossy wet lower-eyelid Tear-Line Meniscus hugging snugly between lower lid waterline & sclera!
    bm_t = bmesh.new()
    n_seg, n_rad = 24, 8
    for sx in (+1.0, -1.0):
        eye_ctr = Vector((sx * ana.EYE_CENTER_X, ana.EYE_CENTER_Y, ana.EYE_CENTER_Z))
        rings = []
        for i in range(n_seg):
            t = 0.05 + 0.90 * (i / (n_seg - 1))
            ax = ana.EYE_INNER_X + t * (ana.EYE_OUTER_X - ana.EYE_INNER_X)
            _, zl, _ = ana.eye_aperture_bounds(ax)
            r_lid = ana.EYE_RADIUS + 0.00055
            dx = sx * ax - eye_ctr.x
            dz = float(zl) + 0.00018 - eye_ctr.z
            r_eff = max(r_lid, math.hypot(dx, dz) + 0.0003)
            dy = -math.sqrt(max(r_eff * r_eff - dx * dx - dz * dz, 1e-6))
            ctr_p = eye_ctr + Vector((dx, dy - 0.00020, dz))
            rad_tube = 0.00046 * (0.40 + 0.60 * math.sin(math.pi * t))
            ring = []
            for j in range(n_rad):
                ang = 2.0 * math.pi * j / n_rad
                ring.append(bm_t.verts.new(ctr_p + Vector((0.0, math.cos(ang) * rad_tube * 0.85, math.sin(ang) * rad_tube))))
            rings.append(ring)
        for i in range(n_seg - 1):
            for j in range(n_rad):
                jn = (j + 1) % n_rad
                f = bm_t.faces.new((rings[i][j], rings[i + 1][j], rings[i + 1][jn], rings[i][jn]))
                f.smooth = True
    bmesh.ops.recalc_face_normals(bm_t, faces=bm_t.faces)
    mesh_t = bpy.data.meshes.new("Avatar_TearLine_Mesh")
    bm_t.to_mesh(mesh_t)
    bm_t.free()
    tear_obj = bpy.data.objects.new("Avatar_TearLine", mesh_t)
    col_avatar.objects.link(tear_obj)
    return caruncle_obj, tear_obj


# ---------------------------------------------------------------------------
# 4. Inner Mouth Anatomy: Anatomically Sculpted Teeth, Scalloped Gums Attached
#    to Labial Vestibule, Hard Palate, Floor of Mouth & Sculpted Papillae Tongue
# ---------------------------------------------------------------------------
def build_mouth_internals(col_avatar):
    def build_dental_arch(name, is_upper):
        """
        Build 14 INDIVIDUALLY SCULPTED, anatomically shaped 3D tooth crowns per arch +
        continuous scalloped gingiva with interdental papillae, attached labial/buccal
        vestibular mucosa meeting the inner lips cleanly, and vaulted hard palate (upper)
        / sublingual floor of mouth (lower) so ZERO floating gaps ever appear!
        """
        bm = bmesh.new()
        uv_layer = bm.loops.layers.uv.new("UVMap")
        sign = 1.0 if is_upper else -1.0

        # Arch dimensions derived directly from MOUTH_HALF_W (natural overjet: upper teeth clearly visible
        # right behind upper lip, lower arch seated snugly behind inner lower lip with 4mm+ chin clearance!)
        arch_cy = -0.0557
        arch_rx = ana.MOUTH_HALF_W * (0.91 if is_upper else 0.83)
        arch_ry = ana.MOUTH_HALF_W * (1.03 if is_upper else 0.90)
        z_gum_line = -0.0306 if is_upper else -0.0454

        # 12 golden-proportion adult teeth per arch: dominant central incisors, graceful narrower laterals,
        # rounded canines, and premolars/molars receding naturally into the buccal corridor (zero chicklet picket fence!)
        if is_upper:
            tooth_specs = [
                (-70.0, 6.8, 0.0068, 0.0036, 0.00),  # M1
                (-56.5, 6.3, 0.0074, 0.0032, 0.012), # PM2
                (-43.8, 6.0, 0.0079, 0.0029, 0.018), # PM1
                (-31.4, 6.1, 0.0085, 0.0026, 0.026), # Canine (gentle rounded cusp)
                (-19.5, 5.5, 0.0080, 0.0022, 0.00),  # Lateral incisor
                ( -7.2, 7.1, 0.0090, 0.0022, 0.00),  # Central incisor R
                ( +7.2, 7.1, 0.0090, 0.0022, 0.00),  # Central incisor L
                (+19.5, 5.5, 0.0080, 0.0022, 0.00),  # Lateral incisor
                (+31.4, 6.1, 0.0085, 0.0026, 0.026), # Canine
                (+43.8, 6.0, 0.0079, 0.0029, 0.018), # PM1
                (+56.5, 6.3, 0.0074, 0.0032, 0.012), # PM2
                (+70.0, 6.8, 0.0068, 0.0036, 0.00),  # M1
            ]
        else:
            tooth_specs = [
                (-69.5, 6.6, 0.0062, 0.0033, 0.00),
                (-56.0, 6.1, 0.0066, 0.0029, 0.012),
                (-43.2, 5.8, 0.0070, 0.0026, 0.016),
                (-30.6, 5.9, 0.0075, 0.0024, 0.032), # Lower canine
                (-18.6, 5.4, 0.0072, 0.0021, 0.00),  # Lower lateral
                ( -6.2, 6.0, 0.0073, 0.0021, 0.00),  # Lower central R
                ( +6.2, 6.0, 0.0073, 0.0021, 0.00),  # Lower central L
                (+18.6, 5.4, 0.0072, 0.0021, 0.00),  # Lower lateral
                (+30.6, 5.9, 0.0075, 0.0024, 0.032), # Lower canine
                (+43.2, 5.8, 0.0070, 0.0026, 0.016),
                (+56.0, 6.1, 0.0066, 0.0029, 0.012),
                (+69.5, 6.6, 0.0062, 0.0033, 0.00),
            ]

        n_ring = 14  # smooth anatomical squircle crown cross-section (even -> clean quad biting edge cap!)
        n_rows = 9   # vertical rows from root inside scalloped gum -> gently rounded incisal biting edge

        for deg_c, deg_hw, h_crown, thk_crown, cusp_amt in tooth_specs:
            ang_c = math.radians(deg_c)
            tx = arch_rx * math.cos(ang_c)
            ty = arch_ry * math.sin(ang_c)
            t_len = math.hypot(tx, ty)
            tang = Vector((tx / t_len, ty / t_len, 0.0))
            out_n = Vector((ty / t_len, -tx / t_len, 0.0))  # points outward (labial, -Y at center)
            # Snug natural interproximal contact (1.09 -> seamless kissing crowns, ZERO dark vertical picket bars!)
            half_w = math.radians(deg_hw) * t_len * 1.09
            half_d = thk_crown * 0.58

            cx = arch_rx * math.sin(ang_c)
            cy = arch_cy - arch_ry * math.cos(ang_c)
            # Gentle Spee / smile arc curvature along arch
            z_root = z_gum_line + sign * (0.0020 - 0.0005 * min(abs(deg_c) / 70.0, 1.0))

            tilt_fwd = (0.0008 if is_upper else 0.00025) * max(0.0, 1.0 - abs(deg_c) / 62.0)
            u_arch = 0.5 + (deg_c / 82.0) * 0.46

            rings = []
            for ir in range(n_rows):
                ft = ir / (n_rows - 1)  # 0.0 = root buried in gum -> 1.0 = incisal biting edge
                # Authentic anatomical tooth contour: snug cervical neck -> full labial contact -> softly rounded corners!
                w_env = 0.84 + 0.16 * ana.smoothstep(0.0, 0.48, ft) - 0.055 * (ft ** 5.0)
                # Natural labial convexity (plump cervical/mid third tapering gracefully to chisel biting edge)
                d_env = (0.86 + 0.22 * math.sin(math.pi * min(ft * 0.92, 1.0))) * (1.0 - 0.46 * (ft ** 1.65))

                row_v = []
                for ik in range(n_ring):
                    phi = 2.0 * math.pi * ik / n_ring
                    cp, sp = math.cos(phi), math.sin(phi)
                    sq_x = math.copysign(abs(cp) ** 0.64, cp)
                    sq_y = math.copysign(abs(sp) ** 0.78, sp)
                    if sp < 0.0 and abs(deg_c) < 38.0:
                        sq_y *= 0.80  # subtle lingual fossa concavity on incisors
                    # Softly rounded mesial & distal incisal corners (real human embrasure silhouette!)
                    corner_drop = 0.055 * (abs(sq_x) ** 3.6) * (ft ** 2.6)
                    cusp_lift = cusp_amt * max(0.0, 1.0 - (sq_x * sq_x)) * (ft ** 1.8)
                    z_loc = -sign * h_crown * (ft * (1.0 - corner_drop + cusp_lift))
                    p = (
                        Vector((cx, cy, z_root + z_loc))
                        + tang * (sq_x * half_w * w_env)
                        + out_n * (sq_y * half_d * d_env + tilt_fwd * ft)
                    )
                    row_v.append(bm.verts.new(p))
                rings.append(row_v)

            for ir in range(n_rows - 1):
                v0_uv = 0.53 + 0.43 * (ir / (n_rows - 1))
                v1_uv = 0.53 + 0.43 * ((ir + 1) / (n_rows - 1))
                for ik in range(n_ring):
                    ikn = (ik + 1) % n_ring
                    f = bm.faces.new((rings[ir][ik], rings[ir][ikn], rings[ir + 1][ikn], rings[ir + 1][ik]))
                    f.smooth = True
                    f.material_index = 0
                    for loop, v_uv in zip(f.loops, [v0_uv, v0_uv, v1_uv, v1_uv]):
                        loop[uv_layer].uv = (u_arch, v_uv)

            top_r = rings[-1]
            half_n = n_ring // 2
            for ik in range(half_n):
                a0, a1 = top_r[ik], top_r[ik + 1]
                b1 = top_r[(n_ring - (ik + 1)) % n_ring]
                b0 = top_r[(n_ring - ik) % n_ring]
                verts_f = []
                for v in (a0, a1, b1, b0):
                    if v not in verts_f:
                        verts_f.append(v)
                if len(verts_f) >= 3:
                    f = bm.faces.new(verts_f)
                    f.smooth = True
                    f.material_index = 0
                    for loop in f.loops:
                        loop[uv_layer].uv = (u_arch, 0.96)

        # -------------------------------------------------------------------
        # Continuous Anatomically Scalloped Gingiva + Attached Labial Vestibule
        # + Hard Palate (upper) / Floor of Mouth (lower)!
        # Profile cross-section from outer labial vestibule (meets inner lip!) ->
        # labial attached gingiva -> scalloped gingival collar & interdental papillae
        # hugging tooth necks -> lingual gingiva -> palate/sublingual floor!
        # -------------------------------------------------------------------
        tooth_centers_deg = [t[0] for t in tooth_specs]

        def tooth_scallop(ang_deg):
            """Return 1.0 directly over a tooth root center, 0.0 in interdental valley (papilla!)."""
            d_min = min(abs(ang_deg - tc) for tc in tooth_centers_deg)
            return math.exp(-0.5 * ((d_min / 3.4) ** 2))

        n_g_u = 96  # dense angular resolution so every interdental papilla scallop is crisp & smooth!
        # Cross-section profile stations (dr_radial, dz_from_gumline_in_sign_dir, v_uv, scallop_w, frenulum_w):
        # Stations 0..3: Labial vestibular mucosa flaring smoothly outward to ATTACH into inner lips & cheeks!
        # Stations 4..7: Attached gingiva & crisp scalloped gingival margin wrapping tooth necks!
        # Stations 8..11: Lingual gingiva sweeping cleanly into vaulted hard palate / sublingual floor!
        if is_upper:
            profile_pts = [
                (+0.0022, +0.0172, 0.01, 0.0, 0.15),  # 0: Deep maxillary mucosal root anchored inside upper jaw/nose base
                (+0.0014, +0.0118, 0.05, 0.0, 0.35),  # 1: Deep superior vestibular fornix (safely behind philtrum!)
                (+0.0018, +0.0080, 0.10, 0.0, 0.50),  # 2: Upper vestibular fold meeting inner upper lip
                (+0.0019, +0.0056, 0.16, 0.25, 0.60), # 3: Upper alveolar mucosa + labial frenulum crest
                (+0.0017, +0.0036, 0.23, 0.55, 0.35), # 4: Attached labial gingiva (root prominence!)
                (+0.0015, +0.0012, 0.32, 0.95, 0.0),  # 5: Labial gingival collar hugging tooth crown neck
                (+0.0004, -0.0005, 0.40, 1.00, 0.0),  # 6: Free gingival margin & interdental papilla peak!
                (-0.0014, +0.0008, 0.32, 0.85, 0.0),  # 7: Lingual gingival collar
                (-0.0038, +0.0046, 0.22, 0.25, 0.0),  # 8: Palatal alveolar slope
                (-0.0085, +0.0088, 0.14, 0.0, 0.0),   # 9: Hard palate outer vault
                (-0.0145, +0.0112, 0.08, 0.0, 0.0),   # 10: Hard palate mid vault
            ]
        else:
            profile_pts = [
                # Stations 0..2 curl back under the tooth roots instead of flaring out toward the chin: the
                # flesh between this sheet and the chin skin is only a few millimetres thick, and whenever
                # the jaw (which carries this mesh rigidly) outruns the softer skin in an expression, a
                # flared sheet comes out through the chin. Nothing below ~8 mm is ever seen from the mouth.
                (-0.0034, +0.0128, 0.01, 0.0, 0.0),   # 0: Tucked back under the roots
                (-0.0012, +0.0112, 0.04, 0.0, 0.0),   # 1: Floor of the lower vestibule
                (+0.0005, +0.0086, 0.09, 0.0, 0.10),  # 2: Mentolabial-safe waist
                (+0.0012, +0.0056, 0.16, 0.25, 0.30), # 3: Lower alveolar mucosa + lower labial frenulum
                (+0.0015, +0.0032, 0.24, 0.55, 0.25), # 4: Attached lower labial gingiva
                (+0.0014, +0.0010, 0.32, 0.95, 0.0),  # 5: Labial gingival collar hugging lower teeth
                (+0.0003, -0.0004, 0.40, 1.00, 0.0),  # 6: Free gingival margin & interdental papilla peak!
                (-0.0014, +0.0008, 0.32, 0.85, 0.0),  # 7: Lingual gingival collar
                (-0.0036, +0.0042, 0.22, 0.20, 0.0),  # 8: Lingual alveolar wall
                (-0.0078, +0.0078, 0.14, 0.0, 0.0),   # 9: Sublingual floor of mouth outer slope
                (-0.0130, +0.0092, 0.08, 0.0, 0.0),   # 10: Floor of mouth cradling tongue root!
            ]

        n_g_v = len(profile_pts)
        g_verts = [[None] * n_g_u for _ in range(n_g_v)]
        for iu in range(n_g_u):
            ang_deg = -82.0 + 164.0 * iu / (n_g_u - 1)
            ang = math.radians(ang_deg)
            sc = tooth_scallop(ang_deg)  # 1 at tooth center, 0 between teeth!
            # Subtle midline labial frenulum ridge connecting center of upper/lower gum to inner lip!
            fren = math.exp(-0.5 * ((ang_deg / 3.8) ** 2))
            # Softly taper anterior vestibular flare near back molars so it stays inside cheeks
            front_vest = ana.smoothstep(82.0, 32.0, abs(ang_deg))
            for iv, (dr, dz_s, v_uv, sc_w, fr_w) in enumerate(profile_pts):
                # Root eminence bumps on labial attached gingiva + crisp interdental papillae dipping between teeth!
                root_bulge = 0.00065 * sc * sc_w if dr > 0 else 0.0
                papilla_dip = -0.00165 * (1.0 - sc) * sc_w  # papillae extend toward biting edge between teeth!
                fren_bulge = 0.0012 * fren * fr_w
                # Taper outer vestibular flange gently posteriorly so it tucks cleanly inside the oral cavity wall
                dr_eff = dr * (0.42 + 0.58 * front_vest) if iv <= 1 else dr
                r_x = max(arch_rx + dr_eff + root_bulge + fren_bulge, 0.002)
                r_y = max(arch_ry + dr_eff + root_bulge + fren_bulge, 0.002)
                gx = r_x * math.sin(ang)
                gy = arch_cy - r_y * math.cos(ang)
                gz = z_gum_line + sign * (dz_s + papilla_dip - 0.0004 * min(abs(ang_deg) / 72.0, 1.0))
                g_verts[iv][iu] = bm.verts.new((gx, gy, gz))

        for iv in range(n_g_v - 1):
            v0_uv = profile_pts[iv][2]
            v1_uv = profile_pts[iv + 1][2]
            for iu in range(n_g_u - 1):
                u0 = 0.5 + ((-82.0 + 164.0 * iu / (n_g_u - 1)) / 86.0) * 0.46
                u1 = 0.5 + ((-82.0 + 164.0 * (iu + 1) / (n_g_u - 1)) / 86.0) * 0.46
                v00, v01 = g_verts[iv][iu], g_verts[iv][iu + 1]
                v11, v10 = g_verts[iv + 1][iu + 1], g_verts[iv + 1][iu]
                f = bm.faces.new((v00, v01, v11, v10) if is_upper else (v00, v10, v11, v01))
                f.smooth = True
                f.material_index = 1
                uvs = [(u0, v0_uv), (u1, v0_uv), (u1, v1_uv), (u0, v1_uv)] if is_upper else [(u0, v0_uv), (u0, v1_uv), (u1, v1_uv), (u1, v0_uv)]
                for loop, uv in zip(f.loops, uvs):
                    loop[uv_layer].uv = uv

        # Close central roof of Hard Palate (upper) / Floor of Mouth (lower) cleanly!
        center_z = z_gum_line + sign * (0.0124 if is_upper else 0.0100)
        center_v = bm.verts.new((0.0, arch_cy - 0.004, center_z))
        inner_row = g_verts[-1]
        for iu in range(n_g_u - 1):
            a, b = inner_row[iu], inner_row[iu + 1]
            f = bm.faces.new((center_v, a, b) if is_upper else (center_v, b, a))
            f.smooth = True
            f.material_index = 1
            for loop in f.loops:
                loop[uv_layer].uv = (0.5, 0.06)

        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        mesh = bpy.data.meshes.new(name + "_Mesh")
        bm.to_mesh(mesh)
        bm.free()
        obj = bpy.data.objects.new(name, mesh)
        col_avatar.objects.link(obj)
        return obj

    upper_teeth = build_dental_arch("Avatar_Teeth_Upper", is_upper=True)
    lower_teeth = build_dental_arch("Avatar_Teeth_Lower", is_upper=False)

    # -----------------------------------------------------------------------
    # Anatomically Sculpted Muscular Tongue (Papillae Dorsum + Median Sulcus!)
    # Seated naturally & visibly inside the lower dental arch above floor of mouth!
    # -----------------------------------------------------------------------
    bm_t = bmesh.new()
    uv_t = bm_t.loops.layers.uv.new("UVMap")
    n_len, n_rad = 22, 18
    t_rings = []
    for il in range(n_len):
        s = il / (n_len - 1)  # 0 = posterior pharyngeal root -> 1 = anterior fleshy rounded tip
        y_pos = -0.036 - 0.0365 * s  # -0.036 -> -0.0725 (just lingual to lower incisors!)
        # Broad muscular body tapering gracefully to a soft oval-rounded fleshy human tongue tip!
        tip_round = math.sqrt(max(1.0 - (max(0.0, (s - 0.68) / 0.32) ** 2.6), 0.14))
        w_half = 0.0172 * (0.86 + 0.16 * math.sin(math.pi * min(s * 1.10, 0.98))) * (1.0 - 0.18 * (s ** 1.3)) * tip_round
        h_half = 0.0072 * (1.0 - 0.56 * (s ** 1.35)) * (0.65 + 0.35 * tip_round)
        # Natural arched tongue dorsum visible behind lower teeth when mouth opens!
        z_ctr = -0.0472 + 0.0048 * math.sin(math.pi * (s ** 0.85)) + 0.0018 * s
        row = []
        for ir in range(n_rad):
            ang = 2.0 * math.pi * ir / n_rad
            ca, sa = math.cos(ang), math.sin(ang)
            # Slightly flattened ventral underside, plump rounded dorsal lobes
            lx = w_half * ca
            lz = h_half * sa * (1.08 if sa > 0 else 0.78)
            if sa > 0:
                # Authentic anatomical Median Sulcus (central longitudinal groove along dorsal tongue!)
                sulcus_env = math.sin(math.pi * min(s * 1.05, 0.96)) * (1.0 - 0.35 * s)
                lz -= 0.0014 * math.exp(-0.5 * ((lx / 0.0038) ** 2)) * sulcus_env * sa
            row.append(bm_t.verts.new((lx, y_pos, z_ctr + lz)))
        t_rings.append(row)

    v_tip = bm_t.verts.new((0.0, -0.0736, -0.0454))
    v_root = bm_t.verts.new((0.0, -0.0345, -0.0485))

    def tongue_uv(co):
        u = float(np.clip(0.50 + co.x / 0.036, 0.04, 0.96))
        v = float(np.clip((-0.0345 - co.y) / 0.040, 0.04, 0.96))
        return (u, v)

    for il in range(n_len - 1):
        for ir in range(n_rad):
            irn = (ir + 1) % n_rad
            f = bm_t.faces.new((t_rings[il][ir], t_rings[il + 1][ir], t_rings[il + 1][irn], t_rings[il][irn]))
            f.smooth = True
            for loop in f.loops:
                loop[uv_t].uv = tongue_uv(loop.vert.co)
    for ir in range(n_rad):
        irn = (ir + 1) % n_rad
        f1 = bm_t.faces.new((v_tip, t_rings[-1][irn], t_rings[-1][ir]))
        f1.smooth = True
        for loop in f1.loops:
            loop[uv_t].uv = tongue_uv(loop.vert.co)
        f2 = bm_t.faces.new((v_root, t_rings[0][ir], t_rings[0][irn]))
        f2.smooth = True
        for loop in f2.loops:
            loop[uv_t].uv = tongue_uv(loop.vert.co)

    bmesh.ops.recalc_face_normals(bm_t, faces=bm_t.faces)
    mesh_t = bpy.data.meshes.new("Avatar_Tongue_Mesh")
    bm_t.to_mesh(mesh_t)
    bm_t.free()
    tongue_obj = bpy.data.objects.new("Avatar_Tongue", mesh_t)
    col_avatar.objects.link(tongue_obj)

    # The dental arches are modelled behind the analytic lips. Where the reference-derived reshape
    # moves the skin over the maxilla and mandible, teeth and tongue move with it as one piece
    # (the average of the two, so the bite between the arches stays as modelled).
    oral_shift = 0.5 * (
        ana.reshape_midline_shift(ana.MOUTH_Z + 0.006, ana.MOUTH_Z + 0.010)
        + ana.reshape_midline_shift(ana.MOUTH_Z - 0.024, ana.MOUTH_Z - 0.012)
    )
    for oral_obj in (upper_teeth, lower_teeth, tongue_obj):
        for vert in oral_obj.data.vertices:
            vert.co.y += oral_shift
    return upper_teeth, lower_teeth, tongue_obj


# ---------------------------------------------------------------------------
# 5. Groomed Arched Feminine Eyebrows & Lush Curled Eyelashes
# ---------------------------------------------------------------------------
def build_brows_and_lashes(col_avatar, head_obj):
    bpy.context.view_layer.update()
    depsgraph = bpy.context.evaluated_depsgraph_get()
    head_eval = head_obj.evaluated_get(depsgraph)

    def ray_to_head(x, z, offset=0.0012):
        # Raycast straight front-to-back (+Y) so brows ALWAYS land cleanly on the visible brow surface!
        ok, loc, norm, _ = head_eval.ray_cast(Vector((x, -0.25, z)), Vector((0.0, 1.0, 0.0)))
        if ok:
            return loc + norm.normalized() * offset, norm.normalized()
        ok2, loc2, norm2, _ = head_eval.closest_point_on_mesh(Vector((x, -0.085, z)))
        if ok2:
            return loc2 + norm2.normalized() * offset, norm2.normalized()
        return Vector((x, -0.082, z)), Vector((0.0, -1.0, 0.0))

    # --- Realistic Feathered Semi-Transparent Eyebrows (Hugging Brow Bone Cleanly!) ---
    # Built as a smooth contoured skin-hugging brow mesh (~7.5mm tall body tapering to 3.5mm tail)
    # mapped 1:1 to dedicated individual-hair eyebrow_albedo.png (feathered medial head, real skin
    # showing between hairs, soft tapered tail — ZERO Sharpie pen wire look!).
    bm_b = bmesh.new()
    uv_b = bm_b.loops.layers.uv.new("UVMap")
    for sx in (+1.0, -1.0):
        nu_b, nv_b = 28, 8
        b_grid = [[None] * nu_b for _ in range(nv_b)]
        for iu in range(nu_b):
            t = iu / (nu_b - 1)  # 0 = medial head (near glabella), 1 = outer lateral tail
            ax = 0.0128 + 0.0418 * t
            # Graceful lifted feminine brow arch peaking cleanly at ~66% along the brow
            bz_mid = 0.0372 + 0.0056 * math.sin(math.pi * (t ** 0.70)) - 0.0022 * (t ** 2.4)
            # Refined delicate feminine brow thickness tapering smoothly to a fine outer tail!
            half_h = 0.0036 * (1.0 - 0.62 * (t ** 1.38)) * (0.86 + 0.14 * math.sin(math.pi * min(t * 1.4, 0.95)))
            for iv in range(nv_b):
                tv = iv / (nv_b - 1)  # 0 = bottom edge, 1 = top edge
                z_cur = bz_mid + (tv - 0.5) * 2.0 * half_h
                # Clear Subsurf cleanly while staying closely contoured to the brow bone (0.85..1.4mm)
                edge_lift = math.sin(math.pi * tv) * (math.sin(math.pi * t) ** 0.45)
                off_n = 0.00085 + 0.00055 * edge_lift
                p, _ = ray_to_head(sx * ax, z_cur, offset=off_n)
                b_grid[iv][iu] = bm_b.verts.new(p)

        for iv in range(nv_b - 1):
            for iu in range(nu_b - 1):
                v00, v01 = b_grid[iv][iu], b_grid[iv][iu + 1]
                v11, v10 = b_grid[iv + 1][iu + 1], b_grid[iv + 1][iu]
                f = bm_b.faces.new((v00, v01, v11, v10) if sx > 0 else (v00, v10, v11, v01))
                f.smooth = True
                u0, u1 = iu / (nu_b - 1), (iu + 1) / (nu_b - 1)
                v0, v1 = iv / (nv_b - 1), (iv + 1) / (nv_b - 1)
                uvs = [(u0, v0), (u1, v0), (u1, v1), (u0, v1)] if sx > 0 else [(u0, v0), (u0, v1), (u1, v1), (u1, v0)]
                for loop, uv in zip(f.loops, uvs):
                    loop[uv_b].uv = uv

    bmesh.ops.recalc_face_normals(bm_b, faces=bm_b.faces)
    mesh_b = bpy.data.meshes.new("Avatar_Eyebrows_Mesh")
    bm_b.to_mesh(mesh_b)
    bm_b.free()
    brows_obj = bpy.data.objects.new("Avatar_Eyebrows", mesh_b)
    col_avatar.objects.link(brows_obj)

    # --- Lush Salon-Quality 5-Point C-Curl Eyelashes (Anatomically Rooted, Natural Open & Closed!) ---
    # Real human upper lashes emerge slightly forward-and-downward from the tarsal rim before sweeping
    # gracefully upward & outward in a silky C-curl, grouped into organic wispy micro-clusters!
    # Lower lashes are ultra-delicate, softly curved outward, and concentrated along the outer 65% of the lid.
    bm_l = bmesh.new()
    uv_l = bm_l.loops.layers.uv.new("UVMap")
    rng_l = np.random.default_rng(707)

    for sx in (+1.0, -1.0):
        eye_ctr = Vector((sx * ana.EYE_CENTER_X, ana.EYE_CENTER_Y, ana.EYE_CENTER_Z))

        # 1. Soft velvety tightline lash-root bed seated flush along the exact upper lash margin
        n_band = 30
        band_rows = []
        for ib in range(n_band):
            tb = 0.06 + 0.90 * (ib / (n_band - 1))
            ax = ana.EYE_INNER_X + tb * (ana.EYE_OUTER_X - ana.EYE_INNER_X)
            zu, _, _ = ana.eye_aperture_bounds(ax)
            r_lid = ana.EYE_RADIUS + 0.00232
            dx = sx * ax - eye_ctr.x
            dz = float(zu) - eye_ctr.z
            dy = -math.sqrt(max(r_lid * r_lid - dx * dx - dz * dz, 1e-6))
            p_base = eye_ctr + Vector((dx, dy, dz))
            thick_b = (0.00024 + 0.00046 * (tb ** 1.10)) * (math.sin(math.pi * tb) ** 0.38)
            band_rows.append((
                bm_l.verts.new(p_base + Vector((0.0, +0.00022, -0.00010))),
                bm_l.verts.new(p_base + Vector((0.0, -0.00032, +thick_b))),
            ))
        for ib in range(n_band - 1):
            f = bm_l.faces.new((band_rows[ib][0], band_rows[ib + 1][0], band_rows[ib + 1][1], band_rows[ib][1]))
            f.smooth = True
            for loop, uv in zip(f.loops, [(0.50, 0.06), (0.50, 0.06), (0.50, 0.72), (0.50, 0.72)]):
                loop[uv_l].uv = uv

        # 2. 3 staggered organically micro-clumped 5-point C-curl upper eyelash rows (~118 hairs per eye!)
        n_clumps = 18
        clump_centers = np.linspace(0.08, 0.95, n_clumps) + rng_l.uniform(-0.010, 0.010, n_clumps)
        clump_lean    = rng_l.uniform(-0.16, 0.16, n_clumps)

        upper_rows = [
            (46, 1.18, 0.00000, 0.00022, 1.00),  # Primary lush C-curl sweep row
            (42, 0.96, 0.00018, 0.00018, 0.92),  # Secondary mid-density volume row
            (30, 0.74, 0.00034, 0.00015, 0.80),  # Fine shorter root-fullness infill row
        ]
        for row_idx, (n_lashes, len_mul, z_off, w0_base, curl_mul) in enumerate(upper_rows):
            for i in range(n_lashes):
                base_t = 0.06 + 0.90 * ((i + 0.33 * row_idx + float(rng_l.uniform(-0.30, 0.30))) / n_lashes)
                t = float(np.clip(base_t, 0.055, 0.965))
                ax = ana.EYE_INNER_X + t * (ana.EYE_OUTER_X - ana.EYE_INNER_X)
                zu, _, _ = ana.eye_aperture_bounds(ax)
                r_lid = ana.EYE_RADIUS + 0.00232
                dx = sx * ax - eye_ctr.x
                dz = float(zu) + z_off - eye_ctr.z
                dy = -math.sqrt(max(r_lid * r_lid - dx * dx - dz * dz, 1e-6))
                p0 = eye_ctr + Vector((dx, dy, dz))

                # Organic wispy micro-cluster attraction (adjacent tips softly kiss into natural lash wisps!)
                ci = int(np.argmin(np.abs(clump_centers - t)))
                dt_clump = float(clump_centers[ci] - t)

                # Natural anatomical length contour: fine 1.8mm inner -> lush 6.8mm outer-mid -> soft 4.8mm wing
                arch_len = math.sin(math.pi * (t ** 0.56)) ** 0.80
                outer_tap = 1.0 - 0.24 * ana.smoothstep(0.84, 0.97, t)
                len_jit = float(rng_l.uniform(0.82, 1.18))
                l_len = (0.0018 + 0.0044 * arch_len) * outer_tap * len_mul * len_jit

                # Natural outward sweep + cluster convergence
                fan_base = sx * ((t - 0.20) * 0.68 + dt_clump * 3.1 + float(clump_lean[ci]) * 0.45 + float(rng_l.uniform(-0.08, 0.08)))
                curl_jit = curl_mul * float(rng_l.uniform(0.86, 1.14))

                # 5-point anatomical C-curl: emerges slightly downward-forward out of lid margin (p0->p1),
                # then glides into a lush graceful upward-outward curl (p1->p2->p3->p4)!
                p1 = p0 + Vector((fan_base * l_len * 0.22, -l_len * 0.34, -l_len * 0.07))
                p2 = p0 + Vector((fan_base * l_len * 0.52, -l_len * 0.68,  l_len * (0.06 * curl_jit)))
                p3 = p0 + Vector((fan_base * l_len * 0.84, -l_len * 0.82,  l_len * (0.36 * curl_jit)))
                p4 = p0 + Vector((fan_base * l_len * 1.10, -l_len * 0.68,  l_len * (0.74 * curl_jit)))

                tang = Vector((1.0, sx * 0.30 * (t - 0.30) + float(rng_l.uniform(-0.16, 0.16)), 0.0)).normalized()
                w_jit = float(rng_l.uniform(0.84, 1.18))
                w0 = w0_base * w_jit
                rows = [
                    (bm_l.verts.new(p0 - tang * w0),         bm_l.verts.new(p0 + tang * w0),         0.00),
                    (bm_l.verts.new(p1 - tang * (w0 * 0.84)), bm_l.verts.new(p1 + tang * (w0 * 0.84)), 0.25),
                    (bm_l.verts.new(p2 - tang * (w0 * 0.62)), bm_l.verts.new(p2 + tang * (w0 * 0.62)), 0.52),
                    (bm_l.verts.new(p3 - tang * (w0 * 0.34)), bm_l.verts.new(p3 + tang * (w0 * 0.34)), 0.78),
                    (bm_l.verts.new(p4 - tang * (w0 * 0.08)), bm_l.verts.new(p4 + tang * (w0 * 0.08)), 1.00),
                ]
                for k in range(4):
                    f = bm_l.faces.new((rows[k][0], rows[k][1], rows[k + 1][1], rows[k + 1][0]))
                    f.smooth = True
                    tv0, tv1 = rows[k][2], rows[k + 1][2]
                    for loop, uv in zip(f.loops, [(0.0, tv0), (1.0, tv0), (1.0, tv1), (0.0, tv1)]):
                        loop[uv_l].uv = uv

        # 3. Ultra-delicate softly curved lower eyelashes (outer 65% of lower lid, zero dotted-stitch look!)
        n_low = 26
        low_clumps = np.linspace(0.28, 0.90, 9)
        for i in range(n_low):
            t = float(np.clip(0.26 + 0.66 * ((i + float(rng_l.uniform(-0.34, 0.34))) / (n_low - 1)), 0.24, 0.92))
            ax = ana.EYE_INNER_X + t * (ana.EYE_OUTER_X - ana.EYE_INNER_X)
            _, zl, _ = ana.eye_aperture_bounds(ax)
            r_lid = ana.EYE_RADIUS + 0.00215
            dx = sx * ax - eye_ctr.x
            dz = float(zl) - 0.00018 - eye_ctr.z
            dy = -math.sqrt(max(r_lid * r_lid - dx * dx - dz * dz, 1e-6))
            p0 = eye_ctr + Vector((dx, dy, dz))
            ci_l = int(np.argmin(np.abs(low_clumps - t)))
            dt_l = float(low_clumps[ci_l] - t)
            # Soft graduated length: wispy 1.0mm inner-mid -> delicate 2.5mm outer third
            env_l = math.sin(math.pi * float(np.clip((t - 0.22) / 0.72, 0.0, 1.0))) ** 0.75
            l_len = (0.0010 + 0.0015 * env_l) * float(rng_l.uniform(0.76, 1.22))
            fan_x = sx * ((t - 0.25) * 0.62 + dt_l * 2.4 + float(rng_l.uniform(-0.14, 0.14)))
            p1 = p0 + Vector((fan_x * l_len * 0.45, -l_len * 0.58, -l_len * 0.30))
            p2 = p0 + Vector((fan_x * l_len * 0.95, -l_len * 0.72, -l_len * 0.64))
            tang = Vector((1.0, sx * 0.24 * (t - 0.35), 0.0)).normalized()
            w0 = 0.00011 * float(rng_l.uniform(0.78, 1.18))
            rows = [
                (bm_l.verts.new(p0 - tang * w0),         bm_l.verts.new(p0 + tang * w0),         0.00),
                (bm_l.verts.new(p1 - tang * (w0 * 0.60)), bm_l.verts.new(p1 + tang * (w0 * 0.60)), 0.52),
                (bm_l.verts.new(p2 - tang * (w0 * 0.10)), bm_l.verts.new(p2 + tang * (w0 * 0.10)), 1.00),
            ]
            for k in range(2):
                f = bm_l.faces.new((rows[k][0], rows[k][1], rows[k + 1][1], rows[k + 1][0]))
                f.smooth = True
                tv0, tv1 = rows[k][2], rows[k + 1][2]
                for loop, uv in zip(f.loops, [(0.0, tv0), (1.0, tv0), (1.0, tv1), (0.0, tv1)]):
                    loop[uv_l].uv = uv

    bmesh.ops.recalc_face_normals(bm_l, faces=bm_l.faces)
    mesh_l = bpy.data.meshes.new("Avatar_Eyelashes_Mesh")
    bm_l.to_mesh(mesh_l)
    bm_l.free()
    lashes_obj = bpy.data.objects.new("Avatar_Eyelashes", mesh_l)
    col_avatar.objects.link(lashes_obj)
    return brows_obj, lashes_obj


# ---------------------------------------------------------------------------
# 6. Configurable 3D Facial Hair (Feathered Semi-Transparent Beard & Stubble)
# ---------------------------------------------------------------------------
def _build_beard_mesh(col_hair, name, preset="full", visible=False):
    """
    Build a closely fitted, softly feathered 3D facial hair mesh with clean [0..1]^2 UVs
    paired with dedicated semi-transparent beard / stubble fiber textures so real skin
    naturally shows through and all cheek/neck/lip edges feather invisibly into skin:
      - 'stubble': ultra-close airy designer stubble (0.55mm hugging jaw, chin & upper lip)
      - 'goatee': sculpted goatee + connected mustache around mouth & chin
      - 'full': groomed trimmed beard + cheek fade + connected mustache
    """
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")

    knots_v = np.array([0.00, 0.12, 0.22, 0.30, 0.38, 0.50, 0.64, 0.79, 0.90, 1.00])
    knots_z = np.array([ana.BUST_BOT_Z, ana.NECK_BASE_Z, -0.090, -0.072, -0.048, -0.014, 0.021, 0.066, 0.106, ana.HEAD_TOP_Z])

    if preset == "goatee":
        th_lim = 0.46
        max_thick = 0.0016
        n_u, n_v = 36, 20
    elif preset == "stubble":
        th_lim = 1.28
        max_thick = 0.00045
        n_u, n_v = 56, 24
    else:  # full trimmed beard: crisp close-groomed jawline volume (zero floating chin halo!)
        th_lim = 1.30
        max_thick = 0.0019
        n_u, n_v = 56, 26

    thetas = np.linspace(-th_lim, th_lim, n_u)
    verts_grid = [[None] * n_u for _ in range(n_v)]

    for iu, th in enumerate(thetas):
        ath = abs(th)
        if preset == "goatee":
            # Wraps smoothly up around mouth corners to join mustache cleanly!
            z_top_cheek = -0.042 + 0.011 * ana.smoothstep(0.24, 0.42, ath)
            z_bot_jaw   = -0.092
        else:
            # Classic barber-groomed cheek line sweeping smoothly from mouth corner up into sideburns!
            z_top_cheek = -0.042 + 0.044 * ana.smoothstep(0.36, 1.22, ath)
            # Wraps cleanly underneath the chin (-0.092) and submental jawline (-0.064 under jaw angle)!
            z_bot_jaw   = -0.092 * ana.smoothstep(1.26, 0.28, ath) - 0.064 * ana.smoothstep(0.28, 1.26, ath)
        for iv in range(n_v):
            tv = iv / (n_v - 1)
            zv = z_bot_jaw * (1.0 - tv) + z_top_cheek * tv
            v_ex = float(np.interp(zv, knots_z, knots_v))
            xh, yh, zh = ana.evaluate_head_surface(np.array([th]), np.array([v_ex]))
            p = Vector((float(xh[0]), float(yh[0]), float(zh[0])))
            edge_fade = (math.sin(math.pi * tv) ** 0.52) * (math.sin(math.pi * (iu / (n_u - 1))) ** 0.42)
            chin_jaw_w = (0.68 + 0.38 * ana.smoothstep(0.95, 0.0, ath)) * (1.0 - 0.35 * tv)
            base_off = 0.00042 if preset == "stubble" else 0.00085
            thick = base_off + max_thick * edge_fade * chin_jaw_w
            out_dir = Vector((math.sin(th), -math.cos(th), -0.16 * (1.0 - tv))).normalized()
            verts_grid[iv][iu] = bm.verts.new(p + out_dir * thick)

    for iv in range(n_v - 1):
        for iu in range(n_u - 1):
            v00, v01 = verts_grid[iv][iu], verts_grid[iv][iu + 1]
            v11, v10 = verts_grid[iv + 1][iu + 1], verts_grid[iv + 1][iu]
            co = (v00.co + v01.co + v11.co + v10.co) * 0.25
            ax = abs(co.x)
            z_lu, z_lm, z_ll = ana.mouth_lip_bounds(min(ax, ana.MOUTH_HALF_W))
            # Clear lips cleanly while preserving natural soul-patch right beneath center lower lip!
            soul_clear = 0.0005 if ax < 0.0085 else 0.0018
            if ax < ana.MOUTH_HALF_W + 0.0014 and (float(z_ll) - soul_clear) < co.z < (float(z_lu) + 0.0016):
                continue
            f = bm.faces.new((v00, v01, v11, v10))
            f.smooth = True
            u0, u1 = iu / (n_u - 1), (iu + 1) / (n_u - 1)
            v0, v1 = iv / (n_v - 1), (iv + 1) / (n_v - 1)
            for loop, uv in zip(f.loops, [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]):
                loop[uv_layer].uv = uv

    # Groomed seamless mustache curving cleanly down around mouth corners to fuse with cheek beard!
    nu_m, nv_m = 34, 9
    m_grid = [[None] * nu_m for _ in range(nv_m)]
    m_thick = 0.00040 if preset == "stubble" else 0.00125
    m_base  = 0.00038 if preset == "stubble" else 0.00058
    for iu in range(nu_m):
        s = -1.0 + 2.0 * (iu / (nu_m - 1))
        th = s * 0.50
        ax = abs(s) * (ana.MOUTH_HALF_W + 0.011)
        z_lu, _, _ = ana.mouth_lip_bounds(min(ax, ana.MOUTH_HALF_W))
        # Sweeps smoothly down around the mouth corners to fuse invisibly into the beard!
        corner_drop = 0.0102 * (abs(s) ** 2.0)
        philtrum_dip = -0.0014 * math.exp(-0.5 * ((s / 0.18) ** 2))
        z_bot = float(z_lu) + 0.0011 - corner_drop
        z_top = z_bot + 0.0074 * (1.0 - 0.16 * (s * s)) + philtrum_dip
        for iv in range(nv_m):
            tv = iv / (nv_m - 1)
            zv = z_bot * (1.0 - tv) + z_top * tv
            v_ex = float(np.interp(zv, knots_z, knots_v))
            xh, yh, zh = ana.evaluate_head_surface(np.array([th]), np.array([v_ex]))
            p = Vector((float(xh[0]), float(yh[0]), float(zh[0])))
            fade = (math.sin(math.pi * tv) ** 0.50) * (math.sin(math.pi * (iu / (nu_m - 1))) ** 0.35)
            out_dir = Vector((math.sin(th), -math.cos(th), -0.05)).normalized()
            m_grid[iv][iu] = bm.verts.new(p + out_dir * (m_base + m_thick * fade))

    for iv in range(nv_m - 1):
        for iu in range(nu_m - 1):
            f = bm.faces.new((m_grid[iv][iu], m_grid[iv][iu + 1], m_grid[iv + 1][iu + 1], m_grid[iv + 1][iu]))
            f.smooth = True
            u0, u1 = iu / (nu_m - 1), (iu + 1) / (nu_m - 1)
            v0, v1 = iv / (nv_m - 1), (iv + 1) / (nv_m - 1)
            for loop, uv in zip(f.loops, [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]):
                loop[uv_layer].uv = uv

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name + "_Mesh")
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    col_hair.objects.link(obj)
    sub = obj.modifiers.new("Subsurf", 'SUBSURF')
    sub.levels = 1
    sub.render_levels = 1
    obj.hide_viewport = not visible
    obj.hide_render = not visible
    return obj


def build_facial_hair(col_avatar, head_obj, visible=False):
    col_hair = ensure_collection("Hairstyles", parent=col_avatar)
    b_full    = _build_beard_mesh(col_hair, "FacialHair_Beard_Trimmed", preset="full",    visible=visible)
    b_goatee  = _build_beard_mesh(col_hair, "FacialHair_Beard_Goatee",  preset="goatee",  visible=False)
    b_stubble = _build_beard_mesh(col_hair, "FacialHair_Beard_Stubble", preset="stubble", visible=False)
    return b_full, b_goatee, b_stubble


# ---------------------------------------------------------------------------
# 7. Configurable Real-Time Hairstyles (Lush Feminine Default + Medium + Short)
# ---------------------------------------------------------------------------
def _build_hair_cap_and_strands(col_hair, name, style="long", visible=True, extra=None):
    """
    style: the base cut ("long", "medium", "short", "slick"); extra: an optional part on top of it
    ("xlong" = past the shoulders, "bangs" = fringe over the forehead, "ponytail", "bun").

    Salon-quality 3-tier real-time hair groom:
      Tier 1: Solid dark-root scalp cap (material slot 1 -> zero bald holes on crown!)
      Tier 2: Multi-layered narrower flowing hair locks with true curved side-part,
              organic S-wave volume, soft inward tip curl & varied salon layer lengths
      Tier 3: Fine wispy face-framing curtain strands & delicate flyaway tendrils
              (slender 6-12mm curved strands -> zero thick boxy paper strips!)
    """
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")
    # Second UV set = per-card data, constant across each card: (random sway gain, unused).
    # The renderer reads it as `uv1` to let every lock swing a little differently.
    card_layer = bm.loops.layers.uv.new("CardData")

    knots_v = np.array([0.00, 0.12, 0.22, 0.30, 0.38, 0.50, 0.64, 0.79, 0.90, 1.00])
    knots_z = np.array([ana.BUST_BOT_Z, ana.NECK_BASE_Z, -0.090, -0.072, -0.048, -0.014, 0.021, 0.066, 0.106, ana.HEAD_TOP_Z])

    # --- Tier 1: Recessed Crown-Only Scalp Under-Cap (material_index = 1) ---
    # Strictly tucked INSIDE the hair strand envelope (high above hairline, well behind temples/ears,
    # well above nape, and rim tucked -1.2mm INTO skull so ZERO brown shell ever peeks below hair!)
    n_u, n_v = 44, 16
    cap_verts = [[None] * n_u for _ in range(n_v)]
    for iv in range(n_v):
        t = iv / (n_v - 1)
        for iu in range(n_u):
            th = -math.pi + 2.0 * math.pi * iu / n_u
            ath = abs(th)
            # Keep under-cap strictly recessed behind the visible hairline on all styles!
            if style in ("short", "slick"):
                # Follows clean masculine temples & covers sideburn root + behind-ear nape cleanly!
                w_sb = ana.smoothstep(0.88, 1.24, ath)
                # Front rim sits a good centimetre behind the forehead hairline: the growth line there is thin
                # strands over skin, and an opaque cap right behind it would show through as a flat patch
                z_front = (0.089 + 0.004 * math.exp(-0.5 * (((ath - 0.62) / 0.22) ** 2))) * (1.0 - w_sb) + 0.014 * w_sb
                z_nape  = -0.036
            else:
                z_front = 0.104 - 0.014 * (1.0 - math.exp(-0.5 * ((ath / 0.55) ** 2)))
                z_nape  = -0.018
            w_back = ana.smoothstep(1.40, 1.92, ath) if style in ("short", "slick") else ana.smoothstep(0.95, 2.20, ath)
            # Lift cleanly strictly over the ear helix (ath ~ 1.56) so sideburn sits right in front of ear!
            ear_lift = (0.036 if style in ("short", "slick") else 0.036) * math.exp(-0.5 * (((ath - 1.56) / 0.13) ** 2))
            z_edge = z_front * (1.0 - w_back) + z_nape * w_back + ear_lift

            z_val = z_edge * (1.0 - t) + (ana.HEAD_TOP_Z - 0.002) * t
            v_exact = float(np.interp(z_val, knots_z, knots_v))
            xh, yh, zh = ana.evaluate_head_surface(np.array([th]), np.array([v_exact]))
            p = Vector((float(xh[0]), float(yh[0]), float(zh[0])))
            ctr = Vector((0.0, 0.012, 0.030))
            radial = p - ctr
            if radial.length > 1e-5:
                # Edge (t=0) tucks -1.2mm INSIDE skull so no lip/shelf can ever poke out!
                # Crown (t->1) lifts gently +3.2mm inside the dense strand root layer.
                vol = -0.0012 + (0.0036 if style in ("short", "slick") else 0.0044) * (t ** 0.75)
                p = p + radial.normalized() * vol
            cap_verts[iv][iu] = bm.verts.new(p)

    crown_cap = bm.verts.new((0.0, 0.010, ana.HEAD_TOP_Z + 0.0036))
    for iv in range(n_v - 1):
        for iu in range(n_u):
            iun = (iu + 1) % n_u
            f = bm.faces.new((cap_verts[iv][iu], cap_verts[iv][iun], cap_verts[iv + 1][iun], cap_verts[iv + 1][iu]))
            f.smooth = True
            f.material_index = 1  # Solid opaque root scalp under-cap (hidden under strands!)
            for loop, uv in zip(f.loops, [(iu / n_u, iv / n_v), ((iu + 1) / n_u, iv / n_v), ((iu + 1) / n_u, (iv + 1) / n_v), (iu / n_u, (iv + 1) / n_v)]):
                loop[uv_layer].uv = uv
    for iu in range(n_u):
        iun = (iu + 1) % n_u
        f = bm.faces.new((cap_verts[-1][iu], cap_verts[-1][iun], crown_cap))
        f.smooth = True
        f.material_index = 1
        for loop in f.loops:
            loop[uv_layer].uv = (0.5, 0.5)

    # Helper to emit a smooth 3-column curved ribbon lock from spine points & normals
    # Supports optional cross-angle roll_rad so layered ribbons create genuine 3D volumetric thickness
    # from every viewing angle (zero paper-thin edge-on sheets!)
    # Hair card kinds -> atlas tiles along U (generate_textures.HAIR_CARD_VARIANTS): two dense body
    # tiles (picked at random per card), a layered-ends tile, a hairline-growth tile and loose strays
    CARD_BODY, CARD_LAYERED, CARD_HAIRLINE, CARD_FLYAWAY = 0, 1, 3, 4
    uv_rng = np.random.default_rng(7)  # separate stream: UV choices must not disturb the groom's own randomness

    # Natural disorder. The groom below places every lock on a tidy path; real hair never lies that
    # evenly, so each card is nudged off its path as it leaves the scalp: it veers sideways, lifts,
    # waves, and comes out a little wider / narrower / shorter than planned. One card in ten is a
    # thinner lock that strays clearly from its neighbours, and some locks shed a wisp of loose hairs
    # that winds its own way just off the groom. Roots stay exactly where the groom put them.
    #        (how strong the disorder is, share of cards that shed a loose-hair card)
    disorder, stray_share = {"long": (1.0, 0.20), "medium": (1.0, 0.20), "short": (1.15, 0.10), "slick": (0.55, 0.05)}[style]
    fuzz_rng = np.random.default_rng(1009)  # separate stream, same reason as uv_rng

    def bend_spine(spine, normals, veer, lift, wave_amp, length_frac):
        """
        Resample a card's path over its first `length_frac` and push it off course: `veer` radians
        sideways and `lift` radians outward at the tip (both growing from zero at the root), plus a
        sideways wave of `wave_amp` metres.
        """
        n_s = len(spine)
        total = sum((spine[i + 1] - spine[i]).length for i in range(n_s - 1))
        wave_freq, wave_phase = float(fuzz_rng.uniform(0.8, 2.2)), float(fuzz_rng.uniform(0.0, 2.0 * math.pi))
        new_spine, new_normals = [], []
        for s_idx in range(n_s):
            fs = s_idx / (n_s - 1)
            at = fs * length_frac * (n_s - 1)
            i0 = min(int(at), n_s - 2)
            f = at - i0
            p = spine[i0].lerp(spine[i0 + 1], f)
            out_n = normals[i0].lerp(normals[i0 + 1], f).normalized()
            side = (spine[i0 + 1] - spine[i0]).cross(out_n)
            side = side.normalized() if side.length > 1e-9 else Vector((1.0, 0.0, 0.0))
            sideways = veer * total * (fs ** 1.6) + wave_amp * math.sin(2.0 * math.pi * wave_freq * fs + wave_phase) * ana.smoothstep(0.08, 0.45, fs)
            new_spine.append(p + side * sideways + out_n * (lift * total * (fs ** 1.8)))
            new_normals.append(out_n)
        return new_spine, new_normals

    def add_ribbon(spine, normals, width_base, arch_scale=0.0022, v_start=0.0, roll_rad=0.0, variant=0, tip=0.48, groomed=True, shed=True):
        """
        variant: card kind; tip: ribbon width left at the tip (fraction of full width);
        groomed: apply the natural disorder; shed: this lock may shed a card of loose hairs.
        """
        if groomed:
            if shed and variant in (CARD_BODY, CARD_LAYERED) and fuzz_rng.random() < stray_share:
                # Loose hairs off this lock: a narrow, wavy card that drifts away from it and stands off the groom
                loose_spine, loose_normals = bend_spine(
                    spine, normals,
                    veer=float(np.clip(fuzz_rng.normal(0.0, 0.10), -0.20, 0.20)) * disorder,
                    lift=float(fuzz_rng.uniform(0.018, 0.050)) * disorder,
                    wave_amp=float(fuzz_rng.uniform(0.002, 0.007)),
                    length_frac=float(fuzz_rng.uniform(0.70, 1.0)))
                add_ribbon(loose_spine, loose_normals, width_base * float(fuzz_rng.uniform(0.40, 0.70)), arch_scale=0.0,
                           v_start=v_start, roll_rad=float(fuzz_rng.uniform(-0.6, 0.6)), variant=CARD_FLYAWAY, tip=0.85, groomed=False)
            stray = fuzz_rng.random() < 0.10
            off_course = 2.2 if stray else 1.0
            spine, normals = bend_spine(
                spine, normals,
                veer=float(fuzz_rng.normal(0.0, 0.040)) * disorder * off_course,
                lift=abs(float(fuzz_rng.normal(0.0, 0.014))) * disorder * off_course,
                wave_amp=float(fuzz_rng.uniform(0.0, 0.003)) * disorder,
                length_frac=1.0 - 0.22 * disorder * float(fuzz_rng.uniform(0.0, 1.0)) ** 2.0)
            width_base *= float(np.clip(math.exp(fuzz_rng.normal(0.0, 0.28)), 0.55, 1.65)) * (0.6 if stray else 1.0)
        n_s = len(spine)
        rib_rows = []
        tile = variant if variant != CARD_BODY else (0 if uv_rng.random() < 0.5 else 2)
        # Each card shows its tile mirrored or not, so neighbouring cards never repeat the same strands
        # (inset: the outer 6% of every tile is transparent gutter)
        u_lo, u_hi = (tile + 0.06) / ana.HAIR_ATLAS_TILES, (tile + 0.94) / ana.HAIR_ATLAS_TILES
        if uv_rng.random() < 0.5:
            u_lo, u_hi = u_hi, u_lo
        u_mid = 0.5 * (u_lo + u_hi)
        card_data = (float(uv_rng.random()), 0.0)
        cr, sr = math.cos(roll_rad), math.sin(roll_rad)
        for s_idx in range(n_s):
            fs = s_idx / (n_s - 1)
            p, out_n = spine[s_idx], normals[s_idx]
            tang_dir = (spine[s_idx + 1] - p).normalized() if s_idx < n_s - 1 else (p - spine[s_idx - 1]).normalized()
            side_v = tang_dir.cross(out_n)
            side_v = side_v.normalized() if side_v.length > 1e-5 else Vector((1.0, 0.0, 0.0))
            if abs(roll_rad) > 1e-4:
                # Gently twist ribbon normal/side around strand axis past the scalp root (fs > 0.15)
                tw = ana.smoothstep(0.10, 0.55, fs)
                c_t = 1.0 + (cr - 1.0) * tw
                s_t = sr * tw
                side_r = (side_v * c_t + out_n * s_t).normalized()
                out_r  = (out_n * c_t - side_v * s_t).normalized()
            else:
                side_r, out_r = side_v, out_n
            # Soft narrow root -> lush mid-body -> gracefully tapered sleek tip (eliminates boxy crossed card ends!)
            # Stop UV at v=0.975 strictly inside the transparent top guard of hair_albedo.png
            tip_taper = 1.0 - (1.0 - tip) * (fs ** 2.2)
            env = (math.sin(math.pi * min(0.16 + 0.84 * fs, 0.992)) ** 0.45) * tip_taper
            hw = 0.5 * width_base * max(env, 0.16)
            arch_h = arch_scale * env
            v_uv = v_start + (0.975 - v_start) * fs
            rib_rows.append((
                bm.verts.new(p - side_r * hw),
                bm.verts.new(p + out_r * arch_h),
                bm.verts.new(p + side_r * hw),
                v_uv,
            ))
        for s_idx in range(n_s - 1):
            vl0, vm0, vr0, v0 = rib_rows[s_idx]
            vl1, vm1, vr1, v1 = rib_rows[s_idx + 1]
            for quad, (ua, ub) in [((vl0, vm0, vm1, vl1), (u_lo, u_mid)), ((vm0, vr0, vr1, vm1), (u_mid, u_hi))]:
                f = bm.faces.new(quad)
                f.smooth = True
                f.material_index = 0  # Multi-strand wispy hair card material
                for loop, uv in zip(f.loops, [(ua, v0), (ub, v0), (ub, v1), (ua, v1)]):
                    loop[uv_layer].uv = uv
                    loop[card_layer].uv = card_data

    # --- Tier 2: Full-Scalp Volumetric Multi-Layer Hair (Inner Under-Hair + Mid Body + Outer Canopy!) ---
    rng = np.random.default_rng({"long": 202, "medium": 42, "short": 101, "slick": 303}.get(style, 202))
    part_th = ana.LONG_PART_THETA if style in ("long", "medium") else (-0.30 if style == "short" else 0.0)

    if style == "short":
        # Natural modern textured short haircut: smooth anatomical hairline (forehead Z=0.072,
        # neat tapered sideburns in front of ear, tight arch cleanly over ear, full dense nape!)
        n_layers, n_cards, base_len, card_w, n_segs = 11, 70, 0.078, 0.027, 9
    elif style == "slick":
        # Clean modern swept-back masculine/unisex style with lifted front wave & tapered sides!
        n_layers, n_cards, base_len, card_w, n_segs = 11, 70, 0.098, 0.027, 10
    elif style == "medium":
        n_layers, n_cards, base_len, card_w, n_segs = 4, 46, 0.160, 0.021, 12
    else:  # long lush salon-layered feminine style
        n_layers, n_cards, base_len, card_w, n_segs = 4, 54, 0.245, 0.023, 15
    if extra == "xlong":
        # The same cut grown out past the shoulders
        base_len, n_segs = 0.335, 20

    # Exact anatomical masculine hairline Z(ath) for short/slick styles (evaluated DIRECTLY on the real head mesh!)
    def short_hairline_z(ath_val):
        return float(ana.short_hairline_z(ath_val))

    # Helper to project (th, z) cleanly onto exact head surface + radial loft (ZERO floating or clipping!)
    def head_surface_pt(th_val, z_val, loft):
        z_clamped = max(min(z_val, ana.HEAD_TOP_Z - 0.0005), -0.150)
        v_ex = float(np.interp(z_clamped, knots_z, knots_v))
        xh, yh, zh = ana.evaluate_head_surface(np.array([th_val]), np.array([v_ex]))
        p = Vector((float(xh[0]), float(yh[0]), float(zh[0])))
        ctr = Vector((0.0, 0.010, min(max(z_clamped, -0.06), 0.035)))
        rad = p - ctr
        out_n = rad.normalized() if rad.length > 1e-5 else Vector((0.0, 0.0, 1.0))
        return p + out_n * loft, out_n

    # --- Dedicated Barber-Styled Short & Slick-Back Hair Builders (ZERO Clay Bands, ZERO V-Notch, ZERO Sideburn Gaps!) ---
    if style in ("short", "slick"):
        # Helper: evaluate skull dome point from sagittal (x_s, y_s) coordinates -> (p, out_n)
        # Used for longitudinal top/crown locks that sweep cleanly backward (slick) or forward-and-up (short crop)!
        def skull_dome_pt(x_s, y_s, loft):
            # Map (x_s, y_s) onto upper skull dome cleanly using exact head surface in cylindrical/polar coords
            dx_c = x_s
            dy_c = y_s - 0.010
            r_xy = math.hypot(dx_c, dy_c)
            th_s = math.atan2(dx_c, -dy_c)
            # Estimate skull Z at (x_s, y_s) by normalized ellipsoidal crown profile matching head surface
            rx_d = 0.0755
            ry_d = 0.0845 if dy_c < 0.0 else 0.0955
            u2 = (dx_c / rx_d) ** 2 + (dy_c / ry_d) ** 2
            z_est = 0.030 + 0.0855 * math.sqrt(max(1.0 - min(u2, 0.96), 0.04))
            # Refine exact surface point at (th_s, z_est)
            p_surf, out_n = head_surface_pt(th_s, z_est, loft)
            return p_surf, out_n

        # skull_dome_pt places a lock by an estimated height, and the estimate is too low near the top:
        # nothing it places lands within about 25 mm of the apex. This one solves for the surface point
        # that really lies over (x_s, y_s), for the locks that close the crown.
        def crown_exact_pt(x_s, y_s, loft):
            axis_y = 0.008
            r_want = math.hypot(x_s, y_s - axis_y)
            az_want = math.atan2(x_s, -(y_s - axis_y))
            z_max = ana.HEAD_TOP_Z - 0.0005
            th, z = az_want, min(ana.HEAD_TOP_Z - r_want * r_want / 0.25, z_max)
            for _ in range(5):
                here, _n = head_surface_pt(th, z, 0.0)
                lower, _n = head_surface_pt(th, z - 0.002, 0.0)
                r_here = math.hypot(here.x, here.y - axis_y)
                r_lower = math.hypot(lower.x, lower.y - axis_y)
                th += (az_want - math.atan2(here.x, -(here.y - axis_y)) + math.pi) % (2.0 * math.pi) - math.pi
                z = min(z - (r_want - r_here) * 0.002 / max(r_lower - r_here, 1e-5), z_max)
            here, out_n = head_surface_pt(th, z, 0.0)
            r_here = math.hypot(here.x, here.y - axis_y)
            if r_want < r_here:
                # Inside the highest ring the surface can be asked for: straight in toward the apex
                k = r_want / max(r_here, 1e-6)
                here = Vector((0.0, axis_y, ana.HEAD_TOP_Z)).lerp(here, k)
                out_n = Vector((0.0, 0.0, 1.0)).lerp(out_n, k).normalized()
            return here + out_n * loft, out_n

        # ZONE A: Clean Dense Tapered Sides, Full Neat Sideburns & Smooth Occipital Nape (Both Short & Slick!)
        # Starts cleanly behind masculine temple corners (ath >= 0.88) & flows right down in front of ears!
        n_side_layers = 9
        n_side_cols   = 76
        for lay in range(n_side_layers):
            lt = lay / max(n_side_layers - 1, 1)
            for ic in range(n_side_cols):
                side_s = +1.0 if (ic % 2 == 0) else -1.0
                col_f = ((ic // 2) + 0.5 + float(rng.uniform(-0.30, 0.30))) / max(n_side_cols // 2, 1)
                ath = 0.88 + (math.pi - 0.88) * float(np.clip(col_f, 0.0, 1.0))
                th = side_s * ath
                z_hl = short_hairline_z(ath)
                # Root heights staggered smoothly from just above hairline up to parietal ridge (z ~ 0.088)
                z_top_side = 0.088 - 0.008 * ana.smoothstep(1.8, 3.1, ath)
                z_start = (z_hl + 0.010) + max(z_top_side - (z_hl + 0.010), 0.012) * (lt ** 0.88) + float(rng.uniform(-0.006, 0.006))
                z_start = max(z_hl + 0.006, min(z_top_side, z_start))

                # Sleek barber taper: close-cropped (+2.2..4.2mm) near sideburns/nape, fuller (+5.5..8.5mm) at parietal ridge!
                upper_w = ana.smoothstep(0.016, 0.078, z_start)
                back_sweep = (0.38 if style == "slick" else 0.14) * (0.45 + 0.55 * upper_w) * ana.smoothstep(2.90, 1.05, ath)
                z_drop = (0.026 + 0.026 * upper_w) * float(rng.uniform(0.86, 1.16))
                z_end_hl = short_hairline_z(min(math.pi, ath + back_sweep))
                z_drop_c = min(z_drop, max(0.012, z_start - (z_end_hl - 0.002)))

                loft_base = 0.0024 + 0.0046 * upper_w + 0.0018 * lt * upper_w + float(rng.uniform(0.0, 0.0009))
                n_s = 7
                spine, normals = [], []
                for si in range(n_s):
                    fs = si / (n_s - 1)
                    ath_cur = min(math.pi, ath + back_sweep * (fs ** 0.85))
                    th_cur = side_s * ath_cur
                    z_lim = short_hairline_z(ath_cur)
                    z_cur = max(z_start - z_drop_c * fs, z_lim - 0.002)
                    # Tuck root cleanly into scalp (-0.8mm at fs=0) -> smooth barber loft -> feathered hugging tip!
                    loft_cur = -0.0008 * (1.0 - ana.smoothstep(0.0, 0.22, fs)) + loft_base * (0.48 + 0.52 * math.sin(math.pi * fs)) * ana.smoothstep(0.04, 0.28, fs)
                    p, out_n = head_surface_pt(th_cur, z_cur, loft_cur)
                    spine.append(p)
                    normals.append(out_n)

                w_side = (0.022 + 0.006 * upper_w) * float(rng.uniform(0.92, 1.08))
                # The lowest layers end on the visible hairline (sideburns, around the ear, nape):
                # their ends dissolve into strands instead of stopping as blunt tabs
                side_variant = CARD_LAYERED if lt < 0.5 else CARD_BODY
                add_ribbon(spine, normals, w_side, arch_scale=0.0010, roll_rad=float(rng.uniform(-0.05, 0.05)),
                           variant=side_variant, tip=0.48 if side_variant == CARD_BODY else 0.25)

        # ZONE B: Full Volumetric Crown & Top Styling (Clean Hairline at Z>=0.070, Roots Tucked Flush Into Scalp!)
        if style == "slick":
            # TRUE SWEPT-BACK EXECUTIVE POMP / SLICK BACK:
            # Roots tuck -1.6mm flush INTO the clean masculine forehead hairline (Z~0.072..0.078 -> ZERO square root tabs!)
            # and sweep continuously UP (+11..15mm handsome wave!) and BACKWARD over the crown to the occiput!
            n_rows = 10
            n_cols = 40
            for ir in range(n_rows):
                rt = ir / max(n_rows - 1, 1)  # 0 = clean front forehead hairline -> 1 = mid-back crown
                for ic in range(n_cols):
                    u_x = -1.0 + 2.0 * ((ic + 0.5 + float(rng.uniform(-0.30, 0.30))) / n_cols)
                    u_x = float(np.clip(u_x, -0.98, 0.98))
                    x0 = u_x * 0.062
                    # Clean natural masculine forehead hairline (y ~ -0.054 center -> -0.036 temples -> Z ~ 0.072..0.078!)
                    temple_back = 0.018 * (u_x * u_x)
                    # Very gentle jitter ONLY back behind hairline (keeps forehead hairline razor-clean & natural!)
                    y_jit = float(rng.uniform(-0.0020, 0.0020)) if ir == 0 else float(rng.uniform(-0.005, 0.005))
                    y0 = (-0.054 + temple_back) + rt * (0.088 - 0.45 * temple_back) + y_jit
                    s_len = (0.074 + 0.022 * (1.0 - abs(u_x) * 0.45)) * float(rng.uniform(0.88, 1.14))
                    x_drift = -x0 * 0.14 + float(rng.uniform(-0.003, 0.003))
                    front_w = ana.smoothstep(0.65, 0.0, rt) * (1.0 - 0.42 * (u_x * u_x))
                    wave_ph = float(rng.uniform(0.0, 2.0 * math.pi))
                    n_s = 10
                    spine, normals = [], []
                    for si in range(n_s):
                        fs = si / (n_s - 1)
                        xs = x0 + x_drift * (fs ** 0.9) + 0.0014 * math.sin(fs * 4.2 + wave_ph) * fs
                        ys = y0 + s_len * fs
                        # CRITICAL: Root (fs=0) tucks -1.6mm INTO scalp -> emerges smoothly out of hairline -> rises
                        # gracefully into a classic swept-back wave (+11..15mm) over the top! ZERO floating tabs!
                        root_tuck = -0.0016 * (1.0 - ana.smoothstep(0.0, 0.18, fs))
                        emerge = ana.smoothstep(0.05, 0.30, fs)
                        pomp_arc = (0.0125 * front_w + 0.0055 * (1.0 - front_w)) * (math.sin(math.pi * min(fs * 0.95, 1.0)) ** 0.80)
                        base_vol = (0.0030 + 0.0042 * (1.0 - 0.35 * abs(u_x))) * emerge
                        loft_cur = root_tuck + base_vol + pomp_arc * emerge
                        if ys <= 0.068:
                            p, out_n = skull_dome_pt(xs, ys, loft_cur)
                        else:
                            over = ys - 0.068
                            th_b = math.atan2(xs, -0.058)
                            z_b = max(0.065 - over * 1.15, -0.028)
                            p, out_n = head_surface_pt(th_b, z_b, loft_cur * (1.0 - 0.45 * min(over / 0.05, 1.0)))
                        spine.append(p)
                        normals.append(out_n)

                    w_top = (0.0165 + 0.0045 * (1.0 - abs(u_x))) * float(rng.uniform(0.92, 1.08))
                    # Front row grows out of the forehead: an irregular, thin growth line instead of root tabs
                    add_ribbon(spine, normals, w_top, arch_scale=0.0013, roll_rad=float(rng.uniform(-0.06, 0.06)),
                               variant=CARD_HAIRLINE if ir == 0 else (CARD_LAYERED if ir == 1 else CARD_BODY))
        else:
            # MODERN HANDSOME TEXTURED SHORT CROP / LIFTED SIDE-SWEPT QUIFF (`Hair_Short_Modern`):
            # Smooth continuous modern side-swept top (ZERO jagged split crack!), clean masculine forehead
            # hairline at Z ~ 0.070..0.076 (never hangs down onto eyebrows!), lush textured barber volume (+10..15mm)!
            n_rows = 10
            n_cols = 40
            for ir in range(n_rows):
                rt = ir / max(n_rows - 1, 1)  # 0 = back crown -> 1 = upper front hairline
                for ic in range(n_cols):
                    u_x = -1.0 + 2.0 * ((ic + 0.5 + float(rng.uniform(-0.32, 0.32))) / n_cols)
                    u_x = float(np.clip(u_x, -0.98, 0.98))
                    x0 = u_x * 0.062
                    # Stagger roots from back crown (+0.058) forward to clean upper forehead (-0.050 + temple_pull)
                    temple_pull = 0.017 * (u_x * u_x)
                    y0 = 0.056 - rt * (0.105 - temple_pull) + float(rng.uniform(-0.005, 0.005))
                    # Smooth continuous modern side-sweep (+X diagonal sweep, tapering gently near right temple — ZERO hard split!)
                    sweep_blend = ana.smoothstep(-0.78, -0.15, u_x)
                    sweep_x = (-0.008 * (1.0 - sweep_blend) + 0.024 * sweep_blend) * (0.72 + 0.28 * (1.0 - abs(u_x))) + float(rng.uniform(-0.005, 0.005))
                    # Clean masculine forehead hairline boundary (y >= -0.058 center -> Z >= 0.068! Natural stylish crop!)
                    x_est_end = x0 + sweep_x * 0.75
                    y_hairline = -0.058 + 0.018 * (min(abs(x_est_end) / 0.064, 1.0) ** 2.0)
                    fwd_want = (0.044 + 0.012 * (1.0 - abs(u_x) * 0.4)) * float(rng.uniform(0.86, 1.14))
                    quiff_w = ana.smoothstep(0.56, 0.95, rt) * (1.0 - 0.46 * (u_x * u_x))
                    y_end = max(y0 - fwd_want, y_hairline - 0.003 * quiff_w)
                    # Near the front hairline, lift & sweep diagonally across-and-slightly-back into a handsome textured quiff!
                    if (y0 - y_end) < 0.020:
                        y_end = y0 - 0.008 + 0.014 * quiff_w
                        sweep_x += 0.016 * sweep_blend

                    wave_ph = float(rng.uniform(0.0, 2.0 * math.pi))
                    n_s = 8
                    spine, normals = [], []
                    for si in range(n_s):
                        fs = si / (n_s - 1)
                        xs = x0 + sweep_x * (fs ** 0.86) + 0.0015 * math.sin(fs * 4.8 + wave_ph) * fs
                        ys = y0 + (y_end - y0) * fs
                        crown_w = 1.0 - 0.40 * (min(abs(xs) / 0.068, 1.0) ** 1.8)
                        root_tuck = -0.0014 * (1.0 - ana.smoothstep(0.0, 0.20, fs))
                        emerge = ana.smoothstep(0.05, 0.30, fs)
                        quiff_lift = 0.0098 * quiff_w * (fs ** 0.70) * math.sin(math.pi * min(0.16 + 0.80 * fs, 0.98))
                        base_vol = (0.0055 + 0.0082 * crown_w) * (0.50 + 0.50 * math.sin(math.pi * fs))
                        loft_cur = root_tuck + (base_vol + quiff_lift + 0.0018 * (ir % 3) * crown_w * math.sin(math.pi * fs)) * emerge
                        p, out_n = skull_dome_pt(xs, ys, loft_cur)
                        spine.append(p)
                        normals.append(out_n)

                    w_top = (0.0165 + 0.0045 * (1.0 - abs(u_x))) * float(rng.uniform(0.92, 1.08))
                    # The front rows are rooted right on the forehead hairline and lift up and back: their exposed
                    # roots must be an irregular growth line, not solid tabs; the rows behind feather into them
                    front_variant = CARD_HAIRLINE if ir >= n_rows - 3 else (CARD_LAYERED if ir >= n_rows - 5 else CARD_BODY)
                    add_ribbon(spine, normals, w_top, arch_scale=0.0013, roll_rad=float(rng.uniform(-0.07, 0.07)),
                               variant=front_variant, tip=0.48 if front_variant == CARD_BODY else 0.25)

            # Back of the crown: the top rows above are combed forward and the side layers start at the
            # parietal ridge, which leaves the dome between them bare. Four rows grow down the back from
            # under the top rows to over the side layers, turning a little around the whorl. Each row
            # reaches well over the next and its ends lie down ragged, so no row shows as a ledge.
            # (z of the roots, z of the ends, number of locks, nearest azimuth to the front)
            for z_r, z_e, n_back, ath_min in ((0.1165, 0.089, 16, 1.90), (0.1120, 0.081, 22, 1.60),
                                              (0.1040, 0.074, 28, 1.40), (0.0950, 0.067, 32, 1.30)):
                for ic in range(n_back):
                    side_s = +1.0 if (ic % 2 == 0) else -1.0
                    col_f = ((ic // 2) + 0.5 + float(rng.uniform(-0.30, 0.30))) / (n_back // 2)
                    ath = ath_min + (math.pi - ath_min) * float(np.clip(col_f, 0.0, 1.0))
                    z_root = z_r + float(rng.uniform(-0.003, 0.003))
                    z_end = z_e + float(rng.uniform(-0.007, 0.007))
                    loft_base = float(rng.uniform(0.0072, 0.0092))
                    n_s = 8
                    spine, normals = [], []
                    for si in range(n_s):
                        fs = si / (n_s - 1)
                        z_cur = z_root + (z_end - z_root) * (fs ** 1.3)
                        loft_cur = (-0.0010 * (1.0 - ana.smoothstep(0.0, 0.20, fs))
                                    + loft_base * (0.22 + 0.78 * math.sin(math.pi * fs ** 0.8)) * ana.smoothstep(0.04, 0.28, fs))
                        p, out_n = head_surface_pt(side_s * ath + 0.10 * fs, z_cur, loft_cur)
                        spine.append(p)
                        normals.append(out_n)
                    add_ribbon(spine, normals, float(rng.uniform(0.020, 0.025)), arch_scale=0.0012,
                               roll_rad=float(rng.uniform(-0.06, 0.06)), variant=CARD_LAYERED if ic % 3 else CARD_BODY, tip=0.3)

        # Crown: the rows above part around the apex (see crown_exact_pt) and leave the cap bare there.
        # Two layers of locks run straight over it in the direction of the cut, as high off the scalp as
        # the rows beside them: front to back when slicked, back to front with the side sweep when cropped.
        for lay in range(2):
            n_crown = 11
            for ic in range(n_crown):
                x0 = (-1.0 + 2.0 * ((ic + 0.5 * lay + 0.25 + float(rng.uniform(-0.2, 0.2))) / n_crown)) * 0.035
                if style == "slick":
                    y_from, y_to, x_sweep, body, arc = -0.034, 0.052, -0.10 * x0, 0.0040, 0.0090
                else:
                    y_from, y_to, x_sweep, body, arc = 0.048, -0.032, 0.012, 0.0065, 0.0060
                y_from += float(rng.uniform(-0.004, 0.004))
                y_to += float(rng.uniform(-0.004, 0.004))
                n_s = 10
                spine, normals = [], []
                for si in range(n_s):
                    fs = si / (n_s - 1)
                    loft_cur = (-0.0012 * (1.0 - ana.smoothstep(0.0, 0.15, fs))
                                + (body + 0.0016 * lay + arc * math.sin(math.pi * fs)) * ana.smoothstep(0.04, 0.22, fs))
                    p, out_n = crown_exact_pt(x0 + x_sweep * fs, y_from + (y_to - y_from) * fs, loft_cur)
                    spine.append(p)
                    normals.append(out_n)
                add_ribbon(spine, normals, float(rng.uniform(0.017, 0.021)), arch_scale=0.0012,
                           roll_rad=float(rng.uniform(-0.05, 0.05)), variant=CARD_BODY)

        # ZONE C: Soft Scalp-Tucked Forehead Hairline Transition Strands (seamless flush growth out of forehead!)
        n_edge = 38
        for ie in range(n_edge):
            u_e = -1.0 + 2.0 * ((ie + 0.5) / n_edge)
            x_e = u_e * 0.057
            y_e = -0.052 + 0.016 * (u_e * u_e)
            n_s = 7
            spine, normals = [], []
            for si in range(n_s):
                fs = si / (n_s - 1)
                root_tuck = -0.0016 * (1.0 - ana.smoothstep(0.0, 0.22, fs))
                emerge = ana.smoothstep(0.08, 0.36, fs)
                if style == "slick":
                    xs = x_e * (1.0 - 0.08 * fs)
                    ys = y_e + 0.040 * fs
                    loft_e = root_tuck + (0.0022 + 0.0082 * (fs ** 0.80)) * emerge
                else:
                    sw_e = ana.smoothstep(-0.75, -0.15, u_e)
                    xs = x_e + (-0.006 * (1.0 - sw_e) + 0.018 * sw_e) * fs
                    ys = y_e + 0.022 * fs
                    loft_e = root_tuck + (0.0022 + 0.0074 * math.sin(math.pi * min(fs * 0.88, 1.0))) * emerge
                p, out_n = skull_dome_pt(xs, ys, loft_e)
                spine.append(p)
                normals.append(out_n)
            add_ribbon(spine, normals, float(rng.uniform(0.013, 0.016)), arch_scale=0.0009, roll_rad=float(rng.uniform(-0.05, 0.05)),
                       variant=CARD_HAIRLINE, tip=0.22)

    else:
      for lay in range(n_layers):
        lay_t = lay / max(n_layers - 1, 1)
        for ic in range(n_cards):
            th = -math.pi + 2.0 * math.pi * (ic + 0.5 * (lay % 2)) / n_cards
            ath = abs(th)
            # Cohesive salon length profile (smooth natural graduation, ZERO jagged uneven crossed ends!)
            len_var = float(rng.uniform(0.94, 1.05))

            # Outer Canopy Layers (rooted on upper crown & part, cascading smoothly over mid & inner body!)
            root_elev = 0.56 + 0.44 * lay_t + float(rng.uniform(-0.020, 0.020))
            phi_start = max(0.0, (1.0 - root_elev) * 0.80)
            strand_len = base_len * (0.84 + 0.20 * ana.smoothstep(0.22, 1.15, ath)) * (0.90 + 0.14 * lay_t) * len_var

            d_part = th - part_th
            side_dir = 1.0 if d_part >= 0 else -1.0
            part_sweep = side_dir * (0.80 + 0.22 * math.exp(-0.5 * ((d_part / 0.38) ** 2))) * math.exp(-0.5 * ((ath / 1.05) ** 2))

            spine, normals = [], []
            r_layer_off = 0.0085 + 0.0095 * lay_t + float(rng.uniform(0.0, 0.0016))
            # COHERENT spatial wave phase by azimuth `th` so neighboring locks flow TOGETHER in parallel waves
            # instead of bending in opposite directions and crossing through each other at the ends!
            wave_phase = th * 2.2 + float(rng.uniform(-0.22, 0.22))
            wave_freq  = 3.8
            wave_amp   = 0.0026 * (0.50 + 0.50 * lay_t)

            for s_idx in range(n_segs):
                fs = s_idx / (n_segs - 1)
                th_cur = th + part_sweep * (fs ** 0.72)
                if abs(th_cur) < 0.86 and fs > 0.14:
                    push = ana.smoothstep(0.14, 0.60, fs) * (0.86 - abs(th_cur)) * 0.90
                    th_cur += math.copysign(push, th_cur if abs(th_cur) > 1e-4 else side_dir)

                dist = fs * strand_len
                phi = phi_start + dist / 0.086
                crown_lift = 0.0052 * math.exp(-0.5 * ((phi / 0.65) ** 2)) * (0.5 + 0.5 * lay_t)

                if phi < 1.52:
                    # Query the actual reshaped cranial surface so outer long/medium hair wraps the
                    # true 360° reference skull & higher crown with ZERO bald-spot poke-through!
                    pz_dome = 0.030 + (ana.HEAD_TOP_Z - 0.030) * math.cos(phi)
                    p_s, out_n = head_surface_pt(th_cur, pz_dome, r_layer_off + crown_lift + 0.0045)
                    px, py, pz = p_s.x, p_s.y, p_s.z
                else:
                    hang = (phi - 1.52) * 0.086
                    # Drape straight down from the actual reshaped skull equator (z=0.030) with soft salon bevel
                    p_eq_out, _ = head_surface_pt(th_cur, 0.030, r_layer_off + 0.0055)
                    s_curve = 0.0024 * math.sin(fs * 3.1) - 0.0032 * (fs ** 1.8)
                    px = p_eq_out.x + math.sin(th_cur) * s_curve
                    py = p_eq_out.y - math.cos(th_cur) * (0.0012 * (fs ** 1.8))
                    pz = 0.030 - hang
                    if pz < -0.108:
                        sh_t = min((-0.108 - pz) / 0.085, 1.0)
                        px += math.copysign(0.016 * (sh_t ** 1.25), px)
                        py += 0.010 * sh_t * (1.0 if py >= 0 else -0.35)

                wave = wave_amp * math.sin(fs * wave_freq + wave_phase) * (fs ** 0.85)
                p = Vector((px + wave * math.cos(th_cur), py + wave * math.sin(th_cur), pz))
                rad_vec = p - Vector((0.0, 0.010, min(max(p.z, -0.10), 0.035)))
                out_n = rad_vec.normalized() if rad_vec.length > 1e-5 else Vector((0.0, 0.0, 1.0))
                spine.append(p)
                normals.append(out_n)

            # Gentle parallel alignment (<= 5 deg roll -> ZERO crossed X-intersection cards!)
            roll_a = float(rng.uniform(-0.08, 0.08))
            add_ribbon(spine, normals, card_w * float(rng.uniform(0.92, 1.10)), arch_scale=0.0018, roll_rad=roll_a)

    # --- Tier 2B: TRUE FULL-SCALP UNDER-HAIR & MID-VOLUME BODY LAYERS (Long & Medium!) ---
    # Real human hair grows across the ENTIRE scalp (temples, parietal sides above/behind ears,
    # occiput, and nape of neck) — all aligned cohesively in parallel (ZERO cross-angled intersecting sheets!)
    if style in ("long", "medium"):
        z_bottom_target = -0.168 if style == "long" else -0.096
        if extra == "xlong":
            z_bottom_target = -0.212
        inner_tiers = [
            # (z_root_lo, z_root_hi, ath_min, n_cards_t, loft_root, loft_hang, width_t, roll_max, len_frac, hug_neck)
            (-0.032,  0.004, 1.68, 36, 0.0022, 0.0060, 0.027, 0.06, 0.88, 0.72),  # Deep nape under-hair!
            (-0.004,  0.030, 1.48, 42, 0.0034, 0.0090, 0.026, 0.07, 0.92, 0.45),  # Behind-ear & lower occiput!
            ( 0.024,  0.056, 1.24, 46, 0.0048, 0.0115, 0.025, 0.08, 0.95, 0.12),  # Mid-parietal gravity body!
            ( 0.052,  0.082, 1.08, 48, 0.0068, 0.0145, 0.024, 0.08, 0.98, 0.00),  # Upper-mid volumetric bridge!
            ( 0.018,  0.072, 1.32, 34, 0.0052, 0.0125, 0.023, 0.09, 0.93, 0.22),  # Parallel mid-volume filler!
        ]
        for t_idx, (z_lo, z_hi, ath_min, n_c_t, loft_r, loft_h, w_t, roll_m, len_f, hug_neck) in enumerate(inner_tiers):
            for ic in range(n_c_t):
                side_s = +1.0 if (ic % 2 == 0) else -1.0
                frac_a = ((ic // 2) + 0.5 + float(rng.uniform(-0.30, 0.30))) / max(n_c_t // 2, 1)
                ath_r = ath_min + (math.pi - ath_min) * float(np.clip(frac_a, 0.0, 1.0))
                th_r = side_s * ath_r
                z_start = float(rng.uniform(z_lo, z_hi))
                if z_start < 0.036 and abs(ath_r - 1.48) < 0.24:
                    z_start = max(z_start, 0.032 + 0.008 * float(rng.uniform(0.0, 1.0)))

                z_end = (z_bottom_target + float(rng.uniform(-0.007, 0.010))) * len_f + z_start * (1.0 - len_f)
                z_end = min(z_end, z_start - 0.060)
                # Coherent wave phase by azimuth `th_r` so inner & outer locks flow cleanly TOGETHER!
                w_ph = th_r * 2.2 + float(rng.uniform(-0.20, 0.20))
                w_amp = 0.0016 + 0.0008 * (t_idx / 4.0)
                n_s_in = 14 if extra == "xlong" else (11 if style == "long" else 9)

                # Precompute gravity hang anchor at widest skull equator (z ~ 0.015) so side hair
                # falls straight downward by gravity instead of bending inward into the cheeks/jaw!
                z_eq = min(z_start, 0.018)
                ear_clr_eq = 0.010 * math.exp(-0.5 * (((ath_r - 1.52) / 0.22) ** 2))
                p_eq, _ = head_surface_pt(th_r, z_eq, loft_h + ear_clr_eq)

                spine, normals = [], []
                for si in range(n_s_in):
                    fs = si / (n_s_in - 1)
                    z_cur = z_start + (z_end - z_start) * (fs ** 1.04)
                    th_flow = th_r
                    # Root tucks flush into scalp (-0.8mm) -> smoothly builds to natural volumetric loft
                    loft_cur = -0.0008 * (1.0 - ana.smoothstep(0.0, 0.16, fs)) + (loft_r * (1.0 - fs) + loft_h * fs) * ana.smoothstep(0.05, 0.30, fs)

                    if z_cur >= z_eq:
                        ear_clr = 0.010 * math.exp(-0.5 * (((abs(th_flow) - 1.52) / 0.22) ** 2)) * math.exp(-0.5 * (((z_cur - 0.008) / 0.028) ** 2))
                        p, out_n = head_surface_pt(th_flow, z_cur, loft_cur + ear_clr)
                    else:
                        # Gravity vertical drape from skull equator (only posterior nape tiers hug softly toward back of neck!)
                        back_only = ana.smoothstep(1.52, 2.15, abs(th_flow)) * hug_neck
                        neck_r_x = 0.060 + loft_cur * 1.4
                        neck_r_y = 0.070 + loft_cur * 1.5
                        nx_p = neck_r_x * math.sin(th_flow)
                        ny_p = 0.016 - neck_r_y * math.cos(th_flow)
                        blend_n = ana.smoothstep(z_eq, -0.105, z_cur) * back_only
                        px = p_eq.x * (1.0 - blend_n) + nx_p * blend_n
                        py = p_eq.y * (1.0 - blend_n) + ny_p * blend_n
                        if z_cur < -0.112:
                            # Gentle shoulder/collar drape so tips clear the crewneck cleanly
                            sh_t = min((-0.112 - z_cur) / 0.080, 1.0)
                            px += math.copysign(0.018 * (sh_t ** 1.2), px)
                            py += 0.012 * sh_t * (1.0 if py >= 0 else -0.45)
                        p = Vector((px, py, z_cur))
                        rad_v = p - Vector((0.0, 0.014, z_cur))
                        out_n = rad_v.normalized() if rad_v.length > 1e-5 else Vector((0.0, 1.0, 0.0))

                    # Subtle organic lock wave
                    wv = w_amp * math.sin(fs * 4.6 + w_ph) * ana.smoothstep(0.15, 0.85, fs)
                    p = p + Vector((wv * math.cos(th_flow), wv * math.sin(th_flow), 0.0))
                    spine.append(p)
                    normals.append(out_n)

                roll_in = float(rng.uniform(-roll_m, roll_m))
                add_ribbon(spine, normals, w_t * float(rng.uniform(0.86, 1.18)), arch_scale=0.0018, roll_rad=roll_in, shed=False)

    # Crown-cap bridging strands right across the top apex (eliminates ANY circular bald swirl hole!)
    # Long cuts only: the short and slicked tops are combed in rows and close their own crown.
    for ci in range(24 if style in ("long", "medium") else 0):
        ang_c = 2.0 * math.pi * ci / 24.0
        spine, normals = [], []
        c_segs = 7
        for si in range(c_segs):
            fs = si / (c_segs - 1)
            r_c = -0.018 + 0.068 * fs
            cx = r_c * math.sin(ang_c)
            cy = 0.010 - r_c * math.cos(ang_c)
            cz = ana.HEAD_TOP_Z + 0.0060 + 0.0040 * math.sin(math.pi * fs) - 0.016 * (fs ** 2)
            spine.append(Vector((cx, cy, cz)))
            normals.append(Vector((0.25 * math.sin(ang_c) * fs, -0.25 * math.cos(ang_c) * fs, 1.0)).normalized())
        add_ribbon(spine, normals, 0.028, arch_scale=0.0016, shed=False)

    # --- Tier 3: Scalp-Rooted Face-Framing Waves (Anchored Flush Into Scalp, Zero Floating Seam!) ---
    if style in ("long", "medium"):
        for bi in range(38):
            is_main_sweep = (bi < 23)
            side = -1.0 if is_main_sweep else +1.0
            s_loc = (bi / 22.0) if is_main_sweep else ((bi - 23) / 14.0)
            depth_lay = (bi % 3) * 0.0020

            b_segs = 11
            spine, normals = [], []
            # Root anchored cleanly along the crown part line (zero scalp strip gap above bangs!)
            th0 = part_th + float(rng.uniform(-0.07, 0.07)) + side * (0.04 + 0.28 * (s_loc ** 1.1))
            z0  = ana.LONG_HAIRLINE_TOP_Z - 0.015 * s_loc + float(rng.uniform(-0.0025, 0.0025))
            # Sweep gracefully across upper temple and drape cleanly beside outer cheekbones
            th1 = side * (0.94 + 0.42 * (s_loc ** 0.85))
            z1  = 0.022 - 0.095 * (s_loc ** 1.15) + float(rng.uniform(-0.005, 0.005))
            wave_p = float(rng.uniform(0.0, 2.0 * math.pi))

            for si in range(b_segs):
                fs = si / (b_segs - 1)
                th_b = th0 + (th1 - th0) * (fs ** 0.78)
                bz   = z0 + (z1 - z0) * (fs ** 1.32) + 0.0045 * math.sin(math.pi * fs)
                # Root (fs=0) sits 1.2mm INSIDE scalp cap -> lifts smoothly to natural hair loft over temples/cheeks!
                root_tuck = -0.0012 * (1.0 - ana.smoothstep(0.0, 0.20, fs))
                body_loft = (0.0045 + 0.0060 * math.sin(math.pi * min(fs * 0.92, 1.0)) + depth_lay) * ana.smoothstep(0.05, 0.42, fs)
                cheek_flare = 0.012 * ana.smoothstep(0.028, -0.045, bz)
                p, out_n = head_surface_pt(th_b, max(bz, -0.075), root_tuck + body_loft + cheek_flare)
                # Subtle organic strand wave only past the rooted hairline zone
                wave_s = 0.0020 * math.sin(fs * 4.5 + wave_p) * ana.smoothstep(0.18, 0.75, fs)
                p = p + Vector((wave_s * math.cos(th_b), wave_s * math.sin(th_b), 0.0))
                spine.append(p)
                normals.append(out_n)

            w_bang = float(rng.uniform(0.0125, 0.0185))
            add_ribbon(spine, normals, w_bang, arch_scale=0.0014, shed=False)

    # --- Extras on top of the base cut ---
    if extra == "bangs":
        # Fringe: three staggered rows combed forward from the crown and down over the forehead to the
        # brows, a little longer toward the temples. The roots lie under the top hair, fanning out of a
        # narrow section behind the part, so no scalp shows between the fringe and the hair behind it.
        # Inner row first; each further row sits higher off the head and ends lower.
        for row in range(3):
            n_fringe = 24 - 2 * row
            for i in range(n_fringe):
                u = -1.0 + 2.0 * ((i + 0.5 + float(rng.uniform(-0.25, 0.25))) / n_fringe)
                th_f = u * 0.80
                z_root = 0.1145 - 0.0045 * (u * u) + 0.0010 * row + float(rng.uniform(-0.0015, 0.0015))
                z_tip = 0.047 - 0.011 * (u * u) - 0.0030 * row + float(rng.uniform(-0.003, 0.003))
                spine, normals = [], []
                n_s = 11
                for si in range(n_s):
                    fs = si / (n_s - 1)
                    z_cur = z_root + (z_tip - z_root) * (fs ** 1.25)
                    # Out of the scalp and clear of the cap, a soft bulge over the brow of the skull, back
                    # toward the forehead at the tip
                    over_brow = min(max((fs - 0.35) / 0.65, 0.0), 1.0)
                    loft = (-0.0010 * (1.0 - ana.smoothstep(0.0, 0.15, fs))
                            + (0.0042 + 0.0014 * row + 0.0042 * math.sin(math.pi * min(over_brow * 0.9, 1.0))) * ana.smoothstep(0.03, 0.2, fs))
                    th_cur = th_f * (0.45 + 0.55 * ana.smoothstep(0.0, 0.45, fs)) + 0.03 * u * fs
                    p, out_n = head_surface_pt(th_cur, z_cur, loft)
                    spine.append(p)
                    normals.append(out_n)
                add_ribbon(spine, normals, float(rng.uniform(0.014, 0.019)), arch_scale=0.0012,
                           roll_rad=float(rng.uniform(-0.05, 0.05)), variant=CARD_LAYERED, tip=0.6, shed=False)

    if extra == "ponytail":
        # Tail: a bundle of long cards tied at the back of the crown. It leaves the tie pointing up and
        # back, arcs over within a few centimetres and hangs down behind the neck; pinched at the tie,
        # fullest a third of the way down, thinning toward the ends.
        tie, tie_n = head_surface_pt(math.pi, 0.066, 0.006)
        up = Vector((0.0, 0.0, 1.0))
        across = Vector((1.0, 0.0, 0.0))
        lean0 = math.atan2((tie_n + 0.45 * up).z, (tie_n + 0.45 * up).y)   # direction in the Y-Z plane at the tie
        n_tail = 56
        for i in range(n_tail):
            around = 2.0 * math.pi * (i + float(rng.uniform(-0.3, 0.3))) / n_tail
            depth = 0.35 + 0.65 * math.sqrt(float(rng.uniform(0.0, 1.0)))        # how far out in the bundle this lock lies
            length = float(rng.uniform(0.200, 0.265))
            n_s = 16
            centre = tie.copy()
            spine, normals = [], []
            for si in range(n_s):
                fs = si / (n_s - 1)
                s = fs * length
                lean = lean0 + (-0.5 * math.pi - lean0) * ana.smoothstep(0.0, 0.065, s)
                axis = Vector((0.0, math.cos(lean), math.sin(lean)))
                if si > 0:
                    centre = centre + axis * (length / (n_s - 1))
                radial = across * math.cos(around) + axis.cross(across) * math.sin(around)
                girth = 0.0050 + 0.0165 * (math.sin(math.pi * min(0.12 + 0.80 * fs, 1.0)) ** 0.7)
                sway = 0.0022 * math.sin(fs * 5.0 + around * 2.0) * fs
                spine.append(centre + radial * (girth * depth) + across * sway)
                normals.append(radial)
            add_ribbon(spine, normals, float(rng.uniform(0.012, 0.017)), arch_scale=0.0014,
                       roll_rad=float(rng.uniform(-0.25, 0.25)), variant=CARD_BODY if i % 3 else CARD_LAYERED, tip=0.4, shed=False)

    if extra == "bun":
        # Bun: hair wound around a slightly flattened ball on the back of the crown. Each card is an arc
        # of the winding, a third of the way around, drifting a little up or down as it goes.
        seat, seat_n = head_surface_pt(math.pi, 0.090, 0.0)
        centre = seat + seat_n * 0.020
        e1 = Vector((1.0, 0.0, 0.0))
        e2 = seat_n.cross(e1).normalized()
        bun_r = 0.029
        for band in range(7):
            lat0 = math.radians(-48.0 + 21.0 * band)
            n_arcs = 7 if band >= 5 else 11
            for a_i in range(n_arcs):
                lon0 = 2.0 * math.pi * (a_i + float(rng.uniform(0.0, 1.0))) / n_arcs
                sweep = float(rng.uniform(1.8, 2.6)) * (1.0 if band % 2 == 0 else -1.0)
                drift = float(rng.uniform(-0.16, 0.16))
                shell = bun_r * (1.0 + float(rng.uniform(-0.03, 0.06)))
                spine, normals = [], []
                n_s = 9
                for si in range(n_s):
                    fs = si / (n_s - 1)
                    lat = min(lat0 + drift * fs, math.radians(84.0))
                    lon = lon0 + sweep * fs
                    out = (e1 * math.cos(lon) + e2 * math.sin(lon)) * math.cos(lat) + seat_n * (0.82 * math.sin(lat))
                    spine.append(centre + out * shell)
                    normals.append(out.normalized())
                add_ribbon(spine, normals, float(rng.uniform(0.011, 0.015)), arch_scale=0.0016,
                           roll_rad=float(rng.uniform(-0.06, 0.06)), variant=CARD_BODY, tip=0.7, shed=False)

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name + "_Mesh")
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    col_hair.objects.link(obj)
    sub = obj.modifiers.new("Subsurf", 'SUBSURF')
    sub.levels = 1
    sub.render_levels = 1
    obj.hide_viewport = not visible
    obj.hide_render = not visible
    return obj


def build_hairstyles(col_avatar):
    col_hair = ensure_collection("Hairstyles", parent=col_avatar)
    return [_build_hair_cap_and_strands(col_hair, name, style=base, visible=(key == "long"), extra=extra)
            for key, (name, base, extra) in ana.HAIR_STYLES.items()]


# ---------------------------------------------------------------------------
# 8. Sculpted Ribbed Crewneck Woven Knit Top (Anatomical Drape & Fabric Folds)
# ---------------------------------------------------------------------------
def build_bust_garment(col_avatar):
    n_cols, n_rows = 96, 28
    angles = np.linspace(-math.pi, math.pi, n_cols, endpoint=False)
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")
    knots_v = np.array([0.00, 0.12, 0.22, 0.30, 0.38, 0.50, 0.64, 0.79, 0.90, 1.00])
    knots_z = np.array([ana.BUST_BOT_Z, ana.NECK_BASE_Z, -0.090, -0.072, -0.048, -0.014, 0.021, 0.066, 0.106, ana.HEAD_TOP_Z])

    verts = [[None] * n_cols for _ in range(n_rows)]
    for ir in range(n_rows):
        rt = ir / (n_rows - 1)
        for ic in range(n_cols):
            th = float(angles[ic])
            ath = abs(th)
            # Flattering sculpted crewneck scoop lower in front, gently higher across nape
            z_top = -0.166 * ana.smoothstep(1.35, 0.0, ath) - 0.140 * ana.smoothstep(0.0, 1.35, ath)
            z_val = (ana.BUST_BOT_Z - 0.004) * (1.0 - rt) + z_top * rt
            v_exact = float(np.interp(z_val, knots_z, knots_v))
            xh, yh, zh = ana.evaluate_head_surface(np.array([th]), np.array([v_exact]))
            p = Vector((float(xh[0]), float(yh[0]), float(zh[0])))
            rad = Vector((p.x, p.y - 0.01, 0.0))
            if rad.length > 1e-5:
                # Subtle rolled ribbed collar band (rt > 0.84) + organic soft shoulder/clavicle cloth folds!
                collar_rib = 0.0026 * math.exp(-0.5 * (((rt - 0.92) / 0.055) ** 2))
                collar_seam = -0.0010 * math.exp(-0.5 * (((rt - 0.83) / 0.025) ** 2))
                folds = (
                    0.0018 * math.sin(th * 5.0 + rt * 3.8)
                    + 0.0012 * math.cos(th * 9.0 - rt * 2.4)
                ) * (1.0 - rt) * ana.smoothstep(0.05, 0.45, rt)
                p += rad.normalized() * (0.0042 + collar_rib + collar_seam + folds)
            verts[ir][ic] = bm.verts.new(p)

    for ir in range(n_rows - 1):
        for ic in range(n_cols):
            icn = (ic + 1) % n_cols
            f = bm.faces.new((verts[ir][ic], verts[ir][icn], verts[ir + 1][icn], verts[ir + 1][ic]))
            f.smooth = True
            u0, u1 = (ic / n_cols) * 4.0, ((ic + 1) / n_cols) * 4.0
            v0, v1 = (ir / n_rows) * 1.6, ((ir + 1) / n_rows) * 1.6
            for loop, uv in zip(f.loops, [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]):
                loop[uv_layer].uv = uv

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new("Avatar_Garment_Mesh")
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(ana.GARMENT_STYLES["sweater"], mesh)
    col_avatar.objects.link(obj)
    sol = obj.modifiers.new("Solidify", 'SOLIDIFY')
    sol.thickness = 0.0036
    sol.offset = -1.0
    sub = obj.modifiers.new("Subsurf", 'SUBSURF')
    sub.levels = 1
    sub.render_levels = 1
    return obj


# ---------------------------------------------------------------------------
# 8B. More garments: T-shirt, turtleneck, hoodie, leather jacket
# ---------------------------------------------------------------------------
# All are shells over the bust like the sweater above, described on a grid: around the body (theta)
# by height (rt = 0 just below the bust's lower edge .. 1 at the garment's neckline). Only the top
# few centimetres of chest and shoulders are in view, so a garment's character is its neckline,
# collar, thickness and material. Material slots: 0 = the garment's own fabric, 1 / 2 = extras
# (generate_textures.build_and_assign_materials).
_BUST_KNOTS_V = np.array([0.00, 0.12, 0.22, 0.30, 0.38, 0.50, 0.64, 0.79, 0.90, 1.00])


def _bust_grid(theta, rt, neckline):
    """
    Bust surface under a garment: points and outward unit normals for grids `theta` and `rt`
    (same shape). neckline(|theta|) is the height where the garment ends at the top.
    """
    knots_z = np.array([ana.BUST_BOT_Z, ana.NECK_BASE_Z, -0.090, -0.072, -0.048, -0.014, 0.021, 0.066, 0.106, ana.HEAD_TOP_Z])
    z = (ana.BUST_BOT_Z - 0.004) * (1.0 - rt) + neckline(np.abs(theta)) * rt
    x, y, zz = ana.evaluate_head_surface(theta, np.interp(z, knots_z, _BUST_KNOTS_V))
    pts = np.stack([x, y, zz], axis=-1)
    normals = np.cross(np.gradient(pts, axis=1), np.gradient(pts, axis=0))
    normals /= np.maximum(np.linalg.norm(normals, axis=-1, keepdims=True), 1e-12)
    # Outward = away from the body's vertical axis
    radial = np.stack([pts[..., 0], pts[..., 1] - 0.01, np.zeros_like(pts[..., 0])], axis=-1)
    flip = np.sign(np.sum(normals * radial, axis=-1, keepdims=True))
    return pts, normals * np.where(flip == 0.0, 1.0, flip)


def _emit_grid(bm, uv_layer, pts, material, uv_scale=(4.0, 1.6), keep=None, closed=False):
    """
    Quads for a (rows, cols, 3) grid of points; `closed` joins the last column back to the first.
    keep: optional (rows, cols) mask of the quads to emit. uv_scale: texture repeats across / up the grid.
    """
    n_rows, n_cols = pts.shape[:2]
    verts = [[bm.verts.new(Vector(pts[ir, ic])) for ic in range(n_cols)] for ir in range(n_rows)]
    for ir in range(n_rows - 1):
        for ic in range(n_cols if closed else n_cols - 1):
            if keep is not None and not keep[ir, ic]:
                continue
            icn = (ic + 1) % n_cols
            f = bm.faces.new((verts[ir][ic], verts[ir][icn], verts[ir + 1][icn], verts[ir + 1][ic]))
            f.smooth = True
            f.material_index = material
            u0, u1 = (ic / n_cols) * uv_scale[0], ((ic + 1) / n_cols) * uv_scale[0]
            v0, v1 = (ir / n_rows) * uv_scale[1], ((ir + 1) / n_rows) * uv_scale[1]
            for loop, co in zip(f.loops, [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]):
                loop[uv_layer].uv = co
    return verts


def _cloth_folds(theta, rt, depth):
    """Soft folds that die out toward the neckline."""
    return depth * (np.sin(theta * 5.0 + rt * 3.8) + 0.65 * np.cos(theta * 9.0 - rt * 2.4)) * (1.0 - rt) * ana.smoothstep(0.05, 0.45, rt)


def _ring_grid(n_rows, n_cols=96):
    theta = np.linspace(-math.pi, math.pi, n_cols, endpoint=False)
    rt = np.linspace(0.0, 1.0, n_rows)
    return np.meshgrid(theta, rt)


def _finish_garment(col_avatar, bm, key, thickness):
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    name = ana.GARMENT_STYLES[key]
    mesh = bpy.data.meshes.new(name + "_Mesh")
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    col_avatar.objects.link(obj)
    sol = obj.modifiers.new("Solidify", 'SOLIDIFY')
    sol.thickness = thickness
    sol.offset = -1.0
    sub = obj.modifiers.new("Subsurf", 'SUBSURF')
    sub.levels = 1
    sub.render_levels = 1
    obj.hide_viewport = True
    obj.hide_render = True
    return obj


def _tee_neckline(ath):
    # A crew neck a touch lower and wider than the sweater's
    return -0.171 * ana.smoothstep(1.35, 0.0, ath) - 0.142 * ana.smoothstep(0.0, 1.35, ath)


def _tee_shell(bm, uv_layer, material):
    """Thin jersey with a narrow ribbed neckband."""
    theta, rt = _ring_grid(28)
    pts, normals = _bust_grid(theta, rt, _tee_neckline)
    off = 0.0028 + 0.0013 * np.exp(-0.5 * (((rt - 0.955) / 0.030) ** 2)) + _cloth_folds(theta, rt, 0.0011)
    _emit_grid(bm, uv_layer, pts + normals * off[..., None], material, closed=True)


def build_tee(col_avatar):
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")
    _tee_shell(bm, uv_layer, 0)
    return _finish_garment(col_avatar, bm, "tee", 0.0022)


def build_turtleneck(col_avatar):
    """The knit continued up the neck and folded over on itself at the top."""
    def neckline(ath):
        return -0.113 * ana.smoothstep(1.35, 0.0, ath) - 0.104 * ana.smoothstep(0.0, 1.35, ath)

    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")
    theta, rt = _ring_grid(40)
    pts, normals = _bust_grid(theta, rt, neckline)
    z = pts[..., 2]
    top = neckline(np.abs(theta))
    on_neck = ana.smoothstep(ana.NECK_BASE_Z - 0.012, ana.NECK_BASE_Z + 0.006, z)
    # Folded cuff over the top 26 mm: double thickness, rounded where it turns over
    cuff = ana.smoothstep(top - 0.030, top - 0.024, z) * (0.55 + 0.45 * np.sqrt(np.clip((top - z) / 0.006, 0.0, 1.0)))
    off = (0.0042 * (1.0 - on_neck) + 0.0034 * on_neck + 0.0030 * cuff
           + _cloth_folds(theta, np.clip(rt * 1.6, 0.0, 1.0), 0.0015) * (1.0 - on_neck))
    _emit_grid(bm, uv_layer, pts + normals * off[..., None], 0, uv_scale=(4.0, 2.4), closed=True)
    return _finish_garment(col_avatar, bm, "turtleneck", 0.0034)


def build_hoodie(col_avatar):
    """Thick fleece, the hood lying in a roll around the back of the neck, two drawstrings in front."""
    def neckline(ath):
        return -0.168 * ana.smoothstep(1.20, 0.0, ath) - 0.136 * ana.smoothstep(0.0, 1.20, ath)

    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")
    theta, rt = _ring_grid(30)
    ath = np.abs(theta)
    pts, normals = _bust_grid(theta, rt, neckline)
    behind = ana.smoothstep(0.75, 2.0, ath)
    hood = behind * np.exp(-0.5 * (((rt - 0.80) / 0.17) ** 2))
    off = (0.0062 + 0.0040 * np.exp(-0.5 * (((rt - 0.95) / 0.045) ** 2)) + 0.021 * hood
           + _cloth_folds(theta, rt, 0.0022) + 0.0030 * np.sin(theta * 7.0 + rt * 5.0) * hood)
    shell = pts + normals * off[..., None]
    shell[..., 2] += 0.011 * behind * ana.smoothstep(0.50, 0.92, rt)      # the roll stands up behind the neck
    _emit_grid(bm, uv_layer, shell, 0, closed=True)

    # Drawstrings: two cords hanging from the neckline, a few millimetres proud of the fleece
    for side in (-1.0, 1.0):
        rows = np.linspace(0.30, 0.955, 14)
        across = np.array([-0.5, 0.5]) * 0.030
        rt_c, d_th = np.meshgrid(rows, across, indexing="ij")
        th_c = side * (0.20 + 0.035 * np.sin(rt_c * 5.5 + side)) + d_th
        c_pts, c_normals = _bust_grid(th_c, rt_c, neckline)
        c_off = 0.0062 + 0.0040 * np.exp(-0.5 * (((rt_c - 0.95) / 0.045) ** 2)) + 0.0034
        _emit_grid(bm, uv_layer, c_pts + c_normals * c_off[..., None], 1, uv_scale=(0.2, 3.0))
    return _finish_garment(col_avatar, bm, "hoodie", 0.0040)


def build_leather_jacket(col_avatar):
    """
    Biker jacket worn open over a T-shirt: two front panels that part in a V, their edges folded
    back into lapels with a zip tape along each edge, and a fold-down collar around the neck.
    Slots: 0 leather, 1 the T-shirt, 2 zip metal.
    """
    def neckline(ath):
        return -0.160 * ana.smoothstep(1.20, 0.0, ath) - 0.133 * ana.smoothstep(0.0, 1.20, ath)

    def opening(rt):
        """Half-width of the open front in radians at height rt: a narrow gap below, wide at the collar."""
        return 0.15 + 0.50 * rt ** 1.7

    def body_offset(theta, rt):
        return 0.0085 + 0.0022 * np.sin(theta * 3.0 + rt * 2.6) * (1.0 - rt) * ana.smoothstep(0.05, 0.4, rt)

    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")
    _tee_shell(bm, uv_layer, 1)

    n_rows = 30
    rows = np.linspace(0.0, 1.0, n_rows)
    for side in (-1.0, 1.0):
        # Panel from the front edge around to the middle of the back; the first narrow column is the zip tape
        s = np.concatenate([[0.0, 0.013], np.linspace(0.04, 1.0, 46)])
        rt, ss = np.meshgrid(rows, s, indexing="ij")
        theta = side * (opening(rt) + (math.pi - opening(rt)) * ss)
        pts, normals = _bust_grid(theta, rt, neckline)
        panel = pts + normals * body_offset(theta, rt)[..., None]
        zip_cols = np.zeros((n_rows, len(s)), dtype=bool)
        zip_cols[:, 0] = True
        # (leather grain is about a millimetre across: many more texture repeats than cloth)
        _emit_grid(bm, uv_layer, panel, 0, keep=~zip_cols, uv_scale=(9.0, 5.0))
        _emit_grid(bm, uv_layer, panel + normals * 0.0010, 2, keep=zip_cols, uv_scale=(9.0, 5.0))

        # Lapel: the front edge folded back onto the chest, widest below the collar, running out toward the hem
        l_rows = np.linspace(0.10, 0.965, 22)
        across = np.linspace(0.0, 1.0, 6)
        rt_l, a_l = np.meshgrid(l_rows, across, indexing="ij")
        width = 0.34 * ana.smoothstep(0.10, 0.75, rt_l) * (1.0 - 0.60 * ana.smoothstep(0.86, 0.965, rt_l))
        th_l = side * (opening(rt_l) + width * a_l)
        l_pts, l_normals = _bust_grid(th_l, rt_l, neckline)
        lift = 0.0018 + 0.0042 * np.sin(math.pi * np.clip(a_l * 0.85, 0.0, 1.0)) ** 0.8 + 0.0012 * a_l
        _emit_grid(bm, uv_layer, l_pts + l_normals * (body_offset(th_l, rt_l) + lift)[..., None], 0, uv_scale=(1.6, 4.4))

        # Collar: stands up a little at the neck, folds over and lies on the shoulder; tapers to a point in front
        c_ath = np.linspace(0.58, math.pi, 40)
        profile = np.array([[0.0080, 0.000], [0.0095, 0.013], [0.0150, 0.016], [0.0200, 0.005], [0.0215, -0.017]])
        ath_c, j_c = np.meshgrid(c_ath, np.arange(len(profile)), indexing="ij")
        th_c = side * ath_c
        base, _ = _bust_grid(th_c, np.ones_like(th_c), neckline)
        leaf = 0.35 + 0.65 * ana.smoothstep(0.58, 0.95, ath_c)                 # how much of the profile this far forward
        out_h = np.stack([base[..., 0], base[..., 1] - 0.01, np.zeros_like(base[..., 0])], axis=-1)
        out_h /= np.maximum(np.linalg.norm(out_h, axis=-1, keepdims=True), 1e-12)
        collar = base + out_h * (profile[j_c, 0] * (0.6 + 0.4 * leaf))[..., None]
        collar[..., 2] += profile[j_c, 1] * leaf
        _emit_grid(bm, uv_layer, collar, 0, uv_scale=(9.0, 1.4))
    return _finish_garment(col_avatar, bm, "leather", 0.0026)


def build_garments(col_avatar):
    sweater = build_bust_garment(col_avatar)
    return [sweater, build_tee(col_avatar), build_turtleneck(col_avatar), build_hoodie(col_avatar), build_leather_jacket(col_avatar)]


def build_all():
    reset_scene()
    setup_studio_world_and_lighting()
    col_avatar = ensure_collection("Avatar")

    head_obj = build_head_bust_mesh(col_avatar)
    ear_objs = build_ears(col_avatar)
    eye_objs = build_eyes(col_avatar)
    eye_ana  = build_eye_anatomy(col_avatar)
    teeth_u, teeth_l, tongue = build_mouth_internals(col_avatar)
    brows, lashes = build_brows_and_lashes(col_avatar, head_obj)
    beard = build_facial_hair(col_avatar, head_obj, visible=False)
    hairs = build_hairstyles(col_avatar)
    garments = build_garments(col_avatar)

    print("Avatar feminine base geometry & all sub-parts built successfully!")
    for obj in col_avatar.all_objects:
        if obj.type == 'MESH':
            vis = "visible" if not obj.hide_viewport else "hidden"
            print(f"  {obj.name} ({vis}): {len(obj.data.vertices)} verts, {len(obj.data.polygons)} polys")


if __name__ == "__main__":
    build_all()
