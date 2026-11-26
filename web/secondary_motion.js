/**
 * Secondary facial motion that follows from anatomy rather than from intent:
 *  - eyelids and the skin around the eye travel with the eyeball as the gaze moves
 *  - cheeks, lips and jaw lag slightly behind the skull when the head accelerates
 * Both write additively into the frame's morph targets (ARKit names).
 */
const clamp01 = (v) => Math.min(1, Math.max(0, v));

function raise(targets, key, value) {
  if (value > 0.002 && value > (targets[key] || 0)) targets[key] = value;
}

export class FaceSecondaryMotion {
  constructor() {
    // Soft-tissue offset in millimetres in the head frame (x: toward the avatar's left, y: down) + velocity
    this.offsetX = 0;
    this.offsetY = 0;
    this.velX = 0;
    this.velY = 0;
    this._yaw = 0;
    this._pitch = 0;
    this._yawVel = 0;
    this._pitchVel = 0;
    this._primed = false;
  }

  /**
   * @param targets  morph target weights for this frame (mutated)
   * @param pose     { headYaw, headPitch, eyeYaw, eyePitch } in radians, as last applied to the rig
   *                 (yaw > 0 turns toward the avatar's left, pitch > 0 looks down)
   * @param followGaze  false when the lids are already driven externally (webcam face tracking)
   */
  apply(targets, dt, pose, followGaze = true) {
    if (followGaze) this._lidsFollowGaze(targets, pose.eyeYaw || 0, pose.eyePitch || 0);
    this._softTissue(targets, dt, pose.headYaw || 0, pose.headPitch || 0);
  }

  // The upper lid rides on the cornea: it drops when looking down and lifts when looking up,
  // and the lid margins shear sideways with horizontal gaze.
  _lidsFollowGaze(targets, eyeYaw, eyePitch) {
    const down = clamp01(eyePitch / 0.4);
    const up = clamp01(-eyePitch / 0.34);
    const left = clamp01(eyeYaw / 0.55);
    const right = clamp01(-eyeYaw / 0.55);
    raise(targets, "eyeLookDownLeft", down);
    raise(targets, "eyeLookDownRight", down);
    raise(targets, "eyeLookUpLeft", up);
    raise(targets, "eyeLookUpRight", up);
    raise(targets, "eyeLookOutLeft", left);
    raise(targets, "eyeLookInRight", left);
    raise(targets, "eyeLookInLeft", right);
    raise(targets, "eyeLookOutRight", right);
  }

  // Damped spring per axis: tissue is pushed opposite to the skull's acceleration and rings briefly.
  _softTissue(targets, dt, headYaw, headPitch) {
    const h = Math.min(Math.max(dt, 1e-4), 0.033);
    if (!this._primed) {
      this._yaw = headYaw;
      this._pitch = headPitch;
      this._primed = true;
      return;
    }
    const yawVel = (headYaw - this._yaw) / h;
    const pitchVel = (headPitch - this._pitch) / h;
    // Angular acceleration (rad/s^2), limited so a teleporting pose cannot explode the spring
    const yawAcc = Math.max(-120, Math.min(120, (yawVel - this._yawVel) / h));
    const pitchAcc = Math.max(-120, Math.min(120, (pitchVel - this._pitchVel) / h));
    this._yaw = headYaw;
    this._pitch = headPitch;
    this._yawVel = yawVel;
    this._pitchVel = pitchVel;

    // Lower face sits ~80-90 mm from the neck pivot; jowl tissue rings at roughly 4.5 Hz, lightly damped
    const OMEGA = 28;
    const DAMPING = 2 * 0.38 * OMEGA;
    this.velX += (-OMEGA * OMEGA * this.offsetX - DAMPING * this.velX - 80 * yawAcc) * h;
    this.velY += (-OMEGA * OMEGA * this.offsetY - DAMPING * this.velY + 90 * pitchAcc) * h;
    this.offsetX = Math.max(-2.5, Math.min(2.5, this.offsetX + this.velX * h));
    this.offsetY = Math.max(-2.5, Math.min(2.5, this.offsetY + this.velY * h));

    // ~10 mm of travel corresponds to a full-strength lateral mouth shape
    const lateral = this.offsetX / 10;
    if (lateral > 0) {
      raise(targets, "mouthLeft", lateral * 0.6);
      raise(targets, "jawLeft", lateral * 0.25);
    } else {
      raise(targets, "mouthRight", -lateral * 0.6);
      raise(targets, "jawRight", -lateral * 0.25);
    }
    const drop = this.offsetY / 10;
    if (drop > 0) {
      targets.jawOpen = (targets.jawOpen || 0) + drop * 0.3;
      raise(targets, "mouthFrownLeft", drop * 0.25);
      raise(targets, "mouthFrownRight", drop * 0.25);
    }
  }
}
