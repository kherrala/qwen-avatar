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
CHIN_Z       = -0.0815
NECK_TOP_Z   = -0.0850
NECK_BASE_Z  = -0.1460
BUST_BOT_Z   = -0.2150

# Head crown (classic ideal vertical proportions: eyes sit right at vertical midpoint of head!)
HEAD_TOP_Z   = 0.1195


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
    Balanced, naturally sculpted lips with crisp Cupid's bow & classic 1 : 1.30 proportion.
    """
    t = np.clip(abs_x / MOUTH_HALF_W, 0.0, 1.0)
    z_line = MOUTH_Z - 0.0004 * gauss(abs_x, 0.0, 0.0052) + 0.0012 * (t ** 1.9)
    cupid_peaks = 0.0016 * gauss(abs_x, 0.0048, 0.0036) - 0.0009 * gauss(abs_x, 0.0, 0.0024)
    cos_t = np.maximum(np.cos(0.5 * np.pi * t), 0.0)
    upper_env = cos_t ** 0.65
    lower_env = cos_t ** 0.72
    z_up = z_line + 0.0061 * upper_env + cupid_peaks * (1.0 - t)
    z_lo = z_line - 0.0079 * lower_env
    return z_up, z_line, z_lo


def evaluate_head_surface(theta, v_param):
    """
    Vectorized parametric surface evaluator for an attractive adult female
    head, slender neck, and upper bust.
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

    # Smooth natural anatomical cranial dome (upright forehead curving gracefully at Z=0.056, rounded occiput!)
    dome_z0 = 0.034 + 0.020 * smoothstep(1.35, 0.35, abs_th)
    dome_t = np.clip((Z - dome_z0) / (HEAD_TOP_Z - dome_z0), 0.0, 1.0)
    dome_r = np.sqrt(np.clip(1.0 - (dome_t ** 2.02), 0.0, 1.0))
    crown_scale = np.where(Z > dome_z0, dome_r, 1.0)

    # 2. Anthropometric Classical Human Oval Face (exact bizygomatic 137mm -> bigonial 100mm -> rounded chin!)
    parietal_full = 0.0022 * gauss(Z, 0.052, 0.026) * smoothstep(0.65, 1.85, abs_th) * smoothstep(2.85, 2.05, abs_th)
    temple_plane  = 0.0012 * gauss(Z, 0.044, 0.020) * (np.abs(s_th) ** 2) * smoothstep(0.32, 0.95, abs_th) * smoothstep(1.85, 1.15, abs_th)
    rx_head = 0.0685 * crown_scale + parietal_full - temple_plane

    # Exact anthropometric oval lower-face taper (smooth elliptical curve -> ZERO hex kink, ZERO Lego U-block!):
    # Z=+0.010 -> 68.5mm | Z=-0.036 -> 58.8mm | Z=-0.054 (gonion) -> 50.0mm | Z=-0.068 -> 40.2mm | Z=-0.077 -> 31.3mm
    t_oval = np.clip((0.010 - Z) / 0.095, 0.0, 1.0)
    oval_scale = np.sqrt(np.clip(1.0 - 0.92 * (t_oval ** 1.72), 0.05, 1.0))
    jaw_blend = smoothstep(2.45, 0.25, abs_th)
    rx_head = np.maximum(rx_head * (1.0 - (1.0 - oval_scale) * jaw_blend), 0.001)

    # Front depth (-Y): strong upright forehead -> balanced midface -> Ricketts E-line chin (ZERO receding flat chin!)
    ry_front_head = (
        0.0862 * crown_scale
        - 0.0014 * smoothstep(0.062, 0.108, Z)
        - 0.0020 * smoothstep(-0.024, -0.064, Z)
        - 0.0064 * smoothstep(-0.074, -0.084, Z)
    )
    # Natural anatomical occiput (rounded back of skull curving cleanly inward into the nape!)
    occiput_curve = 0.0050 * gauss(Z, 0.040, 0.028)
    ry_back_head = (
        (0.0970 + occiput_curve) * crown_scale
        - 0.048 * smoothstep(0.012, -0.056, Z)
        - 0.016 * smoothstep(-0.046, -0.082, Z)
    )

    # Slender graceful feminine neck (poised subtle natural forward posture & crisp submental shadow!)
    neck_t = np.clip((Z - NECK_BASE_Z) / (NECK_TOP_Z - NECK_BASE_Z), 0.0, 1.0)
    y_neck_center = 0.024 - 0.005 * neck_t
    rx_neck = 0.0415 - 0.0018 * np.sin(np.pi * neck_t) + 0.0090 * ((1.0 - neck_t) ** 1.85)
    ry_neck_f = 0.0415 + 0.0045 * (1.0 - neck_t)
    ry_neck_b = 0.0465 + 0.0065 * (1.0 - neck_t)

    # Delicate feminine shoulders & upper bust
    bust_t = smoothstep(-0.128, BUST_BOT_Z, Z)
    bust_flare = bust_t ** 0.72
    rx_bust = rx_neck + 0.120 * bust_flare
    ry_bust_f = ry_neck_f + 0.040 * (bust_t ** 0.88)
    ry_bust_b = ry_neck_b + 0.030 * (bust_t ** 0.88)
    y_bust_center = y_neck_center - 0.003 * bust_t

    # Graceful rounded oval mandibular border from chin tip (-0.0830) -> mid-jaw (-0.0736) -> gonion (-0.0540) -> nape (-0.0420)!
    u_jaw = np.clip(abs_th / 1.58, 0.0, 1.0)
    jaw_front_z = -0.0830 + 0.0290 * (u_jaw ** 1.65)
    nape_blend = smoothstep(1.52, 2.38, abs_th)
    jawline_z = jaw_front_z * (1.0 - nape_blend) + (-0.0420) * nape_blend
    # Smooth organic chin-to-submental & jaw-to-neck roll (zero hard silhouette corner!)
    trans_w = 0.0100 * smoothstep(1.10, 0.15, abs_th) + 0.0220 * smoothstep(0.25, 1.95, abs_th)
    head_mask = smoothstep(jawline_z - trans_w, jawline_z + trans_w * 0.75, Z)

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

    # --- 3A. Natural Forehead & Bony Supraorbital Rim (Frames Eyes Cleanly in 3/4 & Profile!) ---
    dY -= 0.0046 * gauss2(abs_x, Z, 0.0, 0.058, 0.040, 0.028) * is_front
    brow_z = 0.0395 + 0.0048 * gauss(abs_x, 0.034, 0.015) - 0.0024 * smoothstep(0.038, 0.055, abs_x)
    brow_arch = gauss(Z, brow_z, 0.0085) * smoothstep(0.058, 0.042, abs_x) * smoothstep(0.008, 0.018, abs_x)
    dY -= 0.0028 * brow_arch * is_front

    # --- 3B. True Recessed Bony Orbital Sockets (Eyeballs sit naturally INSIDE orbit, ZERO frog-eye bulge!) ---
    orbit_d = np.sqrt(((abs_x - EYE_CENTER_X) / 0.0205) ** 2 + ((Z - EYE_CENTER_Z) / 0.0135) ** 2)
    orbit_hollow = np.exp(-0.5 * (orbit_d ** 2.3))
    dY += 0.0092 * orbit_hollow * is_front
    dY += 0.0030 * gauss2(abs_x, Z, 0.0148, 0.0195, 0.0055, 0.0070) * is_front

    # --- 3C. Sculpted Upper & Lower Eyelids + Soft Supratarsal Fold ---
    z_up_lid, z_lo_lid, _ = eye_aperture_bounds(np.clip(abs_x, EYE_INNER_X, EYE_OUTER_X))
    lid_x_env = smoothstep(EYE_INNER_X - 0.005, EYE_INNER_X + 0.003, abs_x) * smoothstep(EYE_OUTER_X + 0.006, EYE_OUTER_X - 0.003, abs_x)

    upper_lid_bulge = gauss(Z, z_up_lid + 0.0026, 0.0028) * lid_x_env
    upper_lid_crease = gauss(Z, z_up_lid + 0.0058, 0.0017) * lid_x_env
    lower_lid_bulge = gauss(Z, z_lo_lid - 0.0020, 0.0023) * lid_x_env

    dY -= 0.0038 * upper_lid_bulge * is_front
    dY += 0.0022 * upper_lid_crease * is_front
    dY -= 0.0026 * lower_lid_bulge * is_front

    # --- 3D. Natural Balanced Cheekbones, Malar Fat Pad & Smooth Buccal Contour ---
    malar = gauss2(abs_x, Z, 0.038, 0.004, 0.021, 0.016)
    zyg_arch = gauss2(abs_x, Z, 0.052, 0.010, 0.015, 0.011)
    dY -= (0.0068 * malar + 0.0022 * zyg_arch) * is_front
    dX += np.sign(X) * (0.0032 * gauss2(abs_x, Z, 0.049, 0.008, 0.017, 0.015) + 0.0014 * zyg_arch) * is_front
    tear_trough_rest = gauss2(abs_x, Z, 0.026, 0.0080, 0.012, 0.0036) * is_front
    dY += 0.0012 * tear_trough_rest
    cheek_sub = gauss2(abs_x, Z, 0.041, -0.031, 0.016, 0.018)
    modiolus  = gauss2(abs_x, Z, MOUTH_HALF_W + 0.0075, MOUTH_Z + 0.0015, 0.0075, 0.0085)
    nl_x_rest = 0.0165 + 0.44 * np.clip(-0.012 - Z, 0.0, 0.030)
    nl_soft = gauss(abs_x, nl_x_rest + 0.0045, 0.0065) * smoothstep(-0.009, -0.017, Z) * smoothstep(-0.040, -0.026, Z) * is_front
    dY += 0.0018 * cheek_sub * is_front
    dX -= np.sign(X) * 0.0016 * cheek_sub * is_front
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

    # Defined columella separating the two naturally downward-facing nostrils
    columella = gauss2(abs_x, Z, 0.0, -0.0160, 0.0021, 0.0030)
    dY -= 0.0028 * columella * is_front

    # Natural sculpted alar wings curving smoothly around the nostrils
    ala_wing = gauss2(abs_x, Z, 0.0102, -0.0138, 0.0040, 0.0036)
    dY -= 0.0046 * ala_wing * is_front
    dX += np.sign(X) * 0.0014 * ala_wing * is_front
    alar_groove = gauss2(abs_x, Z, 0.0144, -0.0132, 0.0024, 0.0040)
    dY += 0.0018 * alar_groove * is_front

    # Naturally angled downward teardrop nostrils (subtle from front, realistic in 3/4 & low angle!)
    nar_dx = (abs_x - 0.0054) * 0.90 + (Z + 0.0164) * 0.43
    nar_dz = -(abs_x - 0.0054) * 0.43 + (Z + 0.0164) * 0.90
    nostril = np.exp(-0.5 * ((nar_dx / 0.0025) ** 2 + (nar_dz / 0.0014) ** 2))
    dY += 0.0052 * nostril * is_front
    dZ += 0.0048 * nostril * is_front

    # --- 3F. Classical Harmonious Sculpted Lips (Restrained Muzzle -> Harmonizes with Chin!) ---
    muzzle = gauss2(abs_x, Z, 0.0, -0.0365, 0.027, 0.018)
    dY -= 0.0022 * muzzle * is_front

    philtrum_z = smoothstep(-0.016, -0.020, Z) * smoothstep(-0.031, -0.027, Z)
    dY += 0.0013 * gauss(abs_x, 0.0, 0.0024) * philtrum_z * is_front
    dY -= 0.0008 * gauss(abs_x, 0.0042, 0.0019) * philtrum_z * is_front

    z_lip_u, z_lip_m, z_lip_l = mouth_lip_bounds(abs_x)
    lip_x_mask = smoothstep(MOUTH_HALF_W + 0.0032, MOUTH_HALF_W - 0.0032, abs_x)

    u_mid = 0.5 * (z_lip_u + z_lip_m)
    u_half = np.maximum(0.5 * (z_lip_u - z_lip_m), 0.0015)
    upper_lip_shape = np.exp(-0.5 * (((Z - u_mid) / (u_half * 0.80)) ** 2)) * lip_x_mask
    upper_white_roll = gauss(Z, z_lip_u, 0.0014) * lip_x_mask

    l_mid = 0.5 * (z_lip_m + z_lip_l)
    l_half = np.maximum(0.5 * (z_lip_m - z_lip_l), 0.0015)
    lower_lip_shape = np.exp(-0.5 * (((Z - l_mid) / (l_half * 0.84)) ** 2)) * lip_x_mask

    lip_seam = gauss(Z, z_lip_m, 0.0014) * lip_x_mask
    corner_tuck = gauss2(abs_x, Z, MOUTH_HALF_W + 0.0005, MOUTH_Z + 0.0010, 0.0036, 0.0036)
    upper_tubercle = gauss2(abs_x, Z, 0.0, u_mid - 0.0008, 0.0046, 0.0026) * lip_x_mask
    lower_pillows  = gauss2(abs_x, Z, 0.0062, l_mid, 0.0056, 0.0032) * lip_x_mask
    lower_c_dip    = gauss2(abs_x, Z, 0.0, l_mid + 0.0005, 0.0022, 0.0028) * lip_x_mask

    dY -= (0.0044 * upper_lip_shape + 0.0009 * upper_tubercle) * is_front
    dY -= 0.0009 * upper_white_roll * is_front
    dY -= (0.0046 * lower_lip_shape + 0.0008 * lower_pillows - 0.0004 * lower_c_dip) * is_front
    dY += 0.0026 * lip_seam * is_front
    dY += 0.0022 * corner_tuck * is_front

    # --- 3G. Graceful Mentolabial Curve & Classical Ricketts E-Line Rounded Chin ---
    # Natural soft mentolabial sulcus right below lower lip
    mentolabial = gauss2(abs_x, Z, 0.0, -0.0555, 0.016, 0.0055)
    dY += 0.0034 * mentolabial * is_front

    # Full, naturally projected rounded mental protuberance (aligns harmoniously with lower lip in profile!)
    chin_pad = gauss2(abs_x, Z, 0.0, -0.0715, 0.0175, 0.0102)
    dY -= 0.0074 * chin_pad * is_front
    # Subtle soft submental roll ONLY at very bottom edge (-0.0825) so chin is convex & rounded, NEVER flat-chopped!
    chin_under_tuck = gauss2(abs_x, Z, 0.0, -0.0828, 0.022, 0.0055) * is_front
    dY += 0.0014 * chin_under_tuck

    # Ultra-soft natural feminine mandibular contour (zero sticking-out corner!)
    gonion = gauss2(abs_x, Z, 0.046, -0.052, 0.016, 0.016) * smoothstep(0.85, 1.38, abs_th) * smoothstep(2.00, 1.45, abs_th)
    dX += np.sign(X) * 0.0004 * gonion * head_mask

    # --- 3H. Anatomical Neck Structure (Hyoid Plane, Larynx/Trachea, Bifurcated SCM, Clavicles & Trapezius) ---
    neck_mask = smoothstep(-0.076, -0.096, Z) * smoothstep(-0.166, -0.132, Z)
    neck_front = smoothstep(1.35, 0.20, abs_th)

    # 1. Clean hyoid / suprahyoid cervicomental transition (avoids hollow under-chin pinch)
    hyoid_plane = gauss2(abs_x, Z, 0.0, -0.094, 0.018, 0.0085) * neck_front
    dY -= 0.0012 * hyoid_plane

    # 2. Subtle base anterior laryngeal & tracheal column (refined feminine; masculine morph sculpts full Adam's apple!)
    larynx_base = gauss2(abs_x, Z, 0.0, -0.114, 0.0095, 0.014) * neck_front
    trachea_col = gauss2(abs_x, Z, 0.0, -0.133, 0.0085, 0.013) * neck_front
    dY -= (0.0011 * larynx_base + 0.0009 * trachea_col)

    # 3. Sternocleidomastoid (SCM) muscle belly + sternal & clavicular tendon heads!
    # Main oblique belly from mastoid (behind ear) sweeping forward-downward toward manubrium
    scm_t = np.clip((-0.074 - Z) / 0.080, 0.0, 1.0)
    scm_th = 1.50 * (1.0 - scm_t) + 0.30 * scm_t
    scm_belly = gauss(abs_th, scm_th, 0.16) * neck_mask
    # Distinct sternal tendon cord anchoring beside the suprasternal notch + lateral clavicular head
    scm_sternal = gauss2(abs_x, Z, 0.015 + 0.010 * (1.0 - scm_t), -0.138, 0.0065, 0.018) * smoothstep(1.0, 0.1, abs_th)
    scm_clav_hd = gauss2(abs_x, Z, 0.036, -0.144, 0.0090, 0.013) * smoothstep(1.2, 0.25, abs_th)
    # Subtle anterior cervical triangle (carotid groove) medial to SCM belly
    carotid_grv = gauss(abs_th, np.maximum(scm_th - 0.28, 0.16), 0.13) * neck_mask * smoothstep(-0.140, -0.110, Z)
    dX += np.sign(X) * (0.0018 * scm_belly + 0.0008 * scm_clav_hd) * np.abs(s_th)
    dY -= (0.0018 * scm_belly + 0.0014 * scm_sternal + 0.0009 * scm_clav_hd) * np.maximum(c_th, 0.0)
    dY += 0.0010 * carotid_grv * np.maximum(c_th, 0.0)

    # 4. Crisp suprasternal (jugular) notch, sculpted clavicles & recessed supraclavicular hollows
    notch = gauss2(abs_x, Z, 0.0, -0.150, 0.0125, 0.0085) * smoothstep(0.8, 0.0, abs_th)
    dY += 0.0064 * notch

    clav_z = -0.152 + 0.0055 * smoothstep(0.02, 0.12, abs_x)
    clav_ridge = gauss(Z, clav_z, 0.0075) * smoothstep(0.012, 0.028, abs_x) * smoothstep(0.148, 0.102, abs_x) * smoothstep(1.25, 0.2, abs_th)
    dY -= 0.0044 * clav_ridge

    # Recessed supraclavicular fossa directly superior/posterior to the clavicle
    supraclav = gauss(Z, clav_z + 0.0115, 0.0075) * smoothstep(0.024, 0.044, abs_x) * smoothstep(0.118, 0.082, abs_x) * smoothstep(1.45, 0.35, abs_th)
    dY += 0.0032 * supraclav
    dZ -= 0.0012 * supraclav

    # 5. Upper trapezius lateral-posterior shoulder slope & subtle nuchal furrow
    trap_slope = smoothstep(-0.102, -0.148, Z) * smoothstep(-0.188, -0.148, Z) * smoothstep(1.15, 1.85, abs_th) * smoothstep(2.75, 1.95, abs_th)
    dX += np.sign(X) * 0.0038 * trap_slope
    dY += 0.0022 * trap_slope * np.maximum(-c_th, 0.0)

    chest_full = smoothstep(-0.155, -0.195, Z) * smoothstep(1.3, 0.1, abs_th) * gauss(abs_x, 0.052, 0.060)
    dY -= 0.0050 * chest_full

    X = X + dX
    Y = Y + dY
    Z = Z + dZ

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
