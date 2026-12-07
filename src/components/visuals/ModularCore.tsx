import type { CSSProperties } from "react";
import { getTranslations } from "next-intl/server";

/** Bottom to top: the lit cells of each layer (names: About.core.layers). Index 4 of each grid is the core module. */
const lights = [[0, 8], [2, 6], [1, 5, 7], [3, 8], [0, 2, 6]];

/**
 * Modular Core: software architecture as five floating layers of modules around one central core,
 * drawn in CSS 3D (no WebGL). The layers assemble when the section first appears, then breathe
 * apart slowly; a signal travels up the spine that joins every layer's core.
 */
export default async function ModularCore() {
  const t = await getTranslations("About.core");
  const layers = (t.raw("layers") as string[]).map((name, index) => ({ name, lit: lights[index] }));
  return <figure className="mcore" aria-label={t("label")}>
    <ol className="mcore-legend" aria-hidden="true">
      {[...layers].reverse().map(({ name }) => <li key={name}>{name}</li>)}
    </ol>
    <div className="mcore-scene" aria-hidden="true">
      <div className="mcore-stack loop">
        {layers.map(({ name, lit }, index) => <div className="mc-layer" key={name} style={{ "--i": index } as CSSProperties}>
          <div className="mc-face">
            <div className="mc-grid">
              {Array.from({ length: 9 }, (_, cell) => <i key={cell}
                className={cell === 4 ? "mc-core" : lit.includes(cell) ? "mc-lit loop" : undefined}
                style={{ "--c": (cell + index * 3) % 9 } as CSSProperties} />)}
            </div>
          </div>
        </div>)}
        <div className="mc-spine" />
        <i className="mc-pulse loop" />
      </div>
    </div>
  </figure>;
}
