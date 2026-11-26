"""
Face proportions of the avatar and how every appearance morph changes them.

Written to assets/face_calibration.json for the in-browser "calibrate to my face" fit
(web/face_calibration.js): the browser measures the same proportions on the person in the camera
and solves for the morph weights that reproduce them.

Every proportion is a length in the frontal plane divided by the distance between the eye centres
(eyeTilt is a slope), so neither the camera distance nor the size of the head matters. The same
definitions are used three times: here on the avatar, in the browser on MediaPipe face landmarks,
and for REFERENCE below on MediaPipe's canonical face model.

Run on a built avatar_head.blend, or let build_pipeline.py call write().
"""
import json
import os
import sys

import bpy
import numpy as np

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

import avatar_anatomy as ana

OUT_PATH = os.path.normpath(os.path.join(SCRIPT_DIR, "..", "..", "assets", "face_calibration.json"))

METRICS = ("faceWidth", "jawWidth", "chinWidth", "faceLength", "lowerFace", "noseLength", "noseWidth",
           "mouthWidth", "lipHeight", "eyeWidth", "eyeHeight", "eyeTilt")

# The same proportions on MediaPipe's canonical face model (mediapipe/modules/face_geometry/data/
# canonical_face_model.obj, landmark = vertex index): the "average face" a person is compared against,
# so that systematic differences between where MediaPipe puts a landmark and where this script puts
# it on the avatar cancel out.
REFERENCE = {
    "faceWidth": 2.4322, "jawWidth": 1.8852, "chinWidth": 1.2913, "faceLength": 1.9085,
    "lowerFace": 1.1606, "noseLength": 0.8505, "noseWidth": 0.5105, "mouthWidth": 0.7795,
    "lipHeight": 0.2238, "eyeWidth": 0.4109, "eyeHeight": 0.1063, "eyeTilt": 0.0304,
}

# Where MediaPipe's face-contour landmarks sit on the canonical face: how far down from the eye
# line toward the chin (fraction), and how far behind the eye corners at most (metres on our head)
CONTOUR = {
    "cheek": (0.162, 0.060),   # landmarks 234 / 454, the widest part of the face
    "jaw":   (0.736, 0.042),   # landmarks 172 / 397, near the angle of the jaw
    "chin":  (0.883, 0.016),   # landmarks 150 / 379, where the jaw runs into the chin
}

# Morphs the fit may set. The rest (gender, age, ears, depth-only shapes a frontal camera cannot see)
# are left as the user has them, but their effect on the proportions is exported too.
FIT_MORPHS = (
    "morph_face_wide", "morph_face_long", "morph_jaw_strong", "morph_chin_pointed",
    "morph_cheekbones_high", "morph_cheeks_hollow", "morph_cheeks_full",
    "morph_eyes_large", "morph_eyes_almond",
    "morph_nose_wide", "morph_nose_narrow", "morph_nose_long",
    "morph_lips_full", "morph_mouth_wide", "morph_mouth_narrow",
)


def _key_coords(mesh, name):
    arr = np.empty(len(mesh.vertices) * 3, dtype=np.float64)
    mesh.shape_keys.key_blocks[name].data.foreach_get("co", arr)
    return arr.reshape(-1, 3)


def _landmarks(pts, skin):
    """Vertex index per landmark, picked on the rest shape (x = across, y = depth with the face at -y, z = up)."""
    front = skin[pts[skin, 1] < -0.030]

    def at(x, z):
        """Front-most skin vertex at (x, z) in the frontal plane."""
        d = (pts[front, 0] - x) ** 2 + (pts[front, 2] - z) ** 2
        near = front[d < d.min() + 1e-6 + (0.0012 ** 2)]
        return int(near[np.argmin(pts[near, 1])])

    z_lid_up, z_lid_lo, _ = (float(v) for v in ana.eye_aperture_bounds(np.array([ana.EYE_CENTER_X])))
    z_lip_up, z_lip_meet, z_lip_lo = (float(v) for v in ana.mouth_lip_bounds(np.array([0.0])))
    lm = {}
    for side, sx in (("R", -1.0), ("L", 1.0)):
        lm["eyeOuter" + side] = at(sx * ana.EYE_OUTER_X, ana.EYE_OUTER_Z)
        lm["eyeInner" + side] = at(sx * ana.EYE_INNER_X, ana.EYE_INNER_Z)
        lm["lidUp" + side] = at(sx * ana.EYE_CENTER_X, z_lid_up)
        lm["lidLo" + side] = at(sx * ana.EYE_CENTER_X, z_lid_lo)
        lm["noseWing" + side] = at(sx * ana.NOSE_WING_X, 0.5 * (ana.NOSE_TIP_Z + ana.NOSE_BASE_Z))
        lm["mouthCorner" + side] = at(sx * ana.MOUTH_HALF_W, ana.MOUTH_Z)
    eye_z = 0.5 * (ana.EYE_INNER_Z + ana.EYE_OUTER_Z)
    eye_span = 2.0 * 0.5 * (ana.EYE_INNER_X + ana.EYE_OUTER_X)
    lm["nasion"] = at(0.0, eye_z + 0.1026 * eye_span)
    lm["subnasale"] = at(0.0, ana.NOSE_BASE_Z)
    lm["lipTop"] = at(0.0, z_lip_up)
    lm["lipMeetUp"] = at(0.0, z_lip_meet + 0.0004)
    lm["lipMeetLo"] = at(0.0, z_lip_meet - 0.0004)
    lm["lipBottom"] = at(0.0, z_lip_lo)
    # Chin: lowest point of the face on the midline (the front of the chin, not the neck or bust below it)
    mid = front[(np.abs(pts[front, 0]) < 0.004) & (pts[front, 1] < -0.050) & (pts[front, 2] > ana.CHIN_Z - 0.02)]
    lm["menton"] = int(mid[np.argmin(pts[mid, 2])])
    # Face contour: the outermost skin at three heights, as seen from the front
    eye_y = float(pts[lm["eyeOuterR"], 1])
    chin_z = float(pts[lm["menton"], 2])
    for name, (down, behind) in CONTOUR.items():
        z = eye_z - down * (eye_z - chin_z)
        band = skin[(np.abs(pts[skin, 2] - z) < 0.003) & (pts[skin, 1] < eye_y + behind)]
        lm[name + "R"] = int(band[np.argmin(pts[band, 0])])
        lm[name + "L"] = int(band[np.argmax(pts[band, 0])])
    return lm


def _measure(pts, lm):
    """The METRICS of a shape. Must stay in step with measureFace() in web/face_calibration.js."""
    x = lambda name: float(pts[lm[name], 0])
    z = lambda name: float(pts[lm[name], 2])
    eye_r = (0.5 * (x("eyeOuterR") + x("eyeInnerR")), 0.5 * (z("eyeOuterR") + z("eyeInnerR")))
    eye_l = (0.5 * (x("eyeOuterL") + x("eyeInnerL")), 0.5 * (z("eyeOuterL") + z("eyeInnerL")))
    span = float(np.hypot(eye_l[0] - eye_r[0], eye_l[1] - eye_r[1]))
    eye_line = 0.5 * (eye_r[1] + eye_l[1])
    width_r, width_l = x("eyeInnerR") - x("eyeOuterR"), x("eyeOuterL") - x("eyeInnerL")
    return np.array([
        (x("cheekL") - x("cheekR")) / span,
        (x("jawL") - x("jawR")) / span,
        (x("chinL") - x("chinR")) / span,
        (eye_line - z("menton")) / span,
        (z("subnasale") - z("menton")) / span,
        (z("nasion") - z("subnasale")) / span,
        (x("noseWingL") - x("noseWingR")) / span,
        (x("mouthCornerL") - x("mouthCornerR")) / span,
        ((z("lipTop") - z("lipMeetUp")) + (z("lipMeetLo") - z("lipBottom"))) / span,
        0.5 * (width_r + width_l) / span,
        0.5 * ((z("lidUpR") - z("lidLoR")) + (z("lidUpL") - z("lidLoL"))) / span,
        0.5 * ((z("eyeOuterR") - z("eyeInnerR")) / width_r + (z("eyeOuterL") - z("eyeInnerL")) / width_l),
    ])


def write(out_path=OUT_PATH):
    head = bpy.data.objects["Avatar_Head"]
    mesh = head.data
    base = _key_coords(mesh, "Basis")
    skin_slot = next(i for i, m in enumerate(mesh.materials) if m is not None and "Skin" in m.name)
    skin = np.array(sorted({v for poly in mesh.polygons if poly.material_index == skin_slot for v in poly.vertices}))
    lm = _landmarks(base, skin)
    rest = _measure(base, lm)
    morphs = {}
    for key in mesh.shape_keys.key_blocks:
        if key.name.startswith("morph_"):
            morphs[key.name] = [round(float(v), 5) for v in (_measure(_key_coords(mesh, key.name), lm) - rest)]
    data = {
        "metrics": list(METRICS),
        "reference": [REFERENCE[m] for m in METRICS],
        "base": [round(float(v), 5) for v in rest],
        "morphs": morphs,
        "fit": [k for k in FIT_MORPHS if k in morphs],
    }
    with open(out_path, "w") as fh:
        json.dump(data, fh, indent=1)
    print("Face calibration model written:", out_path)
    return data


if __name__ == "__main__":
    write()
