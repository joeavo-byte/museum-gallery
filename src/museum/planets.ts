import * as THREE from 'three';
import { createAtmosphereMaterial } from './shaders';
import {
  createEarthTextures,
  createJupiterTexture,
  createMarsTexture,
  createMoonTexture,
  createSaturnTextures,
} from './textures';
import { WING_SHARED_SCALES, type BuiltExhibit } from './types';

const S = WING_SHARED_SCALES.planets; // 1 : 300,000,000

function collectDisposables(root: THREE.Object3D): () => void {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) geometries.add(mesh.geometry);
    const mat = mesh.material;
    if (Array.isArray(mat)) {
      mat.forEach((m) => materials.add(m));
    } else if (mat) {
      materials.add(mat);
    }
  });

  materials.forEach((mat) => {
    const std = mat as THREE.MeshStandardMaterial;
    if (std.map) textures.add(std.map);
    if (std.roughnessMap) textures.add(std.roughnessMap);
    if (std.alphaMap) textures.add(std.alphaMap);
  });

  return () => {
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
    textures.forEach((t) => t.dispose());
  };
}

/**
 * Builds a museum-grade brass armillary meridian ring + axial tilt rod + equatorial ring
 * anchored around the tilted planet group.
 */
function createArmillaryGuide(
  radius: number,
  tiltRad: number,
  accentHex: number,
  ringScale = 1.26
): THREE.Group {
  const guide = new THREE.Group();

  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xd4af68,
    metalness: 0.9,
    roughness: 0.24,
  });
  const accentLineMat = new THREE.LineBasicMaterial({
    color: accentHex,
    transparent: true,
    opacity: 0.65,
  });

  const ringR = radius * ringScale;
  const tubeR = Math.max(radius * 0.022, 0.0012);

  // Outer vertical meridian ring
  const meridian = new THREE.Mesh(
    new THREE.TorusGeometry(ringR, tubeR, 12, 64),
    brassMat
  );
  guide.add(meridian);

  // Tilted axial group for pole rod + equatorial caliper ring
  const tilted = new THREE.Group();
  tilted.rotation.z = -tiltRad;

  const poleLen = ringR * 2.18;
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(tubeR * 0.72, tubeR * 0.72, poleLen, 10),
    brassMat
  );
  tilted.add(pole);

  // North & South brass finials
  const finialGeo = new THREE.ConeGeometry(tubeR * 1.9, tubeR * 4.5, 10);
  const northFinial = new THREE.Mesh(finialGeo, brassMat);
  northFinial.position.y = poleLen / 2 + tubeR * 1.5;
  const southFinial = new THREE.Mesh(finialGeo, brassMat);
  southFinial.rotation.x = Math.PI;
  southFinial.position.y = -poleLen / 2 - tubeR * 1.5;
  tilted.add(northFinial, southFinial);

  // Equatorial reference ring
  const eqPts: THREE.Vector3[] = [];
  const eqR = radius * 1.09;
  for (let i = 0; i <= 64; i++) {
    const a = (i / 64) * Math.PI * 2;
    eqPts.push(new THREE.Vector3(Math.cos(a) * eqR, 0, Math.sin(a) * eqR));
  }
  tilted.add(
    new THREE.LineLoop(
      new THREE.BufferGeometry().setFromPoints(eqPts),
      accentLineMat
    )
  );

  guide.add(tilted);
  return guide;
}

function createOrbitRing(orbitRadius: number, colorHex: number): THREE.LineLoop {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= 72; i++) {
    const a = (i / 72) * Math.PI * 2;
    pts.push(
      new THREE.Vector3(
        Math.cos(a) * orbitRadius,
        0,
        Math.sin(a) * orbitRadius
      )
    );
  }
  return new THREE.LineLoop(
    new THREE.BufferGeometry().setFromPoints(pts),
    new THREE.LineBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.36,
    })
  );
}

/**
 * Earth & Moon System
 * Earth diameter: 12,742 km | Moon diameter: 3,474 km | Tilt: 23.44°
 */
export function buildEarthSystem(): BuiltExhibit {
  const root = new THREE.Group();
  root.name = 'Exhibit_Earth';

  const earthDiam = 12_742_000 * S; // ~0.04247
  const earthR = earthDiam / 2;
  const moonR = (3_474_000 * S) / 2; // exact 27.3% relative radius!
  const tiltRad = THREE.MathUtils.degToRad(23.44);
  const centerY = earthR * 1.42;

  const systemPivot = new THREE.Group();
  systemPivot.position.y = centerY;
  root.add(systemPivot);

  const tiltGroup = new THREE.Group();
  tiltGroup.rotation.z = -tiltRad;
  systemPivot.add(tiltGroup);

  const { albedo, roughness, clouds } = createEarthTextures(4);

  const earthMesh = new THREE.Mesh(
    new THREE.SphereGeometry(earthR, 64, 48),
    new THREE.MeshStandardMaterial({
      map: albedo,
      roughnessMap: roughness,
      roughness: 0.85,
      metalness: 0.08,
    })
  );
  tiltGroup.add(earthMesh);

  const cloudMesh = new THREE.Mesh(
    new THREE.SphereGeometry(earthR * 1.022, 48, 36),
    new THREE.MeshStandardMaterial({
      map: clouds,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
      roughness: 0.95,
    })
  );
  tiltGroup.add(cloudMesh);

  const atmosphere = new THREE.Mesh(
    new THREE.SphereGeometry(earthR * 1.065, 48, 36),
    createAtmosphereMaterial(0x4aa8ff, 0.95, 3.2)
  );
  atmosphere.xb = { pointerEvents: 'none' };
  systemPivot.add(atmosphere);

  // Orbiting Moon (compressed orbital distance so it frames nicely beside Earth while keeping 1:1 diameter ratio)
  const moonOrbitR = earthR * 2.45;
  const moonPivot = new THREE.Group();
  moonPivot.rotation.z = THREE.MathUtils.degToRad(5.14);
  systemPivot.add(moonPivot);

  const moonMesh = new THREE.Mesh(
    new THREE.SphereGeometry(moonR, 32, 24),
    new THREE.MeshStandardMaterial({
      map: createMoonTexture(2, [188, 188, 186]),
      roughness: 0.92,
      metalness: 0.02,
    })
  );
  moonMesh.position.set(moonOrbitR, 0, 0);
  moonPivot.add(moonMesh);

  const guideGroup = createArmillaryGuide(earthR, tiltRad, 0x5cb8ff, 1.32);
  guideGroup.add(createOrbitRing(moonOrbitR, 0x7dc8ff));
  systemPivot.add(guideGroup);

  return {
    id: 'earth',
    root,
    guideGroup,
    primarySizeLocal: earthDiam,
    baseRadiusLocal: moonOrbitR + moonR,
    update: (dt, _elapsed, spinEnabled) => {
      if (!spinEnabled) return;
      earthMesh.rotation.y += dt * 0.28;
      cloudMesh.rotation.y += dt * 0.34;
      moonPivot.rotation.y += dt * 0.42;
      moonMesh.rotation.y = -moonPivot.rotation.y;
    },
    dispose: collectDisposables(root),
  };
}

/**
 * Saturn & Ring System
 * Equatorial diameter: 120,536 km | Rings outer: 282,000 km | Oblateness: 0.902 | Tilt: 26.73°
 */
export function buildSaturnSystem(): BuiltExhibit {
  const root = new THREE.Group();
  root.name = 'Exhibit_Saturn';

  const saturnDiam = 120_536_000 * S; // ~0.40179
  const saturnR = saturnDiam / 2;
  const ringInnerR = saturnR * 1.24;
  const ringOuterR = (282_000_000 * S) / 2; // ~0.470
  const tiltRad = THREE.MathUtils.degToRad(26.73);
  const centerY = ringOuterR * Math.sin(tiltRad) + saturnR * 0.32;

  const systemPivot = new THREE.Group();
  systemPivot.position.y = centerY;
  root.add(systemPivot);

  const tiltGroup = new THREE.Group();
  tiltGroup.rotation.z = -tiltRad;
  systemPivot.add(tiltGroup);

  const { planet, rings } = createSaturnTextures(4);

  const saturnGeo = new THREE.SphereGeometry(saturnR, 64, 48);
  const saturnMesh = new THREE.Mesh(
    saturnGeo,
    new THREE.MeshStandardMaterial({
      map: planet,
      roughness: 0.68,
      metalness: 0.04,
    })
  );
  saturnMesh.scale.set(1, 0.902, 1);
  tiltGroup.add(saturnMesh);

  // Radially UV-mapped ring disc
  const ringGeo = new THREE.RingGeometry(ringInnerR, ringOuterR, 128, 4);
  const posAttr = ringGeo.attributes.position;
  const uvAttr = ringGeo.attributes.uv;
  const v3 = new THREE.Vector3();
  for (let i = 0; i < posAttr.count; i++) {
    v3.fromBufferAttribute(posAttr, i);
    const r = v3.length();
    const u = THREE.MathUtils.clamp(
      (r - ringInnerR) / (ringOuterR - ringInnerR),
      0,
      1
    );
    uvAttr.setXY(i, u, 0.5);
  }
  uvAttr.needsUpdate = true;

  const ringMesh = new THREE.Mesh(
    ringGeo,
    new THREE.MeshStandardMaterial({
      map: rings,
      transparent: true,
      alphaTest: 0.02,
      side: THREE.DoubleSide,
      roughness: 0.72,
      metalness: 0.06,
    })
  );
  ringMesh.rotation.x = Math.PI / 2;
  tiltGroup.add(ringMesh);

  const atmosphere = new THREE.Mesh(
    new THREE.SphereGeometry(saturnR * 1.05, 48, 36),
    createAtmosphereMaterial(0xf5d79b, 0.55, 3.6)
  );
  atmosphere.scale.set(1, 0.902, 1);
  atmosphere.xb = { pointerEvents: 'none' };
  tiltGroup.add(atmosphere);

  // Orbiting Titan moon (5,149 km dia)
  const titanR = (5_149_000 * S) / 2;
  const titanOrbitR = ringOuterR * 1.18;
  const titanPivot = new THREE.Group();
  tiltGroup.add(titanPivot);

  const titanMesh = new THREE.Mesh(
    new THREE.SphereGeometry(titanR, 24, 18),
    new THREE.MeshStandardMaterial({
      color: 0xe3a857,
      roughness: 0.8,
      metalness: 0.04,
    })
  );
  titanMesh.position.set(titanOrbitR, 0, 0);
  titanPivot.add(titanMesh);

  const guideGroup = createArmillaryGuide(saturnR, tiltRad, 0xf3d28f, 1.38);
  const titanTrack = createOrbitRing(titanOrbitR, 0xf3d28f);
  titanTrack.rotation.z = -tiltRad;
  guideGroup.add(titanTrack);
  systemPivot.add(guideGroup);

  return {
    id: 'saturn',
    root,
    guideGroup,
    primarySizeLocal: saturnDiam,
    baseRadiusLocal: ringOuterR,
    update: (dt, _elapsed, spinEnabled) => {
      if (!spinEnabled) return;
      saturnMesh.rotation.y += dt * 0.38;
      ringMesh.rotation.z += dt * 0.04;
      titanPivot.rotation.y += dt * 0.25;
    },
    dispose: collectDisposables(root),
  };
}

/**
 * Jupiter & Galilean Moons
 * Equatorial diameter: 139,820 km | Oblateness: 0.935 | Tilt: 3.13°
 */
export function buildJupiterSystem(): BuiltExhibit {
  const root = new THREE.Group();
  root.name = 'Exhibit_Jupiter';

  const jupDiam = 139_820_000 * S; // ~0.46607
  const jupR = jupDiam / 2;
  const tiltRad = THREE.MathUtils.degToRad(3.13);
  const centerY = jupR * 1.24;

  const systemPivot = new THREE.Group();
  systemPivot.position.y = centerY;
  root.add(systemPivot);

  const tiltGroup = new THREE.Group();
  tiltGroup.rotation.z = -tiltRad;
  systemPivot.add(tiltGroup);

  const jupMesh = new THREE.Mesh(
    new THREE.SphereGeometry(jupR, 64, 48),
    new THREE.MeshStandardMaterial({
      map: createJupiterTexture(4),
      roughness: 0.64,
      metalness: 0.05,
    })
  );
  jupMesh.scale.set(1, 0.935, 1);
  tiltGroup.add(jupMesh);

  const atmosphere = new THREE.Mesh(
    new THREE.SphereGeometry(jupR * 1.05, 48, 36),
    createAtmosphereMaterial(0xf0b884, 0.58, 3.5)
  );
  atmosphere.scale.set(1, 0.935, 1);
  atmosphere.xb = { pointerEvents: 'none' };
  tiltGroup.add(atmosphere);

  // 4 Galilean Moons in 1:2:4 orbital resonance
  const moonSpecs = [
    { name: 'Io', diamKm: 3643, orbitMul: 1.28, speed: 0.9, color: [236, 206, 108] as [number, number, number] },
    { name: 'Europa', diamKm: 3122, orbitMul: 1.46, speed: 0.58, color: [224, 218, 205] as [number, number, number] },
    { name: 'Ganymede', diamKm: 5268, orbitMul: 1.68, speed: 0.36, color: [176, 168, 158] as [number, number, number] },
    { name: 'Callisto', diamKm: 4821, orbitMul: 1.94, speed: 0.22, color: [128, 120, 114] as [number, number, number] },
  ];

  const moonPivots: { pivot: THREE.Group; speed: number }[] = [];
  const guideGroup = createArmillaryGuide(jupR, tiltRad, 0xe8a87c, 1.18);

  moonSpecs.forEach((m, idx) => {
    const mR = (m.diamKm * 1000 * S) / 2;
    const orbitR = jupR * m.orbitMul;
    const pivot = new THREE.Group();
    pivot.rotation.y = idx * 1.4;
    tiltGroup.add(pivot);

    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(mR, 20, 16),
      new THREE.MeshStandardMaterial({
        map: createMoonTexture(2, m.color),
        roughness: 0.85,
      })
    );
    mesh.position.set(orbitR, 0, 0);
    pivot.add(mesh);
    moonPivots.push({ pivot, speed: m.speed });

    guideGroup.add(createOrbitRing(orbitR, 0xe8a87c));
  });

  systemPivot.add(guideGroup);

  return {
    id: 'jupiter',
    root,
    guideGroup,
    primarySizeLocal: jupDiam,
    baseRadiusLocal: jupR * 1.98,
    update: (dt, _elapsed, spinEnabled) => {
      if (!spinEnabled) return;
      jupMesh.rotation.y += dt * 0.42;
      for (const m of moonPivots) {
        m.pivot.rotation.y += dt * m.speed;
      }
    },
    dispose: collectDisposables(root),
  };
}

/**
 * Mars & Phobos
 * Equatorial diameter: 6,779 km | Tilt: 25.19°
 */
export function buildMarsSystem(): BuiltExhibit {
  const root = new THREE.Group();
  root.name = 'Exhibit_Mars';

  const marsDiam = 6_779_000 * S; // ~0.02260
  const marsR = marsDiam / 2;
  const tiltRad = THREE.MathUtils.degToRad(25.19);
  const centerY = marsR * 1.42;

  const systemPivot = new THREE.Group();
  systemPivot.position.y = centerY;
  root.add(systemPivot);

  const tiltGroup = new THREE.Group();
  tiltGroup.rotation.z = -tiltRad;
  systemPivot.add(tiltGroup);

  const marsMesh = new THREE.Mesh(
    new THREE.SphereGeometry(marsR, 64, 48),
    new THREE.MeshStandardMaterial({
      map: createMarsTexture(4),
      roughness: 0.88,
      metalness: 0.03,
    })
  );
  tiltGroup.add(marsMesh);

  const atmosphere = new THREE.Mesh(
    new THREE.SphereGeometry(marsR * 1.055, 48, 36),
    createAtmosphereMaterial(0xff8e66, 0.62, 3.3)
  );
  atmosphere.xb = { pointerEvents: 'none' };
  systemPivot.add(atmosphere);

  // Tiny Phobos moonlet
  const phobosOrbitR = marsR * 1.85;
  const phobosPivot = new THREE.Group();
  tiltGroup.add(phobosPivot);

  const phobos = new THREE.Mesh(
    new THREE.DodecahedronGeometry(marsR * 0.09, 1),
    new THREE.MeshStandardMaterial({ color: 0x8f8278, roughness: 0.94 })
  );
  phobos.scale.set(1.3, 0.9, 1.05);
  phobos.position.set(phobosOrbitR, 0, 0);
  phobosPivot.add(phobos);

  const guideGroup = createArmillaryGuide(marsR, tiltRad, 0xe67855, 1.32);
  guideGroup.add(createOrbitRing(phobosOrbitR, 0xe67855));
  systemPivot.add(guideGroup);

  return {
    id: 'mars',
    root,
    guideGroup,
    primarySizeLocal: marsDiam,
    baseRadiusLocal: phobosOrbitR,
    update: (dt, _elapsed, spinEnabled) => {
      if (!spinEnabled) return;
      marsMesh.rotation.y += dt * 0.26;
      phobosPivot.rotation.y += dt * 0.85;
    },
    dispose: collectDisposables(root),
  };
}
