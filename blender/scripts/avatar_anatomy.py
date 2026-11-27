"""
Shared craniofacial anatomy parameters and surface math for the realistic
3D talking-head avatar (refined attractive feminine default proportions,
with morphs for masculine, neutral, and custom facial structure).

Coordinate system (Blender standard, glTF-compatible):
  +X = avatar's left (viewer's right)
  -X = avatar's right (viewer's left)
  -Y = front of face (facing camera)
  +Y = back of head
  +Z = up
Units: meters (real-world adult human scale).
"""
import math
import os
import numpy as np

# ---------------------------------------------------------------------------
# Core Craniofacial Landmarks (meters) — Classical Natural Adult Proportions
# ---------------------------------------------------------------------------
EYE_CENTER_X = 0.0302      # Interpupillary distance = 60.4 mm (classic 1-eye intercanthal harmony)
EYE_CENTER_Y = -0.0626     # Seated naturally INSIDE the bony orbit behind supraorbital rim & cheek (ZERO frog-eye bulge!)
EYE_CENTER_Z = 0.0205      # Eye horizontal midline
EYE_RADIUS   = 0.0124      # 24.8 mm realistic adult eyeball diameter (snug anatomical socket fit!)

# Palpebral fissure (27.6 mm anatomical almond eyes hugging the sclera tightly with zero corner void!)
EYE_INNER_X  = 0.0164      # Medial canthus X (lacrimal lake completely filled by caruncle + plica semilunaris)
EYE_OUTER_X  = 0.0440      # Lateral canthus X (wraps tightly around lateral sclera + conjunctival fold)
EYE_INNER_Z  = 0.0196      # Medial canthus Z
EYE_OUTER_Z  = 0.0218      # Natural subtle positive almond canthal tilt (+2.2 mm — graceful, never extreme!)

# Classic refined natural nose (soft bridge width, gentle nasion saddle, naturally angled nostrils)
NASION_Z     = 0.0225
NOSE_TIP_Z   = -0.0108     # Balanced classic nasal length (1/3 facial third — never overly upturned!)
NOSE_BASE_Z  = -0.0168
NOSE_WING_X  = 0.0138      # Natural 27.6 mm nasal width

# Balanced sculpted natural lips (classic 1 : 1.30 upper-to-lower ratio, aligned with Ricketts E-line!)
MOUTH_Z      = -0.0365     # Stomion
MOUTH_HALF_W = 0.0230      # 46.0 mm natural mouth width
UPPER_LIP_Z  = -0.0302
LOWER_LIP_Z  = -0.0446

# Jaw & TMJ pivot — classical rounded chin & graceful oval mandibular curve
TMJ_Y        = -0.0080
TMJ_Z        = 0.0070
CHIN_Z       = -0.0772
NECK_TOP_Z   = -0.0825
NECK_BASE_Z  = -0.1460
BUST_BOT_Z   = -0.2150

# Head crown (authentic adult human vertical proportions matching MakeHuman IPD-scaled cranium!)
HEAD_TOP_Z   = 0.1295

# Baked reference-derived reshape field over the (theta, v) surface domain (see build_reshape_map.py)
RESHAPE_MAP_PATH = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "data", "head_reshape.npz"))
_RESHAPE_MAP = None  # lazily loaded: ndarray (rows, cols, 3), or False when absent / disabled
_MASCULINE_FIELD = None  # lazily loaded: (delta, weight, surface grid), or False when absent / disabled


def smoothstep(edge0, edge1, x):
    t = np.clip((x - edge0) / (edge1 - edge0 + 1e-12), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def gauss(x, mu, sigma):
    d = (x - mu) / (sigma + 1e-12)
    return np.exp(-0.5 * d * d)


def gauss2(x, y, mx, my, sx, sy):
    dx = (x - mx) / (sx + 1e-12)
    dy = (y - my) / (sy + 1e-12)
    return np.exp(-0.5 * (dx * dx + dy * dy))


def eye_aperture_bounds(abs_x):
    """
    Return (z_upper, z_lower, valid) for natural, relaxed, soulful almond eyes:
    the upper eyelid gently overlaps the top ~18% of the iris (eliminates startled
    wide-eyed look!) while the lower lid softly kisses the bottom of the iris.
    """
    t = np.clip((abs_x - EYE_INNER_X) / (EYE_OUTER_X - EYE_INNER_X), 0.0, 1.0)
    z_mid = EYE_INNER_Z * (1.0 - t) + EYE_OUTER_Z * t
    upper_arch = np.maximum(np.sin(np.pi * (t ** 0.84)), 0.0) ** 0.82
    lower_arch = np.maximum(np.sin(np.pi * (t ** 1.12)), 0.0) ** 0.84
    z_up = z_mid + 0.0061 * upper_arch
    z_lo = z_mid - 0.0049 * lower_arch
    valid = (abs_x >= EYE_INNER_X) & (abs_x <= EYE_OUTER_X)
    return z_up, z_lo, valid


def mouth_lip_bounds(abs_x):
    """
    Return (z_upper_vermilion, z_stomion, z_lower_vermilion) at horizontal |x|.
    Natural organically tapered lips with gentle Cupid's bow, relaxed neutral corners,
    and classic 1 : 1.35 upper-to-lower proportion.
    """
    t = np.clip(abs_x / MOUTH_HALF_W, 0.0, 1.0)
    z_line = MOUTH_Z - 0.0003 * gauss(abs_x, 0.0, 0.0055) + 0.0005 * (t ** 2.0)
    cupid_peaks = 0.0012 * gauss(abs_x, 0.0046, 0.0036) - 0.00065 * gauss(abs_x, 0.0, 0.0024)
    cos_t = np.maximum(np.cos(0.5 * np.pi * t), 0.0)
    upper_env = cos_t ** 1.02
    lower_env = cos_t ** 1.12
    z_up = z_line + 0.0054 * upper_env + cupid_peaks * ((1.0 - t) ** 1.2)
    z_lo = z_line - 0.0073 * lower_env
    return z_up, z_line, z_lo


def reshape_delta(theta, v_param):
    """
    Bilinear lookup of the baked reshape field (metres) at surface parameters (theta, v).
    The field lives in the surface's own parameter domain, so the mesh, every UV-registered
    texture and all surface-following parts pick up the same form. Returns zeros when no
    map has been baked (see build_reshape_map.py) or AVATAR_RESHAPE=0.
    """
    global _RESHAPE_MAP
    theta = np.asarray(theta, dtype=np.float64)
    v = np.asarray(v_param, dtype=np.float64)
    if _RESHAPE_MAP is None:
        _RESHAPE_MAP = False
        if os.environ.get("AVATAR_RESHAPE", "1") != "0" and os.path.isfile(RESHAPE_MAP_PATH):
            _RESHAPE_MAP = np.load(RESHAPE_MAP_PATH)["delta"].astype(np.float64)
    if _RESHAPE_MAP is False:
        zero = np.zeros(np.broadcast(theta, v).shape)
        return zero, zero, zero
    rows, cols, _ = _RESHAPE_MAP.shape
    # Columns span theta in [-pi, pi) and wrap around; rows span v in [0, 1]
    fc = (theta + np.pi) / (2.0 * np.pi) * cols
    c0 = np.floor(fc).astype(np.int64)
    tc = fc - c0
    c0 %= cols
    c1 = (c0 + 1) % cols
    fr = np.clip(v, 0.0, 1.0) * (rows - 1)
    r0 = np.minimum(np.floor(fr).astype(np.int64), rows - 2)
    tr = fr - r0
    r1 = r0 + 1
    m = _RESHAPE_MAP
    out = []
    for k in range(3):
        top = m[r0, c0, k] * (1.0 - tc) + m[r0, c1, k] * tc
        bot = m[r1, c0, k] * (1.0 - tc) + m[r1, c1, k] * tc
        out.append(top * (1.0 - tr) + bot * tr)
    return out[0], out[1], out[2]


def reference_masculine_delta(pts):
    """
    Reference-derived masculine form at 3D points on or near the (reshaped) skin.
    Returns (delta (N, 3) in metres, weight (N,) in 0..1), or None when no map has been baked.
    `delta` already fades out with `weight`; callers blend their own shape by (1 - weight).
    """
    global _MASCULINE_FIELD
    if _MASCULINE_FIELD is None:
        _MASCULINE_FIELD = False
        if os.environ.get("AVATAR_RESHAPE", "1") != "0" and os.path.isfile(RESHAPE_MAP_PATH):
            data = np.load(RESHAPE_MAP_PATH)
            if "masculine_delta" in data:
                delta = data["masculine_delta"].astype(np.float64)
                rows, cols, _ = delta.shape
                theta = -np.pi + 2.0 * np.pi * np.arange(cols) / cols
                th, vv = np.meshgrid(theta, np.linspace(0.0, 1.0, rows))
                gx, gy, gz = evaluate_head_surface(th, vv)
                _MASCULINE_FIELD = (delta, data["masculine_weight"].astype(np.float64), np.stack([gx, gy, gz], axis=-1))
    if _MASCULINE_FIELD is False:
        return None
    delta, weight, grid = _MASCULINE_FIELD
    rows, cols, _ = delta.shape
    pts = np.asarray(pts, dtype=np.float64)

    # Coarse guess of the surface parameters from height and angle around the head's axis...
    row_z = grid[..., 2].mean(axis=1)
    order = np.argsort(row_z)
    axis_y = 0.5 * (grid[:, cols // 2, 1] + grid[:, 0, 1])  # midway between front (theta 0) and back (theta -pi)
    r_guess = np.interp(pts[:, 2], row_z[order], order.astype(np.float64))
    y_c = np.interp(pts[:, 2], row_z[order], axis_y[order])
    c_guess = (np.arctan2(pts[:, 0], -(pts[:, 1] - y_c)) + np.pi) / (2.0 * np.pi) * cols

    # ...then the truly nearest surface sample within a small window around it
    reach = 8
    offs = np.arange(-reach, reach + 1)
    out_delta = np.zeros((len(pts), 3))
    out_weight = np.zeros(len(pts))
    for start in range(0, len(pts), 4096):
        sl = slice(start, start + 4096)
        rr = np.clip(np.rint(r_guess[sl]).astype(np.int64)[:, None] + offs[None, :], 0, rows - 1)
        cc = (np.rint(c_guess[sl]).astype(np.int64)[:, None] + offs[None, :]) % cols
        cand = grid[rr[:, :, None], cc[:, None, :]]                      # (n, 2*reach+1, 2*reach+1, 3)
        dist = np.linalg.norm(cand - pts[sl][:, None, None, :], axis=-1).reshape(len(rr), -1)
        best = np.argmin(dist, axis=1)
        bi, bj = np.unravel_index(best, (len(offs), len(offs)))
        br = rr[np.arange(len(rr)), bi]
        bc = cc[np.arange(len(cc)), bj]
        # Points away from the skin (hair, garment) are left alone
        near = smoothstep(0.015, 0.006, dist[np.arange(len(rr)), best])
        out_delta[sl] = delta[br, bc] * near[:, None]
        out_weight[sl] = weight[br, bc] * near
    return out_delta, out_weight


def reshape_midline_shift(z_lo, z_hi):
    """Mean front-to-back move (metres, +Y = backward) the reshape gives the front midline between two heights."""
    v = np.linspace(0.0, 1.0, 4000)
    zero = np.zeros_like(v)
    _, y0, z0 = evaluate_head_surface(zero, v, reshape=False)
    _, y1, _ = evaluate_head_surface(zero, v, reshape=True)
    band = (z0 >= z_lo) & (z0 <= z_hi)
    return float(np.mean(y1[band] - y0[band])) if np.any(band) else 0.0


def evaluate_head_surface(theta, v_param, reshape=True):
    """
    Vectorized parametric surface evaluator for an attractive adult female
    head, slender neck, and upper bust.
    reshape=False returns the purely analytic surface (used to bake the reshape map itself).
    """
    theta = np.asarray(theta, dtype=np.float64)
    v = np.asarray(v_param, dtype=np.float64)

    # 1. Vertical Z profile with dense sampling across chin, submental shelf & facial features
    knots_v = np.array([0.00, 0.12, 0.22, 0.30, 0.38, 0.50, 0.64, 0.79, 0.90, 1.00])
    knots_z = np.array([BUST_BOT_Z, NECK_BASE_Z, -0.090, -0.072, -0.048, -0.014, 0.021, 0.066, 0.106, HEAD_TOP_Z])
    Z = np.interp(v, knots_v, knots_z)

    s_th = np.sin(theta)
    c_th = np.cos(theta)
    abs_th = np.abs(theta)

    # Smooth natural anatomical cranial dome (upright frontal bone curving cleanly at Z=0.062, fuller occiput!)
    dome_z0 = 0.036 + 0.026 * smoothstep(1.32, 0.28, abs_th)
    dome_t = np.clip((Z - dome_z0) / (HEAD_TOP_Z - dome_z0), 0.0, 1.0)
    dome_r = np.sqrt(np.clip(1.0 - (dome_t ** 2.08), 0.0, 1.0))
    crown_scale = np.where(Z > dome_z0, dome_r, 1.0)

    # 2. Anthropometric Classical Human Cranium & Oval Face (parietal bosses, temporal planes, bizygomatic -> gonion -> chin!)
    parietal_full = 0.0032 * gauss(Z, 0.054, 0.028) * smoothstep(0.75, 1.85, abs_th) * smoothstep(2.90, 2.05, abs_th)
    temple_plane  = 0.0028 * gauss(Z, 0.046, 0.021) * (np.abs(s_th) ** 2) * smoothstep(0.45, 0.96, abs_th) * smoothstep(1.68, 1.18, abs_th)
    temp_crest    = 0.0012 * gauss(Z, 0.068, 0.009) * smoothstep(0.45, 0.88, abs_th) * smoothstep(1.55, 1.05, abs_th)
    rx_head = 0.0685 * crown_scale + parietal_full - temple_plane + temp_crest

    # Exact anthropometric oval lower-face taper (full elliptical curve across front & lateral jaw -> ZERO angular corner!):
    # Z=+0.006 -> 68.5mm | Z=-0.020 -> 65.1mm | Z=-0.040 -> 58.8mm | Z=-0.054 (gonion) -> 52.0mm | Z=-0.066 -> 43.8mm | Z=-0.076 -> 34.2mm
    t_oval = np.clip((0.006 - Z) / 0.090, 0.0, 1.0)
    oval_scale = np.sqrt(np.clip(1.0 - 0.88 * (t_oval ** 1.80), 0.10, 1.0))
    jaw_blend = smoothstep(2.55, 1.48, abs_th)
    rx_head = np.maximum(rx_head * (1.0 - (1.0 - oval_scale) * jaw_blend), 0.001)

    # Front depth (-Y): strong upright forehead -> balanced midface -> smooth graceful feminine chin
    ry_front_head = (
        0.0862 * crown_scale
        - 0.0008 * smoothstep(0.068, 0.110, Z)
        - 0.0026 * smoothstep(-0.024, -0.062, Z)
        - 0.0052 * smoothstep(-0.064, -0.084, Z)
    )
    # Natural anatomical occiput (fuller rounded occipital bone curving smoothly into nuchal plane — zero notch!)
    occiput_curve = 0.0072 * gauss(Z, 0.032, 0.032) + 0.0038 * gauss(Z, -0.010, 0.022)
    ry_back_head = (
        (0.0975 + occiput_curve) * crown_scale
        - 0.036 * smoothstep(0.006, -0.058, Z)
        - 0.012 * smoothstep(-0.048, -0.084, Z)
    )

    # Realistic adult human cervical column (natural width ~94mm, gentle cervical lordosis, zero giraffe/hourglass pinch!)
    neck_t = np.clip((Z - NECK_BASE_Z) / (NECK_TOP_Z - NECK_BASE_Z), 0.0, 1.0)
    # Subtle anterior inclination from C7/thoracic inlet up toward skull base
    y_neck_center = 0.020 - 0.0055 * neck_t
    rx_neck = 0.0468 - 0.0014 * np.sin(np.pi * neck_t) + 0.0115 * ((1.0 - neck_t) ** 1.75)
    ry_neck_f = 0.0462 + 0.0055 * (1.0 - neck_t)
    ry_neck_b = 0.0518 + 0.0078 * (1.0 - neck_t)

    # Natural anatomical trapezius-to-shoulder & upper bust transition (no sudden 90° pipe-to-plank step!)
    bust_t = smoothstep(-0.120, BUST_BOT_Z, Z)
    bust_flare = bust_t ** 0.76
    rx_bust = rx_neck + 0.116 * bust_flare
    ry_bust_f = ry_neck_f + 0.036 * (bust_t ** 0.88)
    ry_bust_b = ry_neck_b + 0.028 * (bust_t ** 0.88)
    y_bust_center = y_neck_center - 0.0025 * bust_t

    # Defined anatomical mandibular border from chin menton (-0.0780) -> mandibular body -> gonion (-0.0515) -> mastoid/nape (-0.0380)!
    u_jaw = np.clip(abs_th / 1.50, 0.0, 1.0)
    jaw_front_z = -0.0780 + 0.0265 * (u_jaw ** 1.58)
    nape_blend = smoothstep(1.46, 2.30, abs_th)
    jawline_z = jaw_front_z * (1.0 - nape_blend) + (-0.0380) * nape_blend
    # Crisp yet smooth chin-to-suprahyoid & jawline-to-neck transition (clearly separates mandible from neck!)
    trans_w = 0.0115 * smoothstep(1.15, 0.15, abs_th) + 0.0210 * smoothstep(0.30, 1.95, abs_th)
    head_mask = smoothstep(jawline_z - trans_w, jawline_z + trans_w * 0.78, Z)

    rx_body   = rx_neck   * (1.0 - bust_t) + rx_bust   * bust_t
    ry_body_f = ry_neck_f * (1.0 - bust_t) + ry_bust_f * bust_t
    ry_body_b = ry_neck_b * (1.0 - bust_t) + ry_bust_b * bust_t
    y_body_c  = y_neck_center * (1.0 - bust_t) + y_bust_center * bust_t
    y_head_c  = 0.008 * smoothstep(-0.02, 0.085, Z)

    Rx   = rx_body   * (1.0 - head_mask) + rx_head * head_mask
    Ry_f = ry_body_f * (1.0 - head_mask) + ry_front_head * head_mask
    Ry_b = ry_body_b * (1.0 - head_mask) + ry_back_head * head_mask
    Y_c  = y_body_c  * (1.0 - head_mask) + y_head_c * head_mask

    front_side = smoothstep(-0.25, 0.25, c_th)
    Ry = Ry_b * (1.0 - front_side) + Ry_f * front_side

    X = Rx * s_th
    Y = Y_c - Ry * c_th

    # 3. Sculpted Attractive Feminine 3D Facial Anatomy
    abs_x = np.abs(X)
    is_front = smoothstep(1.55, 0.45, abs_th) * head_mask
    dX = np.zeros_like(X)
    dY = np.zeros_like(Y)
    dZ = np.zeros_like(Z)

    # --- 3A. Natural Frontal Bone, Frontal Eminences, Glabella, Supraorbital & Lateral Orbital Rim ---
    dY -= 0.0048 * gauss2(abs_x, Z, 0.0, 0.058, 0.042, 0.028) * is_front
    # Paired subtle frontal eminences (gives real human forehead planes instead of an egg dome!)
    frontal_em = gauss2(abs_x, Z, 0.026, 0.068, 0.017, 0.016) * is_front
    supraglab  = gauss2(abs_x, Z, 0.0,   0.049, 0.028, 0.0075) * is_front
    glabella   = gauss2(abs_x, Z, 0.0,   0.0365, 0.013, 0.0075) * is_front
    brow_z = 0.0395 + 0.0048 * gauss(abs_x, 0.034, 0.015) - 0.0024 * smoothstep(0.038, 0.055, abs_x)
    brow_arch = gauss(Z, brow_z, 0.0085) * smoothstep(0.058, 0.042, abs_x) * smoothstep(0.008, 0.018, abs_x)
    lat_orbit_rim = gauss2(abs_x, Z, 0.0485, 0.0225, 0.0075, 0.0115) * is_front
    dY -= (0.0024 * frontal_em + 0.0018 * glabella + 0.0034 * brow_arch + 0.0022 * lat_orbit_rim) * is_front
    dY += 0.0009 * supraglab
    dX += np.sign(X) * 0.0014 * lat_orbit_rim

    # --- 3B. True Recessed Bony Orbital Sockets (Eyeballs sit naturally INSIDE orbit, ZERO frog-eye bulge!) ---
    orbit_d = np.sqrt(((abs_x - EYE_CENTER_X) / 0.0215) ** 2 + ((Z - EYE_CENTER_Z) / 0.0142) ** 2)
    orbit_hollow = np.exp(-0.5 * (orbit_d ** 2.1))
    dY += 0.0076 * orbit_hollow * is_front
    dY += 0.0026 * gauss2(abs_x, Z, 0.0148, 0.0195, 0.0058, 0.0072) * is_front

    # --- 3C. Sculpted Upper & Lower Eyelids + Soft Supratarsal Fold ---
    z_up_lid, z_lo_lid, _ = eye_aperture_bounds(np.clip(abs_x, EYE_INNER_X, EYE_OUTER_X))
    lid_x_env = smoothstep(EYE_INNER_X - 0.005, EYE_INNER_X + 0.003, abs_x) * smoothstep(EYE_OUTER_X + 0.006, EYE_OUTER_X - 0.003, abs_x)

    upper_lid_bulge = gauss(Z, z_up_lid + 0.0026, 0.0028) * lid_x_env
    upper_lid_crease = gauss(Z, z_up_lid + 0.0058, 0.0017) * lid_x_env
    lower_lid_bulge = gauss(Z, z_lo_lid - 0.0020, 0.0024) * lid_x_env

    dY -= 0.0036 * upper_lid_bulge * is_front
    dY += 0.0020 * upper_lid_crease * is_front
    dY -= 0.0019 * lower_lid_bulge * is_front

    # --- 3D. Natural Balanced Cheekbones, Continuous Zygomatic Arch & Clean Buccal Plane ---
    malar = gauss2(abs_x, Z, 0.0385, 0.0045, 0.020, 0.0155)
    zyg_arch = gauss2(abs_x, Z, 0.054, 0.0095, 0.017, 0.0105) * smoothstep(1.62, 0.72, abs_th) * head_mask
    dY -= (0.0070 * malar + 0.0024 * zyg_arch) * is_front
    dX += np.sign(X) * (0.0034 * gauss2(abs_x, Z, 0.049, 0.008, 0.017, 0.015) + 0.0024 * zyg_arch) * smoothstep(1.65, 0.55, abs_th) * head_mask
    tear_trough_rest = gauss2(abs_x, Z, 0.026, 0.0080, 0.013, 0.0042) * is_front
    dY += 0.0005 * tear_trough_rest
    cheek_sub = gauss2(abs_x, Z, 0.042, -0.030, 0.016, 0.017)
    modiolus  = gauss2(abs_x, Z, MOUTH_HALF_W + 0.0075, MOUTH_Z + 0.0015, 0.0075, 0.0085)
    nl_x_rest = 0.0165 + 0.44 * np.clip(-0.012 - Z, 0.0, 0.030)
    nl_soft = gauss(abs_x, nl_x_rest + 0.0045, 0.0065) * smoothstep(-0.009, -0.017, Z) * smoothstep(-0.040, -0.026, Z) * is_front
    dY += 0.0022 * cheek_sub * is_front
    dX -= np.sign(X) * 0.0020 * cheek_sub * is_front
    dY -= (0.0010 * modiolus + 0.0008 * nl_soft) * is_front

    # --- 3E. Classical Natural Human Nose (Gentle Nasion Saddle, Soft Bridge Width, Naturally Angled Nostrils!) ---
    # Subtle anatomical nasion indentation right between eyes (eliminates straight Na'vi forehead-to-nose ramp!)
    nasion_dip = gauss2(abs_x, Z, 0.0, NASION_Z + 0.0010, 0.0085, 0.0055) * is_front
    dY += 0.0020 * nasion_dip

    nose_z_t = np.clip((NASION_Z - Z) / (NASION_Z - NOSE_TIP_Z), 0.0, 1.0)
    bridge_w = 0.0044 + 0.0014 * nose_z_t
    bridge_profile = (
        smoothstep(NASION_Z + 0.004, NASION_Z - 0.003, Z)
        * smoothstep(NOSE_BASE_Z - 0.003, NOSE_TIP_Z - 0.001, Z)
    )
    dorsal_scoop = 0.0007 * gauss(nose_z_t, 0.42, 0.26)
    bridge_height = np.maximum(0.0016 + 0.0088 * (nose_z_t ** 1.18) - dorsal_scoop, 0.0) * bridge_profile
    bridge_lat = np.exp(-0.5 * ((abs_x / bridge_w) ** 2.1))
    sidewall_lat = np.exp(-0.5 * ((abs_x / (bridge_w * 1.90)) ** 2.0))
    dY -= (0.64 * bridge_height * bridge_lat + 0.36 * bridge_height * sidewall_lat) * is_front

    # Softly rounded natural nasal tip (balanced projection — zero sharp Pinocchio beak!) & gentle infratip
    nose_tip = gauss2(abs_x, Z, 0.0, NOSE_TIP_Z, 0.0064, 0.0056)
    dY -= 0.0032 * nose_tip * is_front
    dZ += 0.0002 * nose_tip * is_front
    infratip = gauss2(abs_x, Z, 0.0, -0.0138, 0.0048, 0.0032)
    dY -= 0.0022 * infratip * is_front

    # Defined columella separating the two real carved 3D nostrils
    columella = gauss2(abs_x, Z, 0.0, -0.0162, 0.0022, 0.0032)
    dY -= 0.0031 * columella * is_front

    # Natural sculpted alar wings curving smoothly around the real 3D nostril openings
    ala_wing = gauss2(abs_x, Z, 0.0108, -0.0148, 0.0042, 0.0038)
    dY -= 0.0050 * ala_wing * is_front
    dX += np.sign(X) * 0.0018 * ala_wing * is_front
    alar_groove = gauss2(abs_x, Z, 0.0150, -0.0138, 0.0024, 0.0042)
    dY += 0.0020 * alar_groove * is_front

    # Gentle nostril-floor dip right where the real 3D nostril opening & nasal cavity are carved
    nar_dx = (abs_x - 0.0057) * 0.88 + (Z + 0.0172) * 0.47
    nar_dz = -(abs_x - 0.0057) * 0.47 + (Z + 0.0172) * 0.88
    nostril = np.exp(-0.5 * ((nar_dx / 0.0028) ** 2 + (nar_dz / 0.0018) ** 2))
    dY += 0.0024 * nostril * is_front
    dZ += 0.0020 * nostril * is_front

    # --- 3F. Classical Harmonious Sculpted Lips (Restrained Muzzle -> Harmonizes with Chin!) ---
    muzzle = gauss2(abs_x, Z, 0.0, -0.0365, 0.027, 0.018)
    dY -= 0.0022 * muzzle * is_front

    philtrum_z = smoothstep(-0.017, -0.021, Z) * smoothstep(-0.0315, -0.0275, Z)
    dY += 0.0014 * gauss(abs_x, 0.0, 0.0024) * philtrum_z * is_front
    dY -= 0.0010 * gauss(abs_x, 0.0044, 0.0020) * philtrum_z * is_front

    z_lip_u, z_lip_m, z_lip_l = mouth_lip_bounds(abs_x)
    lip_x_mask = smoothstep(MOUTH_HALF_W + 0.0015, MOUTH_HALF_W - 0.0050, abs_x)

    u_mid = 0.5 * (z_lip_u + z_lip_m)
    u_half = np.maximum(0.5 * (z_lip_u - z_lip_m), 0.0014)
    upper_lip_shape = np.exp(-0.5 * (((Z - u_mid) / (u_half * 0.86)) ** 2)) * lip_x_mask
    upper_white_roll = gauss(Z, z_lip_u, 0.0013) * smoothstep(0.014, 0.004, abs_x) * lip_x_mask

    l_mid = 0.5 * (z_lip_m + z_lip_l)
    l_half = np.maximum(0.5 * (z_lip_m - z_lip_l), 0.0014)
    lower_lip_shape = np.exp(-0.5 * (((Z - l_mid) / (l_half * 0.88)) ** 2)) * lip_x_mask

    lip_seam = gauss(Z, z_lip_m, 0.0013) * lip_x_mask
    corner_tuck = gauss2(abs_x, Z, MOUTH_HALF_W + 0.0008, MOUTH_Z + 0.0004, 0.0045, 0.0042)
    upper_tubercle = gauss2(abs_x, Z, 0.0, u_mid - 0.0005, 0.0046, 0.0025) * lip_x_mask
    lower_pillows  = gauss2(abs_x, Z, 0.0060, l_mid, 0.0058, 0.0032) * lip_x_mask
    lower_c_dip    = gauss2(abs_x, Z, 0.0, l_mid + 0.0004, 0.0022, 0.0026) * lip_x_mask

    # Sculpted 3D natural lip fullness: upper lip slightly proud of lower lip, soft relaxed corners, clean stomion seal
    dY -= (0.0046 * upper_lip_shape + 0.0009 * upper_tubercle) * is_front
    dY -= 0.0005 * upper_white_roll * is_front
    dY -= (0.0041 * lower_lip_shape + 0.0009 * lower_pillows - 0.0003 * lower_c_dip) * is_front
    dY += 0.0018 * lip_seam * is_front
    dY += 0.0011 * corner_tuck * is_front

    # --- 3G. Graceful Mentolabial Curve & Delicate Naturally Proportioned Feminine Chin ---
    # Natural soft mentolabial sulcus right below lower lip
    mentolabial = gauss2(abs_x, Z, 0.0, -0.0545, 0.0155, 0.0052)
    dY += 0.0030 * mentolabial * is_front

    # Restrained, softly rounded mental protuberance (~3-4mm behind lower lip -> graceful feminine profile!)
    chin_pad = gauss2(abs_x, Z, 0.0, -0.0685, 0.0160, 0.0092)
    dY -= 0.0040 * chin_pad * is_front

    # Defined anatomical mandibular border, subtle gonial angle, ascending ramus & submandibular shadow!
    mand_border_z = -0.0772 + 0.0260 * (np.clip(abs_th / 1.48, 0.0, 1.0) ** 1.62)
    mand_ridge = gauss(Z, mand_border_z, 0.0105) * smoothstep(0.18, 0.58, abs_th) * smoothstep(1.68, 1.32, abs_th) * head_mask
    submand_tuck = gauss(Z, mand_border_z - 0.0115, 0.0085) * smoothstep(0.22, 0.65, abs_th) * smoothstep(1.62, 1.25, abs_th)
    gonion = gauss2(abs_x, Z, 0.049, -0.0515, 0.014, 0.013) * smoothstep(0.90, 1.32, abs_th) * smoothstep(1.88, 1.46, abs_th)
    ramus = gauss(abs_th, 1.40, 0.16) * smoothstep(-0.054, -0.038, Z) * smoothstep(-0.002, -0.018, Z) * head_mask
    mastoid = gauss2(Z, abs_th, -0.032, 1.84, 0.015, 0.20) * head_mask
    dX += np.sign(X) * (0.0020 * mand_ridge + 0.0020 * gonion + 0.0016 * ramus + 0.0022 * mastoid)
    dY -= (0.0016 * mand_ridge + 0.0014 * gonion) * np.maximum(c_th, 0.0)
    dX -= np.sign(X) * 0.0015 * submand_tuck
    dY += 0.0020 * submand_tuck * np.maximum(c_th, 0.0)

    # Recessed cranial auditory-meatus pocket directly behind the ear concha so skull skin NEVER pokes into the ear bowl!
    ear_recess = gauss2(Z, abs_th, 0.006, 1.66, 0.015, 0.24) * head_mask
    dX -= np.sign(X) * 0.0090 * ear_recess

    # --- 3H. Anatomical Neck Structure (Suprahyoid Curve, Larynx/Trachea, Bifurcated SCM, Clavicles & Trapezius) ---
    neck_mask = smoothstep(-0.072, -0.094, Z) * smoothstep(-0.166, -0.130, Z)
    neck_front = smoothstep(1.35, 0.20, abs_th)

    # 1. Natural suprahyoid cervicomental plane (smooth upward-backward slope from menton to hyoid, zero harsh 90° step!)
    hyoid_plane = gauss2(abs_x, Z, 0.0, -0.090, 0.022, 0.011) * neck_front
    dY -= 0.0022 * hyoid_plane

    # 2. Subtle base anterior laryngeal & tracheal column (refined feminine; masculine morph sculpts full Adam's apple!)
    larynx_base = gauss2(abs_x, Z, 0.0, -0.112, 0.0105, 0.014) * neck_front
    trachea_col = gauss2(abs_x, Z, 0.0, -0.132, 0.0095, 0.014) * neck_front
    dY -= (0.0016 * larynx_base + 0.0013 * trachea_col)

    # 3. Sternocleidomastoid (SCM) muscle belly from mastoid -> sternal manubrium & medial clavicle!
    scm_t = np.clip((-0.068 - Z) / 0.082, 0.0, 1.0)
    scm_th = 1.62 * (1.0 - scm_t) + 0.28 * scm_t
    scm_belly = gauss(abs_th, scm_th, 0.18) * neck_mask
    # Distinct sternal tendon cord anchoring beside the suprasternal notch + lateral clavicular head
    scm_sternal = gauss2(abs_x, Z, 0.015 + 0.011 * (1.0 - scm_t), -0.136, 0.0068, 0.019) * smoothstep(1.0, 0.1, abs_th)
    scm_clav_hd = gauss2(abs_x, Z, 0.038, -0.141, 0.0095, 0.014) * smoothstep(1.2, 0.25, abs_th)
    # Subtle anterior cervical triangle (carotid groove) medial to SCM belly
    carotid_grv = gauss(abs_th, np.maximum(scm_th - 0.30, 0.16), 0.14) * neck_mask * smoothstep(-0.140, -0.108, Z)
    dX += np.sign(X) * (0.0026 * scm_belly + 0.0012 * scm_clav_hd) * np.abs(s_th)
    dY -= (0.0024 * scm_belly + 0.0019 * scm_sternal + 0.0012 * scm_clav_hd) * np.maximum(c_th, 0.0)
    dY += 0.0012 * carotid_grv * np.maximum(c_th, 0.0)

    # 4. Crisp suprasternal (jugular) notch, sculpted S-curved clavicles & recessed supraclavicular hollows
    notch = gauss2(abs_x, Z, 0.0, -0.146, 0.0130, 0.0090) * smoothstep(0.8, 0.0, abs_th)
    dY += 0.0068 * notch

    clav_z = -0.148 + 0.0062 * smoothstep(0.02, 0.12, abs_x)
    clav_ridge = gauss(Z, clav_z, 0.0075) * smoothstep(0.012, 0.028, abs_x) * smoothstep(0.150, 0.102, abs_x) * smoothstep(1.25, 0.2, abs_th)
    dY -= 0.0048 * clav_ridge

    # Recessed supraclavicular fossa directly superior/posterior to the clavicle
    supraclav = gauss(Z, clav_z + 0.0115, 0.0078) * smoothstep(0.024, 0.044, abs_x) * smoothstep(0.118, 0.082, abs_x) * smoothstep(1.45, 0.35, abs_th)
    dY += 0.0036 * supraclav
    dZ -= 0.0014 * supraclav

    # 5. Real anatomical upper trapezius lateral-posterior shoulder slope & posterior nuchal muscles (splenius/semispinalis)!
    trap_slope = smoothstep(-0.090, -0.146, Z) * smoothstep(-0.194, -0.146, Z) * smoothstep(1.05, 1.78, abs_th) * smoothstep(2.85, 1.98, abs_th)
    nuchal_col = smoothstep(-0.035, -0.072, Z) * smoothstep(-0.165, -0.115, Z) * smoothstep(1.95, 2.55, abs_th)
    nuchal_furrow = gauss(abs_th, np.pi, 0.18) * nuchal_col
    dX += np.sign(X) * 0.0076 * trap_slope
    dY += (0.0042 * trap_slope + 0.0040 * nuchal_col - 0.0016 * nuchal_furrow) * np.maximum(-c_th, 0.0)
    dZ += 0.0028 * trap_slope

    chest_full = smoothstep(-0.155, -0.195, Z) * smoothstep(1.3, 0.1, abs_th) * gauss(abs_x, 0.052, 0.060)
    dY -= 0.0050 * chest_full

    X = X + dX
    Y = Y + dY
    Z = Z + dZ

    # Reference-derived facial form (MakeHuman, CC0) layered over the analytic surface
    if reshape:
        rX, rY, rZ = reshape_delta(theta, v)
        X = X + rX
        Y = Y + rY
        Z = Z + rZ

    # 4. Exact Eyeball-Wrapping Lid Safety Envelope
    # Guarantees orbital eyelid skin wraps cleanly ~2.2mm IN FRONT of the spherical eyeball!
    ex = np.where(X >= 0.0, EYE_CENTER_X, -EYE_CENTER_X)
    vx = X - ex
    vy = Y - EYE_CENTER_Y
    vz = Z - EYE_CENTER_Z
    dist_eye = np.sqrt(vx * vx + vy * vy + vz * vz)
    min_skin_r = EYE_RADIUS + 0.0023
    near_eye = (dist_eye < min_skin_r) & (Y < EYE_CENTER_Y + 0.003)
    push_scale = np.where(near_eye, min_skin_r / np.maximum(dist_eye, 1e-6), 1.0)
    X = np.where(near_eye, ex + vx * push_scale, X)
    Y = np.where(near_eye, EYE_CENTER_Y + vy * push_scale, Y)
    Z = np.where(near_eye, EYE_CENTER_Z + vz * push_scale, Z)

    return X, Y, Z


def theta_grid_nonuniform(n_cols=112):
    """
    Generate n_cols symmetric angles in (-pi, pi] with ~2.7x higher angular
    density across the front face so eyes, nose, and lips are silky smooth.
    """
    assert n_cols % 2 == 0
    half = n_cols // 2
    s = np.linspace(0.0, 1.0, half + 1)
    th_pos = np.pi * (0.44 * s + 0.56 * (s ** 1.88))
    th_neg = -th_pos[1:][::-1]
    return np.concatenate([th_neg, th_pos[:-1]])


# Hairstyles: key -> (object name, builder base style, extra on top of that base).
# Every style is one of four card builders ("long", "medium", "short", "slick"), some with an extra
# part added (build_head_mesh._build_hair_cap_and_strands). The base also decides which painted
# hair-root mask and which hairline the style uses.
HAIR_STYLES = {
    "long":     ("Hair_Long_Flowing",   "long",   None),
    "xlong":    ("Hair_Long_Extra",     "long",   "xlong"),
    "medium":   ("Hair_Medium_Layered", "medium", None),
    "bangs":    ("Hair_Medium_Bangs",   "medium", "bangs"),
    "short":    ("Hair_Short_Modern",   "short",  None),
    "slick":    ("Hair_Slick_Back",     "slick",  None),
    "ponytail": ("Hair_Slick_Ponytail", "slick",  "ponytail"),
    "bun":      ("Hair_Slick_Bun",      "slick",  "bun"),
}
HAIR_OBJECT_NAMES = tuple(name for name, _, _ in HAIR_STYLES.values())

# Garments: key -> object name (build_head_mesh.build_garments). All are shells over the bust.
GARMENT_STYLES = {
    "sweater":    "Avatar_Garment_Sweater",
    "tee":        "Avatar_Garment_Tee",
    "turtleneck": "Avatar_Garment_Turtleneck",
    "hoodie":     "Avatar_Garment_Hoodie",
    "leather":    "Avatar_Garment_Leather",
}
GARMENT_OBJECT_NAMES = tuple(GARMENT_STYLES.values())

# Hair card atlas: this many strand tiles side by side along U
# (generate_textures.HAIR_CARD_VARIANTS paints them, build_head_mesh.add_ribbon maps cards onto them)
HAIR_ATLAS_TILES = 5


# ---------------------------------------------------------------------------
# Hairlines (shared by the hair card builder and the painted hair-root mask on the skin)
# ---------------------------------------------------------------------------
def short_hairline_z(ath):
    """
    Height of the short / slick hairline at absolute azimuth `ath` (0 = front, pi = back). Vectorized.
    Open temples (ath ~0.60..0.85: Z ~0.074 -> 0.056), a full sideburn right in front of the ear
    (ath ~1.18..1.38: Z = 0.008), a tight arch over the ear helix (ath ~1.56) and a tapered nape
    down to Z = -0.044 at the back.
    """
    ath = np.asarray(ath, dtype=np.float64)
    w_side = smoothstep(0.84, 1.22, ath)
    w_back = smoothstep(1.60, 1.98, ath)
    z_front = 0.071 + 0.0055 * np.exp(-0.5 * (((ath - 0.62) / 0.22) ** 2))
    z_lim = z_front * (1.0 - w_side) + 0.008 * w_side
    z_lim = z_lim * (1.0 - w_back) + (-0.044) * w_back
    return z_lim + 0.038 * np.exp(-0.5 * (((ath - 1.56) / 0.11) ** 2))


# Long / medium styles: side part and the innermost face-framing lock on each side of it
# (build_head_mesh Tier 3 with s_loc = 0). That lock's path is the visible front hairline.
LONG_PART_THETA = 0.24
LONG_HAIRLINE_TOP_Z = 0.118
LONG_HAIRLINE_TEMPLE = (0.94, 0.022)  # (|theta|, z) where the lock reaches the temple


def long_hairline_theta(z, side):
    """Azimuth of the long / medium front hairline at height z on `side` (-1 or +1). Vectorized."""
    fs = np.linspace(0.0, 1.0, 240)
    th = (LONG_PART_THETA + side * 0.04) + (side * LONG_HAIRLINE_TEMPLE[0] - (LONG_PART_THETA + side * 0.04)) * (fs ** 0.78)
    zc = LONG_HAIRLINE_TOP_Z + (LONG_HAIRLINE_TEMPLE[1] - LONG_HAIRLINE_TOP_Z) * (fs ** 1.32) + 0.0045 * np.sin(np.pi * fs)
    order = np.argsort(zc)
    return np.interp(np.asarray(z, dtype=np.float64), zc[order], th[order])


def surface_coords(points, iterations=4):
    """
    Inverse of evaluate_head_surface for points on or near the head. Returns (theta, v, height): the
    surface parameters under each point (same azimuth, same Z) and its distance outside the skin along
    the surface normal (negative inside). Vectorized over an (N, 3) array.
    """
    p = np.asarray(points, dtype=np.float64)
    az = np.arctan2(p[:, 0], -p[:, 1])
    v_ref = np.linspace(0.0, 1.0, 4097)
    z_ref = evaluate_head_surface(np.zeros_like(v_ref), v_ref, reshape=False)[2]
    theta = az.copy()
    v = np.interp(p[:, 2], z_ref, v_ref)
    for _ in range(iterations):
        X, Y, Z = evaluate_head_surface(theta, v)
        theta = theta + (az - np.arctan2(X, -Y) + np.pi) % (2.0 * np.pi) - np.pi
        theta = (theta + np.pi) % (2.0 * np.pi) - np.pi
        v = np.interp(np.interp(v, v_ref, z_ref) + (p[:, 2] - Z), z_ref, v_ref)
    X, Y, Z = evaluate_head_surface(theta, v)
    # Radial gap -> distance along the normal: the skin leans inward toward the crown
    eps = 2e-3
    Xa, Ya, Za = evaluate_head_surface(theta, np.clip(v - eps, 0.0, 1.0))
    Xb, Yb, Zb = evaluate_head_surface(theta, np.clip(v + eps, 0.0, 1.0))
    slope = (np.hypot(Xb, Yb) - np.hypot(Xa, Ya)) / np.maximum(Zb - Za, 1e-9)
    height = (np.hypot(p[:, 0], p[:, 1]) - np.hypot(X, Y)) / np.sqrt(1.0 + slope * slope)
    # Points above the crown or below the bust have no surface at their Z
    return theta, v, height + np.abs(p[:, 2] - Z)
