import * as THREE from 'three';

const CLIPS = {
  idle: { clip: 'Idle_Loop' },
  run: { clip: 'Sprint_Loop' },
  jump: { clip: 'Jump_Start', once: true, speed: 1.9 },
  air: { clip: 'Jump_Loop' },
  land: { clip: 'Jump_Land', once: true, speed: 2.2 },
  slide: { clip: 'Slide' },
  climb: { clip: 'Climb', speed: 1.4 },
  hit: { clip: 'Hit_Chest', once: true },
  cheer: { clip: 'Dance_Loop' },
  wave: { clip: 'Idle_Talking_Loop', speed: 1.5 },
  pose: { clip: 'Pose' },
  sit: { clip: 'Crouch_Idle_Loop' },
};

/** Mesin keadaan animasi dengan peralihan halus (crossfade). */
export class Animator {
  constructor(model, clips) {
    this.mixer = new THREE.AnimationMixer(model);
    this.actions = {};
    for (const [state, { clip, once, speed = 1 }] of Object.entries(CLIPS)) {
      const source = THREE.AnimationClip.findByName(clips, clip);
      if (!source) throw new Error(`Animasi ${clip} tidak ada di model`);
      const action = this.mixer.clipAction(source);
      action.timeScale = speed;
      if (once) { action.setLoop(THREE.LoopOnce); action.clampWhenFinished = true; }
      this.actions[state] = action;
    }
    this.play('idle', 0);
  }

  play(state, fade = 0.12) {
    if (this.state === state) return;
    const next = this.actions[state];
    const previous = this.actions[this.state];
    next.reset().setEffectiveWeight(1).play();
    if (previous && fade > 0) next.crossFadeFrom(previous, fade, false);
    else previous?.stop();
    this.state = state;
  }

  update(dt, runSpeed) {
    this.actions.run.timeScale = THREE.MathUtils.clamp(runSpeed / 9.5, 0.55, 1.6);
    this.mixer.update(dt);
  }
}
