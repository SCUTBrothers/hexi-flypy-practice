import type { ShapeItem } from "./types";

type SpeechPayload = {
  readonly han: string;
  readonly py: string;
};

export function shapeAudioItem(item: ShapeItem | undefined): SpeechPayload | null {
  if (!item) return null;
  switch (item.mode) {
    case "root":
      return {
        han: item.rootEntry.speechText,
        py: "",
      };
    case "char": {
      const firstCode = item.entry.codes[0];
      return {
        han: item.entry.character,
        py: firstCode?.pinyin ?? "",
      };
    }
    case "combo": {
      if (item.contextWord) {
        const idx = Array.from(item.contextWord).indexOf(item.entry.character);
        const posLabel = idx === 0 ? "第一个字" : idx === 1 ? "第二个字" : "";
        return {
          han: posLabel ? `${item.contextWord}，${posLabel}。` : item.contextWord,
          py: "",
        };
      }
      return {
        han: item.entry.character,
        py: item.pinyin,
      };
    }
    default: {
      const _exhaustive: never = item;
      return _exhaustive;
    }
  }
}
