import * as THREE from 'three';

/**
 * Creates a smooth Fresnel limb-glow shader material for planetary atmospheres.
 * Uses AdditiveBlending and depthWrite: false so the underlying globe remains sharp.
 */
export function createAtmosphereMaterial(
  colorHex: number,
  intensity = 0.85,
  power = 3.4
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uIntensity: { value: intensity },
      uPower: { value: power },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormalWorld;
      varying vec3 vWorldPos;

      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPos.xyz;
        vNormalWorld = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uIntensity;
      uniform float uPower;
      varying vec3 vNormalWorld;
      varying vec3 vWorldPos;

      void main() {
        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        float ndotv = clamp(dot(normalize(vNormalWorld), viewDir), 0.0, 1.0);
        float rim = pow(1.0 - ndotv, uPower) * uIntensity;
        gl_FragColor = vec4(uColor * rim, rim);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.FrontSide,
  });
}

/**
 * Creates an animated subtle holographic scale-grid shader for the museum pedestal ring.
 */
export function createScaleGridDiscMaterial(colorHex: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uTime;
      varying vec2 vUv;

      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float r = length(p);
        if (r > 1.0) discard;

        // Concentric metric rings
        float rings = smoothstep(0.92, 0.99, cos(r * 25.1327));
        // Subtle radial crosshairs
        float crossX = smoothstep(0.012, 0.0, abs(p.x));
        float crossY = smoothstep(0.012, 0.0, abs(p.y));
        float outerRim = smoothstep(0.92, 0.985, r) * (1.0 - smoothstep(0.985, 1.0, r));
        float sweep = 0.08 * sin(r * 12.0 - uTime * 2.0) + 0.08;

        float alpha = (rings * 0.26 + max(crossX, crossY) * 0.22 + outerRim * 0.8 + sweep) * (1.0 - smoothstep(0.97, 1.0, r));
        gl_FragColor = vec4(uColor, clamp(alpha, 0.0, 0.72));
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}
