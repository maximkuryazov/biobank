import { parentPort, workerData } from "node:worker_threads";
import {
  buildSampleImportResultWorkbook,
  parseSampleImportWorkbook,
} from "./sampleImportWorker.js";

type SampleImportThreadRequest =
  | { task: "parse"; source: Buffer }
  | { task: "build"; source: Buffer; statusByRow: Map<number, string> };

if (!parentPort) {
  throw new Error("Sample import thread requires a parent port");
}

const request = workerData as SampleImportThreadRequest;

function toBuffer(source: Buffer): Buffer {
  return Buffer.isBuffer(source) ? source : Buffer.from(source);
}

async function run() {
  const source = toBuffer(request.source);
  if (request.task === "parse") {
    return parseSampleImportWorkbook(source);
  }
  return buildSampleImportResultWorkbook(source, request.statusByRow);
}

run()
  .then((data) => {
    parentPort?.postMessage({ ok: true, data });
  })
  .catch((error: unknown) => {
    parentPort?.postMessage({
      ok: false,
      message: error instanceof Error ? error.message : String(error),
    });
  })
  .finally(() => {
    parentPort?.close();
  });
