"""
Generate high-resolution PBR textures (2K Skin Albedo/Normal/Roughness,
1K Eye Iris+Sclera, 1K Teeth/Gums, 1K Hair Strand Albedo/Alpha/Normal)
registered pixel-for-pixel to the avatar's 3D anatomical surface.

All textures are saved to PNG files in ../textures/ AND wired into
glTF-compatible Principled BSDF materials in Blender.
"""
import math
import os
import sys
import bpy
import numpy as np

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
TEX_DIR = os.path.normpath(os.path.join(SCRIPT_DIR, "..", "textures"))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

import avatar_anatomy as ana


# ---------------------------------------------------------------------------
# Configurable Appearance Palettes (linear-ready sRGB tuples 0..1)
# ---------------------------------------------------------------------------
SKIN_PRESETS = {
    "fair":        {"base": (0.87, 0.72, 0.63), "warm": (0.88, 0.56, 0.48), "cool": (0.76, 0.66, 0.60), "lip": (0.74, 0.49, 0.47), "sss_r": (1.0, 0.36, 0.22)},
    "light_warm":  {"base": (0.83, 0.65, 0.54), "warm": (0.83, 0.51, 0.42), "cool": (0.73, 0.58, 0.49), "lip": (0.71, 0.45, 0.42), "sss_r": (1.0, 0.34, 0.20)},
    "medium_olive":{"base": (0.72, 0.54, 0.41), "warm": (0.72, 0.42, 0.32), "cool": (0.60, 0.47, 0.37), "lip": (0.60, 0.36, 0.33), "sss_r": (0.95, 0.32, 0.18)},
    "tan_golden":  {"base": (0.66, 0.46, 0.33), "warm": (0.66, 0.37, 0.27), "cool": (0.54, 0.39, 0.29), "lip": (0.54, 0.31, 0.28), "sss_r": (0.90, 0.30, 0.16)},
    "brown":       {"base": (0.46, 0.29, 0.20), "warm": (0.49, 0.26, 0.18), "cool": (0.37, 0.24, 0.17), "lip": (0.39, 0.21, 0.20), "sss_r": (0.75, 0.25, 0.14)},
    "deep_rich":   {"base": (0.28, 0.17, 0.12), "warm": (0.32, 0.16, 0.11), "cool": (0.22, 0.14, 0.10), "lip": (0.26, 0.14, 0.14), "sss_r": (0.60, 0.20, 0.12)},
}

EYE_PRESETS = {
    "hazel":  {"outer": (0.10, 0.11, 0.06), "mid": (0.24, 0.19, 0.09), "inner": (0.38, 0.25, 0.11), "limbus": (0.03, 0.03, 0.025)},
    "brown":  {"outer": (0.09, 0.05, 0.025), "mid": (0.21, 0.11, 0.05), "inner": (0.34, 0.18, 0.08), "limbus": (0.03, 0.015, 0.01)},
    "blue":   {"outer": (0.10, 0.22, 0.38), "mid": (0.20, 0.40, 0.58), "inner": (0.34, 0.44, 0.34), "limbus": (0.03, 0.07, 0.13)},
    "green":  {"outer": (0.10, 0.21, 0.13), "mid": (0.21, 0.37, 0.20), "inner": (0.38, 0.32, 0.13), "limbus": (0.03, 0.07, 0.05)},
    "amber":  {"outer": (0.20, 0.13, 0.05), "mid": (0.42, 0.26, 0.08), "inner": (0.58, 0.38, 0.11), "limbus": (0.05, 0.03, 0.015)},
    "gray":   {"outer": (0.17, 0.21, 0.26), "mid": (0.33, 0.38, 0.44), "inner": (0.42, 0.41, 0.34), "limbus": (0.05, 0.07, 0.09)},
}

HAIR_PRESETS = {
    "black":       {"root": (0.025, 0.022, 0.024), "mid": (0.055, 0.048, 0.046), "tip": (0.090, 0.075, 0.068)},
    "dark_brown":  {"root": (0.055, 0.032, 0.020), "mid": (0.125, 0.075, 0.046), "tip": (0.185, 0.118, 0.074)},
    "chestnut":    {"root": (0.110, 0.052, 0.028), "mid": (0.240, 0.122, 0.065), "tip": (0.340, 0.185, 0.102)},
    "auburn":      {"root": (0.150, 0.048, 0.022), "mid": (0.340, 0.115, 0.048), "tip": (0.460, 0.175, 0.075)},
    "blonde":      {"root": (0.260, 0.185, 0.105), "mid": (0.540, 0.415, 0.235), "tip": (0.680, 0.555, 0.340)},
    "silver_gray": {"root": (0.200, 0.205, 0.215), "mid": (0.480, 0.490, 0.505), "tip": (0.680, 0.690, 0.705)},
}


# ---------------------------------------------------------------------------
# Fast Vectorized Multi-Octave Value Noise & Pore Micro-Relief (Pure NumPy)
# ---------------------------------------------------------------------------
def _tileable_value_noise(h, w, grid_y, grid_x, seed=0):
    rng = np.random.default_rng(seed)
    grid = rng.random((grid_y, grid_x), dtype=np.float32)

    ys = np.linspace(0.0, grid_y, h, endpoint=False, dtype=np.float32)
    xs = np.linspace(0.0, grid_x, w, endpoint=False, dtype=np.float32)
    y0 = np.floor(ys).astype(np.int32)
    x0 = np.floor(xs).astype(np.int32)
    y1 = (y0 + 1) % grid_y
    x1 = (x0 + 1) % grid_x
    fy = (ys - y0)
    fx = (xs - x0)
    # Quintic smoothstep for artifact-free gradients
    sy = fy * fy * fy * (fy * (fy * 6.0 - 15.0) + 10.0)
    sx = fx * fx * fx * (fx * (fx * 6.0 - 15.0) + 10.0)

    g00 = grid[y0[:, None], x0[None, :]]
    g10 = grid[y0[:, None], x1[None, :]]
    g01 = grid[y1[:, None], x0[None, :]]
    g11 = grid[y1[:, None], x1[None, :]]

    nx0 = g00 * (1.0 - sx[None, :]) + g10 * sx[None, :]
    nx1 = g01 * (1.0 - sx[None, :]) + g11 * sx[None, :]
    return nx0 * (1.0 - sy[:, None]) + nx1 * sy[:, None]


def fbm_2d(h, w, octaves=((16, 16, 0.5), (32, 32, 0.28), (64, 64, 0.14), (128, 128, 0.08)), seed=10):
    acc = np.zeros((h, w), dtype=np.float32)
    wsum = 0.0
    for i, (gy, gx, amp) in enumerate(octaves):
        acc += amp * _tileable_value_noise(h, w, gy, gx, seed=seed + i * 37)
        wsum += amp
    return acc / max(wsum, 1e-6)


def save_blender_image(name, rgba_array, filepath, colorspace="sRGB"):
    """
    Save an (H, W, 4) float32 array in [0, 1] directly via Blender's Image API
    to PNG on disk, reload/pack cleanly, and return the bpy.types.Image.
    Row 0 of rgba_array corresponds to UV v=0 (bottom of image).
    """
    os.makedirs(os.path.dirname(filepath), exist_ok=True)
    h, w, _ = rgba_array.shape
    if name in bpy.data.images:
        bpy.data.images.remove(bpy.data.images[name])
    img = bpy.data.images.new(name, width=w, height=h, alpha=True, float_buffer=False)
    img.colorspace_settings.name = colorspace
    clipped = np.clip(rgba_array, 0.0, 1.0).astype(np.float32)
    img.pixels.foreach_set(clipped.ravel())
    img.filepath_raw = filepath
    img.file_format = 'PNG'
    img.save()
    try:
        img.pack()
    except Exception:
        pass
    return img


# ---------------------------------------------------------------------------
# 1. 2048x2048 Anatomical Skin PBR Textures (Albedo, Normal, Roughness)
# ---------------------------------------------------------------------------
def generate_skin_textures(
    size=2048,
    skin_tone="light_warm",
    stubble=0.0,
    blush=0.18,
    lip_tint=0.25,
    freckles=0.15,
    masculine=0.0,
):
    """
    Generate pixel-registered 2K Skin Albedo, Tangent Normal, and Roughness maps.
    masculine in [0.0 .. 1.0]: removes feminine painted blush/eyeshadow/eyeliner/red-lipstick
    and shifts brow under-shadow + dermal micro-grain cleanly for natural handsome male skin!
    """
    masc = float(np.clip(masculine, 0.0, 1.0))
    preset = SKIN_PRESETS.get(skin_tone, SKIN_PRESETS["light_warm"])
    base_col = np.array(preset["base"], dtype=np.float32)
    warm_col = np.array(preset["warm"], dtype=np.float32)
    cool_col = np.array(preset["cool"], dtype=np.float32)
    lip_col  = np.array(preset["lip"],  dtype=np.float32)

    # Map every pixel (u, v) back to the exact parametric surface (theta, v_surf) -> (X, Y, Z)!
    u_lin = np.linspace(0.0, 1.0, size, dtype=np.float64)
    v_lin = np.linspace(0.0, 1.0, size, dtype=np.float64)

    # Invert the column-to-theta mapping used in avatar_anatomy.theta_grid_nonuniform
    # u in [0, 1]: u=0 -> -pi, u=0.5 -> 0 (front), u=1 -> +pi
    s_abs = np.abs(u_lin - 0.5) * 2.0  # 0 at front, 1 at back seam
    th_1d = np.sign(u_lin - 0.5) * np.pi * (0.44 * s_abs + 0.56 * (s_abs ** 1.88))
    # Invert v_rows = 0.04 + 0.93 * v_param
    v_surf_1d = np.clip((v_lin - 0.04) / 0.93, 0.0, 1.0)

    TH, VV = np.meshgrid(th_1d, v_surf_1d)
    X, Y, Z = ana.evaluate_head_surface(TH, VV)
    X = X.astype(np.float32)
    Y = Y.astype(np.float32)
    Z = Z.astype(np.float32)
    abs_x = np.abs(X)
    front = ana.smoothstep(1.45, 0.35, np.abs(TH)).astype(np.float32)

    # --- Multi-scale organic skin noise ---
    mottle_broad = fbm_2d(size, size, ((10, 10, 0.55), (24, 24, 0.30), (52, 52, 0.15)), seed=11)
    mottle_fine  = fbm_2d(size, size, ((64, 64, 0.5), (140, 140, 0.32), (280, 280, 0.18)), seed=29)
    # Fine soft circular skin pores (soft thresholded dimples — ZERO ridged crackle/mud-crack webs!)
    pore_n1 = _tileable_value_noise(size, size, 420, 420, seed=41)
    pore_n2 = _tileable_value_noise(size, size, 720, 720, seed=53)
    pore_pits = np.clip((pore_n1 - 0.62) / 0.38, 0.0, 1.0) ** 2.2 * 0.65 + np.clip((pore_n2 - 0.60) / 0.40, 0.0, 1.0) ** 2.0 * 0.35

    # --- Start Albedo with 3-Zone Facial Color Theory ---
    albedo = np.zeros((size, size, 3), dtype=np.float32)
    albedo[:, :, :] = base_col[None, None, :]

    # Zone 1: Golden warm forehead tint
    forehead_z = ana.smoothstep(0.032, 0.070, Z) * front
    golden_tint = np.array([1.03, 1.01, 0.95], dtype=np.float32)
    albedo = albedo * (1.0 - 0.25 * forehead_z[:, :, None]) + (albedo * golden_tint[None, None, :]) * (0.25 * forehead_z[:, :, None])

    # Zone 2: Subtle natural hemoglobin flush on cheekbones, nose tip, and chin (placed cleanly below orbital rim!)
    cheek_flush = ana.gauss2(abs_x, Z, 0.044, -0.008, 0.021, 0.014).astype(np.float32) * front
    nose_flush  = ana.gauss2(abs_x, Z, 0.0, -0.010, 0.012, 0.010).astype(np.float32) * front
    chin_flush  = ana.gauss2(abs_x, Z, 0.0, -0.074, 0.018, 0.011).astype(np.float32) * front
    cheek_amp = (0.14 + blush * 0.40) * (1.0 - 0.80 * masc)
    flush_w = np.clip(cheek_amp * cheek_flush + (0.14 * (1.0 - 0.50 * masc)) * nose_flush + (0.10 * (1.0 - 0.40 * masc)) * chin_flush, 0.0, 0.45)
    albedo = albedo * (1.0 - flush_w[:, :, None]) + warm_col[None, None, :] * flush_w[:, :, None]

    # Zone 3: Slightly cooler lower face / delicate under-eye transition (no tired dark under-eye rings!)
    lower_face = ana.smoothstep(-0.022, -0.068, Z) * ana.smoothstep(-0.110, -0.080, Z) * front
    undereye_w = ana.gauss2(abs_x, Z, ana.EYE_CENTER_X, ana.EYE_CENTER_Z - 0.0085, 0.015, 0.0055).astype(np.float32) * front
    cool_w = np.clip(0.14 * lower_face + 0.09 * undereye_w, 0.0, 0.30)
    albedo = albedo * (1.0 - cool_w[:, :, None]) + cool_col[None, None, :] * cool_w[:, :, None]

    # Refined organic melanin & hemoglobin mottling (clean lifelike skin without blotchy double-mottling!)
    mottle_var = (mottle_broad - 0.5) * 0.085 + (mottle_fine - 0.5) * 0.052
    albedo *= (1.0 + mottle_var[:, :, None])
    # Distinct living capillary (hemoglobin) + melanin chromophore micro-variation
    hemo_map  = fbm_2d(size, size, ((18, 18, 0.50), (48, 48, 0.32), (120, 120, 0.18)), seed=191) - 0.5
    melan_map = fbm_2d(size, size, ((28, 28, 0.45), (84, 84, 0.35), (210, 210, 0.20)), seed=211) - 0.5
    micro_sp  = _tileable_value_noise(size, size, 380, 380, seed=227) - 0.5
    albedo[:, :, 0] *= (1.0 + hemo_map * 0.052 - melan_map * 0.032 + micro_sp * 0.022)
    albedo[:, :, 1] *= (1.0 - hemo_map * 0.024 - melan_map * 0.040 + micro_sp * 0.018)
    albedo[:, :, 2] *= (1.0 - hemo_map * 0.040 - melan_map * 0.048 + micro_sp * 0.014)

    # Delicate natural freckles across nose bridge & upper cheeks
    if freckles > 0.01:
        freckle_zone = (
            ana.gauss2(abs_x, Z, 0.0, -0.006, 0.048, 0.016).astype(np.float32)
            * ana.smoothstep(0.015, 0.002, Z).astype(np.float32) * front
        )
        fr_noise = _tileable_value_noise(size, size, 220, 220, seed=77)
        fr_spots = np.clip((fr_noise - 0.78) / 0.14, 0.0, 1.0) ** 1.6
        fr_mask = fr_spots * freckle_zone * float(freckles) * 0.55
        fr_col = base_col * np.array([0.62, 0.48, 0.36], dtype=np.float32)
        albedo = albedo * (1.0 - fr_mask[:, :, None]) + fr_col[None, None, :] * fr_mask[:, :, None]

    # --- Lips Vermilion Shading (soft feathered organic border & natural bare lip tone!) ---
    z_lu, z_lm, z_ll = ana.mouth_lip_bounds(abs_x)
    # Feather lip color gently toward the mouth corners (real lips desaturate softly at commissures!)
    lip_x_env = ana.smoothstep(ana.MOUTH_HALF_W + 0.0015, ana.MOUTH_HALF_W - 0.0065, abs_x).astype(np.float32) * front
    # Softer feathered outer border (especially lower lip & lateral thirds) so lips never look like a hard sticker
    edge_soft = 1.0 + 0.65 * ana.smoothstep(0.008, ana.MOUTH_HALF_W, abs_x)
    in_upper_lip = ana.smoothstep(z_lu + 0.0020 * edge_soft, z_lu - 0.0018 * edge_soft, Z) * ana.smoothstep(z_lm - 0.0010, z_lm + 0.0008, Z)
    in_lower_lip = ana.smoothstep(z_lm + 0.0010, z_lm - 0.0008, Z) * ana.smoothstep(z_ll - 0.0028 * edge_soft, z_ll + 0.0020 * edge_soft, Z)
    lip_mask = np.clip((in_upper_lip + in_lower_lip) * lip_x_env, 0.0, 1.0).astype(np.float32)

    # Natural bare lips: soft healthy warm rose-peach (feminine) to muted warm neutral (masculine)
    # Richer lipsticks are layered cleanly in real time by the web shader when uLipAmount > 0!
    fem_lip_target = lip_col * (1.0 - 0.14 * lip_tint) + np.array([0.66, 0.34, 0.35], dtype=np.float32) * (0.14 * lip_tint)
    masc_lip_target = base_col * np.array([0.92, 0.77, 0.75], dtype=np.float32)
    lip_target = fem_lip_target * (1.0 - masc) + masc_lip_target * masc
    stomion_dark = ana.gauss(Z, z_lm, 0.0014).astype(np.float32) * lip_x_env
    # Upper lip sits subtly darker (facing slightly down); inner moist mucosal border is a touch richer
    upper_lip_shade = (in_upper_lip * lip_x_env).astype(np.float32) * (0.08 + 0.03 * masc)
    inner_rich = ana.gauss(Z, z_lm, 0.0038).astype(np.float32) * lip_mask
    # Organic vertical epidermal lip micro-creases (non-periodic multi-frequency noise stretched vertically!)
    lip_grain = (
        _tileable_value_noise(size, size, 52, 340, seed=131) * 0.55
        + _tileable_value_noise(size, size, 110, 620, seed=137) * 0.45
    )
    lip_micro_crev = np.clip((0.54 - lip_grain) * 2.4, 0.0, 1.0) * lip_mask
    lower_glow = ana.gauss2(abs_x, Z, 0.0, 0.5 * (z_lm + z_ll), 0.011, 0.0032).astype(np.float32) * lip_mask * (1.0 - 0.55 * masc)
    lip_shaded = (
        lip_target[None, None, :]
        * (0.97 + 0.06 * (mottle_fine[:, :, None] - 0.5))
        * (1.0 - 0.18 * stomion_dark[:, :, None] - upper_lip_shade[:, :, None] - 0.055 * lip_micro_crev[:, :, None])
        * (1.0 - 0.06 * inner_rich[:, :, None] + 0.04 * lower_glow[:, :, None])
    )
    # Natural feathered blend (center ~90%, tapering organically at borders & corners)
    albedo = albedo * (1.0 - lip_mask[:, :, None] * 0.92) + lip_shaded * (lip_mask[:, :, None] * 0.92)

    # Very subtle Cupid's bow white-roll highlight (only at center philtrum crest, never a pale mustache!)
    white_roll = ana.gauss(Z, z_lu + 0.0007, 0.0010).astype(np.float32) * ana.smoothstep(0.012, 0.003, abs_x).astype(np.float32) * front * (1.0 - masc)
    albedo *= (1.0 + 0.025 * white_roll[:, :, None])

    # --- Soft Warm Beauty Eyeshadow, Crisp Eyeliner Lashline & Subtle Caruncle ---
    z_eu, z_el, _ = ana.eye_aperture_bounds(np.clip(abs_x, ana.EYE_INNER_X, ana.EYE_OUTER_X))
    eye_x_env = (
        ana.smoothstep(ana.EYE_INNER_X - 0.003, ana.EYE_INNER_X + 0.002, abs_x)
        * ana.smoothstep(ana.EYE_OUTER_X + 0.004, ana.EYE_OUTER_X - 0.002, abs_x)
    ).astype(np.float32) * front

    # Crisp dark upper lashline eyeliner on feminine -> clean natural bare lash-root depth on masculine!
    lash_line = (
        ana.gauss(Z, z_eu, 0.0013).astype(np.float32) * (0.48 * (1.0 - 0.72 * masc))
        + ana.gauss(Z, z_el, 0.0011).astype(np.float32) * (0.16 * (1.0 - 0.70 * masc))
    ) * eye_x_env
    # Soft warm rose-taupe eyeshadow on feminine -> ZERO painted eyeshadow on masculine!
    lid_shadow = ana.gauss(Z, z_eu + 0.0048, 0.0034).astype(np.float32) * eye_x_env * (0.16 * (1.0 - masc))
    eyeshadow_col = base_col * np.array([0.82, 0.66, 0.60], dtype=np.float32)
    caruncle = ana.gauss2(abs_x, Z, ana.EYE_INNER_X + 0.0014, ana.EYE_INNER_Z, 0.0030, 0.0025).astype(np.float32) * front

    albedo = albedo * (1.0 - lid_shadow[:, :, None]) + eyeshadow_col[None, None, :] * lid_shadow[:, :, None]
    albedo *= (1.0 - lash_line[:, :, None])
    albedo = albedo * (1.0 - 0.32 * caruncle[:, :, None]) + np.array([0.66, 0.34, 0.34], dtype=np.float32)[None, None, :] * (0.32 * caruncle[:, :, None])

    # Soft eyebrow under-shading on skin (aligned 1:1 with arched feminine OR lower straighter masculine brow!)
    t_brow = np.clip((abs_x - 0.0125) / 0.0410, 0.0, 1.0)
    bz_fem_s  = 0.0365 + 0.0052 * np.sin(np.pi * (t_brow ** 0.70)) - 0.0020 * (t_brow ** 2.3)
    bz_masc_s = 0.0340 + 0.0020 * np.sin(np.pi * (t_brow ** 0.80)) - 0.0010 * (t_brow ** 2.0)
    bz = bz_fem_s * (1.0 - masc) + bz_masc_s * masc
    brow_env = ana.smoothstep(0.009, 0.015, abs_x) * ana.smoothstep(0.058, 0.048, abs_x) * front
    brow_sigma = 0.0030 * (1.0 - masc) + 0.0046 * masc
    brow_skin = ana.gauss(Z, bz + 0.0004, brow_sigma).astype(np.float32) * brow_env * (0.16 + 0.06 * masc)
    albedo *= (1.0 - brow_skin[:, :, None])

    # --- Subtle Nostril Rim Shading (Real 3D Carved Nasal Cavities Provide True Depth!) ---
    nar_dx = (abs_x - 0.0057) * 0.88 + (Z + 0.0172) * 0.47
    nar_dz = -(abs_x - 0.0057) * 0.47 + (Z + 0.0172) * 0.88
    nostril_core = np.exp(-0.5 * ((nar_dx / 0.0022) ** 2 + (nar_dz / 0.0014) ** 2)).astype(np.float32) * front
    nostril_rim  = np.exp(-0.5 * ((nar_dx / 0.0031) ** 2 + (nar_dz / 0.0020) ** 2)).astype(np.float32) * front
    alar_ao      = ana.gauss2(abs_x, Z, 0.0150, -0.0142, 0.0020, 0.0038).astype(np.float32) * front
    mouth_c_ao   = ana.gauss2(abs_x, Z, ana.MOUTH_HALF_W + 0.0005, ana.MOUTH_Z + 0.0008, 0.0028, 0.0028).astype(np.float32) * front
    # Gentle inner rim shading strictly around the carved 3D nostril openings (zero painted smudge on outer skin!)
    nostril_dark = np.clip(0.38 * nostril_core + 0.12 * nostril_rim, 0.0, 0.46)
    nar_col = base_col * np.array([0.28, 0.15, 0.13], dtype=np.float32)
    albedo = albedo * (1.0 - nostril_dark[:, :, None]) + nar_col[None, None, :] * nostril_dark[:, :, None]
    total_ao = np.clip(0.08 * alar_ao + 0.05 * mouth_c_ao, 0.0, 0.18)
    albedo *= (1.0 - total_ao[:, :, None])

    # Subtle luminous beauty highlights (restrained so real 3D specular & softbox lighting model the nose/cheeks!)
    hl_cheek  = ana.gauss2(abs_x, Z, 0.043, 0.008, 0.015, 0.009).astype(np.float32) * front
    hl_bridge = ana.gauss2(abs_x, Z, 0.0, 0.004, 0.0032, 0.014).astype(np.float32) * front
    hl_tip    = ana.gauss2(abs_x, Z, 0.0, ana.NOSE_TIP_Z + 0.0005, 0.0036, 0.0032).astype(np.float32) * front
    hl_brow   = ana.gauss2(abs_x, Z, 0.036, 0.029, 0.012, 0.004).astype(np.float32) * front
    beauty_hl = np.clip(0.028 * hl_cheek + 0.020 * hl_bridge + 0.020 * hl_tip + 0.022 * hl_brow, 0.0, 0.045)
    albedo = np.clip(albedo * (1.0 + beauty_hl[:, :, None]), 0.0, 1.0)

    # Subtle masculine beard / stubble shadow on jaw, upper lip, chin & cheeks
    if stubble > 0.01:
        beard_zone = (
            ana.smoothstep(-0.025, -0.035, Z) * ana.smoothstep(-0.118, -0.088, Z)
            * ana.smoothstep(0.068, 0.045, abs_x) * front
            * (1.0 - lip_mask)
        ).astype(np.float32)
        # Keep cheeks clean above beard line (slopes down from ear toward mouth corner)
        cheek_cut = ana.smoothstep(-0.015 - 0.35 * np.maximum(0.045 - abs_x, 0.0), -0.035 - 0.25 * np.maximum(0.045 - abs_x, 0.0), Z)
        beard_mask = beard_zone * cheek_cut
        # Stippled follicle dots
        follicles = (_tileable_value_noise(size, size, 480, 480, seed=91) > 0.56).astype(np.float32)
        st_w = beard_mask * float(stubble) * (0.16 + 0.24 * follicles)
        st_col = base_col * np.array([0.28, 0.26, 0.27], dtype=np.float32)
        albedo = albedo * (1.0 - st_w[:, :, None]) + st_col[None, None, :] * st_w[:, :, None]

    # Keep scalp skin clean & natural (no painted dark-brown scalp helmet under blonde/short/bald hair!)

    # Darken fine circular micro-pores subtly in albedo (keep upper-lip philtrum smooth & natural!)
    perioral_smooth = 1.0 - 0.65 * ana.gauss2(abs_x, Z, 0.0, ana.MOUTH_Z + 0.008, 0.024, 0.012).astype(np.float32) * front
    pore_zone_w = (
        0.45 + 0.75 * ana.gauss2(abs_x, Z, 0.0, -0.010, 0.022, 0.016).astype(np.float32)
        + 0.45 * ana.gauss2(abs_x, Z, 0.032, -0.008, 0.022, 0.018).astype(np.float32)
    ) * (1.0 - lip_mask) * (1.0 - eye_x_env * 0.7) * perioral_smooth
    albedo *= (1.0 - 0.028 * pore_pits[:, :, None] * pore_zone_w[:, :, None])

    albedo_rgba = np.concatenate([np.clip(albedo, 0.0, 1.0), np.ones((size, size, 1), dtype=np.float32)], axis=-1)

    # -----------------------------------------------------------------------
    # 2. 2048x2048 Photographic Fine Epidermal Grain & Soft Pore Skin Normal Map
    # -----------------------------------------------------------------------
    # Smooth multi-scale organic skin micro-relief (eliminates dry crackled/lizard-skin ridged lines!)
    grain_n1 = _tileable_value_noise(size, size, 340, 340, seed=67)
    grain_n2 = _tileable_value_noise(size, size, 640, 640, seed=71)
    cell_furrows = (grain_n1 * 0.55 + grain_n2 * 0.45) - 0.5
    height = -0.22 * pore_pits * pore_zone_w
    height += 0.065 * cell_furrows * (1.0 - lip_mask * 0.85) * (0.45 + 0.55 * perioral_smooth)
    height += 0.045 * (mottle_fine - 0.5)
    # Fine natural non-periodic vertical lip micro-creases (breaks up specular into organic soft satin!)
    height -= 0.095 * lip_micro_crev

    gx = np.roll(height, -1, axis=1) - np.roll(height, 1, axis=1)
    gy = np.roll(height, -1, axis=0) - np.roll(height, 1, axis=0)
    strength = 1.05
    nx = -gx * strength
    ny = -gy * strength
    nz = np.ones_like(height)
    inv_len = 1.0 / np.sqrt(nx * nx + ny * ny + nz * nz + 1e-8)
    normal_rgb = np.stack([0.5 + 0.5 * nx * inv_len, 0.5 + 0.5 * ny * inv_len, 0.5 + 0.5 * nz * inv_len], axis=-1)
    normal_rgba = np.concatenate([normal_rgb, np.ones((size, size, 1), dtype=np.float32)], axis=-1)

    # -----------------------------------------------------------------------
    # 3. 2048x2048 Velvety Human Skin Roughness Map (physically matte-satin, zero plastic glare!)
    # -----------------------------------------------------------------------
    rough = np.full((size, size), 0.68, dtype=np.float32)
    t_zone = (
        ana.gauss2(abs_x, Z, 0.0, 0.056, 0.024, 0.016) * 0.65
        + ana.gauss2(abs_x, Z, 0.0, -0.008, 0.012, 0.020)
        + ana.gauss2(abs_x, Z, 0.0, -0.074, 0.014, 0.010) * 0.55
    ).astype(np.float32) * front
    rough -= 0.11 * np.clip(t_zone, 0.0, 1.0)
    rough -= 0.05 * ana.gauss2(abs_x, Z, 0.042, 0.007, 0.018, 0.013).astype(np.float32) * front
    rough -= 0.04 * eye_x_env
    # Subtle natural hydrated satin lips (slightly more matte/natural on masculine skin!)
    lip_r_base = 0.48 + 0.10 * masc
    rough = rough * (1.0 - lip_mask) + (lip_r_base + 0.05 * lip_micro_crev) * lip_mask
    rough += 0.065 * (mottle_fine - 0.5) + 0.065 * pore_pits * pore_zone_w + 0.045 * cell_furrows * (1.0 - lip_mask)
    rough = np.clip(rough, 0.44, 0.86)
    rough_rgba = np.stack([rough, rough, rough, np.ones_like(rough)], axis=-1)

    # -----------------------------------------------------------------------
    # 3B. 2048x2048 Pixel-Registered Real-Time Makeup Masks (OPAQUE RGB PNG -> assets/skin_makeup_masks.png)
    #     Alpha = 1.0 EVERYWHERE (prevents Chrome/Safari PNG alpha premultiplication loss!)
    #     R (lower face V<0.5) = Lipstick/Gloss;  R (upper face V>0.5) = Winged Eyeliner!
    #     G = Sculpted Cheek Blush;               B = Generous Gradient Eyeshadow!
    # -----------------------------------------------------------------------
    # R (lower): Crisp feathered lip mask
    mk_lip = np.clip(lip_mask, 0.0, 1.0).astype(np.float32)

    # G: Flattering diagonal blush sweep along the cheekbone (cleanly below under-eye orbital rim!)
    blush_z_c = -0.007 + 0.30 * np.clip(abs_x - 0.032, 0.0, 0.030)
    mk_blush = (
        ana.gauss(Z, blush_z_c, 0.0135)
        * ana.gauss(abs_x, 0.045, 0.0170)
        * front * (1.0 - lip_mask)
    ).astype(np.float32)
    mk_blush = np.clip(mk_blush * 1.15, 0.0, 1.0)

    # B: Rich visible beauty eyeshadow sweeping across upper lid, supratarsal crease & outer wing!
    shadow_x_env = (
        ana.smoothstep(ana.EYE_INNER_X - 0.002, ana.EYE_INNER_X + 0.005, abs_x)
        * ana.smoothstep(ana.EYE_OUTER_X + 0.014, ana.EYE_OUTER_X - 0.001, abs_x)
    ).astype(np.float32) * front
    # Sweeps gracefully upward toward the outer brow tail (cat-eye beauty gradient!)
    sh_lift = 0.0038 * ana.smoothstep(0.024, ana.EYE_OUTER_X + 0.008, abs_x).astype(np.float32)
    mk_shadow_up = ana.gauss(Z, z_eu + 0.0055 + sh_lift, 0.0052).astype(np.float32) * shadow_x_env
    mk_shadow_lo = 0.55 * ana.gauss(Z, z_el - 0.0020, 0.0024).astype(np.float32) * shadow_x_env * ana.smoothstep(0.024, 0.044, abs_x).astype(np.float32)
    mk_shadow = np.clip(np.maximum(mk_shadow_up * 1.25, mk_shadow_lo), 0.0, 1.0)

    # R (upper): Bold, crisp upper eyeliner ABOVE lash root + sleek flicked cat-eye wing + outer lower liner!
    wing_t = np.clip((abs_x - (ana.EYE_OUTER_X - 0.002)) / 0.0095, 0.0, 1.0)
    wing_z = (ana.EYE_OUTER_Z + 0.0008) + 0.0042 * (wing_t ** 1.15)
    wing_mask = (
        ana.smoothstep(ana.EYE_OUTER_X - 0.003, ana.EYE_OUTER_X, abs_x)
        * ana.smoothstep(ana.EYE_OUTER_X + 0.0090, ana.EYE_OUTER_X + 0.0015, abs_x)
        * ana.gauss(Z, wing_z, 0.0016 * (1.0 - 0.60 * wing_t))
        * front
    ).astype(np.float32)
    upper_liner = ana.gauss(Z, z_eu + 0.0011, 0.0018).astype(np.float32) * eye_x_env * (0.72 + 0.45 * ana.smoothstep(0.020, 0.044, abs_x).astype(np.float32))
    lower_liner = ana.gauss(Z, z_el - 0.0009, 0.0013).astype(np.float32) * eye_x_env * 0.52 * ana.smoothstep(0.024, 0.044, abs_x).astype(np.float32)
    mk_liner = np.clip(np.maximum(upper_liner, wing_mask * 1.25) + lower_liner, 0.0, 1.0).astype(np.float32)

    # Pack Lip (below V=0.5) & Liner (above V=0.5) cleanly into R; keep Alpha = 1.0 EVERYWHERE!
    v_grid_img = np.broadcast_to(v_lin[:, None], (size, size)).astype(np.float32)
    mk_r = np.where(v_grid_img < 0.50, mk_lip, mk_liner).astype(np.float32)
    makeup_rgba = np.stack([mk_r, mk_blush, mk_shadow, np.ones_like(mk_r)], axis=-1)

    assets_dir = os.path.normpath(os.path.join(SCRIPT_DIR, "..", "..", "assets"))
    save_blender_image("Skin_Makeup_Masks", makeup_rgba, os.path.join(TEX_DIR, "skin_makeup_masks.png"), colorspace="Non-Color")
    save_blender_image("Skin_Makeup_Web",   makeup_rgba, os.path.join(assets_dir, "skin_makeup_masks.png"), colorspace="Non-Color")

    # -----------------------------------------------------------------------
    # 3C. 2048x2048 Cyberpunk Character Creator Detail, Scar, Tattoo & Cyberware Maps
    #     ALL saved as 100% OPAQUE RGB PNGs (Alpha=1.0 -> zero browser premultiplication loss!)
    # -----------------------------------------------------------------------
    def polyline_dist_grid(px, pz, pts_2d):
        """Vectorized minimum Euclidean distance from every (H, W) pixel (px, pz) to a 2D polyline."""
        best = np.full(px.shape, 1e6, dtype=np.float32)
        for i in range(len(pts_2d) - 1):
            ax_, az_ = pts_2d[i]
            bx_, bz_ = pts_2d[i + 1]
            vx, vz = bx_ - ax_, bz_ - az_
            l2 = vx * vx + vz * vz + 1e-12
            t = np.clip(((px - ax_) * vx + (pz - az_) * vz) / l2, 0.0, 1.0)
            cx = ax_ + t * vx
            cz = az_ + t * vz
            d = np.sqrt((px - cx) ** 2 + (pz - cz) ** 2)
            best = np.minimum(best, d)
        return best

    def height_to_normal_rgba(h_map, strength=6.0):
        gx_h = np.roll(h_map, -1, axis=1) - np.roll(h_map, 1, axis=1)
        gy_h = np.roll(h_map, -1, axis=0) - np.roll(h_map, 1, axis=0)
        nx_h, ny_h, nz_h = -gx_h * strength, -gy_h * strength, np.ones_like(h_map)
        inv_h = 1.0 / np.sqrt(nx_h * nx_h + ny_h * ny_h + nz_h * nz_h + 1e-8)
        rgb_n = np.stack([0.5 + 0.5 * nx_h * inv_h, 0.5 + 0.5 * ny_h * inv_h, 0.5 + 0.5 * nz_h * inv_h], axis=-1)
        return np.concatenate([rgb_n, np.ones((size, size, 1), dtype=np.float32)], axis=-1)

    # --- A. skin_details_masks.png (R = Freckles, G/B = unused) ---
    fr_zone = (
        ana.gauss2(abs_x, Z, 0.0, -0.004, 0.052, 0.022).astype(np.float32)
        * ana.smoothstep(0.024, 0.004, Z).astype(np.float32)
        + 0.45 * ana.gauss2(abs_x, Z, 0.044, -0.010, 0.022, 0.020).astype(np.float32)
    ) * front * (1.0 - lip_mask) * (1.0 - eye_x_env * 0.85)
    fr_n1 = _tileable_value_noise(size, size, 200, 200, seed=701)
    fr_n2 = _tileable_value_noise(size, size, 340, 340, seed=719)
    fr_spots = np.maximum(
        np.clip((fr_n1 - 0.72) / 0.16, 0.0, 1.0) ** 1.5,
        np.clip((fr_n2 - 0.76) / 0.14, 0.0, 1.0) ** 1.6 * 0.85,
    )
    det_freckles = np.clip(fr_spots * fr_zone * 1.45, 0.0, 1.0).astype(np.float32)
    det_zero = np.zeros_like(det_freckles)

    details_rgba = np.stack([det_freckles, det_zero, det_zero, np.ones_like(det_freckles)], axis=-1)
    save_blender_image("Skin_Details_Web", details_rgba, os.path.join(assets_dir, "skin_details_masks.png"), colorspace="Non-Color")

    # --- B. skin_scars_masks.png + skin_scars_normal.png (R=Brow Slash, G=Cheek Scar, B=Nose/Chin Scar) ---
    warp_s = (mottle_broad - 0.5) * 0.0022 + (mottle_fine - 0.5) * 0.0008
    Xw = X + warp_s
    Zw = Z + warp_s * 0.8

    # R: Dramatic Brow & Eye Slash (left side +X, crossing brow & upper cheek, safely clearing eyelid aperture!)
    d_sc1_top = polyline_dist_grid(Xw, Zw, [(0.020, 0.058), (0.027, 0.044), (0.033, 0.031)])
    d_sc1_bot = polyline_dist_grid(Xw, Zw, [(0.036, 0.013), (0.041, -0.002), (0.046, -0.018)])
    d_sc1 = np.minimum(d_sc1_top, d_sc1_bot)
    scar_r = np.exp(-0.5 * ((d_sc1 / 0.0019) ** 2)).astype(np.float32) * front
    scar_r_ridge = np.exp(-0.5 * (((d_sc1 - 0.0026) / 0.0015) ** 2)).astype(np.float32) * front

    # G: Cheek Duel Scar (right side -X, sweeping across malar cheekbone)
    d_sc2 = polyline_dist_grid(Xw, Zw, [(-0.022, -0.002), (-0.037, -0.014), (-0.052, -0.028)])
    scar_g = np.exp(-0.5 * ((d_sc2 / 0.0020) ** 2)).astype(np.float32) * front
    scar_g_ridge = np.exp(-0.5 * (((d_sc2 - 0.0028) / 0.0016) ** 2)).astype(np.float32) * front

    # B: Rugged Nose Bridge & Chin Nick Scar
    d_sc3_n = polyline_dist_grid(Xw, Zw, [(-0.014, 0.008), (0.0, 0.004), (0.013, 0.001)])
    d_sc3_c = polyline_dist_grid(Xw, Zw, [(0.008, -0.054), (0.011, -0.066), (0.013, -0.077)])
    d_sc3 = np.minimum(d_sc3_n, d_sc3_c)
    scar_b = np.exp(-0.5 * ((d_sc3 / 0.0017) ** 2)).astype(np.float32) * front * (1.0 - lip_mask)
    scar_b_ridge = np.exp(-0.5 * (((d_sc3 - 0.0024) / 0.0014) ** 2)).astype(np.float32) * front * (1.0 - lip_mask)

    scars_rgba = np.stack([
        np.clip(scar_r * 1.15, 0.0, 1.0),
        np.clip(scar_g * 1.15, 0.0, 1.0),
        np.clip(scar_b * 1.15, 0.0, 1.0),
        np.ones_like(scar_r),
    ], axis=-1)
    # Unified scar heightfield -> indented central trough + subtle raised healing tissue flank!
    scar_h = -1.65 * np.maximum(np.maximum(scar_r, scar_g), scar_b) + 0.55 * np.maximum(np.maximum(scar_r_ridge, scar_g_ridge), scar_b_ridge)
    scars_nrm_rgba = height_to_normal_rgba(scar_h, strength=5.5)
    save_blender_image("Skin_Scars_Masks",  scars_rgba,     os.path.join(assets_dir, "skin_scars_masks.png"),  colorspace="Non-Color")
    save_blender_image("Skin_Scars_Normal", scars_nrm_rgba, os.path.join(assets_dir, "skin_scars_normal.png"), colorspace="Non-Color")

    # --- C. skin_tattoos_masks.png (R=Cyber Geometric, G=Nordic/Tribal, B=Star/Neck Filigree) ---
    # R: Sleek Cyberpunk geometric circuit lines along left cheek, temple & jawline
    d_t1 = np.minimum(
        polyline_dist_grid(X, Z, [(0.044, 0.034), (0.056, 0.034), (0.064, 0.022), (0.064, -0.010)]),
        polyline_dist_grid(X, Z, [(0.048, 0.026), (0.055, 0.016), (0.055, -0.018), (0.046, -0.036)]),
    )
    t1_nodes = np.maximum(
        ana.gauss2(X, Z, 0.044, 0.034, 0.0022, 0.0022),
        np.maximum(ana.gauss2(X, Z, 0.046, -0.036, 0.0024, 0.0024), ana.gauss2(X, Z, 0.064, -0.010, 0.0022, 0.0022)),
    )
    tat_r = np.clip(np.maximum(ana.smoothstep(0.0015, 0.0006, d_t1), t1_nodes) * ana.smoothstep(2.0, 0.3, np.abs(TH)), 0.0, 1.0).astype(np.float32)

    # G: Bold symmetric Tribal / Warrior cheek & forehead chevrons
    d_t2_cheek = np.minimum(
        polyline_dist_grid(abs_x, Z, [(0.024, 0.000), (0.042, 0.006), (0.058, 0.016)]),
        polyline_dist_grid(abs_x, Z, [(0.026, -0.008), (0.044, -0.002), (0.056, 0.005)]),
    )
    d_t2_fh = polyline_dist_grid(abs_x, Z, [(0.0, 0.056), (0.009, 0.048), (0.018, 0.054)])
    d_t2_chin = polyline_dist_grid(abs_x, Z, [(0.0, -0.054), (0.0, -0.078)])
    d_t2 = np.minimum(np.minimum(d_t2_cheek, d_t2_fh), d_t2_chin)
    tat_g = np.clip(ana.smoothstep(0.0018, 0.0007, d_t2) * front, 0.0, 1.0).astype(np.float32)

    # B: Delicate Under-Eye Stars/Diamonds + Symmetric Collarbone/Neck Filigree!
    star_dx = np.abs(X - 0.042)
    star_dz = np.abs(Z - 0.008)
    star_d  = (star_dx + star_dz) * 0.65 + np.minimum(star_dx, star_dz) * 1.4
    tat_star = ana.smoothstep(0.0032, 0.0014, star_d) * front
    tat_dot1 = ana.smoothstep(0.0013, 0.0006, np.sqrt((X - 0.048) ** 2 + (Z - 0.012) ** 2)) * front
    d_t3_neck = np.minimum(
        polyline_dist_grid(abs_x, Z, [(0.0, -0.106), (0.012, -0.118), (0.0, -0.132)]),
        polyline_dist_grid(abs_x, Z, [(0.010, -0.120), (0.028, -0.126), (0.044, -0.138)]),
    )
    tat_b = np.clip(np.maximum(np.maximum(tat_star, tat_dot1), ana.smoothstep(0.0016, 0.0006, d_t3_neck) * ana.smoothstep(1.3, 0.1, np.abs(TH))), 0.0, 1.0).astype(np.float32)

    tattoos_rgba = np.stack([tat_r, tat_g, tat_b, np.ones_like(tat_r)], axis=-1)
    save_blender_image("Skin_Tattoos_Web", tattoos_rgba, os.path.join(assets_dir, "skin_tattoos_masks.png"), colorspace="Non-Color")

    # --- D. skin_cyberware_masks.png + skin_cyberware_normal.png (Cyberpunk 2077 Metallic Faceplate Seams!) ---
    # R: Iconic V-Style Cheekbone & Jawline Subdermal Faceplate Seams (symmetric!)
    d_cy1_a = polyline_dist_grid(abs_x, Z, [(0.016, 0.012), (0.028, 0.005), (0.044, 0.004), (0.056, -0.012), (0.054, -0.048), (0.036, -0.068)])
    d_cy1_b = polyline_dist_grid(abs_x, Z, [(0.044, 0.004), (0.058, 0.018), (0.066, 0.024)])
    d_cy1_c = polyline_dist_grid(abs_x, Z, [(0.036, -0.068), (0.032, -0.095), (0.038, -0.135)])
    d_cy1 = np.minimum(np.minimum(d_cy1_a, d_cy1_b), d_cy1_c)
    cy_r = np.clip(ana.smoothstep(0.0015, 0.0005, d_cy1) * ana.smoothstep(1.9, 0.2, np.abs(TH)), 0.0, 1.0).astype(np.float32)

    # G: Temple Neural Interface Plate + Forehead Micro-Traces
    d_cy2_a = polyline_dist_grid(abs_x, Z, [(0.034, 0.050), (0.050, 0.044), (0.062, 0.032), (0.065, 0.014)])
    d_cy2_b = polyline_dist_grid(abs_x, Z, [(0.050, 0.044), (0.056, 0.056), (0.046, 0.068)])
    cy2_port = ana.smoothstep(0.0042, 0.0026, np.sqrt((abs_x - 0.055) ** 2 + (Z - 0.038) ** 2))
    cy_g = np.clip(np.maximum(ana.smoothstep(0.0014, 0.0005, np.minimum(d_cy2_a, d_cy2_b)), cy2_port) * ana.smoothstep(2.0, 0.2, np.abs(TH)), 0.0, 1.0).astype(np.float32)

    # B: Bold Chrome/Gold Nose-Bridge, Cheek & Chin Mantis Trim
    d_cy3_a = polyline_dist_grid(abs_x, Z, [(0.005, 0.032), (0.005, 0.002), (0.016, -0.008), (0.044, -0.014), (0.056, -0.036)])
    d_cy3_b = polyline_dist_grid(abs_x, Z, [(0.016, -0.054), (0.018, -0.072), (0.032, -0.080)])
    d_cy3_c = polyline_dist_grid(abs_x, Z, [(0.0, 0.038), (0.014, 0.046), (0.038, 0.048)])
    d_cy3 = np.minimum(np.minimum(d_cy3_a, d_cy3_b), d_cy3_c)
    cy_b = np.clip(ana.smoothstep(0.0018, 0.0007, d_cy3) * ana.smoothstep(1.9, 0.1, np.abs(TH)), 0.0, 1.0).astype(np.float32)

    cyber_rgba = np.stack([cy_r, cy_g, cy_b, np.ones_like(cy_r)], axis=-1)
    # Crisp machined recessed channel normal map for cyberware seams!
    cyber_h = -1.8 * np.maximum(np.maximum(cy_r, cy_g), cy_b)
    cyber_nrm_rgba = height_to_normal_rgba(cyber_h, strength=6.5)
    save_blender_image("Skin_Cyber_Masks",  cyber_rgba,     os.path.join(assets_dir, "skin_cyberware_masks.png"),  colorspace="Non-Color")
    save_blender_image("Skin_Cyber_Normal", cyber_nrm_rgba, os.path.join(assets_dir, "skin_cyberware_normal.png"), colorspace="Non-Color")

    img_albedo = save_blender_image("Skin_Albedo", albedo_rgba, os.path.join(TEX_DIR, "skin_albedo.png"), colorspace="sRGB")
    img_normal = save_blender_image("Skin_Normal", normal_rgba, os.path.join(TEX_DIR, "skin_normal.png"), colorspace="Non-Color")
    img_rough  = save_blender_image("Skin_Roughness", rough_rgba, os.path.join(TEX_DIR, "skin_roughness.png"), colorspace="Non-Color")

    # -----------------------------------------------------------------------
    # 4. 2048x2048 Dynamic Aging Wrinkles Map (RGB = Tangent Normal, A = Crevice AO!)
    #    Blended in real time by the web Mature Age slider (uAge) at 60 FPS!
    # -----------------------------------------------------------------------
    wrinkle_h = np.zeros((size, size), dtype=np.float32)
    warp = (mottle_broad - 0.5) * 0.0032 + (mottle_fine - 0.5) * 0.0010

    # A. Horizontal forehead furrows (4 organic gently arched lines across the forehead)
    fh_mask = (ana.smoothstep(0.036, 0.044, Z) * ana.smoothstep(0.078, 0.064, Z) * ana.smoothstep(0.056, 0.024, abs_x) * front).astype(np.float32)
    z_fh_arch = Z - 0.0038 * np.cos(abs_x * 48.0) + warp
    for z_line in (0.045, 0.053, 0.061, 0.069):
        wrinkle_h -= 1.05 * np.exp(-0.5 * (((z_fh_arch - z_line) / 0.0013) ** 2)) * fh_mask
        # Subtle raised skin ridge flanking each wrinkle trough!
        wrinkle_h += 0.28 * np.exp(-0.5 * (((np.abs(z_fh_arch - z_line) - 0.0024) / 0.0012) ** 2)) * fh_mask

    # B. Glabella vertical "11" frown lines between eyebrows
    glab_mask = (ana.smoothstep(0.024, 0.030, Z) * ana.smoothstep(0.046, 0.039, Z) * front).astype(np.float32)
    wrinkle_h -= 1.25 * np.exp(-0.5 * (((abs_x - 0.0068 + warp * 0.6) / 0.0011) ** 2)) * glab_mask

    # C. Radiating Crow's Feet fanning outward from outer eye corners!
    dx_cf = abs_x - (ana.EYE_OUTER_X - 0.001)
    dz_cf = Z - (ana.EYE_OUTER_Z - 0.001)
    r_cf  = np.sqrt(dx_cf * dx_cf + dz_cf * dz_cf + 1e-10)
    ang_cf = np.arctan2(dz_cf, np.maximum(dx_cf, 1e-5))  # radians fanning from -1.0 to +0.8
    cf_env = (ana.smoothstep(0.001, 0.004, dx_cf) * ana.smoothstep(0.022, 0.008, r_cf) * front).astype(np.float32)
    for target_ang in (-0.58, -0.24, 0.06, 0.36):
        d_ang = (ang_cf - target_ang + warp * 18.0) * r_cf
        wrinkle_h -= 0.95 * np.exp(-0.5 * ((d_ang / 0.0010) ** 2)) * cf_env

    # D. Under-eye fine laugh creases & tear trough line
    ue_env = (ana.smoothstep(0.015, 0.022, abs_x) * ana.smoothstep(0.048, 0.036, abs_x) * front).astype(np.float32)
    z_ue_curve = 0.0125 - 0.0035 * np.sin(np.clip((abs_x - 0.016) / 0.030, 0.0, 1.0) * np.pi) + warp * 0.7
    wrinkle_h -= 0.78 * np.exp(-0.5 * (((Z - z_ue_curve) / 0.0011) ** 2)) * ue_env
    wrinkle_h -= 0.55 * np.exp(-0.5 * (((Z - (z_ue_curve - 0.0040)) / 0.0013) ** 2)) * ue_env

    # E. Deep Nasolabial fold crease (from nose wing sweeping around mouth corner)
    nl_x_w = 0.017 + 0.44 * np.clip(-0.010 - Z, 0.0, 0.042) + warp * 0.6
    nl_env = (ana.smoothstep(-0.006, -0.015, Z) * ana.smoothstep(-0.052, -0.034, Z) * front).astype(np.float32)
    wrinkle_h -= 1.45 * np.exp(-0.5 * (((abs_x - nl_x_w) / 0.0015) ** 2)) * nl_env
    wrinkle_h += 0.40 * np.exp(-0.5 * (((abs_x - (nl_x_w + 0.0036)) / 0.0022) ** 2)) * nl_env

    # F. Marionette lines (mouth corners drooping down toward chin/jaw)
    mar_x_w = ana.MOUTH_HALF_W + 0.001 + 0.14 * np.clip(ana.MOUTH_Z - Z, 0.0, 0.036) + warp * 0.5
    mar_env = (ana.smoothstep(-0.036, -0.043, Z) * ana.smoothstep(-0.078, -0.062, Z) * front).astype(np.float32)
    wrinkle_h -= 1.15 * np.exp(-0.5 * (((abs_x - mar_x_w) / 0.0015) ** 2)) * mar_env

    # G. Subtle horizontal neck aging rings & chin/upper-lip fine lines
    neck_env = (ana.smoothstep(-0.088, -0.100, Z) * ana.smoothstep(-0.145, -0.130, Z) * ana.smoothstep(1.3, 0.2, np.abs(TH))).astype(np.float32)
    for z_nk in (-0.104, -0.118, -0.132):
        wrinkle_h -= 0.72 * np.exp(-0.5 * (((Z + warp * 0.8 - z_nk) / 0.0015) ** 2)) * neck_env

    # H. Subtle vertical perioral lines above upper lip border & cheek accordion lines
    ul_env = (ana.smoothstep(0.022, 0.012, abs_x) * ana.smoothstep(-0.026, -0.030, Z) * ana.smoothstep(-0.038, -0.033, Z) * front).astype(np.float32)
    wrinkle_h -= 0.34 * (np.sin(X * 820.0 + warp * 120.0) ** 2) * ul_env

    acc_env = (ana.smoothstep(0.038, 0.045, abs_x) * ana.smoothstep(0.064, 0.054, abs_x) * ana.smoothstep(-0.014, -0.026, Z) * ana.smoothstep(-0.062, -0.048, Z) * front).astype(np.float32)
    for x_ac in (0.047, 0.053):
        wrinkle_h -= 0.42 * np.exp(-0.5 * (((abs_x + warp * 0.6 - x_ac) / 0.0014) ** 2)) * acc_env

    # Coarser mature skin pores & fine cheek cross-hatch grain
    wrinkle_h -= 0.24 * pore_pits * pore_zone_w

    # Convert wrinkle heightfield to tangent-space Normal RGB + inverted Crevice AO in Alpha!
    wgx = np.roll(wrinkle_h, -1, axis=1) - np.roll(wrinkle_h, 1, axis=1)
    wgy = np.roll(wrinkle_h, -1, axis=0) - np.roll(wrinkle_h, 1, axis=0)
    w_str = 3.2
    wnx = -wgx * w_str
    wny = -wgy * w_str
    wnz = np.ones_like(wrinkle_h)
    w_inv = 1.0 / np.sqrt(wnx * wnx + wny * wny + wnz * wnz + 1e-8)
    w_nrm_rgb = np.stack([0.5 + 0.5 * wnx * w_inv, 0.5 + 0.5 * wny * w_inv, 0.5 + 0.5 * wnz * w_inv], axis=-1)
    # Alpha = 1.0 - 0.80 * crevice in [0.20..1.0] so alpha is NEVER 0 (prevents browser PNG alpha-zero RGB loss!)
    w_crevice = np.clip(-wrinkle_h * 0.52, 0.0, 1.0).astype(np.float32)
    w_alpha = (1.0 - 0.80 * w_crevice).astype(np.float32)
    wrinkle_rgba = np.concatenate([w_nrm_rgb, w_alpha[:, :, None]], axis=-1)

    assets_dir = os.path.normpath(os.path.join(SCRIPT_DIR, "..", "..", "assets"))
    save_blender_image("Skin_Wrinkles_Normal", wrinkle_rgba, os.path.join(TEX_DIR, "skin_wrinkles_normal.png"), colorspace="Non-Color")
    save_blender_image("Skin_Wrinkles_Web",    wrinkle_rgba, os.path.join(assets_dir, "skin_wrinkles_normal.png"), colorspace="Non-Color")

    return img_albedo, img_normal, img_rough, preset


# ---------------------------------------------------------------------------
# 2. 1024x1024 Photorealistic Eye Texture (Iris Fibers, Limbal Ring, Sclera Veins)
# ---------------------------------------------------------------------------
def generate_eye_texture(size=1024, eye_color="hazel"):
    preset = EYE_PRESETS.get(eye_color, EYE_PRESETS["hazel"])
    c_out = np.array(preset["outer"], dtype=np.float32)
    c_mid = np.array(preset["mid"],   dtype=np.float32)
    c_in  = np.array(preset["inner"], dtype=np.float32)
    c_lim = np.array(preset["limbus"],dtype=np.float32)

    u = np.linspace(0.0, 1.0, size, dtype=np.float32)
    v = np.linspace(0.0, 1.0, size, dtype=np.float32)
    UU, VV = np.meshgrid(u, v)
    dx = UU - 0.5
    dy = VV - 0.5
    r = np.sqrt(dx * dx + dy * dy)
    ang = np.arctan2(dy, dx)  # [-pi, pi]

    # Polar coordinate noise for radial iris fibers!
    n_ang = 512
    rng = np.random.default_rng(123)
    # 1D angular fiber spectrum smoothed & multi-frequency
    ang_idx = ((ang + np.pi) / (2.0 * np.pi) * n_ang).astype(np.int32) % n_ang
    f1 = np.fft.irfft(np.fft.rfft(rng.standard_normal(n_ang)) * np.exp(-np.linspace(0, 4.5, n_ang // 2 + 1))).astype(np.float32)
    f2 = np.fft.irfft(np.fft.rfft(rng.standard_normal(n_ang)) * np.exp(-np.linspace(0, 1.2, n_ang // 2 + 1))).astype(np.float32)
    f1 = (f1 - f1.min()) / (f1.max() - f1.min() + 1e-6)
    f2 = (f2 - f2.min()) / (f2.max() - f2.min() + 1e-6)
    radial_fibers = 0.55 * f1[ang_idx] + 0.45 * f2[ang_idx]

    # Secondary wavy radial fibers (slightly twisted with radius for organic iris stroma)
    ang_w = ((ang + np.pi + 0.14 * np.sin(r * 45.0)) / (2.0 * np.pi) * n_ang).astype(np.int32) % n_ang
    radial_fibers = 0.65 * radial_fibers + 0.35 * f2[ang_w]

    # Crypts / fine stroma mottling
    stroma_noise = fbm_2d(size, size, ((20, 20, 0.5), (48, 48, 0.3), (110, 110, 0.2)), seed=64)

    # --- Sclera base (natural warm ivory off-white, soft warm-pinkish vascular corners) ---
    sclera_base = np.array([0.89, 0.86, 0.82], dtype=np.float32)
    sclera_edge = np.array([0.80, 0.64, 0.61], dtype=np.float32)
    sclera_t = ana.smoothstep(0.275, 0.46, r)
    rgb = sclera_base[None, None, :] * (1.0 - sclera_t[:, :, None]) + sclera_edge[None, None, :] * sclera_t[:, :, None]

    # Subtle sclera peripheral blood vessels (thin branching red veins far from iris)
    vein_field = np.abs(np.sin(ang * 14.0 + stroma_noise * 8.0) * np.sin(r * 28.0 + stroma_noise * 6.0))
    veins = ((1.0 - np.clip(vein_field * 7.5, 0.0, 1.0)) ** 3.0) * ana.smoothstep(0.29, 0.42, r) * 0.24
    rgb = rgb * (1.0 - veins[:, :, None]) + np.array([0.74, 0.24, 0.22], dtype=np.float32)[None, None, :] * veins[:, :, None]

    # --- Iris zone (r in [0.102, 0.260], matched 1:1 to geometric PHI_IRIS = 0.54!) ---
    r_iris_outer = 0.260
    r_pupil = 0.102
    t_iris = np.clip((r - r_pupil) / (r_iris_outer - r_pupil), 0.0, 1.0)

    # Radial gradient: rich warm collarette (inner) -> fibrous mid stroma -> deep outer ring
    w_in  = ana.smoothstep(0.42, 0.06, t_iris + (radial_fibers - 0.5) * 0.22)
    w_out = ana.smoothstep(0.52, 0.94, t_iris)
    iris_col = c_mid[None, None, :] * (1.0 - w_in[:, :, None]) + c_in[None, None, :] * w_in[:, :, None]
    iris_col = iris_col * (1.0 - w_out[:, :, None]) + c_out[None, None, :] * w_out[:, :, None]

    # Deep high-contrast radial collagen trabeculae & dark Fuchs crypts (gives true living iris depth!)
    fiber_mod = 0.55 + 0.85 * radial_fibers
    collarette = np.exp(-0.5 * (((t_iris - 0.22 + (radial_fibers - 0.5) * 0.08) / 0.075) ** 2))
    iris_col = iris_col * (fiber_mod[:, :, None] * (0.80 + 0.36 * stroma_noise[:, :, None]))
    iris_col += c_in[None, None, :] * (0.28 * collarette[:, :, None])
    # Wavy collarette ring at t_iris ~ 0.36
    collarette = np.exp(-0.5 * (((t_iris - 0.36 - 0.04 * (radial_fibers - 0.5)) / 0.06) ** 2))
    iris_col = iris_col * fiber_mod[:, :, None] * (1.0 + 0.22 * collarette[:, :, None]) * (0.85 + 0.30 * stroma_noise[:, :, None])

    # Crisp dark Limbal Ring at iris-sclera boundary (t_iris in [0.84..1.02])
    limbal_w = np.exp(-0.5 * (((r - 0.248) / 0.013) ** 2))
    iris_col = iris_col * (1.0 - 0.82 * limbal_w[:, :, None]) + c_lim[None, None, :] * (0.82 * limbal_w[:, :, None])

    # Blend iris smoothly onto sclera with feathered corneal-limbus transition
    iris_mask = ana.smoothstep(r_iris_outer + 0.008, r_iris_outer - 0.006, r)
    rgb = rgb * (1.0 - iris_mask[:, :, None]) + iris_col * iris_mask[:, :, None]

    # Natural upper-eyelid cast shadow across top of eyeball (gives soulful depth, eliminates doll stare!)
    rgb *= (1.0 - 0.14 * np.exp(-0.5 * (((r - 0.268) / 0.018) ** 2))[:, :, None])
    upper_lid_shadow = ana.smoothstep(0.50, 0.74, VV) * 0.32
    rgb *= (1.0 - upper_lid_shadow[:, :, None])

    # Deep black pupil at center
    pupil_mask = ana.smoothstep(r_pupil + 0.005, r_pupil - 0.004, r)
    rgb = rgb * (1.0 - pupil_mask[:, :, None]) + np.array([0.012, 0.012, 0.015], dtype=np.float32)[None, None, :] * pupil_mask[:, :, None]

    rgba = np.concatenate([np.clip(rgb, 0.0, 1.0), np.ones((size, size, 1), dtype=np.float32)], axis=-1)
    return save_blender_image("Eye_Albedo", rgba, os.path.join(TEX_DIR, "eye_albedo.png"), colorspace="sRGB")


# ---------------------------------------------------------------------------
# 3. 1024x1024 Teeth, Scalloped Stippled Gums & Papillae Tongue Textures
# ---------------------------------------------------------------------------
def generate_teeth_gums_texture(size=1024):
    u = np.linspace(0.0, 1.0, size, dtype=np.float32)
    v = np.linspace(0.0, 1.0, size, dtype=np.float32)
    UU, VV = np.meshgrid(u, v)
    n_broad = fbm_2d(size, size, ((16, 16, 0.55), (36, 36, 0.30), (72, 72, 0.15)), seed=33)
    n_fine  = fbm_2d(size, size, ((64, 64, 0.5), (140, 140, 0.32), (260, 260, 0.18)), seed=37)

    # Oral-cavity depth darkening: front 6 teeth (u≈0.5) warmly lit, premolars/molars fade softly into mouth shadow!
    arch_dist = np.abs(UU - 0.5) * 2.0
    oral_ao = 1.0 - 0.36 * (arch_dist ** 1.80)

    # Lower half (v < 0.5): healthy coral-pink attached gingiva -> richer rose vestibular mucosa ->
    # matching moist rose-burgundy sulcus floor (v < 0.10) blending invisibly into Avatar_Oral_Mat!
    vest_t = ana.smoothstep(0.24, 0.09, VV)
    deep_t = ana.smoothstep(0.11, 0.02, VV)
    gum_attached = np.array([0.66, 0.34, 0.34], dtype=np.float32)
    gum_vestibule = np.array([0.48, 0.19, 0.20], dtype=np.float32)
    gum_floor = np.array([0.38, 0.17, 0.18], dtype=np.float32)
    gum_col = (
        gum_attached[None, None, :] * (1.0 - vest_t[:, :, None])
        + gum_vestibule[None, None, :] * vest_t[:, :, None]
    ) * (0.91 + 0.16 * n_broad[:, :, None])
    gum_col = gum_col * (1.0 - deep_t[:, :, None]) + gum_floor[None, None, :] * deep_t[:, :, None]
    # Subtle micro-capillary stippling on healthy gingiva
    gum_col[:, :, 0] *= (1.0 + (n_fine - 0.5) * 0.08)
    gum_col[:, :, 1] *= (1.0 - (n_fine - 0.5) * 0.06)
    gum_col *= (0.76 + 0.24 * oral_ao[:, :, None])

    # Upper half (v >= 0.5): realistic 3-zone pearlescent adult enamel gradient
    t_tooth = np.clip((VV - 0.52) / 0.44, 0.0, 1.0)
    enamel_neck = np.array([0.82, 0.76, 0.66], dtype=np.float32)
    enamel_mid  = np.array([0.92, 0.90, 0.85], dtype=np.float32)
    enamel_tip  = np.array([0.86, 0.87, 0.85], dtype=np.float32)
    w_mid = np.clip(t_tooth / 0.68, 0.0, 1.0)
    w_tip = np.clip((t_tooth - 0.68) / 0.32, 0.0, 1.0)
    tooth_col = enamel_neck[None, None, :] * (1.0 - w_mid[:, :, None]) + enamel_mid[None, None, :] * w_mid[:, :, None]
    tooth_col = tooth_col * (1.0 - w_tip[:, :, None]) + enamel_tip[None, None, :] * w_tip[:, :, None]

    # Subtle cervical gumline ambient shadow + natural warm enamel luster
    cervical_ao = 0.91 + 0.09 * ana.smoothstep(0.52, 0.65, VV)
    striations = 0.992 + 0.008 * np.sin(UU * 260.0 + n_fine * 2.0)
    tooth_col *= (cervical_ao * striations * oral_ao)[:, :, None]

    is_tooth = ana.smoothstep(0.49, 0.53, VV)
    rgb = gum_col * (1.0 - is_tooth[:, :, None]) + tooth_col * is_tooth[:, :, None]
    rgba = np.concatenate([np.clip(rgb, 0.0, 1.0), np.ones((size, size, 1), dtype=np.float32)], axis=-1)
    img_col = save_blender_image("Teeth_Gums_Albedo", rgba, os.path.join(TEX_DIR, "teeth_gums_albedo.png"), colorspace="sRGB")

    # Gingival orange-peel stippling + fine enamel micro-relief normal map!
    stipple = _tileable_value_noise(size, size, 220, 220, seed=44)
    h_tg = (1.0 - is_tooth) * (0.28 * (stipple - 0.5) + 0.22 * (n_broad - 0.5)) + is_tooth * (0.04 * (n_fine - 0.5))
    gx = np.roll(h_tg, -1, axis=1) - np.roll(h_tg, 1, axis=1)
    gy = np.roll(h_tg, -1, axis=0) - np.roll(h_tg, 1, axis=0)
    nx, ny, nz = -gx * 2.2, -gy * 2.2, np.ones_like(h_tg)
    inv_l = 1.0 / np.sqrt(nx * nx + ny * ny + nz * nz + 1e-8)
    n_rgb = np.stack([0.5 + 0.5 * nx * inv_l, 0.5 + 0.5 * ny * inv_l, 0.5 + 0.5 * nz * inv_l], axis=-1)
    n_rgba = np.concatenate([n_rgb, np.ones((size, size, 1), dtype=np.float32)], axis=-1)
    img_nrm = save_blender_image("Teeth_Gums_Normal", n_rgba, os.path.join(TEX_DIR, "teeth_gums_normal.png"), colorspace="Non-Color")
    return img_col, img_nrm


def generate_tongue_textures(size=512):
    """Generate realistic moist rose-pink human tongue albedo & filiform/fungiform papillae normal map."""
    u = np.linspace(0.0, 1.0, size, dtype=np.float32)
    v = np.linspace(0.0, 1.0, size, dtype=np.float32)
    UU, VV = np.meshgrid(u, v)

    mottle = fbm_2d(size, size, ((10, 10, 0.5), (24, 24, 0.32), (56, 56, 0.18)), seed=501)
    pap1 = _tileable_value_noise(size, size, 130, 130, seed=509)
    pap2 = _tileable_value_noise(size, size, 230, 230, seed=521)
    papillae = (1.0 - np.abs(pap1 * 2.0 - 1.0)) ** 1.8 * 0.60 + (1.0 - np.abs(pap2 * 2.0 - 1.0)) ** 1.6 * 0.40

    # Warm living rose-pink anterior tip -> richer vascular pink mid-body -> slightly deeper shaded root
    tip_col  = np.array([0.74, 0.34, 0.36], dtype=np.float32)
    mid_col  = np.array([0.68, 0.28, 0.30], dtype=np.float32)
    root_col = np.array([0.46, 0.16, 0.18], dtype=np.float32)
    t_tip = ana.smoothstep(0.45, 0.92, VV)
    t_root = ana.smoothstep(0.32, 0.04, VV)
    rgb = mid_col[None, None, :] * (1.0 - t_tip[:, :, None]) + tip_col[None, None, :] * t_tip[:, :, None]
    rgb = rgb * (1.0 - t_root[:, :, None]) + root_col[None, None, :] * t_root[:, :, None]

    # Subtle median sulcus central groove shading + delicate pale filiform papillae sheen on mid-dorsum
    sulcus = np.exp(-0.5 * (((UU - 0.50) / 0.048) ** 2)) * ana.smoothstep(0.10, 0.30, VV) * ana.smoothstep(0.95, 0.72, VV)
    dorsum_velvet = np.exp(-0.5 * (((UU - 0.50) / 0.32) ** 2)) * ana.smoothstep(0.15, 0.45, VV) * ana.smoothstep(0.94, 0.70, VV)
    rgb *= (0.92 + 0.16 * mottle[:, :, None])
    rgb *= (1.0 - 0.18 * sulcus[:, :, None])
    rgb = rgb * (1.0 - 0.16 * papillae[:, :, None] * dorsum_velvet[:, :, None]) + np.array([0.82, 0.52, 0.54], dtype=np.float32)[None, None, :] * (0.16 * papillae[:, :, None] * dorsum_velvet[:, :, None])

    rgba = np.concatenate([np.clip(rgb, 0.0, 1.0), np.ones((size, size, 1), dtype=np.float32)], axis=-1)
    img_col = save_blender_image("Tongue_Albedo", rgba, os.path.join(TEX_DIR, "tongue_albedo.png"), colorspace="sRGB")

    h_t = 0.38 * papillae - 0.45 * sulcus + 0.15 * (mottle - 0.5)
    gx = np.roll(h_t, -1, axis=1) - np.roll(h_t, 1, axis=1)
    gy = np.roll(h_t, -1, axis=0) - np.roll(h_t, 1, axis=0)
    nx, ny, nz = -gx * 3.0, -gy * 3.0, np.ones_like(h_t)
    inv_l = 1.0 / np.sqrt(nx * nx + ny * ny + nz * nz + 1e-8)
    tn_rgb = np.stack([0.5 + 0.5 * nx * inv_l, 0.5 + 0.5 * ny * inv_l, 0.5 + 0.5 * nz * inv_l], axis=-1)
    tn_rgba = np.concatenate([tn_rgb, np.ones((size, size, 1), dtype=np.float32)], axis=-1)
    img_nrm = save_blender_image("Tongue_Normal", tn_rgba, os.path.join(TEX_DIR, "tongue_normal.png"), colorspace="Non-Color")
    return img_col, img_nrm


# ---------------------------------------------------------------------------
# 3B. 512x512 Anatomically Shaded Ear Skin Texture (Matching Planar Ear UVs)
# ---------------------------------------------------------------------------
def generate_ear_texture(size=512, skin_tone="light_warm"):
    """
    Generate a clean skin-matched ear texture with realistic anatomical Ambient Occlusion
    inside the concha bowl, dark external ear canal (meatus), scapha groove, and
    triangular fossa, plus subtle rosy translucency on the outer helix rim and earlobe.
    Aligned 1:1 with ear_uv() in build_head_mesh.py:
      u = 0.50 + ly / 0.042  -> ny = (u - 0.50) * 2.40
      v = 0.50 + lz / 0.064  -> nz = (v - 0.50) * 2.33
    """
    preset = SKIN_PRESETS.get(skin_tone, SKIN_PRESETS["light_warm"])
    base_col = np.array(preset["base"], dtype=np.float32)
    warm_col = np.array(preset["warm"], dtype=np.float32)

    u = np.linspace(0.0, 1.0, size, dtype=np.float32)
    v = np.linspace(0.0, 1.0, size, dtype=np.float32)
    UU, VV = np.meshgrid(u, v)
    ny = (UU - 0.50) * 2.40
    nz = (VV - 0.50) * 2.33

    mottle = fbm_2d(size, size, ((14, 14, 0.55), (36, 36, 0.30), (90, 90, 0.15)), seed=83)
    albedo = np.zeros((size, size, 3), dtype=np.float32)
    albedo[:, :, :] = base_col[None, None, :]

    # Subtle rosy hemoglobin translucency on outer helix rim & soft fleshy earlobe
    r_outer = np.sqrt((ny * 0.90) ** 2 + (nz * 0.88) ** 2)
    helix_rosy = ana.smoothstep(0.55, 0.92, r_outer).astype(np.float32) * ana.smoothstep(-0.65, 0.10, ny).astype(np.float32)
    lobe_rosy = ana.gauss2(ny, nz, -0.08, -0.78, 0.40, 0.28).astype(np.float32)
    warm_w = np.clip(0.24 * helix_rosy + 0.30 * lobe_rosy, 0.0, 0.42)
    albedo = albedo * (1.0 - warm_w[:, :, None]) + warm_col[None, None, :] * warm_w[:, :, None]

    # Subtle skin mottling matching Avatar_Head
    albedo *= (1.0 + (mottle[:, :, None] - 0.5) * 0.08)

    # Realistic anatomical crevice AO (crisp warm depth in ear recesses -> photorealistic 3D folds in WebGL!)
    ao_concha = ana.gauss2(ny, nz, -0.10, -0.04, 0.28, 0.32).astype(np.float32) * 0.42
    ao_canal  = ana.gauss2(ny, nz, -0.34, -0.14, 0.16, 0.16).astype(np.float32) * 0.68
    ao_fossa  = ana.gauss2(ny, nz, -0.08,  0.56, 0.20, 0.13).astype(np.float32) * 0.32
    ao_notch  = ana.gauss2(ny, nz, -0.30, -0.46, 0.13, 0.12).astype(np.float32) * 0.26
    # Crescent scapha groove shadow inside upper-posterior helix rim
    r_sc = np.sqrt(((ny - 0.08) / 0.62) ** 2 + ((nz - 0.16) / 0.62) ** 2)
    ao_scapha = np.exp(-0.5 * (((r_sc - 0.92) / 0.13) ** 2)).astype(np.float32) * ana.smoothstep(-0.35, 0.15, ny).astype(np.float32) * ana.smoothstep(-0.55, -0.15, nz).astype(np.float32) * 0.34

    ao_total = np.clip(ao_concha + ao_canal + ao_fossa + ao_notch + ao_scapha, 0.0, 0.85)
    # Warm reddish-brown subsurface shadow color (never dead muddy gray!)
    shadow_tint = np.array([0.78, 0.56, 0.46], dtype=np.float32)[None, None, :]
    albedo = albedo * (1.0 - ao_total[:, :, None]) + (albedo * shadow_tint * 0.30) * ao_total[:, :, None]

    # Subtle bright specular-catchlight lift on raised helix rim, antihelix ridge & tragus
    hl_tragus = ana.gauss2(ny, nz, -0.66, -0.14, 0.15, 0.17).astype(np.float32) * 0.08
    hl_helix  = np.exp(-0.5 * (((r_outer - 0.86) / 0.10) ** 2)).astype(np.float32) * ana.smoothstep(-0.55, 0.10, ny).astype(np.float32) * 0.06
    albedo *= (1.0 + (hl_tragus + hl_helix)[:, :, None])

    rgba = np.concatenate([np.clip(albedo, 0.0, 1.0), np.ones((size, size, 1), dtype=np.float32)], axis=-1)
    img_ear_col = save_blender_image("Ear_Albedo", rgba, os.path.join(TEX_DIR, "ear_albedo.png"), colorspace="sRGB")

    # Crisp anatomical ear normal map (catches WebGL directional light cleanly along helix, antihelix, tragus & concha!)
    h_ear = (
        0.55 * np.exp(-0.5 * (((r_outer - 0.86) / 0.10) ** 2)) * ana.smoothstep(-0.55, 0.10, ny)
        - 0.65 * ana.gauss2(ny, nz, -0.10, -0.04, 0.28, 0.32)
        - 0.75 * ana.gauss2(ny, nz, -0.34, -0.14, 0.16, 0.16)
        + 0.48 * ana.gauss2(ny, nz, -0.58, -0.14, 0.15, 0.17)
        + 0.36 * ana.gauss2(ny, nz,  0.02, -0.44, 0.16, 0.13)
        - 0.42 * ao_scapha
        - 0.35 * ana.gauss2(ny, nz, -0.08,  0.56, 0.20, 0.13)
        + 0.42 * ana.gauss2(ny, nz,  0.40,  0.14, 0.16, 0.36)
        + 0.04 * (mottle - 0.5)
    ).astype(np.float32)
    gx = np.roll(h_ear, -1, axis=1) - np.roll(h_ear, 1, axis=1)
    gy = np.roll(h_ear, -1, axis=0) - np.roll(h_ear, 1, axis=0)
    nx, ny_n, nz_n = -gx * 12.0, -gy * 12.0, np.ones_like(h_ear)
    inv_l = 1.0 / np.sqrt(nx * nx + ny_n * ny_n + nz_n * nz_n + 1e-8)
    en_rgb = np.stack([0.5 + 0.5 * nx * inv_l, 0.5 + 0.5 * ny_n * inv_l, 0.5 + 0.5 * nz_n * inv_l], axis=-1)
    en_rgba = np.concatenate([en_rgb, np.ones((size, size, 1), dtype=np.float32)], axis=-1)
    img_ear_nrm = save_blender_image("Ear_Normal", en_rgba, os.path.join(TEX_DIR, "ear_normal.png"), colorspace="Non-Color")
    return img_ear_col, img_ear_nrm


# ---------------------------------------------------------------------------
# 3C. 1024x256 Photorealistic Feathered Individual-Hair Eyebrow Texture (Neutral High-Key!)
# ---------------------------------------------------------------------------
def generate_eyebrow_texture(w=1024, h=256):
    """
    Generate a realistic feathered eyebrow hair card texture (u: 0=medial head -> 1=lateral tail,
    v: 0=lower brow margin -> 1=upper brow margin) with hundreds of crisp curved individual brow
    hairs, natural upward-sweeping medial hairs, denser overlapping mid-body, soft tapered tail,
    and porous semi-transparency so real forehead skin naturally shines between hairs!
    High-key neutral grayscale RGB so runtime setHairColor() tints brows cleanly to any shade!
    """
    u = np.linspace(0.0, 1.0, w, dtype=np.float32)
    v = np.linspace(0.0, 1.0, h, dtype=np.float32)
    UU, VV = np.meshgrid(u, v)

    rng = np.random.default_rng(707)
    density = np.zeros((h, w), dtype=np.float32)
    tone_acc = np.zeros((h, w), dtype=np.float32)
    tone_w   = np.zeros((h, w), dtype=np.float32)

    # Organic soft envelope: feathered medial start (u~0..0.15), full natural body, sleek tapered tail
    u_env = ana.smoothstep(0.01, 0.16, UU) * ana.smoothstep(0.99, 0.72, UU)
    v_center = 0.50 + 0.04 * np.sin(np.pi * UU)
    v_half = 0.36 * (1.0 - 0.32 * (UU ** 1.5)) * (0.72 + 0.28 * ana.smoothstep(0.0, 0.18, UU))
    # CRITICAL: use np.abs() before fractional power so VV < v_center NEVER produces NaN!
    v_env = np.exp(-0.5 * ((np.abs(VV - v_center) / np.maximum(v_half, 0.08)) ** 2.4))

    # Draw 480 fine crisp individual arched brow hairs with true anatomical growth direction!
    # Work in isotropic aspect-corrected space (X in [0..4], Y in [0..1]) so hair widths & angles
    # are geometrically exact with ZERO squishing!
    XX = UU * 4.0
    YY = VV
    n_hairs = 480
    for _ in range(n_hairs):
        u0 = float(rng.uniform(0.03, 0.90))
        x0 = u0 * 4.0
        v_spread = 0.29 * (1.0 - 0.44 * (u0 ** 1.4))
        y0 = float(0.50 + 0.04 * math.sin(math.pi * u0) + rng.uniform(-v_spread, v_spread))
        # Realistic fine individual brow hair length (~5-7mm)
        h_len = float(rng.uniform(0.28, 0.46)) * (1.0 - 0.20 * u0)
        # True anatomical brow growth angle: medial head sweeps UP-outward (+50..68 deg),
        # lower body hairs angle gently UP toward spine (+14..22 deg),
        # upper body hairs angle gently DOWN toward spine (-12..-18 deg),
        # outer tail hairs sweep sleekly outward along tail (-6..+4 deg)!
        if u0 < 0.18:
            ang_deg = 58.0 * (1.0 - u0 / 0.26) + float(rng.uniform(-10.0, 12.0))
        else:
            ang_deg = (-16.0 if y0 > 0.52 else +18.0) * (1.0 - 0.55 * u0) + float(rng.uniform(-8.0, 8.0))
        ang = math.radians(ang_deg)
        dx_h = math.cos(ang) * h_len
        dy_h = math.sin(ang) * h_len

        rx = XX - x0
        ry = YY - y0
        l2 = dx_h * dx_h + dy_h * dy_h + 1e-8
        proj = np.clip((rx * dx_h + ry * dy_h) / l2, 0.0, 1.0)
        cx = x0 + dx_h * proj
        cy = y0 + dy_h * proj + 0.025 * np.sin(np.pi * proj)
        dist = np.sqrt((XX - cx) ** 2 + (YY - cy) ** 2)
        # Fine crisp individual eyebrow hairs (~2.5-4.5px wide, tapering to sharp tip!)
        hw = float(rng.uniform(0.011, 0.020)) * (1.0 - 0.70 * (proj ** 1.4))
        seg_mask = ana.smoothstep(0.0, 0.10, proj) * ana.smoothstep(1.0, 0.78, proj)
        prof = np.exp(-0.5 * ((dist / (hw + 1e-5)) ** 2)) * seg_mask

        t_val = float(rng.uniform(0.56, 1.05))
        density = np.maximum(density, prof)
        tone_acc += prof * t_val
        tone_w += prof

    # Subtle natural skin-level brow under-shadow in dense center + crisp individual brow hairs!
    soft_base = (u_env * v_env) * 0.26
    alpha = np.clip((density * 0.88 + soft_base) * (0.35 + 0.65 * u_env) * (0.25 + 0.75 * v_env), 0.0, 0.92)
    # Feather medial head gently so brow starts organically with distinct upward hairs!
    medial_soft = 0.56 + 0.44 * ana.smoothstep(0.02, 0.22, UU)
    alpha *= medial_soft

    lum = np.where(tone_w > 0.02, tone_acc / np.maximum(tone_w, 1e-4), 0.76)
    lum = np.clip(lum, 0.48, 0.98)
    rgba = np.stack([lum, lum, lum, alpha], axis=-1)
    return save_blender_image("Eyebrow_Albedo", rgba, os.path.join(TEX_DIR, "eyebrow_albedo.png"), colorspace="sRGB")


# ---------------------------------------------------------------------------
# 3B. Soft Tapered Alpha-Feathered Eyelash Fiber Texture (Natural Wispy Tips!)
# ---------------------------------------------------------------------------
def generate_eyelash_texture(w=128, h=256):
    """
    Generate a lush, richly rooted, cleanly tapered individual lash fiber texture:
      - Full velvety core across root & body (v = 0..0.76) -> avoids double-taper thinning on tapered geometry!
      - Smooth gossamer feathered tip ONLY in the final 24% (v = 0.76..1.00) + soft anti-aliased lateral edges.
    """
    u = np.linspace(0.0, 1.0, w, dtype=np.float32)
    v = np.linspace(0.0, 1.0, h, dtype=np.float32)
    UU, VV = np.meshgrid(u, v)

    # Full lush fiber body with soft anti-aliased side edges (no over-narrowing mid-shaft!)
    du = np.abs(UU - 0.5) * 2.0
    cross_prof = ana.smoothstep(1.0, 0.42, du)
    # Rich root & shaft opacity (0.98), feathering gracefully to 0 ONLY at the fine tapered tip (v > 0.74)!
    len_fade = ana.smoothstep(1.00, 0.74, VV)
    alpha = np.clip(cross_prof * len_fade * 0.98, 0.0, 0.98).astype(np.float32)

    # Subtle neutral high-key root-to-tip sheen
    lum = (0.58 + 0.36 * ana.smoothstep(0.20, 0.88, VV) + 0.06 * cross_prof).astype(np.float32)
    lum = np.clip(lum, 0.50, 0.98)
    rgba = np.stack([lum, lum, lum, alpha], axis=-1)
    return save_blender_image("Eyelash_Albedo", rgba, os.path.join(TEX_DIR, "eyelash_albedo.png"), colorspace="sRGB")


# ---------------------------------------------------------------------------
# 4. 1024x1024 Realistic Multi-Strand Hair Card Textures (Neutral High-Key Albedo+Alpha!)
# ---------------------------------------------------------------------------
# Hair card atlas: groomed strand tiles side by side along U (see build_head_mesh.add_ribbon).
#   0 body      full lock for the bulk of the hair, solid at the root
#   1 layered   locks of different lengths -> staggered, feathered ends
#   2 body      second full lock, so neighbouring body cards do not repeat the same strands
#   3 hairline  strands that START at different heights and no solid root -> irregular growth line
#   4 flyaway   a handful of loose hairs wandering their own way, for the stray cards above the groom
# name: (guide locks, strands per lock, shortest lock, latest root start, solid root, tip clumping,
#        share of strands that stray from their lock, how far locks wander sideways (1 = groomed))
HAIR_CARD_VARIANTS = (
    ("body",     14, 26, 0.84, 0.00, 1.00, 0.42, 0.14, 1.0),
    ("layered",  14, 24, 0.58, 0.00, 1.00, 0.34, 0.16, 1.0),
    ("body_b",   15, 24, 0.82, 0.00, 1.00, 0.46, 0.14, 1.0),
    ("hairline", 11, 13, 0.62, 0.22, 0.00, 0.50, 0.18, 1.0),
    ("flyaway",   7,  2, 0.62, 0.22, 0.00, 1.00, 0.35, 3.4),
)
assert len(HAIR_CARD_VARIANTS) == ana.HAIR_ATLAS_TILES


def _hair_card_variant(height, width, spec, seed):
    """
    Groom one atlas tile and rasterise it: coverage, relief (for normals / strand shading) and tone.

    The groom is hierarchical like real hair: guide locks wander down the card, every lock carries
    its own strands that sit spread out at the root and gather toward the lock's tip, and no two
    strands are alike: each has its own length, thickness, lean, waviness, depth and tone, and some
    leave their lock altogether. Strands are drawn back to front, so upper strands cover and shade
    the ones beneath.
    """
    _, n_guides, n_children, len_min, root_max, root_solid, clump_tip, flyaway, wander = spec
    rng = np.random.default_rng(seed)
    rows = np.arange(height)
    v = rows / (height - 1.0)
    density = np.zeros(height * width, dtype=np.float32)
    relief  = np.zeros(height * width, dtype=np.float32)
    tone    = np.zeros(height * width, dtype=np.float32)
    tone_w  = np.zeros(height * width, dtype=np.float32)

    def keep_inside(path):
        # Strands that head for the tile's gutter curve back instead of being cut off along the card edge
        d = path - 0.5
        over = np.maximum(np.abs(d) - 0.31, 0.0)
        return 0.5 + np.sign(d) * (np.minimum(np.abs(d), 0.31) + 0.06 * np.tanh(over / 0.06))

    strands = []
    for gi in range(n_guides):
        g_u = 0.14 + 0.72 * ((gi + 0.5) / n_guides) + float(rng.uniform(-0.030, 0.030))
        edge_d = abs(g_u - 0.5) / 0.36
        g_len = float(rng.uniform(len_min, 0.95)) * (1.0 - 0.10 * (edge_d ** 1.8))
        g_root = float(rng.uniform(0.0, root_max))
        g_drift = float(rng.uniform(-0.055, 0.055)) * wander
        g_a1, g_p1 = float(rng.uniform(0.006, 0.022)) * (0.6 + 0.4 * wander), float(rng.uniform(0.0, 2.0 * np.pi))
        g_a2, g_p2 = float(rng.uniform(0.002, 0.009)) * (0.6 + 0.4 * wander), float(rng.uniform(0.0, 2.0 * np.pi))
        g_f1, g_f2 = float(rng.uniform(2.6, 4.2)), float(rng.uniform(6.5, 10.0))
        g_path = (g_u + g_drift * v
                  + g_a1 * np.sin(v * g_f1 + g_p1) * (v ** 0.9)
                  + g_a2 * np.sin(v * g_f2 + g_p2) * v)
        # Thin wisps next to fat locks
        spread = float(rng.uniform(0.016, 0.052))
        for _ in range(n_children):
            offset = float(rng.normal(0.0, spread))
            # Most strands run the lock's full length, a tail of them stops well short
            length = g_len * (1.0 - 0.42 * float(rng.uniform(0.0, 1.0)) ** 2.4)
            root = g_root + (float(rng.uniform(0.0, 0.07)) if root_max > 0.0 else 0.0)
            t = np.clip(v / max(length, 0.1), 0.0, 1.0)
            gather = 1.0 - (1.0 - clump_tip) * (t ** 1.3)          # strands converge toward the lock tip
            lean = float(rng.normal(0.0, 0.012)) * wander          # every strand a little off its lock's line
            frizz_a = min(0.0022 * float(np.exp(rng.normal(0.0, 0.65))), 0.012)
            path = (g_path + offset * gather + lean * v
                    + frizz_a * np.sin(v * float(rng.uniform(9.0, 16.0)) + float(rng.uniform(0.0, 6.28))) * v)
            thickness = float(np.clip(0.0046 * np.exp(rng.normal(0.0, 0.42)), 0.0020, 0.0105))
            if float(rng.uniform(0.0, 1.0)) < flyaway:
                # A stray hair that leaves its lock further down: finer, and crossing its neighbours
                path = (path + float(rng.uniform(-0.11, 0.11)) * (t ** 1.6)
                        + 0.009 * np.sin(v * float(rng.uniform(5.0, 8.0)) + float(rng.uniform(0.0, 6.28))) * t)
                thickness *= 0.72 if wander < 2.0 else 1.0
            path = keep_inside(path)
            half_w = thickness * np.maximum(1.0 - 0.68 * (t ** 1.6), 0.25)
            alive = ana.smoothstep(length + 0.004, length - 0.05, v)
            if root > 0.0:
                alive = alive * ana.smoothstep(root - 0.015, root + 0.035, v)
            strands.append((float(rng.uniform(0.0, 1.0)), path, half_w, alive, float(np.clip(rng.normal(1.0, 0.15), 0.62, 1.38))))

    # Back to front: later (upper) strands overwrite coverage and relief where they are stronger
    strands.sort(key=lambda s: s[0])
    reach = 9
    for depth, path, half_w, alive, strand_tone in strands:
        centre = path * (width - 1.0)
        hw_px = np.maximum(half_w * (width - 1.0), 0.6)
        base = np.rint(centre).astype(np.int64)
        for k in range(-reach, reach + 1):
            x = base + k
            ok = (x >= 0) & (x < width) & (alive > 0.01)
            d = (x - centre) / hw_px
            prof = (np.exp(-1.05 * d * d) * alive).astype(np.float32)
            idx = (rows * width + x)[ok]
            p = prof[ok]
            np.maximum.at(density, idx, p)
            # Round strand cross-section riding at its own depth: upper strands stand proud of lower ones
            np.maximum.at(relief, idx, p * (0.45 + 0.55 * depth))
            np.add.at(tone, idx, p * strand_tone * (0.80 + 0.20 * depth))
            np.add.at(tone_w, idx, p)

    density = density.reshape(height, width)
    relief = relief.reshape(height, width)
    tone = tone.reshape(height, width)
    tone_w = tone_w.reshape(height, width)

    u = np.linspace(0.0, 1.0, width, dtype=np.float32)
    UU, VV = np.meshgrid(u, v.astype(np.float32))
    root_fill = ana.smoothstep(0.34, 0.06, VV) * ana.smoothstep(0.10, 0.20, UU) * ana.smoothstep(0.90, 0.80, UU)
    # Wide transparent gutter around every tile: at coarse mip levels a narrow one lets the neighbouring
    # tile bleed in, which draws an opaque outline along the card's edge
    guard = ana.smoothstep(0.06, 0.14, UU) * ana.smoothstep(0.94, 0.86, UU) * ana.smoothstep(0.965, 0.915, VV)
    alpha_raw = np.maximum(density, root_fill * 0.94 * root_solid) * guard
    return alpha_raw, relief, tone, tone_w


def generate_hair_textures(size=1024, hair_color="chestnut"):
    """
    Generate the real-time hair card atlas (HAIR_CARD_VARIANTS along U, each size/2 wide):
    - NEUTRAL HIGH-KEY grayscale/ivory strand luminance in hair_albedo.png so runtime
      color tinting (Blonde, Silver, Auburn, Chestnut, Dark Brown, Black) works 100%
      accurately via material baseColorFactor in both Blender & Three.js!
    - Strand coverage in alpha: dense body cards, long feathered ends, see-through wisps and an
      irregular hairline growth card (see HAIR_CARD_VARIANTS)
    - Crisp strand-cylinder normal map & root-to-mid glossy roughness variation
    """
    preset = HAIR_PRESETS.get(hair_color, HAIR_PRESETS["chestnut"])

    tile_w = size // 2
    tiles = [_hair_card_variant(size, tile_w, spec, seed=314 + 17 * k) for k, spec in enumerate(HAIR_CARD_VARIANTS)]
    alpha_raw     = np.concatenate([t[0] for t in tiles], axis=1)
    strand_height = np.concatenate([t[1] for t in tiles], axis=1)
    strand_tone   = np.concatenate([t[2] for t in tiles], axis=1)
    tone_weight   = np.concatenate([t[3] for t in tiles], axis=1)
    atlas_w = tile_w * len(tiles)
    VV = np.repeat(np.linspace(0.0, 1.0, size, dtype=np.float32)[:, None], atlas_w, axis=1)

    micro_s = np.tile(_tileable_value_noise(size, tile_w, 12, 170, seed=109), (1, len(tiles)))
    fine_s  = np.tile(_tileable_value_noise(size, tile_w, 24, 310, seed=127), (1, len(tiles)))
    micro_comb = 0.60 * micro_s + 0.40 * fine_s

    avg_tone = np.where(tone_weight > 0.02, strand_tone / np.maximum(tone_weight, 1e-4), 0.94)
    avg_tone = avg_tone * (0.88 + 0.22 * micro_comb)

    # High-key NEUTRAL root-to-tip luminance (ZERO dark outlines on strand tips!)
    w_mid = ana.smoothstep(0.04, 0.34, VV)
    w_tip = ana.smoothstep(0.58, 0.95, VV)
    val_grad = 0.72 * (1.0 - w_mid) + 0.93 * w_mid
    val_grad = val_grad * (1.0 - w_tip) + 0.99 * w_tip
    # Keep valleys shaded ONLY near roots/mid-body; keep tips clean & bright so alphaTest NEVER makes dark rims!
    tip_clean = ana.smoothstep(0.50, 0.82, VV)
    ao_strand = (0.84 + 0.18 * np.clip(strand_height, 0.0, 1.0)) * (1.0 - tip_clean) + 0.96 * tip_clean
    lum = np.clip(val_grad * avg_tone * ao_strand, 0.52, 1.0)
    col = np.stack([lum, lum, lum], axis=-1)

    alpha = ana.smoothstep(0.24, 0.56, alpha_raw)

    h_field = strand_height * 0.72 + micro_comb * 0.28
    gx = np.roll(h_field, -1, axis=1) - np.roll(h_field, 1, axis=1)
    gy = np.roll(h_field, -1, axis=0) - np.roll(h_field, 1, axis=0)
    nx = -gx * 4.5
    ny = -gy * 0.7
    nz = np.ones_like(h_field)
    inv_l = 1.0 / np.sqrt(nx * nx + ny * ny + nz * nz + 1e-8)
    n_rgb = np.stack([0.5 + 0.5 * nx * inv_l, 0.5 + 0.5 * ny * inv_l, 0.5 + 0.5 * nz * inv_l], axis=-1)

    halo_band = np.exp(-0.5 * (((VV - 0.44) / 0.22) ** 2))
    rgh = 0.80 - 0.14 * halo_band + 0.08 * (1.0 - micro_comb)
    rgh = np.clip(rgh, 0.58, 0.88)

    albedo_rgba = np.concatenate([col, alpha[:, :, None]], axis=-1)
    normal_rgba = np.concatenate([n_rgb, np.ones((size, atlas_w, 1), dtype=np.float32)], axis=-1)
    rough_rgba  = np.stack([rgh, rgh, rgh, np.ones_like(rgh)], axis=-1)

    img_albedo = save_blender_image("Hair_Albedo", albedo_rgba, os.path.join(TEX_DIR, "hair_albedo.png"), colorspace="sRGB")
    img_normal = save_blender_image("Hair_Normal", normal_rgba, os.path.join(TEX_DIR, "hair_normal.png"), colorspace="Non-Color")
    img_rough  = save_blender_image("Hair_Roughness", rough_rgba, os.path.join(TEX_DIR, "hair_roughness.png"), colorspace="Non-Color")
    return img_albedo, img_normal, img_rough, preset


# ---------------------------------------------------------------------------
# 4B. 1024x1024 Dedicated Semi-Transparent Beard & Stubble Textures (High-Key Neutral!)
# ---------------------------------------------------------------------------
def generate_beard_textures(size=1024):
    """
    Generate realistic, fine-grained, semi-transparent facial hair textures:
      - beard_albedo.png: dense short downward-growing individual beard hairs with
        skin-show-through porosity (~0.62 peak alpha) & generous soft feathered edges!
      - stubble_albedo.png: airy fine designer stubble follicles (~0.34 peak alpha)
        so real face skin naturally shines through with zero solid mask edges!
      - beard_normal.png: subtle short-hair directional micro-relief.
    Both use high-key neutral grayscale RGB so runtime hair-color tinting works accurately!
    """
    u = np.linspace(0.0, 1.0, size, dtype=np.float32)
    v = np.linspace(0.0, 1.0, size, dtype=np.float32)
    UU, VV = np.meshgrid(u, v)

    # Organic broken edge-feather mask (crisp hair-tip fade at cheek/neck borders without dissolving the cheek!)
    edge_n = fbm_2d(size, size, ((10, 18, 0.55), (24, 42, 0.30), (56, 90, 0.15)), seed=404)
    e_jit = (edge_n - 0.5) * 0.14

    fade_u = ana.smoothstep(0.01, 0.14, UU + e_jit * 0.6) * ana.smoothstep(0.99, 0.86, UU - e_jit * 0.6)
    fade_v_bot = ana.smoothstep(0.01, 0.16, VV + e_jit * 0.7)  # clean submental / neck taper
    fade_v_top = ana.smoothstep(0.98, 0.76, VV - e_jit * 0.9)  # natural organic cheek-line taper!
    edge_env = (fade_u * fade_v_bot * fade_v_top).astype(np.float32)

    # Fine high-frequency individual short directional beard fibers (anisotropic stretched value noise!)
    # High X frequency (340-860 hair columns across jaw), shorter Y frequency (32-145 short hair lengths)
    h1 = _tileable_value_noise(size, size, 32, 340, seed=501)
    h2 = _tileable_value_noise(size, size, 58, 540, seed=509)
    h3 = _tileable_value_noise(size, size, 96, 780, seed=521)
    h4 = _tileable_value_noise(size, size, 145, 960, seed=533)
    # Crisp individual hair streaks (sharp ridged peaks -> distinct dark hairs with realistic skin micro-gaps!)
    fib1 = np.clip((h1 - 0.36) / 0.64, 0.0, 1.0) ** 1.20
    fib2 = np.clip((h2 - 0.40) / 0.60, 0.0, 1.0) ** 1.35
    fib3 = np.clip((h3 - 0.44) / 0.56, 0.0, 1.0) ** 1.45
    fib4 = np.clip((h4 - 0.48) / 0.52, 0.0, 1.0) ** 1.55

    # Crisp root-follicle stubble dots + ultra-short 1.5mm directional designer stubble whiskers!
    st1 = _tileable_value_noise(size, size, 210, 440, seed=541)
    st2 = _tileable_value_noise(size, size, 380, 720, seed=557)
    follicles = (np.clip((st1 - 0.48) / 0.48, 0.0, 1.0) ** 1.45) * 0.62 + (np.clip((st2 - 0.50) / 0.46, 0.0, 1.0) ** 1.55) * 0.38

    # Natural organic density variation (fuller along chin/jawline, slightly lighter high on cheeks)
    density_var = (0.86 + 0.24 * fbm_2d(size, size, ((8, 12, 0.6), (20, 30, 0.4)), seed=577)) * (1.06 - 0.18 * VV)

    # --- 1. Full / Goatee Trimmed Beard (rich groomed overlapping hairs, peak ~0.90 alpha in core!) ---
    beard_fibers = np.clip(0.56 * fib1 + 0.50 * fib2 + 0.42 * fib3 + 0.32 * fib4 + 0.22 * follicles, 0.0, 1.0)
    beard_alpha = np.clip((0.28 + 0.72 * beard_fibers) * edge_env * density_var, 0.0, 0.90)
    # Neutral high-key strand luminance with rich per-hair highlight & root shadow contrast!
    beard_lum = np.clip(0.52 + 0.44 * (0.48 * fib1 + 0.32 * fib2 + 0.20 * fib3) - 0.06 * (1.0 - edge_env), 0.42, 0.98)
    beard_rgba = np.stack([beard_lum, beard_lum, beard_lum, beard_alpha], axis=-1)

    # --- 2. Crisp 3-Day Designer Stubble (sharp readable micro-whiskers + follicles, ~0.68 peak!) ---
    stubble_fibers = np.clip(0.72 * follicles + 0.52 * fib4 + 0.36 * fib3, 0.0, 1.0)
    stubble_alpha = np.clip((0.14 + 0.66 * stubble_fibers) * (edge_env ** 1.02) * density_var, 0.0, 0.68)
    stubble_lum = np.clip(0.52 + 0.38 * follicles, 0.44, 0.96)
    stubble_rgba = np.stack([stubble_lum, stubble_lum, stubble_lum, stubble_alpha], axis=-1)

    # --- 3. Fine Short-Hair Beard Normal Map ---
    bh = (0.55 * fib1 + 0.45 * fib2 + 0.30 * follicles) * edge_env
    gx = np.roll(bh, -1, axis=1) - np.roll(bh, 1, axis=1)
    gy = np.roll(bh, -1, axis=0) - np.roll(bh, 1, axis=0)
    nx = -gx * 2.8
    ny = -gy * 1.2
    nz = np.ones_like(bh)
    inv_l = 1.0 / np.sqrt(nx * nx + ny * ny + nz * nz + 1e-8)
    bn_rgb = np.stack([0.5 + 0.5 * nx * inv_l, 0.5 + 0.5 * ny * inv_l, 0.5 + 0.5 * nz * inv_l], axis=-1)
    bn_rgba = np.concatenate([bn_rgb, np.ones((size, size, 1), dtype=np.float32)], axis=-1)

    img_beard   = save_blender_image("Beard_Albedo", beard_rgba, os.path.join(TEX_DIR, "beard_albedo.png"), colorspace="sRGB")
    img_stubble = save_blender_image("Stubble_Albedo", stubble_rgba, os.path.join(TEX_DIR, "stubble_albedo.png"), colorspace="sRGB")
    img_bnrm    = save_blender_image("Beard_Normal", bn_rgba, os.path.join(TEX_DIR, "beard_normal.png"), colorspace="Non-Color")
    return img_beard, img_stubble, img_bnrm


def generate_garment_textures(size=512):
    """Generate realistic woven knit fabric albedo + normal map for the bust top."""
    u = np.linspace(0.0, 1.0, size, endpoint=False)
    v = np.linspace(0.0, 1.0, size, endpoint=False)
    UU, VV = np.meshgrid(u, v)

    # Fine diagonal herringbone/jersey knit weave + subtle yarn twist variation
    w_x = np.sin(2.0 * np.pi * UU * 96.0)
    w_y = np.sin(2.0 * np.pi * VV * 96.0 + 0.5 * np.sin(2.0 * np.pi * UU * 96.0))
    knit_h = 0.55 * w_x * w_y + 0.25 * np.sin(2.0 * np.pi * UU * 48.0) + 0.20 * fbm_2d(size, size, octaves=[(16, 16, 0.5), (32, 32, 0.35), (64, 64, 0.2)], seed=701)
    # Ribbed neckline texture along top edge (VV > 0.82)
    rib_mask = ana.smoothstep(0.78, 0.88, VV)
    rib_h = np.sin(2.0 * np.pi * UU * 110.0) * 0.75
    h = knit_h * (1.0 - 0.65 * rib_mask) + rib_h * (0.65 * rib_mask)

    # Neutral high-key heather: the yarn colour comes from the material's tint (GARMENT_TINTS below and the
    # garment colour picker in the web app)
    heather = 0.90 + 0.16 * fbm_2d(size, size, octaves=[(8, 8, 0.5), (24, 24, 0.35), (64, 64, 0.2)], seed=709) + 0.08 * h
    lum = np.clip(heather / 1.16, 0.0, 1.0)
    rgba = np.stack([lum, lum, lum, np.ones_like(lum)], axis=-1).astype(np.float32)

    gx = np.roll(h, -1, axis=1) - np.roll(h, 1, axis=1)
    gy = np.roll(h, -1, axis=0) - np.roll(h, 1, axis=0)
    nx = -gx * 2.2
    ny = -gy * 2.2
    nz = np.ones_like(h)
    inv_l = 1.0 / np.sqrt(nx * nx + ny * ny + nz * nz + 1e-8)
    n_rgb = np.stack([0.5 + 0.5 * nx * inv_l, 0.5 + 0.5 * ny * inv_l, 0.5 + 0.5 * nz * inv_l], axis=-1)
    n_rgba = np.concatenate([n_rgb, np.ones((size, size, 1), dtype=np.float32)], axis=-1)

    img_col = save_blender_image("Garment_Albedo", rgba, os.path.join(TEX_DIR, "garment_albedo.png"), colorspace="sRGB")
    img_nrm = save_blender_image("Garment_Normal", n_rgba, os.path.join(TEX_DIR, "garment_normal.png"), colorspace="Non-Color")
    return img_col, img_nrm


def _height_to_normal_image(name, height, strength, filename):
    gx = np.roll(height, -1, axis=1) - np.roll(height, 1, axis=1)
    gy = np.roll(height, -1, axis=0) - np.roll(height, 1, axis=0)
    nx, ny, nz = -gx * strength, -gy * strength, np.ones_like(height)
    inv_l = 1.0 / np.sqrt(nx * nx + ny * ny + nz * nz + 1e-8)
    rgba = np.stack([0.5 + 0.5 * nx * inv_l, 0.5 + 0.5 * ny * inv_l, 0.5 + 0.5 * nz * inv_l, np.ones_like(height)], axis=-1)
    return save_blender_image(name, rgba.astype(np.float32), os.path.join(TEX_DIR, filename), colorspace="Non-Color")


def generate_fabric_textures(size=512):
    """
    Tileable neutral albedo + normal maps for the other garments (colour comes from the material tint):
    cotton jersey (T-shirt), brushed fleece (hoodie) and grained leather (jacket).
    Returns {"cotton": (albedo, normal), "fleece": (...), "leather": (...)}.
    """
    u = np.linspace(0.0, 1.0, size, endpoint=False)
    UU, VV = np.meshgrid(u, u)
    out = {}

    # Cotton jersey: fine vertical knit columns of tiny V stitches, almost flat
    cols = np.sin(2.0 * np.pi * UU * 150.0)
    stitch = np.sin(2.0 * np.pi * (VV * 150.0 + 0.25 * np.abs(cols)))
    h = 0.6 * cols + 0.4 * stitch + 0.25 * fbm_2d(size, size, octaves=[(24, 24, 0.5), (64, 64, 0.5)], seed=811)
    lum = np.clip(0.93 + 0.035 * h + 0.03 * (fbm_2d(size, size, octaves=[(6, 6, 0.6), (18, 18, 0.4)], seed=813) - 0.5), 0.0, 1.0)
    out["cotton"] = (
        save_blender_image("Cotton_Albedo", np.stack([lum, lum, lum, np.ones_like(lum)], axis=-1).astype(np.float32),
                           os.path.join(TEX_DIR, "cotton_albedo.png"), colorspace="sRGB"),
        _height_to_normal_image("Cotton_Normal", h, 1.2, "cotton_normal.png"),
    )

    # Fleece: soft pilled nap, no weave to see
    nap = fbm_2d(size, size, octaves=[(40, 40, 0.45), (90, 90, 0.35), (180, 180, 0.2)], seed=821)
    lum = np.clip(0.88 + 0.14 * (nap - 0.5) + 0.05 * (fbm_2d(size, size, octaves=[(5, 5, 0.6), (14, 14, 0.4)], seed=823) - 0.5), 0.0, 1.0)
    out["fleece"] = (
        save_blender_image("Fleece_Albedo", np.stack([lum, lum, lum, np.ones_like(lum)], axis=-1).astype(np.float32),
                           os.path.join(TEX_DIR, "fleece_albedo.png"), colorspace="sRGB"),
        _height_to_normal_image("Fleece_Normal", nap, 2.6, "fleece_normal.png"),
    )

    # Leather: pebbled grain (rounded cells between fine creases) with a few long wear creases
    a = fbm_2d(size, size, octaves=[(36, 36, 0.55), (72, 72, 0.45)], seed=831)
    b = fbm_2d(size, size, octaves=[(36, 36, 0.55), (72, 72, 0.45)], seed=833)
    grain = np.clip(1.0 - 3.2 * np.minimum(np.abs(a - 0.5), np.abs(b - 0.5)), 0.0, 1.0) ** 2.0   # creases where either field crosses its mean
    wear = np.clip(1.0 - 14.0 * np.abs(fbm_2d(size, size, octaves=[(4, 7, 0.6), (9, 16, 0.4)], seed=835) - 0.5), 0.0, 1.0)
    h = -0.75 * grain - 0.55 * wear
    lum = np.clip(0.90 - 0.10 * grain - 0.08 * wear + 0.06 * (fbm_2d(size, size, octaves=[(5, 5, 0.6), (13, 13, 0.4)], seed=837) - 0.5), 0.0, 1.0)
    out["leather"] = (
        save_blender_image("Leather_Albedo", np.stack([lum, lum, lum, np.ones_like(lum)], axis=-1).astype(np.float32),
                           os.path.join(TEX_DIR, "leather_albedo.png"), colorspace="sRGB"),
        _height_to_normal_image("Leather_Normal", h, 3.4, "leather_normal.png"),
    )
    return out


def generate_micropore_and_tension_maps(pore_size=1024, mask_size=2048):
    """
    Generate:
      1. assets/skin_micropore_normal.png (seamless 1024x1024 continuous Voronoi cellular epidermal
         micro-relief + fine criss-cross sulci cutis furrows + naturally nested sebaceous pores!)
      2. assets/skin_tension_masks.png (2K opaque RGB masks driving dynamic expression wrinkles in WebGL:
         R = forehead horizontal lines, G = glabella 11s + nasal scrunch, B = crow's feet + nasolabial smile)
    """
    assets_dir = os.path.normpath(os.path.join(TEX_DIR, "..", "..", "assets"))
    os.makedirs(assets_dir, exist_ok=True)

    # 1. Seamless 1024x1024 Authentic Microscopic Epidermal Relief (fine sulci cutis micro-lines + pinpoint pores, ZERO bubbly vinyl blisters!)
    # Real human skin has fine criss-crossing microscopic diamond furrows (~0.3-0.7mm) + subtle organic grain + tiny pinpoint pores!
    u_m = np.linspace(0.0, 1.0, pore_size, endpoint=False, dtype=np.float32)
    v_m = np.linspace(0.0, 1.0, pore_size, endpoint=False, dtype=np.float32)
    UM, VM = np.meshgrid(u_m, v_m)
    # Warp coordinates subtly with seamless low-freq noise so criss-cross Langer's lines feel 100% organic (never grid-like!)
    warp_x = (fbm_2d(pore_size, pore_size, octaves=[(12, 12, 0.55), (28, 28, 0.30), (64, 64, 0.15)], seed=915) - 0.5) * 0.022
    warp_y = (fbm_2d(pore_size, pore_size, octaves=[(12, 12, 0.55), (28, 28, 0.30), (64, 64, 0.15)], seed=917) - 0.5) * 0.022
    # Periodic diagonal criss-cross epidermal micro-creases (two organic angles, soft shallow valleys!)
    d_a = (UM + VM * 0.75 + warp_x) * 52.0
    d_b = (UM * 0.75 - VM + warp_y) * 58.0
    d_c = (UM * 1.10 + VM * 0.35 - warp_y * 0.8) * 96.0
    furrow_a = (1.0 - np.abs(np.sin(np.pi * d_a))) ** 2.4
    furrow_b = (1.0 - np.abs(np.sin(np.pi * d_b))) ** 2.4
    furrow_c = (1.0 - np.abs(np.sin(np.pi * d_c))) ** 2.0
    # Fine continuous micro-dermal granulation (breaks flat specular into velvety living skin!)
    fine_grain = fbm_2d(pore_size, pore_size, octaves=[(48, 48, 0.42), (112, 112, 0.34), (240, 240, 0.24)], seed=931)
    soft_undul = fbm_2d(pore_size, pore_size, octaves=[(14, 14, 0.50), (32, 32, 0.35), (64, 64, 0.15)], seed=913)
    h = (
        -0.045 * furrow_a
        - 0.040 * furrow_b
        - 0.025 * furrow_c
        + 0.14 * (fine_grain - 0.5)
        + 0.07 * (soft_undul - 0.5)
    ).astype(np.float32)

    # 1,400 delicate pinpoint sebaceous pores (realistic tiny ~1-2px micro-pits, NOT giant craters!)
    rng = np.random.default_rng(912)
    yy, xx = np.mgrid[0:pore_size, 0:pore_size].astype(np.float32)
    pore_acc = np.zeros((pore_size, pore_size), dtype=np.float32)
    for _ in range(1400):
        px = float(rng.uniform(0, pore_size))
        py = float(rng.uniform(0, pore_size))
        rad = float(rng.uniform(0.95, 2.05))
        amp = float(rng.uniform(0.10, 0.24))
        dx = np.minimum(np.abs(xx - px), pore_size - np.abs(xx - px))
        dy = np.minimum(np.abs(yy - py), pore_size - np.abs(yy - py))
        # Fast bounding box accumulation via clipped distance
        dist2 = dx * dx + dy * dy
        pore_acc += amp * np.exp(-0.5 * dist2 / (rad * rad))
    h -= np.clip(pore_acc, 0.0, 0.36)

    gx = np.roll(h, -1, axis=1) - np.roll(h, 1, axis=1)
    gy = np.roll(h, -1, axis=0) - np.roll(h, 1, axis=0)
    nx = -gx * 1.45
    ny = -gy * 1.45
    nz = np.ones_like(h)
    inv_l = 1.0 / np.sqrt(nx * nx + ny * ny + nz * nz + 1e-8)
    pore_rgb = np.stack([0.5 + 0.5 * nx * inv_l, 0.5 + 0.5 * ny * inv_l, 0.5 + 0.5 * nz * inv_l], axis=-1)
    pore_rgba = np.concatenate([pore_rgb, np.ones((pore_size, pore_size, 1), dtype=np.float32)], axis=-1)
    save_blender_image("Skin_MicroPore_Normal", pore_rgba, os.path.join(assets_dir, "skin_micropore_normal.png"), colorspace="Non-Color")

    # 2. 2K UV-Registered Opaque Expression Tension Masks (R=Forehead, G=Glabella/Nose, B=Crow's Feet + Smile Fold)
    u = np.linspace(0.0, 1.0, mask_size, endpoint=False)
    v = np.linspace(0.0, 1.0, mask_size, endpoint=False)
    UU, VV = np.meshgrid(u, v)
    v_surf = np.clip((VV - 0.04) / 0.93, 0.0, 1.0)
    th_grid = ana.theta_grid_nonuniform(mask_size)
    TH = np.broadcast_to(th_grid[None, :], (mask_size, mask_size))
    X, Y, Z = ana.evaluate_head_surface(TH, v_surf)
    ax = np.abs(X)
    front = ana.smoothstep(1.35, 0.35, np.abs(TH))

    # R: Forehead horizontal expression creases (triggered by browInnerUp / browOuterUp)
    m_forehead = ana.smoothstep(0.040, 0.048, Z) * ana.smoothstep(0.082, 0.068, Z) * ana.smoothstep(0.056, 0.024, ax) * front
    # G: Glabella "11" frown lines + nasal bridge scrunch (triggered by browDown / noseSneer)
    m_frown = (
        ana.gauss2(ax, Z, 0.008, 0.035, 0.014, 0.013)
        + 0.85 * ana.gauss2(ax, Z, 0.011, 0.004, 0.014, 0.016)
    ) * front
    # B: Crow's feet around outer eyes + nasolabial smile folds (triggered by eyeSquint / cheekSquint / mouthSmile)
    nl_x = 0.018 + 0.44 * np.clip(-0.010 - Z, 0.0, 0.042)
    nl_env = ana.smoothstep(-0.005, -0.015, Z) * ana.smoothstep(-0.052, -0.032, Z) * front
    m_smile = (
        ana.gauss2(ax, Z, 0.053, 0.020, 0.013, 0.013) * front
        + 0.90 * ana.gauss(ax, nl_x, 0.009) * nl_env
    )

    tens_rgba = np.stack([
        np.clip(m_forehead, 0.0, 1.0),
        np.clip(m_frown,    0.0, 1.0),
        np.clip(m_smile,    0.0, 1.0),
        np.ones((mask_size, mask_size), dtype=np.float32),
    ], axis=-1).astype(np.float32)
    save_blender_image("Skin_Tension_Masks", tens_rgba, os.path.join(assets_dir, "skin_tension_masks.png"), colorspace="Non-Color")


# ---------------------------------------------------------------------------
# 4D. 2K UV-Registered Hair-Root Masks (one per hairstyle, traced from that style's own hair cards)
# ---------------------------------------------------------------------------
# Channel order of skin_hairline_masks: R, G, B hold the mask as is; the fourth style is stored in
# alpha as 1 - 0.5 * mask, so alpha never drops below 0.5 (image codecs and browsers are free to
# degrade the colour of low-alpha pixels)
HAIR_ROOT_STYLES = ("Hair_Long_Flowing", "Hair_Medium_Layered", "Hair_Short_Modern", "Hair_Slick_Back")
HAIR_ALPHA_CUT = 0.36         # the renderer discards hair fragments below this alpha
HAIR_ROOT_MAX_LIFT = 0.012    # metres; hair further off the scalp than this leaves no roots under it


def _hair_footprint(obj, hair_alpha, size):
    """
    Where one hairstyle's visible strands lie on the scalp, as a (size, size) coverage map in the head
    skin's UV space. Every hair card is sampled densely; a sample counts if the card texture is opaque
    there and the card is close to the skin (locks hanging in front of the face leave no mark).
    """
    me = obj.data
    scalp_slots = [i for i, m in enumerate(me.materials) if m is not None and "Scalp" in m.name]
    n_poly, n_loop = len(me.polygons), len(me.loops)
    loop_start = np.empty(n_poly, dtype=np.int32); me.polygons.foreach_get("loop_start", loop_start)
    loop_total = np.empty(n_poly, dtype=np.int32); me.polygons.foreach_get("loop_total", loop_total)
    mat_index = np.empty(n_poly, dtype=np.int32); me.polygons.foreach_get("material_index", mat_index)
    loop_vert = np.empty(n_loop, dtype=np.int32); me.loops.foreach_get("vertex_index", loop_vert)
    co = np.empty(len(me.vertices) * 3, dtype=np.float64); me.vertices.foreach_get("co", co)
    uv = np.empty(n_loop * 2, dtype=np.float64); me.uv_layers[0].data.foreach_get("uv", uv)
    co, uv = co.reshape(-1, 3), uv.reshape(-1, 2)

    quads = np.flatnonzero((loop_total == 4) & ~np.isin(mat_index, scalp_slots))
    corner_loops = loop_start[quads, None] + np.arange(4)[None, :]
    P = co[loop_vert[corner_loops]]                   # (n, 4, 3) corners in loop order
    T = uv[corner_loops]                              # (n, 4, 2) atlas UVs

    # Skin-map position and lift of every corner; cards are small, so samples inside a card
    # interpolate these instead of solving for the surface again
    theta, v, lift = ana.surface_coords(P.reshape(-1, 3))
    col = np.interp(theta, ana.theta_grid_nonuniform(size), np.arange(size, dtype=np.float64)).reshape(-1, 4)
    col = np.where((np.ptp(col, axis=1, keepdims=True) > size / 2) & (col < size / 2), col + size, col)   # across the U seam
    M = np.stack([col, (0.04 + 0.93 * v.reshape(-1, 4)) * size, lift.reshape(-1, 4)], axis=-1)           # (n, 4, 3)
    near = M[:, :, 2].min(axis=1) < HAIR_ROOT_MAX_LIFT
    P, T, M = P[near], T[near], M[near]

    ah, aw = hair_alpha.shape
    footprint = np.zeros(size * size, dtype=np.float32)
    # Sample spacing under one map pixel (~0.4 mm), in batches of similarly sized cards
    edge = np.maximum(np.linalg.norm(P[:, 1] - P[:, 0], axis=1), np.linalg.norm(P[:, 3] - P[:, 0], axis=1))
    steps = np.clip(np.ceil(edge / 0.0004 / 4.0).astype(np.int32) * 4, 4, 48)
    for n_s in np.unique(steps):
        sel = np.flatnonzero(steps == n_s)
        f = (np.arange(n_s) + 0.5) / n_s
        a, b = [g.ravel() for g in np.meshgrid(f, f)]
        w = np.stack([(1 - a) * (1 - b), a * (1 - b), a * b, (1 - a) * b], axis=1)   # (s, 4) bilinear weights
        for chunk in np.array_split(sel, max(1, int(len(sel) * n_s * n_s / 2e6))):
            tex = np.einsum("sc,ncd->nsd", w, T[chunk]).reshape(-1, 2)
            pos = np.einsum("sc,ncd->nsd", w, M[chunk]).reshape(-1, 3)
            alpha = hair_alpha[np.clip((tex[:, 1] * ah).astype(np.int32), 0, ah - 1),
                               np.clip((tex[:, 0] * aw).astype(np.int32), 0, aw - 1)]
            hit = (alpha > HAIR_ALPHA_CUT) & (pos[:, 2] < HAIR_ROOT_MAX_LIFT)
            row = np.clip(pos[hit, 1].astype(np.int64), 0, size - 1)
            footprint[row * size + pos[hit, 0].astype(np.int64) % size] = 1.0
    return footprint.reshape(size, size)


def _blur_periodic(img, sigma_rows, sigma_cols):
    """Gaussian blur through the frequency domain (wraps around, which is right for the U seam)."""
    fy = np.fft.fftfreq(img.shape[0])[:, None]
    fx = np.fft.rfftfreq(img.shape[1])[None, :]
    transfer = np.exp(-2.0 * (np.pi ** 2) * ((sigma_rows * fy) ** 2 + (sigma_cols * fx) ** 2))
    return np.fft.irfft2(np.fft.rfft2(img) * transfer, s=img.shape).astype(np.float32)


def generate_hairline_masks(mask_size=2048, hair_albedo=None):
    """
    Where hair roots show on the scalp skin, per hairstyle. The renderer tints the skin with the hair's
    root colour through this mask, so the scalp between the strands is never bare skin and the hairline
    fades from skin into hair through fine root stipple instead of ending at the edge of a card.

    Each mask is traced from the style's own hair cards (_hair_footprint), so the painted roots end where
    the visible hair ends. The analytic hairlines only fence the result in: nothing is painted on skin
    where that style grows no hair, however close a lock hangs to it.
    """
    u = np.linspace(0.0, 1.0, mask_size, endpoint=False)
    v = np.linspace(0.0, 1.0, mask_size, endpoint=False)
    UU, VV = np.meshgrid(u, v)
    v_surf = np.clip((VV - 0.04) / 0.93, 0.0, 1.0)
    th_grid = ana.theta_grid_nonuniform(mask_size)
    TH = np.broadcast_to(th_grid[None, :], (mask_size, mask_size))
    X, Y, Z = ana.evaluate_head_surface(TH, v_surf)
    ath = np.abs(TH)

    # Root stipple: fine streaks running with the growth direction; more of them switch on as the
    # root density rises, until the scalp is fully covered
    streak = 0.62 * _tileable_value_noise(mask_size, mask_size, 300, 1600, seed=71) \
           + 0.38 * _tileable_value_noise(mask_size, mask_size, 900, 2048, seed=72)

    def stipple(density):
        cut = 1.0 - 1.10 * density
        return ana.smoothstep(cut, cut + 0.22, streak) * ana.smoothstep(0.0, 0.08, density)

    # Short / slick grow hair everywhere above the barber hairline; a couple of centimetres behind it
    # the scalp is covered whatever the cards do
    z_hl = ana.short_hairline_z(ath)
    short_fence = ana.smoothstep(z_hl - 0.004, z_hl - 0.001, Z)
    short_interior = ana.smoothstep(z_hl + 0.022, z_hl + 0.032, Z)

    # Long / medium: scalp everywhere outside the open forehead wedge between the two face-framing locks
    th_neg = ana.long_hairline_theta(Z, -1.0)
    th_pos = ana.long_hairline_theta(Z, +1.0)
    inside = np.minimum(TH - th_neg, th_pos - TH)            # radians into the bare forehead (> 0 inside)
    long_fence = np.where(Z > ana.LONG_HAIRLINE_TOP_Z, 1.0, ana.smoothstep(0.23, 0.14, inside))
    temple_up = ana.smoothstep(ana.LONG_HAIRLINE_TEMPLE[1] - 0.006, ana.LONG_HAIRLINE_TEMPLE[1] + 0.018, Z)
    long_fence = long_fence * temple_up
    # ... and well behind those locks the scalp is covered whatever the cards do
    long_interior = np.maximum(ana.smoothstep(ana.LONG_HAIRLINE_TOP_Z, ana.LONG_HAIRLINE_TOP_Z + 0.006, Z),
                               ana.smoothstep(-0.02, -0.10, inside) * temple_up)

    if hair_albedo is None:
        hair_albedo = bpy.data.images.load(os.path.join(TEX_DIR, "hair_albedo.png"), check_existing=True)
    aw, ah = hair_albedo.size
    hair_px = np.empty(aw * ah * 4, dtype=np.float32)
    hair_albedo.pixels.foreach_get(hair_px)
    hair_alpha = hair_px.reshape(ah, aw, 4)[:, :, 3]

    half = mask_size // 2
    masks = []
    for name in HAIR_ROOT_STYLES:
        fence, interior = (long_fence, long_interior) if ("Long" in name or "Medium" in name) else (short_fence, short_interior)
        obj = bpy.data.objects.get(name)
        if obj is None:
            masks.append(np.clip(stipple(fence), 0.0, 1.0))
            continue
        # Fill the gaps between strands (~1.5 mm), then back to full resolution
        covered = _blur_periodic(_hair_footprint(obj, hair_alpha, half), 3.5, 6.0)
        covered = _blur_periodic(np.repeat(np.repeat(covered, 2, axis=0), 2, axis=1), 1.5, 1.5)
        # Solid roots only where hair lies on both sides (blurred coverage well above one half, which is
        # its value at a straight hair edge); the edge itself and a little beyond it thin out into stipple
        density = np.maximum(ana.smoothstep(0.28, 0.80, covered) * fence, interior)
        masks.append(np.clip(stipple(density), 0.0, 1.0))

    rgba = np.stack([masks[0], masks[1], masks[2], 1.0 - 0.5 * masks[3]], axis=-1).astype(np.float32)
    assets_dir = os.path.normpath(os.path.join(SCRIPT_DIR, "..", "..", "assets"))
    save_blender_image("Skin_Hairline_Masks", rgba, os.path.join(assets_dir, "skin_hairline_masks.png"), colorspace="Non-Color")


# ---------------------------------------------------------------------------
# 5. Wire PBR Shader Node Graphs in Blender (glTF 2.0 Export Compatible!)
# ---------------------------------------------------------------------------
def build_and_assign_materials(
    skin_tone="light_warm",
    eye_color="hazel",
    hair_color="dark_brown",
    stubble=0.0,
    blush=0.18,
    lip_tint=0.25,
    freckles=0.15,
    skin_res=2048,
    masculine=0.0,
):
    img_skin_col, img_skin_nrm, img_skin_rgh, skin_preset = generate_skin_textures(
        size=skin_res, skin_tone=skin_tone, stubble=stubble, blush=blush, lip_tint=lip_tint, freckles=freckles, masculine=masculine
    )
    img_ear_col, img_ear_nrm = generate_ear_texture(size=512, skin_tone=skin_tone)
    img_brow_col = generate_eyebrow_texture(w=1024, h=256)
    img_lash_col = generate_eyelash_texture(w=128, h=256)
    img_eye_col = generate_eye_texture(size=1024, eye_color=eye_color)
    img_teeth_col, img_teeth_nrm = generate_teeth_gums_texture(size=1024)
    img_tongue_col, img_tongue_nrm = generate_tongue_textures(size=512)
    img_hair_col, img_hair_nrm, img_hair_rgh, hair_preset = generate_hair_textures(size=1024, hair_color=hair_color)
    img_beard_col, img_stubble_col, img_beard_nrm = generate_beard_textures(size=1024)
    img_garm_col, img_garm_nrm = generate_garment_textures(size=512)
    fabric_imgs = generate_fabric_textures(size=512)
    generate_micropore_and_tension_maps(pore_size=1024, mask_size=skin_res)
    generate_hairline_masks(mask_size=skin_res, hair_albedo=img_hair_col)

    def get_or_clear_mat(name):
        mat = bpy.data.materials.get(name) or bpy.data.materials.new(name)
        mat.use_nodes = True
        nt = mat.node_tree
        nt.nodes.clear()
        out = nt.nodes.new("ShaderNodeOutputMaterial")
        out.location = (500, 0)
        bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
        bsdf.location = (180, 0)
        nt.links.new(bsdf.outputs[0], out.inputs[0])
        return mat, nt, bsdf

    # --- 1. Realistic Skin Material (2K Albedo + Normal + Roughness + Red-Dominant SSS) ---
    mat_skin, nt, bsdf = get_or_clear_mat("Avatar_Skin_Mat")
    tex_col = nt.nodes.new("ShaderNodeTexImage")
    tex_col.image = img_skin_col
    tex_col.location = (-320, 260)
    nt.links.new(tex_col.outputs["Color"], bsdf.inputs["Base Color"])

    tex_rgh = nt.nodes.new("ShaderNodeTexImage")
    tex_rgh.image = img_skin_rgh
    tex_rgh.location = (-320, 0)
    nt.links.new(tex_rgh.outputs["Color"], bsdf.inputs["Roughness"])

    tex_nrm = nt.nodes.new("ShaderNodeTexImage")
    tex_nrm.image = img_skin_nrm
    tex_nrm.location = (-320, -280)
    nrm_map = nt.nodes.new("ShaderNodeNormalMap")
    nrm_map.location = (-20, -260)
    nrm_map.inputs["Strength"].default_value = 0.52
    nt.links.new(tex_nrm.outputs["Color"], nrm_map.inputs["Color"])
    nt.links.new(nrm_map.outputs["Normal"], bsdf.inputs["Normal"])

    # Physical velvety human skin specular (IOR 1.38, low dielectric glaze -> zero resin/plastic shine!)
    if "IOR" in bsdf.inputs:
        bsdf.inputs["IOR"].default_value = 1.38
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.24
    if "Subsurface Weight" in bsdf.inputs:
        bsdf.inputs["Subsurface Weight"].default_value = 0.38
    if "Subsurface Scale" in bsdf.inputs:
        bsdf.inputs["Subsurface Scale"].default_value = 0.014
    if "Subsurface Radius" in bsdf.inputs:
        bsdf.inputs["Subsurface Radius"].default_value = skin_preset["sss_r"]
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = 0.0
        bsdf.inputs["Coat Roughness"].default_value = 1.0

    # --- 1B. Realistic Anatomically Shaded Ear Skin Material (Matching Skin Tone + Ear AO + Normal!) ---
    mat_ear, nt, bsdf = get_or_clear_mat("Avatar_Ear_Mat")
    tex_ec = nt.nodes.new("ShaderNodeTexImage")
    tex_ec.image = img_ear_col
    tex_ec.location = (-320, 220)
    nt.links.new(tex_ec.outputs["Color"], bsdf.inputs["Base Color"])
    tex_en = nt.nodes.new("ShaderNodeTexImage")
    tex_en.image = img_ear_nrm
    tex_en.location = (-320, -220)
    en_map = nt.nodes.new("ShaderNodeNormalMap")
    en_map.location = (-20, -220)
    en_map.inputs["Strength"].default_value = 0.55
    nt.links.new(tex_en.outputs["Color"], en_map.inputs["Color"])
    nt.links.new(en_map.outputs["Normal"], bsdf.inputs["Normal"])
    bsdf.inputs["Roughness"].default_value = 0.56
    if "IOR" in bsdf.inputs:
        bsdf.inputs["IOR"].default_value = 1.40
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.40
    if "Subsurface Weight" in bsdf.inputs:
        bsdf.inputs["Subsurface Weight"].default_value = 0.42  # Real ears have warm cartilage translucency!
    if "Subsurface Scale" in bsdf.inputs:
        bsdf.inputs["Subsurface Scale"].default_value = 0.014
    if "Subsurface Radius" in bsdf.inputs:
        bsdf.inputs["Subsurface Radius"].default_value = skin_preset["sss_r"]

    # --- 2. Eye Sclera + Concave Fibrous Iris Material (Low-Glare Inner Eye!) ---
    # Real iris tissue sits behind the watery cornea and is fibrous/matte; glossy catchlights
    # live strictly on Avatar_Cornea_Mat (prevents giant washed-out specular smears across the iris!).
    mat_eye, nt, bsdf = get_or_clear_mat("Avatar_Eye_Mat")
    tex_e = nt.nodes.new("ShaderNodeTexImage")
    tex_e.image = img_eye_col
    tex_e.location = (-280, 120)
    nt.links.new(tex_e.outputs["Color"], bsdf.inputs["Base Color"])
    bsdf.inputs["Roughness"].default_value = 0.54
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.10
    if "Subsurface Weight" in bsdf.inputs:
        bsdf.inputs["Subsurface Weight"].default_value = 0.14
        bsdf.inputs["Subsurface Scale"].default_value = 0.005
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = 0.0

    # --- 3. Outer Natural Optical Convex Cornea Dome (Zero Mirror Gloss / Zero Clearcoat Varnish!) ---
    mat_cornea, nt, bsdf = get_or_clear_mat("Avatar_Cornea_Mat")
    bsdf.inputs["Base Color"].default_value = (0.0, 0.0, 0.0, 1.0)
    bsdf.inputs["Roughness"].default_value = 0.16
    bsdf.inputs["Alpha"].default_value = 0.01
    if "IOR" in bsdf.inputs:
        bsdf.inputs["IOR"].default_value = 1.376
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = 0.0
        bsdf.inputs["Coat Roughness"].default_value = 1.0
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.18
    if hasattr(mat_cornea, "blend_method"):
        try:
            mat_cornea.blend_method = 'BLEND'
        except Exception:
            pass

    # --- 4. Teeth, Scalloped Gums & Papillae Tongue Materials ---
    mat_teeth, nt, bsdf = get_or_clear_mat("Avatar_Teeth_Mat")
    tex_t = nt.nodes.new("ShaderNodeTexImage")
    tex_t.image = img_teeth_col
    tex_t.location = (-280, 140)
    nt.links.new(tex_t.outputs["Color"], bsdf.inputs["Base Color"])
    tex_tn = nt.nodes.new("ShaderNodeTexImage")
    tex_tn.image = img_teeth_nrm
    tex_tn.location = (-280, -160)
    tn_map = nt.nodes.new("ShaderNodeNormalMap")
    tn_map.location = (-20, -160)
    tn_map.inputs["Strength"].default_value = 0.22
    nt.links.new(tex_tn.outputs["Color"], tn_map.inputs["Color"])
    nt.links.new(tn_map.outputs["Normal"], bsdf.inputs["Normal"])
    bsdf.inputs["Roughness"].default_value = 0.18
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = 0.35
        bsdf.inputs["Coat Roughness"].default_value = 0.10
    if "Subsurface Weight" in bsdf.inputs:
        bsdf.inputs["Subsurface Weight"].default_value = 0.22
        bsdf.inputs["Subsurface Scale"].default_value = 0.004

    mat_gums, nt, bsdf = get_or_clear_mat("Avatar_Gums_Mat")
    tex_g = nt.nodes.new("ShaderNodeTexImage")
    tex_g.image = img_teeth_col
    tex_g.location = (-280, 140)
    nt.links.new(tex_g.outputs["Color"], bsdf.inputs["Base Color"])
    tex_gnm = nt.nodes.new("ShaderNodeTexImage")
    tex_gnm.image = img_teeth_nrm
    tex_gnm.location = (-280, -160)
    gnm_map = nt.nodes.new("ShaderNodeNormalMap")
    gnm_map.location = (-20, -160)
    gnm_map.inputs["Strength"].default_value = 0.42
    nt.links.new(tex_gnm.outputs["Color"], gnm_map.inputs["Color"])
    nt.links.new(gnm_map.outputs["Normal"], bsdf.inputs["Normal"])
    bsdf.inputs["Roughness"].default_value = 0.32
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = 0.28
        bsdf.inputs["Coat Roughness"].default_value = 0.14
    if "Subsurface Weight" in bsdf.inputs:
        bsdf.inputs["Subsurface Weight"].default_value = 0.32
        bsdf.inputs["Subsurface Scale"].default_value = 0.006

    mat_tongue, nt, bsdf = get_or_clear_mat("Avatar_Tongue_Mat")
    tex_tg = nt.nodes.new("ShaderNodeTexImage")
    tex_tg.image = img_tongue_col
    tex_tg.location = (-280, 140)
    nt.links.new(tex_tg.outputs["Color"], bsdf.inputs["Base Color"])
    tex_tgn = nt.nodes.new("ShaderNodeTexImage")
    tex_tgn.image = img_tongue_nrm
    tex_tgn.location = (-280, -160)
    tgn_map = nt.nodes.new("ShaderNodeNormalMap")
    tgn_map.location = (-20, -160)
    tgn_map.inputs["Strength"].default_value = 0.48
    nt.links.new(tex_tgn.outputs["Color"], tgn_map.inputs["Color"])
    nt.links.new(tgn_map.outputs["Normal"], bsdf.inputs["Normal"])
    bsdf.inputs["Roughness"].default_value = 0.26
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.52
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = 0.24
        bsdf.inputs["Coat Roughness"].default_value = 0.16
    if "Subsurface Weight" in bsdf.inputs:
        bsdf.inputs["Subsurface Weight"].default_value = 0.36
        bsdf.inputs["Subsurface Scale"].default_value = 0.007

    # Helper: wire neutral high-key albedo PNG * linear tint factor into Principled BSDF Base Color
    # (glTF 2.0 exports this cleanly as baseColorTexture = neutral white/gray + baseColorFactor = tint!)
    def wire_tinted_albedo(nt, bsdf, img_tex, tint_rgb, loc_x=-320, loc_y=240):
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image = img_tex
        # CRITICAL: Clamp UV edges in Blender & glTF export so v=1.0 hair tips NEVER wrap to v=0.0 roots!
        tex.extension = 'EXTEND'
        tex.location = (loc_x, loc_y)
        mix = nt.nodes.new("ShaderNodeMix")
        mix.data_type = 'RGBA'
        mix.blend_type = 'MULTIPLY'
        mix.location = (loc_x + 250, loc_y)
        mix.inputs[0].default_value = 1.0  # Factor = 1.0
        mix.inputs[7].default_value = (*tint_rgb, 1.0)  # B = tint color
        nt.links.new(tex.outputs["Color"], mix.inputs[6])  # A = neutral strand texture
        nt.links.new(mix.outputs[2], bsdf.inputs["Base Color"])  # Result -> Base Color
        nt.links.new(tex.outputs["Alpha"], bsdf.inputs["Alpha"])
        return tex

    # --- 5. Hair Strand Material (Neutral high-key strand map + live baseColorFactor tint!) ---
    mat_hair, nt, bsdf = get_or_clear_mat("Avatar_Hair_Mat")
    wire_tinted_albedo(nt, bsdf, img_hair_col, hair_preset["mid"])

    tex_hr = nt.nodes.new("ShaderNodeTexImage")
    tex_hr.image = img_hair_rgh
    tex_hr.location = (-320, 0)
    nt.links.new(tex_hr.outputs["Color"], bsdf.inputs["Roughness"])

    tex_hn = nt.nodes.new("ShaderNodeTexImage")
    tex_hn.image = img_hair_nrm
    tex_hn.location = (-320, -240)
    hn_map = nt.nodes.new("ShaderNodeNormalMap")
    hn_map.location = (-20, -220)
    hn_map.inputs["Strength"].default_value = 0.36
    nt.links.new(tex_hn.outputs["Color"], hn_map.inputs["Color"])
    nt.links.new(hn_map.outputs["Normal"], bsdf.inputs["Normal"])

    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.18
    if "Sheen Weight" in bsdf.inputs:
        bsdf.inputs["Sheen Weight"].default_value = 0.0

    # --- 5B. Dedicated Semi-Transparent Beard & Light Stubble Materials (Live-Tintable!) ---
    def build_facial_hair_mat(mat_name, img_albedo, nrm_strength=0.28):
        m, nt_b, bsdf_b = get_or_clear_mat(mat_name)
        bc_beard = tuple(max(c * 0.76, 0.022) for c in hair_preset["mid"])
        wire_tinted_albedo(nt_b, bsdf_b, img_albedo, bc_beard)
        bsdf_b.inputs["Roughness"].default_value = 0.86
        tex_bn = nt_b.nodes.new("ShaderNodeTexImage")
        tex_bn.image = img_beard_nrm
        tex_bn.location = (-320, -220)
        bn_map = nt_b.nodes.new("ShaderNodeNormalMap")
        bn_map.location = (-20, -220)
        bn_map.inputs["Strength"].default_value = nrm_strength
        nt_b.links.new(tex_bn.outputs["Color"], bn_map.inputs["Color"])
        nt_b.links.new(bn_map.outputs["Normal"], bsdf_b.inputs["Normal"])
        if "Specular IOR Level" in bsdf_b.inputs:
            bsdf_b.inputs["Specular IOR Level"].default_value = 0.12
        if hasattr(m, "blend_method"):
            try:
                m.blend_method = 'BLEND'
            except Exception:
                pass
        return m

    mat_beard   = build_facial_hair_mat("Avatar_Beard_Mat",   img_beard_col,   nrm_strength=0.30)
    mat_stubble = build_facial_hair_mat("Avatar_Stubble_Mat", img_stubble_col, nrm_strength=0.18)

    # Dedicated warm moist mucosal inner Oral Cavity lining material (slot 1 on Avatar_Head!)
    # Linear (0.13, 0.026, 0.029) matches sRGB (0.39, 0.18, 0.19) gum_floor for a seamless sulcus transition!
    mat_oral, nt, bsdf = get_or_clear_mat("Avatar_Oral_Mat")
    bsdf.inputs["Base Color"].default_value = (0.13, 0.026, 0.029, 1.0)
    bsdf.inputs["Roughness"].default_value = 0.36
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.28

    # Solid root Scalp Under-Cap material (slot 1 on hair meshes -> matches hair root color!)
    mat_scalp, nt, bsdf = get_or_clear_mat("Avatar_Scalp_Mat")
    sc = tuple(max(c * 0.72, 0.015) for c in hair_preset["mid"])
    bsdf.inputs["Base Color"].default_value = (*sc, 1.0)
    bsdf.inputs["Roughness"].default_value = 0.86
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.10

    # Feathered Semi-Transparent Individual-Hair Eyebrow Material (live-tintable!)
    mat_brow, nt, bsdf = get_or_clear_mat("Avatar_Brow_Mat")
    bc = tuple(max(c * 0.72, 0.025) for c in hair_preset["mid"])
    wire_tinted_albedo(nt, bsdf, img_brow_col, bc)
    bsdf.inputs["Roughness"].default_value = 0.72
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.14
    if hasattr(mat_brow, "blend_method"):
        try:
            mat_brow.blend_method = 'BLEND'
        except Exception:
            pass

    # Soft feathered silky dark-espresso Eyelash material (alpha-tapered tips, live-tintable!)
    mat_lash, nt, bsdf = get_or_clear_mat("Avatar_Eyelash_Mat")
    wire_tinted_albedo(nt, bsdf, img_lash_col, (0.022, 0.014, 0.011))
    bsdf.inputs["Roughness"].default_value = 0.56
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.18
    if hasattr(mat_lash, "blend_method"):
        try:
            mat_lash.blend_method = 'BLEND'
        except Exception:
            pass

    # Realistic Pink Lacrimal Caruncle, Plica Semilunaris, Inner Eyelid Conjunctiva & Wet Tear Meniscus materials
    mat_caruncle, nt, bsdf = get_or_clear_mat("Avatar_Caruncle_Mat")
    bsdf.inputs["Base Color"].default_value = (0.60, 0.34, 0.32, 1.0)
    bsdf.inputs["Roughness"].default_value = 0.22
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.50
    if "Subsurface Weight" in bsdf.inputs:
        bsdf.inputs["Subsurface Weight"].default_value = 0.35
        bsdf.inputs["Subsurface Scale"].default_value = 0.004

    # Moist inner palpebral conjunctiva / eyelid waterline & orbital socket tissue lining (slot 2 on Avatar_Head!)
    mat_conjunctiva, nt, bsdf = get_or_clear_mat("Avatar_Conjunctiva_Mat")
    bsdf.inputs["Base Color"].default_value = (0.56, 0.31, 0.29, 1.0)
    bsdf.inputs["Roughness"].default_value = 0.28
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.42
    if "Subsurface Weight" in bsdf.inputs:
        bsdf.inputs["Subsurface Weight"].default_value = 0.28
        bsdf.inputs["Subsurface Scale"].default_value = 0.004

    mat_tear, nt, bsdf = get_or_clear_mat("Avatar_TearLine_Mat")
    bsdf.inputs["Base Color"].default_value = (0.88, 0.76, 0.74, 1.0)
    bsdf.inputs["Roughness"].default_value = 0.20
    bsdf.inputs["Alpha"].default_value = 0.07
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.35
    if hasattr(mat_tear, "blend_method"):
        try:
            mat_tear.blend_method = 'BLEND'
        except Exception:
            pass

    # Garment materials: a neutral tiling fabric texture multiplied by a tint. The tint is exported as the
    # material's base colour factor, which is what the web app's garment colour picker replaces.
    def build_fabric_mat(mat_name, tint, images=None, roughness=0.88, normal_strength=0.55, sheen=0.0, metallic=0.0, coat=0.0):
        mat, nt, bsdf = get_or_clear_mat(mat_name)
        if images is None:
            bsdf.inputs["Base Color"].default_value = (*tint, 1.0)
        else:
            img_albedo, img_normal = images
            tex = nt.nodes.new("ShaderNodeTexImage")
            tex.image = img_albedo
            tex.location = (-570, 240)
            mix = nt.nodes.new("ShaderNodeMix")
            mix.data_type = 'RGBA'
            mix.blend_type = 'MULTIPLY'
            mix.location = (-320, 240)
            mix.inputs[0].default_value = 1.0
            mix.inputs[7].default_value = (*tint, 1.0)
            nt.links.new(tex.outputs["Color"], mix.inputs[6])
            nt.links.new(mix.outputs[2], bsdf.inputs["Base Color"])
            tex_n = nt.nodes.new("ShaderNodeTexImage")
            tex_n.image = img_normal
            tex_n.location = (-320, -200)
            n_map = nt.nodes.new("ShaderNodeNormalMap")
            n_map.location = (-20, -200)
            n_map.inputs["Strength"].default_value = normal_strength
            nt.links.new(tex_n.outputs["Color"], n_map.inputs["Color"])
            nt.links.new(n_map.outputs["Normal"], bsdf.inputs["Normal"])
        bsdf.inputs["Roughness"].default_value = roughness
        bsdf.inputs["Metallic"].default_value = metallic
        if sheen and "Sheen Weight" in bsdf.inputs:
            bsdf.inputs["Sheen Weight"].default_value = sheen
            bsdf.inputs["Sheen Roughness"].default_value = 0.62
        if coat and "Coat Weight" in bsdf.inputs:
            bsdf.inputs["Coat Weight"].default_value = coat
            bsdf.inputs["Coat Roughness"].default_value = 0.30
        return mat

    garment_mats = {
        "knit":    build_fabric_mat("Avatar_Garment_Knit_Mat",    (0.084, 0.102, 0.137), (img_garm_col, img_garm_nrm), sheen=0.42),
        "cotton":  build_fabric_mat("Avatar_Garment_Cotton_Mat",  (0.78, 0.78, 0.76), fabric_imgs["cotton"], roughness=0.90, normal_strength=0.35, sheen=0.25),
        "fleece":  build_fabric_mat("Avatar_Garment_Fleece_Mat",  (0.29, 0.31, 0.34), fabric_imgs["fleece"], roughness=0.95, normal_strength=0.60, sheen=0.55),
        "leather": build_fabric_mat("Avatar_Garment_Leather_Mat", (0.030, 0.028, 0.027), fabric_imgs["leather"], roughness=0.46, normal_strength=0.50, coat=0.25),
        # Fixed-colour extras: the T-shirt under the jacket, zip tape, hoodie drawstrings
        "inner":   build_fabric_mat("Avatar_Garment_Inner_Mat",   (0.80, 0.80, 0.78), fabric_imgs["cotton"], roughness=0.90, normal_strength=0.35),
        "zip":     build_fabric_mat("Avatar_Garment_Zip_Mat",     (0.62, 0.62, 0.64), roughness=0.34, metallic=1.0),
        "cord":    build_fabric_mat("Avatar_Garment_Cord_Mat",    (0.82, 0.81, 0.78), roughness=0.85),
    }
    # garment key -> materials by slot
    garment_slots = {
        "sweater": ("knit",), "tee": ("cotton",), "turtleneck": ("knit",),
        "hoodie": ("fleece", "cord"), "leather": ("leather", "inner", "zip"),
    }

    # Assign materials to all avatar objects
    def set_mat(obj_name, mat, slot=0):
        obj = bpy.data.objects.get(obj_name)
        if not obj or obj.type != 'MESH':
            return
        while len(obj.data.materials) <= slot:
            obj.data.materials.append(None)
        obj.data.materials[slot] = mat

    set_mat("Avatar_Head", mat_skin, 0)
    set_mat("Avatar_Head", mat_oral, 1)
    set_mat("Avatar_Head", mat_conjunctiva, 2)
    set_mat("Avatar_Ear_L", mat_ear)
    set_mat("Avatar_Ear_R", mat_ear)
    set_mat("Avatar_Eye_L", mat_eye)
    set_mat("Avatar_Eye_R", mat_eye)
    set_mat("Avatar_Cornea_L", mat_cornea)
    set_mat("Avatar_Cornea_R", mat_cornea)
    set_mat("Avatar_Teeth_Upper", mat_teeth, 0)
    set_mat("Avatar_Teeth_Upper", mat_gums, 1)
    set_mat("Avatar_Teeth_Lower", mat_teeth, 0)
    set_mat("Avatar_Teeth_Lower", mat_gums, 1)
    set_mat("Avatar_Tongue", mat_tongue)
    set_mat("Avatar_Eyebrows", mat_brow)
    set_mat("Avatar_Eyelashes", mat_lash)
    set_mat("Avatar_Caruncles", mat_caruncle)
    set_mat("Avatar_TearLine", mat_tear)
    set_mat("FacialHair_Beard_Trimmed", mat_beard)
    set_mat("FacialHair_Beard_Goatee",  mat_beard)
    set_mat("FacialHair_Beard_Stubble", mat_stubble)
    for h_name in ana.HAIR_OBJECT_NAMES:
        set_mat(h_name, mat_hair, 0)
        set_mat(h_name, mat_scalp, 1)
    for g_key, slot_mats in garment_slots.items():
        for slot, mat_key in enumerate(slot_mats):
            set_mat(ana.GARMENT_STYLES[g_key], garment_mats[mat_key], slot)

    print(f"Generated 2K PBR textures & materials (skin={skin_tone}, eyes={eye_color}, hair={hair_color})")


if __name__ == "__main__":
    build_and_assign_materials()
