import * as THREE from 'three';
import {
  createGlassFacadeTexture,
  createLimestoneTexture,
  createTravertineTexture,
} from './textures';
import type { BuiltExhibit } from './types';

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
    if (std.bumpMap) textures.add(std.bumpMap);
    if (std.roughnessMap) textures.add(std.roughnessMap);
    if (std.alphaMap) textures.add(std.alphaMap);
  });

  return () => {
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
    textures.forEach((t) => t.dispose());
  };
}

function createHeightCaliper(
  height: number,
  offsetX: number,
  colorHex: number,
  extraTickHeight?: number
): THREE.Group {
  const group = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({
    color: colorHex,
    transparent: true,
    opacity: 0.85,
  });

  const poleGeo = new THREE.CylinderGeometry(0.0012, 0.0012, height, 8);
  const pole = new THREE.Mesh(poleGeo, mat);
  pole.position.set(offsetX, height / 2, 0);
  group.add(pole);

  const capGeo = new THREE.BoxGeometry(0.016, 0.0016, 0.002);
  const topCap = new THREE.Mesh(capGeo, mat);
  topCap.position.set(offsetX - 0.006, height, 0);
  const botCap = new THREE.Mesh(capGeo, mat);
  botCap.position.set(offsetX - 0.006, 0.001, 0);
  group.add(topCap, botCap);

  // Quarter ticks
  const tickGeo = new THREE.BoxGeometry(0.008, 0.0012, 0.0016);
  for (let i = 1; i < 4; i++) {
    const tick = new THREE.Mesh(tickGeo, mat);
    tick.position.set(offsetX - 0.003, (height * i) / 4, 0);
    group.add(tick);
  }

  if (extraTickHeight !== undefined && extraTickHeight < height) {
    const refMat = new THREE.MeshBasicMaterial({
      color: 0xf0c975,
      transparent: true,
      opacity: 0.9,
    });
    const refTick = new THREE.Mesh(
      new THREE.BoxGeometry(0.024, 0.0022, 0.0022),
      refMat
    );
    refTick.position.set(offsetX - 0.01, extraTickHeight, 0);
    group.add(refTick);
  }

  return group;
}

/**
 * Eiffel Tower (True scale native units: 0.330 m tall, 0.125 m base)
 */
export function buildEiffelTower(): BuiltExhibit {
  const root = new THREE.Group();
  root.name = 'Exhibit_EiffelTower';

  const ironMat = new THREE.MeshStandardMaterial({
    color: 0x5c4b3b,
    metalness: 0.78,
    roughness: 0.42,
  });
  const deckBronzeMat = new THREE.MeshStandardMaterial({
    color: 0x7d654a,
    metalness: 0.82,
    roughness: 0.34,
  });
  const stonePierMat = new THREE.MeshStandardMaterial({
    color: 0xc2b299,
    metalness: 0.05,
    roughness: 0.88,
  });
  const glassObsMat = new THREE.MeshPhysicalMaterial({
    color: 0x99c6e8,
    metalness: 0.15,
    roughness: 0.12,
    clearcoat: 0.9,
  });
  const beaconMat = new THREE.MeshStandardMaterial({
    color: 0xffdf99,
    emissive: 0xffc65c,
    emissiveIntensity: 1.4,
    roughness: 0.3,
  });

  // 1. Base terrace plinth & 4 masonry piers
  const terrace = new THREE.Mesh(
    new THREE.BoxGeometry(0.145, 0.004, 0.145),
    stonePierMat
  );
  terrace.position.y = 0.002;
  root.add(terrace);

  const legCurve = (t: number): number => {
    // Smooth hyperbolic curve from base half-span (0.056) to 2nd deck (0.018)
    return 0.056 * Math.pow(1 - 0.52 * t, 1.85) + 0.002;
  };

  const pierGeo = new THREE.BoxGeometry(0.02, 0.008, 0.02);
  const corners: [number, number][] = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ];
  for (const [sx, sz] of corners) {
    const pier = new THREE.Mesh(pierGeo, stonePierMat);
    pier.position.set(sx * 0.054, 0.008, sz * 0.054);
    root.add(pier);
  }

  // 2. Four curved lattice legs rising from y = 0.008 to y = 0.116 (2nd deck)
  const legSegs = 12;
  const strutTransforms: THREE.Matrix4[] = [];
  const dummy = new THREE.Object3D();
  const pA = new THREE.Vector3();
  const pB = new THREE.Vector3();
  const dir = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);

  const pushStrut = (a: THREE.Vector3, b: THREE.Vector3, thickness: number) => {
    const len = a.distanceTo(b);
    if (len < 1e-5) return;
    dummy.position.copy(a).add(b).multiplyScalar(0.5);
    dir.copy(b).sub(a).normalize();
    dummy.quaternion.setFromUnitVectors(up, dir);
    dummy.scale.set(thickness, len, thickness);
    dummy.updateMatrix();
    strutTransforms.push(dummy.matrix.clone());
  };

  for (let i = 0; i < legSegs; i++) {
    const t0 = i / legSegs;
    const t1 = (i + 1) / legSegs;
    const y0 = 0.008 + t0 * (0.116 - 0.008);
    const y1 = 0.008 + t1 * (0.116 - 0.008);
    const r0 = legCurve(t0);
    const r1 = legCurve(t1);
    const legThick = THREE.MathUtils.lerp(0.011, 0.0055, t0);

    for (const [sx, sz] of corners) {
      // Main outer rib + inner corner rib for authentic lattice leg volume
      pA.set(sx * r0, y0, sz * r0);
      pB.set(sx * r1, y1, sz * r1);
      pushStrut(pA, pB, legThick);

      const inner0 = r0 - 0.009 * (1 - t0 * 0.55);
      const inner1 = r1 - 0.009 * (1 - t1 * 0.55);
      pA.set(sx * inner0, y0, sz * inner0);
      pB.set(sx * inner1, y1, sz * inner1);
      pushStrut(pA, pB, legThick * 0.65);

      // Diagonal truss cross-brace inside each leg
      pA.set(sx * r0, y0, sz * r0);
      pB.set(sx * inner1, y1, sz * inner1);
      pushStrut(pA, pB, 0.0018);
    }
  }

  // 3. Upper tapering shaft from y = 0.116 to y = 0.276
  const upperSegs = 14;
  for (let i = 0; i < upperSegs; i++) {
    const t0 = i / upperSegs;
    const t1 = (i + 1) / upperSegs;
    const y0 = 0.116 + t0 * (0.276 - 0.116);
    const y1 = 0.116 + t1 * (0.276 - 0.116);
    const r0 = THREE.MathUtils.lerp(0.017, 0.0055, Math.pow(t0, 0.82));
    const r1 = THREE.MathUtils.lerp(0.017, 0.0055, Math.pow(t1, 0.82));
    const thick = THREE.MathUtils.lerp(0.0046, 0.0024, t0);

    for (let c = 0; c < 4; c++) {
      const [sx, sz] = corners[c];
      const [nx, nz] = corners[(c + 1) % 4];

      pA.set(sx * r0, y0, sz * r0);
      pB.set(sx * r1, y1, sz * r1);
      pushStrut(pA, pB, thick);

      // Horizontal collar ring
      pA.set(sx * r0, y0, sz * r0);
      pB.set(nx * r0, y0, nz * r0);
      pushStrut(pA, pB, 0.0018);

      // Diagonal lattice X-bracing
      pA.set(sx * r0, y0, sz * r0);
      pB.set(nx * r1, y1, nz * r1);
      pushStrut(pA, pB, 0.0013);
    }
  }

  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  const latticeInst = new THREE.InstancedMesh(
    unitBox,
    ironMat,
    strutTransforms.length
  );
  strutTransforms.forEach((m, idx) => latticeInst.setMatrixAt(idx, m));
  latticeInst.instanceMatrix.needsUpdate = true;
  latticeInst.computeBoundingSphere();
  root.add(latticeInst);

  // 4. Decorative skirt arches beneath 1st platform
  const archGeo = new THREE.TorusGeometry(0.025, 0.0022, 8, 24, Math.PI);
  for (let side = 0; side < 4; side++) {
    const arch = new THREE.Mesh(archGeo, deckBronzeMat);
    const angle = (side * Math.PI) / 2;
    arch.position.set(Math.sin(angle) * 0.031, 0.032, Math.cos(angle) * 0.031);
    arch.rotation.y = angle;
    root.add(arch);
  }

  // 5. First Observation Deck (y = 0.058)
  const deck1 = new THREE.Mesh(
    new THREE.BoxGeometry(0.072, 0.006, 0.072),
    deckBronzeMat
  );
  deck1.position.y = 0.058;
  const deck1Rail = new THREE.Mesh(
    new THREE.BoxGeometry(0.075, 0.0025, 0.075),
    ironMat
  );
  deck1Rail.position.y = 0.062;
  root.add(deck1, deck1Rail);

  // 6. Second Observation Deck (y = 0.116)
  const deck2 = new THREE.Mesh(
    new THREE.BoxGeometry(0.044, 0.0055, 0.044),
    deckBronzeMat
  );
  deck2.position.y = 0.116;
  const deck2Glass = new THREE.Mesh(
    new THREE.BoxGeometry(0.038, 0.004, 0.038),
    glassObsMat
  );
  deck2Glass.position.y = 0.1205;
  root.add(deck2, deck2Glass);

  // 7. Third Summit Platform, Cupola & Broadcast Spire (y = 0.276 .. 0.330)
  const deck3 = new THREE.Mesh(
    new THREE.BoxGeometry(0.017, 0.005, 0.017),
    deckBronzeMat
  );
  deck3.position.y = 0.276;
  const deck3Glass = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0065, 0.0075, 0.008, 12),
    glassObsMat
  );
  deck3Glass.position.y = 0.2825;
  const cupola = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0032, 0.006, 0.012, 12),
    deckBronzeMat
  );
  cupola.position.y = 0.2925;
  const spire = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0005, 0.0022, 0.031, 10),
    ironMat
  );
  spire.position.y = 0.314;
  const beacon = new THREE.Mesh(
    new THREE.SphereGeometry(0.0016, 10, 10),
    beaconMat
  );
  beacon.position.y = 0.329;
  root.add(deck3, deck3Glass, cupola, spire, beacon);

  // Guide group: 330m height calliper + 1.75m human scale reference + 125m footprint box
  const guideGroup = new THREE.Group();
  guideGroup.add(createHeightCaliper(0.33, 0.095, 0xe6b86a));

  const humanGeo = new THREE.CapsuleGeometry(0.0007, 0.001, 4, 6);
  const humanMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const human = new THREE.Mesh(humanGeo, humanMat);
  human.position.set(0.082, 0.0012, 0.045);
  guideGroup.add(human);

  const footPts = [
    new THREE.Vector3(-0.0625, 0.001, -0.0625),
    new THREE.Vector3(0.0625, 0.001, -0.0625),
    new THREE.Vector3(0.0625, 0.001, 0.0625),
    new THREE.Vector3(-0.0625, 0.001, 0.0625),
  ];
  const footGeo = new THREE.BufferGeometry().setFromPoints(footPts);
  guideGroup.add(
    new THREE.LineLoop(
      footGeo,
      new THREE.LineBasicMaterial({ color: 0xe6b86a })
    )
  );
  root.add(guideGroup);

  const dispose = collectDisposables(root);
  return {
    id: 'eiffel',
    root,
    guideGroup,
    primarySizeLocal: 0.33,
    baseRadiusLocal: 0.085,
    update: (_dt, elapsed) => {
      beaconMat.emissiveIntensity = 1.0 + 0.6 * Math.sin(elapsed * 3.0);
    },
    dispose,
  };
}

/**
 * Great Pyramid of Giza (True scale native units: 0.1466 m tall, 0.2303 m base)
 */
export function buildGreatPyramid(): BuiltExhibit {
  const root = new THREE.Group();
  root.name = 'Exhibit_GreatPyramid';

  const { map, bumpMap } = createLimestoneTexture(4);

  const sandMat = new THREE.MeshStandardMaterial({
    color: 0xc8a974,
    roughness: 0.94,
    metalness: 0.02,
  });
  const limestoneMat = new THREE.MeshStandardMaterial({
    map,
    bumpMap,
    bumpScale: 0.0025,
    roughness: 0.88,
    metalness: 0.04,
  });
  const casingCapMat = new THREE.MeshStandardMaterial({
    color: 0xf4e3be,
    roughness: 0.34,
    metalness: 0.22,
  });
  const darkRecessMat = new THREE.MeshStandardMaterial({
    color: 0x261d14,
    roughness: 0.95,
  });

  // 1. Desert Giza plateau plinth
  const basePlate = new THREE.Mesh(
    new THREE.BoxGeometry(0.256, 0.004, 0.256),
    sandMat
  );
  basePlate.position.y = 0.002;
  root.add(basePlate);

  // 2. Main limestone pyramid body (true 230.3m base diagonal radius = 0.2303 / sqrt(2) = 0.16285)
  const rBottom = 0.16285;
  const capRatio = 0.175;
  const totalH = 0.1466;
  const bodyH = totalH * (1 - capRatio);
  const rMid = rBottom * capRatio;

  const bodyGeo = new THREE.CylinderGeometry(rMid, rBottom, bodyH, 4, 1);
  bodyGeo.rotateY(Math.PI / 4);
  const bodyMesh = new THREE.Mesh(bodyGeo, limestoneMat);
  bodyMesh.position.y = 0.004 + bodyH / 2;
  root.add(bodyMesh);

  // 3. Stepped horizontal limestone course collars along lower facade
  const courseCount = 10;
  for (let i = 0; i < courseCount; i++) {
    const t = i / courseCount;
    const y = 0.006 + t * (bodyH * 0.92);
    const span = THREE.MathUtils.lerp(0.228, 0.06, t);
    const collar = new THREE.Mesh(
      new THREE.BoxGeometry(span, 0.0018, span),
      limestoneMat
    );
    collar.position.y = y;
    root.add(collar);
  }

  // 4. Smooth Tura limestone & electrum apex capstone
  const capH = totalH * capRatio;
  const capGeo = new THREE.ConeGeometry(rMid * 1.015, capH, 4);
  capGeo.rotateY(Math.PI / 4);
  const capMesh = new THREE.Mesh(capGeo, casingCapMat);
  capMesh.position.y = 0.004 + bodyH + capH / 2;
  root.add(capMesh);

  // 5. North-face entrance portal & chevron gable
  const portal = new THREE.Mesh(
    new THREE.BoxGeometry(0.012, 0.008, 0.008),
    darkRecessMat
  );
  portal.position.set(0, 0.022, 0.097);
  const gableL = new THREE.Mesh(
    new THREE.BoxGeometry(0.012, 0.0025, 0.005),
    casingCapMat
  );
  gableL.position.set(-0.004, 0.028, 0.095);
  gableL.rotation.z = 0.55;
  const gableR = gableL.clone();
  gableR.position.x = 0.004;
  gableR.rotation.z = -0.55;
  root.add(portal, gableL, gableR);

  // 6. Mortuary temple & causeway stub on East face
  const mortuary = new THREE.Mesh(
    new THREE.BoxGeometry(0.022, 0.006, 0.036),
    sandMat
  );
  mortuary.position.set(0.126, 0.006, 0);
  root.add(mortuary);

  // Guide group: 146.6m height calliper + 230.3m base outline
  const guideGroup = new THREE.Group();
  guideGroup.add(createHeightCaliper(0.1466, 0.148, 0xf0c975));
  const half = 0.2303 / 2;
  const footGeo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(-half, 0.005, -half),
    new THREE.Vector3(half, 0.005, -half),
    new THREE.Vector3(half, 0.005, half),
    new THREE.Vector3(-half, 0.005, half),
  ]);
  guideGroup.add(
    new THREE.LineLoop(
      footGeo,
      new THREE.LineBasicMaterial({ color: 0xf0c975 })
    )
  );
  root.add(guideGroup);

  return {
    id: 'pyramid',
    root,
    guideGroup,
    primarySizeLocal: 0.1466,
    baseRadiusLocal: 0.165,
    update: () => {},
    dispose: collectDisposables(root),
  };
}

/**
 * Burj Khalifa (True scale native units: 0.828 m tall, 0.155 m base)
 */
export function buildBurjKhalifa(): BuiltExhibit {
  const root = new THREE.Group();
  root.name = 'Exhibit_BurjKhalifa';

  const { map, roughnessMap } = createGlassFacadeTexture(4);

  const graniteMat = new THREE.MeshStandardMaterial({
    color: 0x3b4148,
    roughness: 0.55,
    metalness: 0.15,
  });
  const poolMat = new THREE.MeshPhysicalMaterial({
    color: 0x1e5c78,
    roughness: 0.08,
    metalness: 0.25,
    clearcoat: 1.0,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    map,
    roughnessMap,
    metalness: 0.82,
    roughness: 0.18,
  });
  const mullionMat = new THREE.MeshStandardMaterial({
    color: 0xd5dfe8,
    metalness: 0.92,
    roughness: 0.22,
  });
  const beaconMat = new THREE.MeshStandardMaterial({
    color: 0xbfe6ff,
    emissive: 0x7dc8ff,
    emissiveIntensity: 1.5,
    roughness: 0.2,
  });

  // 1. Podium & reflecting water plaza
  const plaza = new THREE.Mesh(
    new THREE.CylinderGeometry(0.088, 0.092, 0.006, 36),
    graniteMat
  );
  plaza.position.y = 0.003;
  const pool = new THREE.Mesh(
    new THREE.RingGeometry(0.064, 0.083, 40),
    poolMat
  );
  pool.rotation.x = -Math.PI / 2;
  pool.position.y = 0.0065;
  root.add(plaza, pool);

  // 2. Central hexagonal core shaft
  const core = new THREE.Mesh(
    new THREE.CylinderGeometry(0.007, 0.022, 0.605, 6),
    glassMat
  );
  core.position.y = 0.006 + 0.605 / 2;
  root.add(core);

  // 3. Y-shaped spiraling setback bundled tubes (18 stepped lobes across 3 wings)
  const wingHeights = [
    0.16, 0.21, 0.26, 0.31, 0.36, 0.41, 0.46, 0.51, 0.56,
  ];
  // Outer and inner bundled cylinders along 3 Y-axes (0, 120, 240 deg)
  for (let w = 0; w < 3; w++) {
    const angle = (w * Math.PI * 2) / 3;
    const ux = Math.cos(angle);
    const uz = Math.sin(angle);

    // Outer wing lobe (steps back in spiral order across the 3 wings)
    const outerH = 0.11 + w * 0.045;
    const outerR = 0.015;
    const outerMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(outerR * 0.88, outerR, outerH, 16),
      glassMat
    );
    outerMesh.position.set(ux * 0.048, 0.006 + outerH / 2, uz * 0.048);
    root.add(outerMesh);

    // Mid wing bundled tubes (2 tiers per wing)
    const midH = wingHeights[w * 2 + 1];
    const midR = 0.0135;
    const midMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(midR * 0.85, midR, midH, 16),
      glassMat
    );
    midMesh.position.set(ux * 0.032, 0.006 + midH / 2, uz * 0.032);
    root.add(midMesh);

    // Inner wing lobe rising high into the spire
    const innerH = wingHeights[Math.min(wingHeights.length - 1, w * 2 + 4)];
    const innerR = 0.0115;
    const innerMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(innerR * 0.78, innerR, innerH, 16),
      glassMat
    );
    innerMesh.position.set(ux * 0.017, 0.006 + innerH / 2, uz * 0.017);
    root.add(innerMesh);

    // Stainless steel vertical mullion fin along the wing spine
    const fin = new THREE.Mesh(
      new THREE.BoxGeometry(0.0022, midH + 0.04, 0.004),
      mullionMat
    );
    fin.position.set(ux * 0.044, 0.006 + (midH + 0.04) / 2, uz * 0.044);
    fin.rotation.y = -angle;
    root.add(fin);
  }

  // Secondary spiraling setback collars wrapping the upper core
  for (let s = 0; s < 6; s++) {
    const h = 0.34 + s * 0.046;
    const r = 0.014 - s * 0.0014;
    const tier = new THREE.Mesh(
      new THREE.CylinderGeometry(r * 0.86, r, 0.048, 9),
      glassMat
    );
    tier.position.y = h;
    tier.rotation.y = s * 0.42;
    root.add(tier);
  }

  // 4. Telescoping Steel Pinnacle Spire (y = 0.611 .. 0.828)
  const spireLower = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0028, 0.0055, 0.11, 12),
    mullionMat
  );
  spireLower.position.y = 0.611 + 0.055;
  const spireUpper = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0006, 0.0024, 0.107, 10),
    mullionMat
  );
  spireUpper.position.y = 0.721 + 0.0535;
  const beacon = new THREE.Mesh(
    new THREE.SphereGeometry(0.0022, 12, 12),
    beaconMat
  );
  beacon.position.y = 0.828;
  root.add(spireLower, spireUpper, beacon);

  // Guide group: 828m calliper with Eiffel (330m) comparison tick!
  const guideGroup = new THREE.Group();
  guideGroup.add(createHeightCaliper(0.828, 0.118, 0x7dc8ff, 0.33));
  root.add(guideGroup);

  const dispose = collectDisposables(root);
  return {
    id: 'burj',
    root,
    guideGroup,
    primarySizeLocal: 0.828,
    baseRadiusLocal: 0.095,
    update: (_dt, elapsed) => {
      beaconMat.emissiveIntensity = 1.1 + 0.7 * Math.sin(elapsed * 2.6);
    },
    dispose,
  };
}

/**
 * Roman Colosseum (True scale native units: 0.048 m tall, 0.189 × 0.156 m ellipse)
 */
export function buildColosseum(): BuiltExhibit {
  const root = new THREE.Group();
  root.name = 'Exhibit_Colosseum';

  const travertineMap = createTravertineTexture(4);
  const travertineMat = new THREE.MeshStandardMaterial({
    map: travertineMap,
    roughness: 0.8,
    metalness: 0.04,
  });
  const hypogeumMat = new THREE.MeshStandardMaterial({
    color: 0x8f664b,
    roughness: 0.92,
    metalness: 0.02,
  });
  const arenaSandMat = new THREE.MeshStandardMaterial({
    color: 0xd9c298,
    roughness: 0.9,
  });
  const piazzaMat = new THREE.MeshStandardMaterial({
    color: 0x78726a,
    roughness: 0.86,
  });

  const rxOuter = 0.0945; // 189m / 2
  const rzOuter = 0.078; // 156m / 2

  // 1. Travertine elliptical piazza base
  const piazzaGeo = new THREE.CylinderGeometry(1, 1, 0.003, 48);
  const piazza = new THREE.Mesh(piazzaGeo, piazzaMat);
  piazza.scale.set(rxOuter * 1.12, 1, rzOuter * 1.12);
  piazza.position.y = 0.0015;
  root.add(piazza);

  // 2. Elliptical Arcade Piers (3 stories + partial ruined 4th attic wall) via InstancedMesh
  const bays = 44;
  const pierGeo = new THREE.BoxGeometry(0.0042, 0.0115, 0.0055);
  const pierMatrices: THREE.Matrix4[] = [];
  const dummy = new THREE.Object3D();

  for (let tier = 0; tier < 4; tier++) {
    const y = 0.009 + tier * 0.0115;
    for (let b = 0; b < bays; b++) {
      const theta = (b / bays) * Math.PI * 2;
      // Authentic southern outer-wall ruin cutaway on tier 2 & 3
      const isCutaway =
        theta > Math.PI * 0.2 && theta < Math.PI * 0.85 && tier >= 2;
      if (isCutaway) continue;

      const x = Math.cos(theta) * (rxOuter - 0.003);
      const z = Math.sin(theta) * (rzOuter - 0.003);
      dummy.position.set(x, y, z);
      dummy.rotation.set(0, -theta, 0);
      dummy.scale.set(
        tier === 3 ? 1.8 : 1.0,
        tier === 3 ? 1.05 : 1.0,
        1.0
      );
      dummy.updateMatrix();
      pierMatrices.push(dummy.matrix.clone());
    }
  }

  const piersInst = new THREE.InstancedMesh(
    pierGeo,
    travertineMat,
    pierMatrices.length
  );
  pierMatrices.forEach((m, i) => piersInst.setMatrixAt(i, m));
  piersInst.instanceMatrix.needsUpdate = true;
  piersInst.computeBoundingSphere();
  root.add(piersInst);

  // 3. Continuous Elliptical Cornice Rings between stories
  const createEllipseRing = (
    rxIn: number,
    rzIn: number,
    rxOut: number,
    rzOut: number,
    height: number,
    arcRatio = 1
  ) => {
    const shape = new THREE.Shape();
    const segs = 48;
    const maxA = Math.PI * 2 * arcRatio;
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * maxA;
      const x = Math.cos(a) * rxOut;
      const y = Math.sin(a) * rzOut;
      if (i === 0) shape.moveTo(x, y);
      else shape.lineTo(x, y);
    }
    for (let i = segs; i >= 0; i--) {
      const a = (i / segs) * maxA;
      shape.lineTo(Math.cos(a) * rxIn, Math.sin(a) * rzIn);
    }
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: height,
      bevelEnabled: false,
      curveSegments: 16,
    });
    geo.rotateX(Math.PI / 2);
    return geo;
  };

  for (let tier = 0; tier < 3; tier++) {
    const cornice = new THREE.Mesh(
      createEllipseRing(
        rxOuter - 0.008,
        rzOuter - 0.008,
        rxOuter + 0.001,
        rzOuter + 0.001,
        0.0024
      ),
      travertineMat
    );
    cornice.position.y = 0.0155 + tier * 0.0115;
    root.add(cornice);
  }

  // 4. Stepped Interior Cavea Seating Bowl (3 concentric terraced ellipses)
  const caveaSteps = [
    { rxIn: 0.068, rzIn: 0.052, rxOut: 0.088, rzOut: 0.072, y: 0.036, h: 0.014 },
    { rxIn: 0.054, rzIn: 0.04, rxOut: 0.07, rzOut: 0.054, y: 0.025, h: 0.012 },
    { rxIn: 0.044, rzIn: 0.031, rxOut: 0.056, rzOut: 0.042, y: 0.014, h: 0.01 },
  ];
  for (const s of caveaSteps) {
    const tierMesh = new THREE.Mesh(
      createEllipseRing(s.rxIn, s.rzIn, s.rxOut, s.rzOut, s.h),
      travertineMat
    );
    tierMesh.position.y = s.y;
    root.add(tierMesh);
  }

  // 5. Sunken Hypogeum Corridor Maze & Half-Timbered Arena Deck
  const hypoBase = new THREE.Mesh(
    new THREE.CylinderGeometry(1, 1, 0.002, 36),
    hypogeumMat
  );
  hypoBase.scale.set(0.044, 1, 0.031);
  hypoBase.position.y = 0.004;
  root.add(hypoBase);

  // Hypogeum brick walls
  for (let r = -3; r <= 3; r++) {
    const zPos = r * 0.0072;
    const halfLen = 0.039 * Math.sqrt(Math.max(0.1, 1 - (zPos / 0.03) ** 2));
    const wall = new THREE.Mesh(
      new THREE.BoxGeometry(halfLen * 1.85, 0.005, 0.0018),
      hypogeumMat
    );
    wall.position.set(0, 0.0075, zPos);
    root.add(wall);
  }

  // Half-reconstructed wooden/sand arena floor on the West half
  const halfArenaGeo = new THREE.CylinderGeometry(
    1,
    1,
    0.0018,
    24,
    1,
    false,
    Math.PI * 0.5,
    Math.PI
  );
  const halfArena = new THREE.Mesh(halfArenaGeo, arenaSandMat);
  halfArena.scale.set(0.0435, 1, 0.0305);
  halfArena.position.y = 0.011;
  root.add(halfArena);

  // Guide group: 48m calliper + elliptical footprint outline
  const guideGroup = new THREE.Group();
  guideGroup.add(createHeightCaliper(0.048, 0.115, 0xe2b587));
  const ellPts: THREE.Vector3[] = [];
  for (let i = 0; i <= 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    ellPts.push(
      new THREE.Vector3(Math.cos(a) * rxOuter, 0.004, Math.sin(a) * rzOuter)
    );
  }
  guideGroup.add(
    new THREE.LineLoop(
      new THREE.BufferGeometry().setFromPoints(ellPts),
      new THREE.LineBasicMaterial({ color: 0xe2b587 })
    )
  );
  root.add(guideGroup);

  return {
    id: 'colosseum',
    root,
    guideGroup,
    primarySizeLocal: 0.048,
    baseRadiusLocal: 0.1,
    update: () => {},
    dispose: collectDisposables(root),
  };
}
