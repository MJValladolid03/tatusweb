/* Seguimiento de mano y antebrazo con MediaPipe.
   La librería y los modelos se descargan solo cuando se usa este modo.
   Devuelve un "ancla": { x, y, angle, size } en píxeles del visor. */
(function () {
  'use strict';

  const VERSION = '0.10.35';
  const BASE = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VERSION}`;
  const MODELS = 'https://storage.googleapis.com/mediapipe-models';
  const HAND_MODEL = `${MODELS}/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task`;
  const POSE_MODEL = `${MODELS}/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task`;

  let lib = null, fileset = null, hand = null, pose = null, lastTime = 0, lastSide = null;

  async function loadLibrary() {
    if (lib) return;
    const module = await import(`${BASE}/vision_bundle.mjs`);
    fileset = await module.FilesetResolver.forVisionTasks(`${BASE}/wasm`);
    lib = module;
  }

  // Intenta usar la GPU y, si el navegador no puede, la CPU
  async function create(Task, modelAssetPath, extra) {
    const options = delegate => ({ baseOptions: { modelAssetPath, delegate }, runningMode: 'VIDEO', ...extra });
    try { return await Task.createFromOptions(fileset, options('GPU')); }
    catch (e) { return await Task.createFromOptions(fileset, options('CPU')); }
  }

  async function load(mode) {
    await loadLibrary();
    if (!hand) hand = await create(lib.HandLandmarker, HAND_MODEL, { numHands: 1 });
    if (mode === 'arm' && !pose) pose = await create(lib.PoseLandmarker, POSE_MODEL, { numPoses: 1 });
  }

  function anchor(from, to, t, size) {
    // "from" -> "to" es el eje del miembro; t es la posición del tatuaje en ese eje
    const dx = to.x - from.x, dy = to.y - from.y;
    return {
      x: from.x + dx * t,
      y: from.y + dy * t,
      angle: Math.atan2(dy, dx) + Math.PI / 2, // la parte superior del dibujo mira hacia los dedos
      size
    };
  }

  /* source: canvas con el fotograma ya orientado (espejado si es la cámara frontal) */
  function detect(mode, source) {
    if (!hand || (mode === 'arm' && !pose)) return null;
    const now = Math.max(performance.now(), lastTime + 1);
    lastTime = now;
    const px = p => ({ x: p.x * source.width, y: p.y * source.height, v: p.visibility });

    const h = hand.detectForVideo(source, now).landmarks?.[0]?.map(px);
    const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
    const palm = h ? Math.max(dist(h[0], h[9]), dist(h[5], h[17]) * 1.2) : 0;

    if (mode === 'hand') {
      if (!h) return null;
      const center = { x: (h[0].x + h[5].x + h[17].x) / 3, y: (h[0].y + h[5].y + h[17].y) / 3 };
      const dir = { x: center.x + (h[9].x - h[0].x), y: center.y + (h[9].y - h[0].y) };
      return anchor(center, dir, 0, palm);
    }

    // Antebrazo: codo -> muñeca
    const body = pose.detectForVideo(source, now).landmarks?.[0]?.map(px);
    let arm = null;
    if (body) {
      const arms = [[13, 15, 'l'], [14, 16, 'r']]
        .map(([e, w, side]) => ({ elbow: body[e], wrist: body[w], side }))
        .filter(a => (a.elbow.v ?? 0) > 0.5 && ((a.wrist.v ?? 0) > 0.5 || h));
      if (h) arms.sort((a, b) => dist(a.wrist, h[0]) - dist(b.wrist, h[0]));
      else arms.sort((a, b) => (b.side === lastSide) - (a.side === lastSide) || b.elbow.v - a.elbow.v);
      // si se ve una mano, el brazo elegido tiene que ser el suyo
      arm = arms.find(a => !h || dist(a.wrist, h[0]) < palm * 2) || null;
    }
    if (arm) {
      lastSide = arm.side;
      const wrist = h ? h[0] : arm.wrist;
      return anchor(arm.elbow, wrist, 0.6, h ? palm * 2.6 : dist(arm.elbow, wrist));
    }
    if (h) {
      // Sin codo visible: se estima el antebrazo en dirección contraria a los dedos
      const elbow = { x: h[0].x - (h[9].x - h[0].x) / palm * palm * 2.6, y: h[0].y - (h[9].y - h[0].y) / palm * palm * 2.6 };
      return anchor(elbow, h[0], 0.6, palm * 2.6);
    }
    return null;
  }

  window.BodyTracking = { load, detect };
})();
