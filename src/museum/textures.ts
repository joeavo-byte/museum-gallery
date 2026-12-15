import * as THREE from 'three';

function hash2D(x: number, y: number, seed = 1337): number {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

function valueNoise2D(x: number, y: number, seed = 1337): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2D(ix, iy, seed);
  const b = hash2D(ix + 1, iy, seed);
  const c = hash2D(ix, iy + 1, seed);
  const d = hash2D(ix + 1, iy + 1, seed);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbm2D(x: number, y: number, octaves = 4, seed = 1337): number {
  let value = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    value += amp * valueNoise2D(x * freq, y * freq, seed + i * 31);
    freq *= 2.02;
    amp *= 0.5;
  }
  return value;
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = anisotropy;
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return tex;
}

/** Weathered limestone courses for the Great Pyramid of Giza */
export function createLimestoneTexture(anisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 512;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  cCtx.fillStyle = '#c9ae7e';
  cCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#909090';
  bCtx.fillRect(0, 0, size, size);

  const rows = 24;
  const rowH = size / rows;
  for (let r = 0; r < rows; r++) {
    const y = r * rowH;
    const cols = 10 + (r % 3);
    const colW = size / cols;
    const offset = (r % 2) * (colW * 0.5);

    for (let c = -1; c <= cols; c++) {
      const x = c * colW + offset;
      const shade = 0.86 + hash2D(c + 10, r, 41) * 0.24;
      const red = Math.round(206 * shade);
      const green = Math.round(176 * shade);
      const blue = Math.round(125 * shade);
      cCtx.fillStyle = `rgb(${red}, ${green}, ${blue})`;
      cCtx.fillRect(x + 1, y + 1, colW - 2, rowH - 2);

      // Subtle weathering speckles
      const bVal = Math.round(135 + hash2D(c, r + 5, 99) * 85);
      bCtx.fillStyle = `rgb(${bVal}, ${bVal}, ${bVal})`;
      bCtx.fillRect(x + 2, y + 2, colW - 4, rowH - 4);
    }

    // Horizontal course mortar shadow
    cCtx.fillStyle = 'rgba(78, 60, 36, 0.32)';
    cCtx.fillRect(0, y, size, 1.5);
    bCtx.fillStyle = '#303030';
    bCtx.fillRect(0, y, size, 2);
  }

  return {
    map: finalizeTexture(colorCanvas, true, anisotropy, 3, 3),
    bumpMap: finalizeTexture(bumpCanvas, false, anisotropy, 3, 3),
  };
}

/** Curtain-wall glass & aluminum mullion texture for Burj Khalifa */
export function createGlassFacadeTexture(anisotropy: number): {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const w = 512;
  const h = 512;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = w;
  colorCanvas.height = h;
  const ctx = colorCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = w;
  roughCanvas.height = h;
  const rCtx = roughCanvas.getContext('2d')!;

  // Cool silver-sky curtain wall base
  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, '#5a7d96');
  grad.addColorStop(0.5, '#7ba2bd');
  grad.addColorStop(1, '#4c6d85');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  rCtx.fillStyle = '#242424'; // Smooth glass panels
  rCtx.fillRect(0, 0, w, h);

  const floors = 24;
  const floorH = h / floors;
  for (let f = 0; f < floors; f++) {
    const y = f * floorH;
    // Spandrel aluminum floor band
    ctx.fillStyle = 'rgba(218, 228, 236, 0.72)';
    ctx.fillRect(0, y, w, 3.2);
    rCtx.fillStyle = '#888888';
    rCtx.fillRect(0, y, w, 3.5);

    // Subtle interior warm window reflection variation
    const bays = 16;
    const bayW = w / bays;
    for (let b = 0; b < bays; b++) {
      const rnd = hash2D(b, f, 202);
      if (rnd > 0.72) {
        ctx.fillStyle = 'rgba(210, 235, 255, 0.25)';
        ctx.fillRect(b * bayW + 2, y + 4, bayW - 4, floorH - 5);
      }
    }
  }

  // Vertical stainless mullions
  const mullions = 16;
  const mulW = w / mullions;
  for (let m = 0; m < mullions; m++) {
    ctx.fillStyle = 'rgba(225, 234, 242, 0.65)';
    ctx.fillRect(m * mulW, 0, 2.2, h);
    rCtx.fillStyle = '#6c6c6c';
    rCtx.fillRect(m * mulW, 0, 2.2, h);
  }

  return {
    map: finalizeTexture(colorCanvas, true, anisotropy, 2, 4),
    roughnessMap: finalizeTexture(roughCanvas, false, anisotropy, 2, 4),
  };
}

/** Warm travertine stone texture for the Roman Colosseum */
export function createTravertineTexture(anisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#d4be98';
  ctx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y += 8) {
    const n = fbm2D(y * 0.03, 4.2, 3, 77);
    const v = Math.round(196 + n * 38);
    ctx.fillStyle = `rgba(${v}, ${Math.round(v * 0.89)}, ${Math.round(v * 0.72)}, 0.45)`;
    ctx.fillRect(0, y, size, 6);
  }

  for (let i = 0; i < 650; i++) {
    const x = hash2D(i, 1, 11) * size;
    const y = hash2D(i, 2, 11) * size;
    const w = 6 + hash2D(i, 3, 11) * 18;
    ctx.fillStyle =
      i % 2 === 0 ? 'rgba(130, 108, 78, 0.14)' : 'rgba(245, 232, 208, 0.16)';
    ctx.fillRect(x, y, w, 3);
  }

  return finalizeTexture(canvas, true, anisotropy, 2, 1);
}

/** Earth albedo, specular-roughness, and cloud textures */
export function createEarthTextures(anisotropy: number): {
  albedo: THREE.CanvasTexture;
  roughness: THREE.CanvasTexture;
  clouds: THREE.CanvasTexture;
} {
  const w = 1024;
  const h = 512;
  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = w;
  albedoCanvas.height = h;
  const aCtx = albedoCanvas.getContext('2d')!;
  const aImg = aCtx.createImageData(w, h);

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = w;
  roughCanvas.height = h;
  const rCtx = roughCanvas.getContext('2d')!;
  const rImg = rCtx.createImageData(w, h);

  const cloudCanvas = document.createElement('canvas');
  cloudCanvas.width = w;
  cloudCanvas.height = h;
  const cCtx = cloudCanvas.getContext('2d')!;
  const cImg = cCtx.createImageData(w, h);

  for (let py = 0; py < h; py++) {
    const v = py / h;
    const lat = (v - 0.5) * Math.PI; // -pi/2 to +pi/2
    const absLat = Math.abs(lat) / (Math.PI * 0.5);

    for (let px = 0; px < w; px++) {
      const u = px / w;
      const lon = u * Math.PI * 2;
      // Seamless 3D-ish spherical sampling mapped to 2D trig coordinates
      const sx = Math.cos(lat) * Math.cos(lon) * 2.1 + 3.2;
      const sy = Math.sin(lat) * 2.1 + 3.2;
      const sz = Math.cos(lat) * Math.sin(lon) * 2.1 + 3.2;

      const cont = fbm2D(sx + sz * 0.6, sy + sz * 0.4, 5, 42);
      const detail = fbm2D(sx * 3.1, sy * 3.1 + sz * 1.4, 3, 91);
      const moisture = fbm2D(sx * 1.7 + 7.1, sy * 1.7 - sz, 3, 19);

      const idx = (py * w + px) * 4;

      const iceThreshold = 0.82 - detail * 0.1;
      let r = 0;
      let g = 0;
      let b = 0;
      let rough = 180;

      if (absLat > iceThreshold) {
        // Polar ice caps
        r = 236;
        g = 243;
        b = 250;
        rough = 140;
      } else if (cont > 0.515) {
        // Continents: forest, savannah, desert, mountain
        const elev = (cont - 0.515) / 0.485;
        const arid = absLat < 0.42 && moisture < 0.47;
        if (elev > 0.48) {
          // Alpine ridges
          r = 165 + elev * 50;
          g = 158 + elev * 45;
          b = 146 + elev * 45;
        } else if (arid) {
          // Desert belt
          r = 198 + detail * 28;
          g = 164 + detail * 20;
          b = 112 + detail * 15;
        } else {
          // Lush temperate & tropical biomes
          r = 52 + moisture * 45;
          g = 112 + detail * 42;
          b = 48 + moisture * 25;
        }
        rough = 228;
      } else {
        // Bathymetric oceans
        const shelf = Math.max(0, (cont - 0.4) / 0.115);
        r = 14 + shelf * 28;
        g = 56 + shelf * 68;
        b = 118 + shelf * 70;
        rough = 56; // Specular water glint
      }

      aImg.data[idx] = Math.min(255, Math.max(0, r));
      aImg.data[idx + 1] = Math.min(255, Math.max(0, g));
      aImg.data[idx + 2] = Math.min(255, Math.max(0, b));
      aImg.data[idx + 3] = 255;

      rImg.data[idx] = rough;
      rImg.data[idx + 1] = rough;
      rImg.data[idx + 2] = rough;
      rImg.data[idx + 3] = 255;

      // Swirling cloud bands
      const swirl =
        fbm2D(sx * 2.4 + Math.sin(lat * 4) * 0.5, sy * 3.0 + sz * 1.2, 4, 303) +
        absLat * 0.08;
      const cloudAlpha = swirl > 0.54 ? Math.min(230, (swirl - 0.54) * 760) : 0;
      cImg.data[idx] = 250;
      cImg.data[idx + 1] = 252;
      cImg.data[idx + 2] = 255;
      cImg.data[idx + 3] = Math.round(cloudAlpha);
    }
  }

  aCtx.putImageData(aImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  cCtx.putImageData(cImg, 0, 0);

  return {
    albedo: finalizeTexture(albedoCanvas, true, anisotropy),
    roughness: finalizeTexture(roughCanvas, false, anisotropy),
    clouds: finalizeTexture(cloudCanvas, true, anisotropy),
  };
}

/** Cratered lunar / moon regolith texture */
export function createMoonTexture(
  anisotropy: number,
  baseTint: [number, number, number] = [192, 192, 188]
): THREE.CanvasTexture {
  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = `rgb(${baseTint[0]}, ${baseTint[1]}, ${baseTint[2]})`;
  ctx.fillRect(0, 0, w, h);

  // Dark basaltic maria patches
  for (let i = 0; i < 18; i++) {
    const x = hash2D(i, 1, 55) * w;
    const y = (0.2 + hash2D(i, 2, 55) * 0.6) * h;
    const rad = 18 + hash2D(i, 3, 55) * 44;
    const g = ctx.createRadialGradient(x, y, 2, x, y, rad);
    g.addColorStop(0, 'rgba(70, 72, 76, 0.35)');
    g.addColorStop(1, 'rgba(70, 72, 76, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  // Impact craters with bright ejecta rims
  for (let i = 0; i < 140; i++) {
    const x = hash2D(i, 4, 88) * w;
    const y = hash2D(i, 5, 88) * h;
    const r = 2 + hash2D(i, 6, 88) * 11;
    ctx.strokeStyle = 'rgba(245, 245, 245, 0.32)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = 'rgba(65, 65, 68, 0.28)';
    ctx.beginPath();
    ctx.arc(x, y, r * 0.78, 0, Math.PI * 2);
    ctx.fill();
  }

  return finalizeTexture(canvas, true, anisotropy);
}

/** Saturn ammonia bands & radial ring system texture */
export function createSaturnTextures(anisotropy: number): {
  planet: THREE.CanvasTexture;
  rings: THREE.CanvasTexture;
} {
  const w = 1024;
  const h = 512;
  const pCanvas = document.createElement('canvas');
  pCanvas.width = w;
  pCanvas.height = h;
  const pCtx = pCanvas.getContext('2d')!;

  for (let y = 0; y < h; y++) {
    const t = y / h;
    const band =
      Math.sin(t * 38) * 0.5 +
      Math.sin(t * 84 + 1.2) * 0.25 +
      Math.cos(t * 17) * 0.25;
    const polar = Math.pow(Math.abs(t - 0.5) * 2, 3.5);
    const r = Math.round(216 + band * 18 - polar * 54);
    const g = Math.round(192 + band * 16 - polar * 36);
    const b = Math.round(142 + band * 12 - polar * 12);
    pCtx.fillStyle = `rgb(${r}, ${g}, ${b})`;
    pCtx.fillRect(0, y, w, 1);
  }

  // Subtle horizontal atmospheric eddies
  for (let i = 0; i < 60; i++) {
    const y = hash2D(i, 1, 71) * h;
    pCtx.fillStyle =
      i % 2 === 0 ? 'rgba(255, 244, 214, 0.08)' : 'rgba(130, 108, 74, 0.08)';
    pCtx.fillRect(0, y, w, 2 + hash2D(i, 2, 71) * 6);
  }

  // 1D radial ring texture (u = 0 inner C ring -> u = 1 outer F ring)
  const rw = 1024;
  const rh = 16;
  const rCanvas = document.createElement('canvas');
  rCanvas.width = rw;
  rCanvas.height = rh;
  const rCtx = rCanvas.getContext('2d')!;
  const rImg = rCtx.createImageData(rw, rh);

  for (let x = 0; x < rw; x++) {
    const u = x / (rw - 1);
    let alpha = 0;
    let tint = 0.92;

    if (u >= 0.04 && u < 0.24) {
      // C Ring (crepe, translucent)
      alpha = 0.2 + 0.14 * Math.sin(u * 180);
      tint = 0.72;
    } else if (u >= 0.24 && u < 0.62) {
      // B Ring (bright, dense, rich ringlets)
      const ripple =
        0.5 + 0.3 * Math.sin(u * 290) + 0.2 * Math.cos(u * 610);
      alpha = 0.72 + ripple * 0.25;
      tint = 0.96 + ripple * 0.04;
    } else if (u >= 0.62 && u < 0.685) {
      // Cassini Division (dark gap)
      alpha = 0.04;
      tint = 0.55;
    } else if (u >= 0.685 && u < 0.92) {
      // A Ring with Encke Gap around u = 0.865
      if (Math.abs(u - 0.865) < 0.01) {
        alpha = 0.06;
      } else {
        alpha = 0.56 + 0.18 * Math.sin(u * 340);
      }
      tint = 0.88;
    } else if (u >= 0.955 && u < 0.975) {
      // Narrow F Ring
      alpha = 0.45;
      tint = 0.95;
    }

    const r = Math.min(255, Math.round(234 * tint));
    const g = Math.min(255, Math.round(216 * tint));
    const b = Math.min(255, Math.round(182 * tint));
    const a = Math.min(255, Math.max(0, Math.round(alpha * 255)));

    for (let y = 0; y < rh; y++) {
      const idx = (y * rw + x) * 4;
      rImg.data[idx] = r;
      rImg.data[idx + 1] = g;
      rImg.data[idx + 2] = b;
      rImg.data[idx + 3] = a;
    }
  }
  rCtx.putImageData(rImg, 0, 0);

  return {
    planet: finalizeTexture(pCanvas, true, anisotropy),
    rings: finalizeTexture(rCanvas, true, anisotropy),
  };
}

/** Jupiter turbulent belts + Great Red Spot */
export function createJupiterTexture(anisotropy: number): THREE.CanvasTexture {
  const w = 1024;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(w, h);

  for (let py = 0; py < h; py++) {
    const v = py / h;
    for (let px = 0; px < w; px++) {
      const u = px / w;
      const lon = u * Math.PI * 2;
      const sx = Math.cos(lon) * 2.0 + 4.0;
      const sz = Math.sin(lon) * 2.0 + 4.0;

      const turb = fbm2D(sx * 1.9 + sz * 0.7, v * 12, 4, 512) * 0.055;
      const latBand = v + turb;

      const z =
        Math.sin(latBand * 34) * 0.55 +
        Math.cos(latBand * 70 + 0.7) * 0.25 +
        Math.sin(latBand * 12) * 0.2;

      // Belt colors: cream zones vs rust-ochre belts
      let r = 212 + z * 34;
      let g = 178 + z * 42;
      let b = 138 + z * 44;

      // Polar darkening
      const polar = Math.pow(Math.abs(v - 0.5) * 2, 4);
      r -= polar * 65;
      g -= polar * 55;
      b -= polar * 35;

      // Great Red Spot around u = 0.62, v = 0.62 (southern hemisphere)
      const dx = (u - 0.62) * 6.5;
      const dy = (v - 0.62) * 12.5;
      const spotDist = Math.sqrt(dx * dx + dy * dy);
      if (spotDist < 1.0) {
        const spotBlend = Math.pow(1 - spotDist, 1.35);
        const swirlRing = 0.85 + 0.15 * Math.sin(spotDist * 18);
        r = r * (1 - spotBlend) + 206 * swirlRing * spotBlend;
        g = g * (1 - spotBlend) + 86 * swirlRing * spotBlend;
        b = b * (1 - spotBlend) + 58 * swirlRing * spotBlend;
      }

      const idx = (py * w + px) * 4;
      img.data[idx] = Math.min(255, Math.max(0, Math.round(r)));
      img.data[idx + 1] = Math.min(255, Math.max(0, Math.round(g)));
      img.data[idx + 2] = Math.min(255, Math.max(0, Math.round(b)));
      img.data[idx + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  return finalizeTexture(canvas, true, anisotropy);
}

/** Mars iron-oxide crust, Valles Marineris scar, dark maria & polar caps */
export function createMarsTexture(anisotropy: number): THREE.CanvasTexture {
  const w = 1024;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(w, h);

  for (let py = 0; py < h; py++) {
    const v = py / h;
    const absLat = Math.abs(v - 0.5) * 2;
    for (let px = 0; px < w; px++) {
      const u = px / w;
      const lon = u * Math.PI * 2;
      const sx = Math.cos(lon) * 2.2 + 5.0;
      const sz = Math.sin(lon) * 2.2 + 5.0;
      const n = fbm2D(sx + sz * 0.5, v * 5.0, 5, 808);

      let r = 198 + (n - 0.5) * 58;
      let g = 96 + (n - 0.5) * 42;
      let b = 62 + (n - 0.5) * 28;

      // Dark basaltic plains (Syrtis Major style)
      if (n < 0.44) {
        const dark = (0.44 - n) * 2.1;
        r -= dark * 72;
        g -= dark * 38;
        b -= dark * 22;
      }

      // Valles Marineris equatorial canyon scar
      const canyonU = Math.abs(u - 0.48);
      const canyonV = Math.abs(v - 0.53 + Math.sin(u * 26) * 0.012);
      if (canyonU < 0.14 && canyonV < 0.022) {
        const scar = (1 - canyonU / 0.14) * (1 - canyonV / 0.022);
        r -= scar * 68;
        g -= scar * 38;
        b -= scar * 24;
      }

      // CO2 polar ice caps
      if (absLat > 0.87 - n * 0.05) {
        r = 240;
        g = 232;
        b = 226;
      }

      const idx = (py * w + px) * 4;
      img.data[idx] = Math.min(255, Math.max(0, Math.round(r)));
      img.data[idx + 1] = Math.min(255, Math.max(0, Math.round(g)));
      img.data[idx + 2] = Math.min(255, Math.max(0, Math.round(b)));
      img.data[idx + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  return finalizeTexture(canvas, true, anisotropy);
}

/** Soft radial contact shadow texture for grounding pedestals & monuments */
export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(
    size / 2,
    size / 2,
    size * 0.06,
    size / 2,
    size / 2,
    size * 0.49
  );
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.34)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}
