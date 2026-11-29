import type { CitySpot } from "@/lib/city/types";

/** A 1.4 KB box as a .glb data URL, so the model path can be checked without any upload. */
const SAMPLE_GLB =
  "data:model/gltf-binary;base64,Z2xURgIAAAB8BQAA2AIAAEpTT057ImFzc2V0Ijp7InZlcnNpb24iOiIyLjAifSwic2NlbmUiOjAsInNjZW5lcyI6W3sibm9kZXMiOlswXX1dLCJub2RlcyI6W3sibWVzaCI6MH1dLCJtZXNoZXMiOlt7InByaW1pdGl2ZXMiOlt7ImF0dHJpYnV0ZXMiOnsiUE9TSVRJT04iOjAsIk5PUk1BTCI6MX0sImluZGljZXMiOjIsIm1hdGVyaWFsIjowfV19XSwibWF0ZXJpYWxzIjpbeyJwYnJNZXRhbGxpY1JvdWdobmVzcyI6eyJiYXNlQ29sb3JGYWN0b3IiOlswLjY2LDAuOTIsMC44NSwxXSwibWV0YWxsaWNGYWN0b3IiOjAsInJvdWdobmVzc0ZhY3RvciI6MX19XSwiYnVmZmVycyI6W3siYnl0ZUxlbmd0aCI6NjQ4fV0sImJ1ZmZlclZpZXdzIjpbeyJidWZmZXIiOjAsImJ5dGVPZmZzZXQiOjAsImJ5dGVMZW5ndGgiOjI4OH0seyJidWZmZXIiOjAsImJ5dGVPZmZzZXQiOjI4OCwiYnl0ZUxlbmd0aCI6Mjg4fSx7ImJ1ZmZlciI6MCwiYnl0ZU9mZnNldCI6NTc2LCJieXRlTGVuZ3RoIjo3Mn1dLCJhY2Nlc3NvcnMiOlt7ImJ1ZmZlclZpZXciOjAsImNvbXBvbmVudFR5cGUiOjUxMjYsImNvdW50IjoyNCwidHlwZSI6IlZFQzMiLCJtaW4iOlstMC41LC0wLjUsLTAuNV0sIm1heCI6WzAuNSwwLjUsMC41XX0seyJidWZmZXJWaWV3IjoxLCJjb21wb25lbnRUeXBlIjo1MTI2LCJjb3VudCI6MjQsInR5cGUiOiJWRUMzIn0seyJidWZmZXJWaWV3IjoyLCJjb21wb25lbnRUeXBlIjo1MTIzLCJjb3VudCI6MzYsInR5cGUiOiJTQ0FMQVIifV19IIgCAABCSU4AAAAAPwAAAL8AAAC/AAAAPwAAAD8AAAC/AAAAPwAAAD8AAAA/AAAAPwAAAL8AAAA/AAAAvwAAAL8AAAA/AAAAvwAAAD8AAAA/AAAAvwAAAD8AAAC/AAAAvwAAAL8AAAC/AAAAvwAAAD8AAAC/AAAAvwAAAD8AAAA/AAAAPwAAAD8AAAA/AAAAPwAAAD8AAAC/AAAAvwAAAL8AAAA/AAAAvwAAAL8AAAC/AAAAPwAAAL8AAAC/AAAAPwAAAL8AAAA/AAAAvwAAAL8AAAA/AAAAPwAAAL8AAAA/AAAAPwAAAD8AAAA/AAAAvwAAAD8AAAA/AAAAPwAAAL8AAAC/AAAAvwAAAL8AAAC/AAAAvwAAAD8AAAC/AAAAPwAAAD8AAAC/AACAPwAAAAAAAAAAAACAPwAAAAAAAAAAAACAPwAAAAAAAAAAAACAPwAAAAAAAAAAAACAvwAAAAAAAAAAAACAvwAAAAAAAAAAAACAvwAAAAAAAAAAAACAvwAAAAAAAAAAAAAAAAAAgD8AAAAAAAAAAAAAgD8AAAAAAAAAAAAAgD8AAAAAAAAAAAAAgD8AAAAAAAAAAAAAgL8AAAAAAAAAAAAAgL8AAAAAAAAAAAAAgL8AAAAAAAAAAAAAgL8AAAAAAAAAAAAAAAAAAIA/AAAAAAAAAAAAAIA/AAAAAAAAAAAAAIA/AAAAAAAAAAAAAIA/AAAAAAAAAAAAAIC/AAAAAAAAAAAAAIC/AAAAAAAAAAAAAIC/AAAAAAAAAAAAAIC/AAABAAIAAAACAAMABAAFAAYABAAGAAcACAAJAAoACAAKAAsADAANAA4ADAAOAA8AEAARABIAEAASABMAFAAVABYAFAAWABcA";

const spot = (
  n: number,
  s: Omit<CitySpot, "id" | "description" | "modelUrl" | "link"> &
    Partial<Pick<CitySpot, "description" | "modelUrl" | "link">>,
): CitySpot => ({
  id: `c0000000-0000-0000-0000-0000000000${String(n).padStart(2, "0")}`,
  description: null,
  modelUrl: null,
  link: null,
  ...s,
});

/** Generic sample spots for the dev preview: neutral names, no claims about the real group. */
export function sampleSpots(): CitySpot[] {
  return [
    spot(1, {
      name: "Market Hall",
      description: "A big pink hall with a link to an internal page.",
      position: [2, 2, 0],
      scale: 2,
      color: "#FF8CC0",
      link: { href: "/music", label: "Open music", external: false },
    }),
    spot(2, {
      name: "Big Arena",
      description: "The tallest building, linking to an outside site.",
      position: [7.2, 1.9, 0],
      scale: 3,
      color: "#4D7CFF",
      link: { href: "https://example.com", label: "Open", external: true },
    }),
    spot(3, {
      name: "Study Hall",
      description: "A mint hall with no link at all.",
      position: [2, 6.2, 0],
      scale: 2.2,
      color: "#8BE8D4",
    }),
    spot(4, {
      name: "Corner Café",
      description: "A butter-yellow café that links to the schedule.",
      position: [7.4, 7.2, 0],
      scale: 1.7,
      color: "#FFE66D",
      link: { href: "/schedule", label: "See the schedule", external: false },
    }),
    spot(5, {
      name: "House A",
      position: [4.55, 4.65, 0],
      scale: 1,
      color: "#FFB3D1",
      link: { href: "/members", label: "Meet the members", external: false },
    }),
    spot(6, {
      name: "House B",
      position: [5.75, 4.65, 0],
      scale: 1,
      color: "#B8C8FF",
    }),
    spot(7, {
      name: "House C",
      position: [4.55, 5.85, 0],
      scale: 1,
      color: "#FFD9A8",
    }),
    spot(8, {
      name: "Broken Model",
      description:
        "Its model file does not load, so a plain building stands in.",
      position: [5.75, 5.85, 0],
      scale: 1,
      color: "#A8EBD9",
      modelUrl: "/kit-city/missing.glb",
    }),
    spot(9, {
      name: "Model Box",
      description: "A tiny .glb model, fitted to the spot's footprint.",
      position: [5.15, 7.05, 0],
      scale: 1,
      color: "#E0C4FF",
      modelUrl: SAMPLE_GLB,
    }),
  ];
}
