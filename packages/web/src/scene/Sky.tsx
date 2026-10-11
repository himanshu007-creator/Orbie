import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { BackSide, Color, MathUtils, type ShaderMaterial } from 'three';
import { PALETTE as P } from './palette.ts';

const vertex =
  'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }';
const fragment = `
uniform vec3 top; uniform vec3 mid; uniform vec3 horizon; varying vec3 vP;
void main(){
  float h = clamp(vP.y * 0.5 + 0.5, 0.0, 1.0);
  vec3 c = h < 0.5 ? mix(horizon, mid, h * 2.0) : mix(mid, top, (h - 0.5) * 2.0);
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
}`;

const isNight = () => {
  const h = new Date().getHours();
  return h >= 23 || h < 6;
};

// Dusk by day, deeper violet after 23:00; the three colours ease toward the target instead of snapping.
export default function Sky() {
  const mat = useRef<ShaderMaterial>(null);
  const uniforms = useMemo(
    () => ({
      top: { value: new Color(P.sky.top) },
      mid: { value: new Color(P.sky.mid) },
      horizon: { value: new Color(P.sky.horizon) },
    }),
    [],
  );
  const target = useMemo(() => ({ top: new Color(), mid: new Color(), horizon: new Color() }), []);
  useFrame((_, dt) => {
    const set = isNight() ? P.night : P.sky;
    for (const k of ['top', 'mid', 'horizon'] as const) {
      target[k].set(set[k]);
      uniforms[k].value.lerp(target[k], MathUtils.damp(0, 1, 1.5, dt));
    }
  });
  return (
    <mesh scale={80} renderOrder={-1}>
      <sphereGeometry args={[1, 24, 16]} />
      <shaderMaterial
        ref={mat}
        uniforms={uniforms}
        vertexShader={vertex}
        fragmentShader={fragment}
        side={BackSide}
        depthWrite={false}
        fog={false}
      />
    </mesh>
  );
}
