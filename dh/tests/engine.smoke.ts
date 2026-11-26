// Smoke test for the render engine without Supabase: node --conditions=react-server
import fs from "node:fs";
import { renderPdf, renderPrintPng, renderProofPng } from "../lib/server/render";
import { mergeRow, enforceDoc } from "../lib/design";
import type { DesignDoc } from "../lib/types";

const fit = { max_pt: 200, min_pt: 20, tracking: 0, min_tracking: -60, shrink_to_fit: true };
const doc: DesignDoc = {
  w_mm: 210, h_mm: 148, bleed_mm: 3, background: "#FFFFFF",
  printArea: { x: 6, y: 6, w: 198, h: 136 },
  elements: [
    { id: "a", type: "rect", x: 6, y: 6, w: 198, h: 22, rotation: 0, fill: "#D4006F" },
    { id: "b", type: "text", text: "CITY 10K 2026", x: 10, y: 8, w: 190, h: 18, rotation: 0, font: "archivo", color: "#FFFFFF", align: "center", fit: { ...fit, max_pt: 40 } },
    { id: "c", type: "text", key: "number", text: "{{number}}", x: 10, y: 34, w: 190, h: 80, rotation: 0, font: "bebas", color: "#15181D", align: "center", fit },
    { id: "d", type: "text", key: "name", text: "{{name}}", x: 10, y: 115, w: 190, h: 22, rotation: 0, font: "lato-bold", color: "#15181D", align: "center", fit: { ...fit, max_pt: 36, min_pt: 10 } },
    { id: "e", type: "rect", x: 150, y: 50, w: 60, h: 20, rotation: 35, fill: "#0091C7" },
  ],
};
(async () => {
  const safe = enforceDoc(doc);
  console.log("rotated rect clamped to", safe.elements[4].x.toFixed(1), safe.elements[4].y.toFixed(1), safe.elements[4].w.toFixed(1));
  const rows = [{ number: "7", name: "Asha Patel" }, { number: "12045", name: "Maximiliano Fernández-Oyarzábal" }];
  const docs = rows.map((r) => mergeRow(safe, r));
  fs.mkdirSync("/tmp/out", { recursive: true });
  fs.writeFileSync("/tmp/out/merged.pdf", await renderPdf(docs, new Map(), 300, "test"));
  fs.writeFileSync("/tmp/out/print.png", renderPrintPng(docs[1], new Map(), 150));
  fs.writeFileSync("/tmp/out/proof.png", renderProofPng(docs[0], new Map(), "PROOF v1"));
  console.log("ok");
})();
