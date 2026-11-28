// MusicOCR recognition worker: copisteria JS port + copista-2m ONNX models.
// One page in, MusicXML for all pages read so far out.
import { describeError, recognize } from "./pipeline/engine.js";
import { xmlDocument } from "./pipeline/copisteria/write.js";
import { joinTrees } from "./pipeline/join.js";

let pages = [];

self.onmessage = async (event) => {
  const message = event.data;
  if (message.task !== "recognize") return;
  try {
    const read = await recognize(message.size || "2m", message.image, {
      page: message.page,
      onProgress: (progress) =>
        self.postMessage({ id: message.id, type: "progress", progress }),
    });
    if (message.page === 0) pages = new Array(message.count).fill(null);
    pages[message.page] = read.tree;
    const trees = pages.filter(Boolean);
    self.postMessage({
      id: message.id,
      type: "result",
      result: { musicXml: xmlDocument(joinTrees(trees)) },
    });
  } catch (error) {
    self.postMessage({ id: message.id, type: "error", message: describeError(error) });
  }
};
