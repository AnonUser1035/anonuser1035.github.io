// Camera and FaceLandmarker. The only module that touches the camera and MediaPipe.
// Frames are processed on the device and never stored: only numbers leave this file.
import { pixelsFromLandmarks, computeFeatures, eyeLmFromLandmarks, BLINK_R_NAME, BLINK_L_NAME } from "./features.js";

const BUNDLE_URL = new URL("../vendor/mediapipe/vision_bundle.mjs", import.meta.url).href;
const WASM_ROOT = new URL("../vendor/mediapipe/wasm", import.meta.url).href;
const MODEL_URL = new URL("../vendor/mediapipe/face_landmarker.task", import.meta.url).href;

export class Tracker {
  // video: the <video> element. t0: performance.now() at session start.
  // onFrame(frame) gets one record per processed frame. onStatus(status) once a second.
  constructor({ video, t0, onFrame, onStatus }) {
    this.video = video;
    this.t0 = t0;
    this.onFrame = onFrame;
    this.onStatus = onStatus;
    this.delegate = null;
    this.landmarker = null;
    this.stream = null;
    this.running = false;
    this.camCount = 0;
    this.procCount = 0;
    this.status = { delegate: null, proc_fps: 0, cam_fps: 0, face: false, video_w: 0, video_h: 0 };
  }

  async start() {
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 }, facingMode: "user" },
    });
    this.video.srcObject = this.stream;
    await this.video.play();
    this.vision = await import(BUNDLE_URL);
    await this.#createLandmarker("GPU");
    this.running = true;
    this.lastTick = performance.now();
    this.timer = setInterval(() => this.#tick(), 1000);
    this.video.requestVideoFrameCallback((now, meta) => this.#loop(now, meta));
  }

  async #createLandmarker(delegate) {
    const { FilesetResolver, FaceLandmarker } = this.vision;
    const fileset = await FilesetResolver.forVisionTasks(WASM_ROOT);
    const make = (d) =>
      FaceLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: MODEL_URL, delegate: d },
        runningMode: "VIDEO",
        numFaces: 1,
        outputFaceBlendshapes: true,
        outputFacialTransformationMatrixes: true,
      });
    try {
      this.landmarker = await make(delegate);
      this.delegate = delegate.toLowerCase();
    } catch (err) {
      if (delegate !== "GPU") throw err;
      this.landmarker = await make("CPU");
      this.delegate = "cpu";
    }
    this.status.delegate = this.delegate;
  }

  #tick() {
    const now = performance.now();
    const dt = (now - this.lastTick) / 1000;
    this.lastTick = now;
    this.status = {
      ...this.status,
      proc_fps: this.procCount / dt,
      cam_fps: this.camCount / dt,
      video_w: this.video.videoWidth,
      video_h: this.video.videoHeight,
    };
    this.procCount = 0;
    this.camCount = 0;
    this.onStatus?.(this.status);
  }

  #loop(now, meta) {
    if (!this.running) return;
    this.camCount++;
    try {
      this.#process(meta);
    } catch (err) {
      if (this.delegate === "gpu" && !this.switching) {
        // GPU graph failed after creation. Fall back once to CPU.
        this.switching = true;
        this.#createLandmarker("CPU").finally(() => (this.switching = false));
      } else if (!this.switching) {
        console.error("detect failed", err);
      }
    }
    this.video.requestVideoFrameCallback((n, m) => this.#loop(n, m));
  }

  #process(meta) {
    if (this.switching) return;
    const t = performance.now();
    const res = this.landmarker.detectForVideo(this.video, t);
    this.procCount++;
    const vw = this.video.videoWidth;
    const vh = this.video.videoHeight;
    const lm = res.faceLandmarks?.[0];
    const m = res.facialTransformationMatrixes?.[0]?.data;
    const frame = {
      t_ms: t - this.t0,
      video_t_ms: meta.captureTime != null ? meta.captureTime - this.t0 : null,
      frame: meta.presentedFrames ?? null,
      face: !!(lm && m),
      features: null,
      eye_lm: null,
      matrix: null,
      vw,
      vh,
    };
    if (frame.face) {
      const cats = res.faceBlendshapes?.[0]?.categories ?? [];
      const score = (name) => cats.find((c) => c.categoryName === name)?.score ?? NaN;
      const matrix = Array.from(m);
      frame.matrix = matrix;
      frame.eye_lm = eyeLmFromLandmarks(lm);
      frame.features = computeFeatures(pixelsFromLandmarks(lm, vw, vh), score(BLINK_R_NAME), score(BLINK_L_NAME), matrix);
    }
    this.status.face = frame.face;
    this.onFrame(frame);
  }

  stop() {
    this.running = false;
    clearInterval(this.timer);
    this.stream?.getTracks().forEach((tr) => tr.stop());
    this.landmarker?.close();
  }
}
