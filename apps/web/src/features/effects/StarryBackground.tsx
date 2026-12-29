import { useEffect, useRef } from 'react';
import { FX_LAYER_ID } from './fx';
import { startSky } from './sky';

/** Cała dekoracyjna warstwa za treścią: gwiazdy i pióra, zorza, poświata kursora, warstwa iskier. */
export function StarryBackground() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const glowRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!canvasRef.current || !glowRef.current) return;
    return startSky(canvasRef.current, glowRef.current);
  }, []);

  return (
    <>
      <canvas id="sky" ref={canvasRef} aria-hidden="true" />
      <div className="aurora" aria-hidden="true">
        <i />
        <i />
        <i />
      </div>
      <div className="cursor-glow" ref={glowRef} aria-hidden="true" />
      <div id={FX_LAYER_ID} aria-hidden="true" />
    </>
  );
}
