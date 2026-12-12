// Sky Replacement, a Safelight extension (GPL-3.0-or-later).
// Detecting a photo's sky and water with the model in its worker.
//
// The worker starts when a detection is asked for, is handed the model (which
// the window lets go of) and ends after a minute without work, so the model's
// memory is held only while detections come. A worker that doesn't start, or
// a detection that doesn't finish, in its time is ended; a worker that won't
// start with several threads is replaced by one with a single thread.

import { SkyError } from "../message";
import { api } from "../rt";
import type { SkyMask } from "./mask";
import SegWorker from "./seg-worker?worker&inline";
import type { WorkerReply, WorkerRequest } from "./worker-protocol";

/** 8-bit RGBA rows from the top, as api.develop.sourcePixels gives them. */
export interface Pixels {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

export interface SkyEstimator {
  estimate(pixels: Pixels): Promise<SkyMask>;
  dispose(): void;
}

/** Threads for the model: a few, leaving a core for the window, where the
 *  page may share memory between them. */
export function modelThreads(): number {
  if (typeof crossOriginIsolated === "undefined" || !crossOriginIsolated) return 1;
  return Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2) - 1));
}

export interface EstimatorTimes {
  /** How long the runtime may take to start. */
  initMs: number;
  /** How long one estimate may take. */
  runMs: number;
  /** How long the worker is kept without work. */
  idleMs: number;
}

export const ESTIMATOR_TIMES: EstimatorTimes = { initMs: 60_000, runMs: 180_000, idleMs: 60_000 };

export interface WorkerEstimatorOptions {
  /** Reads the model's bytes, each time a worker starts. */
  loadModel: () => Promise<ArrayBuffer>;
  threads?: number;
  open?: () => Worker;
  times?: EstimatorTimes;
}

export class WorkerEstimator implements SkyEstimator {
  private worker: Worker | null = null;
  private starting: Promise<Worker> | null = null;
  private queue: Promise<unknown> = Promise.resolve();
  private idle: ReturnType<typeof setTimeout> | null = null;
  private next = 1;
  private readonly open: () => Worker;
  private readonly times: EstimatorTimes;

  constructor(private readonly options: WorkerEstimatorOptions) {
    this.open = options.open ?? (() => new SegWorker({ name: "Sky Replacement sky model" }));
    this.times = options.times ?? ESTIMATOR_TIMES;
  }

  /** A worker with the model loaded, `threads` threads, or the reason it
   *  couldn't start; a failed one is ended. */
  private async startWith(threads: number): Promise<Worker> {
    const model = await this.options.loadModel();
    const worker = this.open();
    // The runtime ships in dist/ort (scripts/copy-runtime.mjs); its binary
    // and threaded glue are found beside its module.
    const ortUrl = api.assetUrl("dist/ort/ort.wasm.min.mjs");
    const request: WorkerRequest = {
      kind: "init",
      ortUrl,
      wasmBase: new URL(".", ortUrl).href,
      threads,
      initTimeoutMs: this.times.initMs,
      model,
    };
    try {
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => reject(new SkyError("The sky model took too long to load.")), this.times.initMs + 5_000);
        worker.onmessage = ({ data }: MessageEvent<WorkerReply>) => {
          clearTimeout(timer);
          if (data.kind === "ready") resolve();
          else reject(new SkyError("The sky model wouldn't load: {reason}", { reason: data.kind === "error" ? data.message : new SkyError("no answer") }));
        };
        worker.onerror = (e) => {
          clearTimeout(timer);
          reject(new SkyError("The sky model's worker stopped: {reason}", { reason: e.message || new SkyError("unknown error") }));
        };
        worker.postMessage(request, [model]);
      });
      return worker;
    } catch (e) {
      worker.terminate();
      throw e;
    }
  }

  private ready(): Promise<Worker> {
    if (this.worker) return Promise.resolve(this.worker);
    const threads = this.options.threads ?? modelThreads();
    this.starting ??= this.startWith(threads)
      .catch((e: unknown) => (threads > 1 ? this.startWith(1) : Promise.reject(e)))
      .then((w) => (this.worker = w))
      .finally(() => (this.starting = null));
    return this.starting;
  }

  private run(worker: Worker, pixels: Pixels): Promise<SkyMask> {
    const id = this.next++;
    const rgba = pixels.data.slice();
    return new Promise<SkyMask>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.stop();
        reject(new SkyError("The sky detection took too long and was stopped."));
      }, this.times.runMs);
      worker.onmessage = ({ data }: MessageEvent<WorkerReply>) => {
        if (data.kind === "ready" || data.id !== id) return;
        clearTimeout(timer);
        if (data.kind === "mask") resolve({ width: data.width, height: data.height, sky: data.sky, water: data.water });
        else reject(new SkyError("The sky detection failed: {reason}", { reason: data.message }));
      };
      worker.onerror = (e) => {
        clearTimeout(timer);
        this.stop();
        reject(new SkyError("The sky model's worker stopped: {reason}", { reason: e.message || new SkyError("unknown error") }));
      };
      const request: WorkerRequest = { kind: "run", id, rgba, width: pixels.width, height: pixels.height };
      worker.postMessage(request, [rgba.buffer]);
    });
  }

  estimate(pixels: Pixels): Promise<SkyMask> {
    const job = this.queue.then(async () => {
      if (this.idle) clearTimeout(this.idle);
      try {
        return await this.run(await this.ready(), pixels);
      } finally {
        this.idle = setTimeout(() => this.stop(), this.times.idleMs);
      }
    });
    this.queue = job.catch(() => undefined);
    return job;
  }

  private stop(): void {
    this.worker?.terminate();
    this.worker = null;
  }

  dispose(): void {
    if (this.idle) clearTimeout(this.idle);
    this.stop();
  }
}
