// Sky Replacement, a Safelight extension (GPL-3.0-or-later).
// The sky model's worker: ONNX Runtime Web (MIT) on WebAssembly, loaded from
// the copy this extension ships in dist/ort, so a photo is read off the
// window's thread and on any computer, GPU or not. Built inline into the
// bundle, so it starts wherever the extension does. A runtime that fails to
// start can't be started again in the same worker, so a failed init is final:
// the window ends this worker and starts another (estimator.ts).

import type * as Ort from "onnxruntime-web";
import { MODEL_SIZE, detectMask, type ModelRun } from "./preprocess";
import type { WorkerReply, WorkerRequest } from "./worker-protocol";

let ort: typeof Ort | null = null;
let session: Ort.InferenceSession | null = null;

const reply = (message: WorkerReply, transfer: Transferable[] = []) => postMessage(message, { transfer });
const reason = (e: unknown) => (e instanceof Error ? e.message : String(e));

async function open(request: Extract<WorkerRequest, { kind: "init" }>): Promise<void> {
  ort = (await import(/* @vite-ignore */ request.ortUrl)) as typeof Ort;
  ort.env.wasm.wasmPaths = request.wasmBase;
  ort.env.wasm.proxy = false;
  ort.env.wasm.numThreads = request.threads;
  ort.env.wasm.initTimeout = request.initTimeoutMs;
  session = await ort.InferenceSession.create(new Uint8Array(request.model), { executionProviders: ["wasm"] });
}

async function run(request: Extract<WorkerRequest, { kind: "run" }>): Promise<void> {
  const runtime = ort;
  const model = session;
  if (!runtime || !model) throw new Error("the sky model isn't loaded");
  const runModel: ModelRun = async (input) => {
    const out = await model.run({ [model.inputNames[0]]: new runtime.Tensor("float32", input, [1, 3, MODEL_SIZE, MODEL_SIZE]) });
    const logits = out[model.outputNames[0]];
    return { logits: logits.data as Float32Array, classes: logits.dims[1] };
  };
  const mask = await detectMask(runModel, request.rgba, request.width, request.height);
  reply({ kind: "mask", id: request.id, width: mask.width, height: mask.height, sky: mask.sky, water: mask.water }, [mask.sky.buffer, mask.water.buffer]);
}

onmessage = (event: MessageEvent<WorkerRequest>) => {
  const request = event.data;
  if (request.kind === "init") {
    open(request).then(
      () => reply({ kind: "ready" }),
      (e) => reply({ kind: "error", message: reason(e) }),
    );
  } else {
    run(request).catch((e) => reply({ kind: "error", id: request.id, message: reason(e) }));
  }
};
