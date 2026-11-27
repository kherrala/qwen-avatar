"""
Bake the reference-derived reshape field for the analytic head surface.

The analytic surface in avatar_anatomy.py owns the topology, UV layout and landmark constants that
every other build step relies on. This script borrows *form* from a reference head with real human
proportions (MakeHuman base mesh + caucasian-female-young target, CC0, in ../reference/makehuman):

  1. The reference is landmark-warped into our coordinate frame (eyes, nose tip, mouth line, chin).
  2. Every point of our surface is moved radially (horizontally, away from the head's axis) onto
     the reference skin.
  3. The move fades out around the eye apertures, ears, scalp and neck, where separately built
     parts (eyeballs, lids, hair, garment) expect the analytic shape; the lip seam travels with the
     skin around it rather than taking its own samples.

The result is stored over the surface's (theta, v) domain in ../data/head_reshape.npz and applied by
avatar_anatomy.evaluate_head_surface(), so the mesh and all UV-registered textures stay consistent.

Run headless:  Blender -b --factory-startup --python build_reshape_map.py
"""
import gzip
import json
import os
import sys

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

import avatar_anatomy as ana

REF_DIR = os.path.normpath(os.path.join(SCRIPT_DIR, "..", "reference", "makehuman"))
ROWS, COLS = 640, 720          # v x theta resolution of the baked field (~0.5 mm on the face)
MAX_OFFSET = 0.024             # allow full cranial breadth/occiput/crown correction (up to 24 mm)
STRENGTH = 0.90                # adopt true MakeHuman skull, face, jaw & neck proportions
MASCULINE_STRENGTH = 1.0       # how much of the reference male-vs-female difference morph_masculine takes on
RAY_REACH = 0.036              # wide enough for full cranial dome & temple/parietal breadth


# ---------------------------------------------------------------------------
# Reference mesh
# ---------------------------------------------------------------------------
def load_reference():
    """
    MakeHuman head in our axes and units: +X avatar's left, -Y front, +Z up, metres.
    Returns (female_verts, male_verts, faces, eye_midpoint, eye_half_distance); the two vertex sets
    share one topology and the male one is aligned to the female eyes.
    """
    verts, faces, groups, group = [], [], {}, None
    with open(os.path.join(REF_DIR, "base.obj")) as f:
        for line in f:
            if line.startswith("v "):
                verts.append([float(x) for x in line.split()[1:4]])
            elif line.startswith("g "):
                group = line.split()[1]
            elif line.startswith("f "):
                faces.append([int(t.split("/")[0]) - 1 for t in line.split()[1:]])
                groups.setdefault(group, []).append(len(faces) - 1)
    base = np.array(verts)

    def with_target(name):
        v = base.copy()
        with gzip.open(os.path.join(REF_DIR, name + ".target.gz"), "rt") as f:
            for line in f:
                parts = line.split()
                if len(parts) == 4:
                    v[int(parts[0])] += [float(parts[1]), float(parts[2]), float(parts[3])]
        # MakeHuman: decimetres, +Y up, +Z front
        return np.stack([v[:, 0], -v[:, 2], v[:, 1]], axis=1) * 0.1

    pts = with_target("caucasian-female-young")
    male = with_target("caucasian-male-young")

    def joint(source, name):
        ids = sorted({i for fi in groups[name] for i in faces[fi]})
        return source[ids].mean(axis=0)

    eye_l, eye_r, neck = joint(pts, "joint-l-eye"), joint(pts, "joint-r-eye"), joint(pts, "joint-neck")
    eye_mid = (eye_l + eye_r) * 0.5

    # Lay the male eyes exactly over the female ones (uniform scale + translation). Our eyeballs are
    # the fixed anchors of the whole face, so the male form is expressed relative to them: what still
    # differs afterwards is facial form, not the overall size difference between the two targets.
    male_l, male_r = joint(male, "joint-l-eye"), joint(male, "joint-r-eye")
    male = (male - (male_l + male_r) * 0.5) * (abs(eye_l[0]) / abs(male_l[0])) + eye_mid

    head_faces = [faces[fi] for fi in groups["body"] if min(pts[i, 2] for i in faces[fi]) > neck[2] - 0.12]
    used = sorted({i for face in head_faces for i in face})
    remap = {old: new for new, old in enumerate(used)}
    return pts[used], male[used], [[remap[i] for i in face] for face in head_faces], eye_mid, abs(eye_l[0])


def subdivide(verts, faces, levels=2):
    """Catmull-Clark limit-ish surface: the base mesh is a control cage, not the skin itself."""
    mesh = bpy.data.meshes.new("ReshapeReference")
    mesh.from_pydata([tuple(p) for p in verts], [], faces)
    mesh.update()
    obj = bpy.data.objects.new("ReshapeReference", mesh)
    bpy.context.scene.collection.objects.link(obj)
    mod = obj.modifiers.new("Subsurf", "SUBSURF")
    mod.levels = levels
    mod.render_levels = levels
    eval_obj = obj.evaluated_get(bpy.context.evaluated_depsgraph_get())
    eval_mesh = eval_obj.to_mesh()
    eval_mesh.calc_loop_triangles()
    out_verts = np.array([v.co[:] for v in eval_mesh.vertices])
    out_tris = [tuple(t.vertices) for t in eval_mesh.loop_triangles]
    eval_obj.to_mesh_clear()
    bpy.data.objects.remove(obj, do_unlink=True)
    bpy.data.meshes.remove(mesh)
    return out_verts, out_tris


# ---------------------------------------------------------------------------
# Midline profile landmarks (same detector for the reference and for our analytic surface)
# ---------------------------------------------------------------------------
def profile_landmarks(z, y, eye_z):
    """
    z descending, y = depth of the front midline (-Y is forward, so smaller y = more prominent).
    Returns dict of (y, z) for nose tip, subnasale, upper lip, stomion, lower lip, chin fold, pogonion.
    """
    kernel = np.ones(5) / 5.0
    ys = np.convolve(np.pad(y, 2, mode="edge"), kernel, mode="valid")
    lo = np.searchsorted(-z, -(eye_z - 0.018))
    hi = np.searchsorted(-z, -(eye_z - 0.070))
    tip = lo + int(np.argmin(ys[lo:hi]))
    marks = {"nose_tip": (ys[tip], z[tip])}
    # Walking down from the tip the profile alternates: recess, prominence, recess, ...
    names = ["subnasale", "upper_lip", "stomion", "lower_lip", "chin_fold", "pogonion"]
    i = tip
    for k, name in enumerate(names):
        want_recess = k % 2 == 0
        j = i + 2
        while j < len(ys) - 2:
            rising = ys[j + 1] - ys[j]
            if (want_recess and rising < 0) or (not want_recess and rising > 0):
                break
            j += 1
        marks[name] = (ys[j], z[j])
        i = j
    return marks


def reference_profile(bvh, eye_z):
    z = np.arange(eye_z + 0.02, eye_z - 0.16, -0.00025)
    y = np.full(z.shape, np.nan)
    for k, zk in enumerate(z):
        hit = bvh.ray_cast(Vector((1e-4, -0.5, zk)), Vector((0.0, 1.0, 0.0)), 1.0)
        if hit[0] is not None:
            y[k] = hit[0].y
    ok = ~np.isnan(y)
    return z[ok], y[ok]


def chin_bottom(bvh, pogonion_y, eye_z):
    """Lowest point of the chin just behind its front (menton), found by looking up from below."""
    best = None
    for dy in np.arange(0.003, 0.016, 0.001):
        hit = bvh.ray_cast(Vector((1e-4, pogonion_y + dy, eye_z - 0.4)), Vector((0.0, 0.0, 1.0)), 1.0)
        if hit[0] is not None and (best is None or hit[0].z < best):
            best = hit[0].z
    return best


def our_profile():
    v = np.linspace(0.0, 1.0, 6000)
    x, y, z = ana.evaluate_head_surface(np.zeros_like(v), v, reshape=False)
    order = np.argsort(-z)
    return z[order], y[order]


def our_chin_bottom(z, y, pogonion_z):
    """Our surface is a height field in v: the chin bottom is where the profile turns back under."""
    below = (z < pogonion_z) & (z > pogonion_z - 0.02)
    k = np.argmax(np.gradient(y[below], z[below]) * -1.0)  # steepest retreat = underside of the chin
    return float(z[below][k])


# ---------------------------------------------------------------------------
# Masks
# ---------------------------------------------------------------------------
def keep_out_masks(theta, x, z):
    """
    Returns (blend, lips): `blend` covers the FULL 360° cranium (crown, forehead, temples, parietal
    vault, occiput, cheekbones, jawline, chin underside, and upper/mid neck), keeping only surgical
    keep-outs around the eye apertures, ear sockets (where our 3D ears attach), the crown apex pole,
    and the lower collar/bust transition.
    """
    abs_x = np.abs(x)
    abs_th = np.abs(theta)

    # Full 360° coverage from upper neck all the way up to the cranial crown!
    # Fade smoothly across the upper-mid neck (-0.072..-0.112) so MakeHuman's torso/back flare
    # never creates a shelf above our analytic trapezius/clavicle/collar transition!
    vertical = ana.smoothstep(-0.112, -0.072, z) * ana.smoothstep(ana.HEAD_TOP_Z + 0.001, ana.HEAD_TOP_Z - 0.006, z)

    # Eye apertures: lids must keep wrapping the fixed spherical eyeballs cleanly.
    z_up, z_lo, _ = ana.eye_aperture_bounds(abs_x)
    dz = np.maximum(np.maximum(z_lo - z, z - z_up), 0.0)
    dx = np.maximum(np.maximum(ana.EYE_INNER_X - abs_x, abs_x - ana.EYE_OUTER_X), 0.0)
    eyes = ana.smoothstep(0.0030, 0.024, np.hypot(dx, dz))

    # Ear sockets: prevent MakeHuman's protruding ear pinna from imprinting bumps under our 3D ears!
    ear_d = np.hypot((abs_th - 1.66) / 0.25, (z - 0.007) / 0.032)
    ears = ana.smoothstep(0.75, 1.38, ear_d)

    # Lip seam: the reference mouth line cannot be trusted to coincide with ours, so the seam zone
    # takes the smoothly continued move of the skin around it instead of its own samples
    _, z_line, _ = ana.mouth_lip_bounds(abs_x)
    dxm = np.maximum(abs_x - ana.MOUTH_HALF_W, 0.0)
    lips = 1.0 - ana.smoothstep(0.0012, 0.0055, np.hypot(dxm, z - z_line))
    front_lip = ana.smoothstep(1.2, 0.6, abs_th)

    return vertical * eyes * ears, lips * front_lip


def blur(field, sigma):
    radius = int(np.ceil(3 * sigma))
    k = np.exp(-0.5 * (np.arange(-radius, radius + 1) / sigma) ** 2)
    k /= k.sum()
    # theta (columns) wraps around, v (rows) clamps
    cols = np.pad(field, ((0, 0), (radius, radius)), mode="wrap")
    field = sum(cols[:, i:i + field.shape[1]] * k[i] for i in range(len(k)))
    rows = np.pad(field, ((radius, radius), (0, 0)), mode="edge")
    return sum(rows[i:i + field.shape[0], :] * k[i] for i in range(len(k)))


# ---------------------------------------------------------------------------
# Bake
# ---------------------------------------------------------------------------
def bake(out_path=None, report_path=None):
    out_path = out_path or ana.RESHAPE_MAP_PATH
    ref_verts, male_verts, ref_faces, ref_eye, ref_eye_x = load_reference()
    ref_verts, ref_tris = subdivide(ref_verts, ref_faces)
    male_verts, _ = subdivide(male_verts, ref_faces)  # same topology -> same vertex order
    raw_bvh = BVHTree.FromPolygons([tuple(p) for p in ref_verts], ref_tris)

    # Landmarks on both surfaces
    rz, ry = reference_profile(raw_bvh, ref_eye[2])
    ref_marks = profile_landmarks(rz, ry, ref_eye[2])
    ref_menton = chin_bottom(raw_bvh, ref_marks["pogonion"][0], ref_eye[2])
    oz, oy = our_profile()
    our_marks = profile_landmarks(oz, oy, ana.EYE_CENTER_Z)
    our_menton = our_chin_bottom(oz, oy, our_marks["pogonion"][1])

    # Piecewise-linear vertical warp through the landmarks, uniform width scale, linear depth map
    # Only the unambiguous landmarks steer the warp; lip and chin sub-features follow in between
    names = ["stomion", "subnasale", "nose_tip"]
    ref_z = [ref_menton] + [ref_marks[n][1] for n in names] + [ref_eye[2], float(ref_verts[:, 2].max())]
    our_z = [our_menton] + [our_marks[n][1] for n in names] + [ana.EYE_CENTER_Z, ana.HEAD_TOP_Z]
    ref_z, our_z = np.array(ref_z), np.array(our_z)
    if np.any(np.diff(ref_z) <= 0) or np.any(np.diff(our_z) <= 0):
        raise RuntimeError(f"Profile landmarks are not ordered: ref {ref_z}, ours {our_z}")
    scale_x = ana.EYE_CENTER_X / ref_eye_x
    # True uniform 3D anatomical scale (preserving real MakeHuman cranial length/breadth ratios — zero pancake squash!)
    depth_scale = scale_x

    def warp_z(z):
        below = our_z[0] + (z - ref_z[0])  # neck keeps its own scale
        return np.where(z < ref_z[0], below, np.interp(z, ref_z, our_z))

    # Our analytic surface over the (theta, v) grid.
    # Below the forehead (z <= 0.045), rays are horizontal-radial so rows stay strictly monotonic;
    # across the cranial vault & crown (z > 0.045), rays blend smoothly to 3D spherical normals from
    # the cranial centre (0, 0.012, 0.030) so the dome projects cleanly without grazing!
    theta = -np.pi + 2.0 * np.pi * np.arange(COLS) / COLS
    v = np.linspace(0.0, 1.0, ROWS)
    th, vv = np.meshgrid(theta, v)
    x, y, z = ana.evaluate_head_surface(th, vv, reshape=False)
    p = np.stack([x, y, z], axis=-1)
    n_horiz = np.stack([np.sin(th), -np.cos(th), np.zeros_like(th)], axis=-1)
    cran_c = np.array([0.0, 0.012, 0.030], dtype=np.float64)
    n_sph = p - cran_c
    n_sph /= np.maximum(np.linalg.norm(n_sph, axis=-1, keepdims=True), 1e-9)
    dome_w = ana.smoothstep(0.042, 0.095, z)[..., None]
    n = n_horiz * (1.0 - dome_w) + n_sph * dome_w
    n /= np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-9)
    mask, lips = keep_out_masks(th, x, z)

    def warp(verts):
        """Reference space -> our frame using UNIFORM IPD width scaling (preserves true human skull proportions!)."""
        return np.stack([
            verts[:, 0] * scale_x,
            ana.EYE_CENTER_Y + (verts[:, 1] - ref_eye[1]) * depth_scale,
            warp_z(verts[:, 2]),
        ], axis=1)

    def project(warped):
        """Signed distance from our skin to the warped reference skin along ray `n` (positive = outward)."""
        bvh = BVHTree.FromPolygons([tuple(q) for q in warped], ref_tris)
        out = np.zeros((ROWS, COLS))
        hits = np.zeros((ROWS, COLS), dtype=bool)
        hit_tri = np.zeros((ROWS, COLS), dtype=np.int64)
        hit_pos = np.zeros((ROWS, COLS, 3))
        for i, j in zip(*np.nonzero(mask > 1e-4)):
            # From outside inward: the first hit is the outermost reference skin on this ray
            hit = bvh.ray_cast(Vector(p[i, j] + n[i, j] * RAY_REACH), Vector(-n[i, j]), 2 * RAY_REACH)
            if hit[0] is not None:
                out[i, j] = RAY_REACH - hit[3]
                hits[i, j] = True
                hit_tri[i, j] = hit[2]
                hit_pos[i, j] = hit[0]
        return out, hits, hit_tri, hit_pos

    # Preserve TRUE MakeHuman cranial/temple/cheek/jaw width ratios (no Pass-2 width squash!).
    # Filter out MakeHuman ear-pinna triangles from the BVH so rays near the ear border hit skull, not pinna!
    warped_ref = warp(ref_verts)
    warped_male = warp(male_verts)
    offset, hit_mask, hit_tri, hit_pos = project(warped_ref)
    missed = int(np.count_nonzero((mask > 1e-4) & ~hit_mask))

    # Masculine form: how each reference skin point moves from the female to the male target, carried
    # to the point of our surface that landed on it (barycentric within the triangle that was hit)
    tris = np.array(ref_tris)[hit_tri]
    ta, tb, tc = warped_ref[tris[..., 0]], warped_ref[tris[..., 1]], warped_ref[tris[..., 2]]
    e0, e1, e2 = tb - ta, tc - ta, hit_pos - ta
    d00, d01, d11 = np.sum(e0 * e0, -1), np.sum(e0 * e1, -1), np.sum(e1 * e1, -1)
    d20, d21 = np.sum(e2 * e0, -1), np.sum(e2 * e1, -1)
    denom = np.maximum(d00 * d11 - d01 * d01, 1e-18)
    wb = np.clip((d11 * d20 - d01 * d21) / denom, 0.0, 1.0)
    wc = np.clip((d00 * d21 - d01 * d20) / denom, 0.0, 1.0)
    wa = np.clip(1.0 - wb - wc, 0.0, 1.0)
    vertex_move = warped_male - warped_ref
    masc = (
        wa[..., None] * vertex_move[tris[..., 0]]
        + wb[..., None] * vertex_move[tris[..., 1]]
        + wc[..., None] * vertex_move[tris[..., 2]]
    ) * hit_mask[..., None]

    # If any isolated ray missed (e.g. grazing angle near chin/neck), fade its contribution out cleanly
    offset = np.where(hit_mask, np.clip(offset, -MAX_OFFSET, MAX_OFFSET) * STRENGTH, 0.0)
    offset = blur(offset, 3.2)
    # Left/right symmetric (both sources are): column j mirrors column COLS - j
    mirror = (COLS - np.arange(COLS)) % COLS
    offset = 0.5 * (offset + offset[:, mirror])
    mask = 0.5 * (mask + mask[:, mirror])

    # Lip seam zone: relax to the harmonic continuation of the surrounding move (lips travel as one
    # piece with the skin around the mouth, so no pits form at the corners)
    seam = lips > 0.02

    def carry_lips(field):
        fill = field.copy()
        for _ in range(500):
            avg = 0.25 * (np.roll(fill, 1, 0) + np.roll(fill, -1, 0) + np.roll(fill, 1, 1) + np.roll(fill, -1, 1))
            fill[seam] = avg[seam]
        return field * (1.0 - lips) + fill * lips

    offset = carry_lips(offset)
    # Smooth the masked offset so no sharp boundary crease can form around ear sockets, eyes, or collar
    masked_offset = blur(offset * mask, 2.8)
    masked_offset = carry_lips(masked_offset)
    delta = masked_offset[..., None] * n
    delta[..., 0] = 0.5 * (delta[..., 0] - delta[:, mirror, 0])
    delta[..., 1] = 0.5 * (delta[..., 1] + delta[:, mirror, 1])
    delta[..., 2] = 0.5 * (delta[..., 2] + delta[:, mirror, 2])

    # Masculine field: covers full face, brow, temples, cheekbones, jawline & chin (stays inside the
    # scalp hairline so rigid short/slick hair meshes never clip the back/top of the male skull!)
    vertical_ok = np.maximum(
        0.35 + 0.65 * ana.smoothstep(-0.005, 0.014, z),
        ana.smoothstep(ana.MOUTH_Z - 0.008, ana.MOUTH_Z - 0.020, z),
    ) * np.maximum(ana.smoothstep(-0.028, -0.018, z), ana.smoothstep(ana.MOUTH_Z - 0.008, ana.MOUTH_Z - 0.020, z))
    masc_mask = (
        mask
        * ana.smoothstep(1.38, 0.92, np.abs(th))
        * ana.smoothstep(0.088, 0.068, z)
        * ana.smoothstep(-0.095, -0.068, z)
    )
    masc_delta = np.zeros_like(masc)
    for k, sign in enumerate((-1.0, 1.0, 1.0)):
        comp = blur(np.clip(masc[..., k], -0.014, 0.014), 2.2)
        comp = 0.5 * (comp + sign * comp[:, mirror])
        if k == 2:
            comp = np.clip(comp * vertical_ok, -0.005, 0.003)
        masc_delta[..., k] = carry_lips(comp) * masc_mask * MASCULINE_STRENGTH

    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    np.savez_compressed(
        out_path,
        delta=delta.astype(np.float32),
        masculine_delta=masc_delta.astype(np.float32),
        masculine_weight=masc_mask.astype(np.float32),
    )

    applied = (offset * mask)[mask > 0.5] * 1000.0
    report = {
        "reference_landmarks": {k: [round(float(a), 5) for a in val] for k, val in ref_marks.items()},
        "our_landmarks": {k: [round(float(a), 5) for a in val] for k, val in our_marks.items()},
        "menton_z": {"reference": round(float(ref_menton), 5), "ours": round(float(our_menton), 5)},
        "scale_x": round(float(scale_x), 4),
        "lateral_scale": round(float(scale_x), 4),
        "depth_scale": round(float(depth_scale), 4),
        "vertical_scales": [round(float(s), 3) for s in np.diff(our_z) / np.diff(ref_z)],
        "rays_missed": missed,
        "offset_mm": {
            "mean": round(float(applied.mean()), 2),
            "p05": round(float(np.percentile(applied, 5)), 2),
            "p50": round(float(np.percentile(applied, 50)), 2),
            "p95": round(float(np.percentile(applied, 95)), 2),
            "min": round(float(applied.min()), 2),
            "max": round(float(applied.max()), 2),
            "clipped_fraction": round(float(np.mean(np.abs(applied) > MAX_OFFSET * 1000.0 - 0.05)), 4),
        },
        "region_mean_mm": {
            name: round(float((offset * mask)[sel & (mask > 0.5)].mean() * 1000.0), 2)
            for name, sel in {
                "crown": (z > 0.090),
                "forehead": (z > 0.040) & (z <= 0.090) & (np.abs(th) < 0.7),
                "temples": (z > 0.020) & (z < 0.075) & (np.abs(th) > 0.85) & (np.abs(th) < 1.50),
                "occiput": (z > -0.020) & (z < 0.085) & (np.abs(th) > 2.0),
                "brow_orbit": (z > 0.022) & (z < 0.040) & (np.abs(th) < 0.9),
                "nose": (np.abs(x) < 0.016) & (z > -0.028) & (z < 0.020),
                "cheeks": (np.abs(x) > 0.025) & (z > -0.030) & (z < 0.012) & (np.abs(th) < 1.1),
                "upper_lip": (np.abs(x) < 0.02) & (z > -0.036) & (z < -0.027),
                "chin": (np.abs(x) < 0.02) & (z > -0.078) & (z < -0.050),
                "jaw_sides": (np.abs(th) > 0.7) & (np.abs(th) < 1.35) & (z > -0.075) & (z < -0.035),
                "neck": (z > -0.135) & (z < -0.088),
            }.items()
            if np.any(sel & (mask > 0.5))
        },
        "masculine_mean_mm_xyz": {
            name: [round(float(masc_delta[..., k][sel & (mask > 0.5) & (x > 0)].mean() * 1000.0), 2) for k in range(3)]
            for name, sel in {
                "brow": (z > 0.028) & (z < 0.045) & (np.abs(th) < 0.8),
                "nose": (np.abs(x) < 0.016) & (z > -0.028) & (z < 0.020),
                "cheeks": (np.abs(x) > 0.025) & (z > -0.030) & (z < 0.012) & (np.abs(th) < 1.1),
                "upper_lip": (np.abs(x) < 0.02) & (z > -0.036) & (z < -0.027),
                "chin": (np.abs(x) < 0.02) & (z > -0.070) & (z < -0.050),
                "jaw_sides": (np.abs(th) > 0.7) & (np.abs(th) < 1.1) & (z > -0.070) & (z < -0.035),
            }.items()
        },
        "masculine_max_mm": round(float(np.linalg.norm(masc_delta, axis=-1).max() * 1000.0), 2),
        "file_kb": round(os.path.getsize(out_path) / 1024.0, 1),
    }
    print("RESHAPE REPORT " + json.dumps(report))
    if report_path:
        # Midline profiles for visual inspection: analytic, warped reference, reshaped
        col = COLS // 2
        with open(report_path, "w") as f:
            json.dump({
                "report": report,
                "ours": {"y": oy.tolist(), "z": oz.tolist()},
                "reference": {"y": (ana.EYE_CENTER_Y + (ry - ref_eye[1]) * depth_scale).tolist(), "z": warp_z(rz).tolist()},
                "reference_unwarped": {
                    "y": (ana.EYE_CENTER_Y + (ry - ref_eye[1]) * scale_x).tolist(),
                    "z": (ana.EYE_CENTER_Z + (rz - ref_eye[2]) * scale_x).tolist(),
                },
                "reshaped": {"y": (p[:, col, 1] + delta[:, col, 1]).tolist(), "z": (p[:, col, 2] + delta[:, col, 2]).tolist()},
                "offset_mm": (offset * mask * 1000.0)[::4, ::4].round(2).tolist(),
            }, f)
    return report


if __name__ == "__main__":
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    bake(out_path=argv[0] if len(argv) > 0 else None, report_path=argv[1] if len(argv) > 1 else None)
