import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import * as xb from 'xrblocks';
import { THEME, trackEvent } from '../theme';
import { enableExhibitManipulation, triggerGrabHaptic } from '../xr/Interaction';
import { getFallbackSpawnPosition, placeObjectInRoom } from '../xr/Placement';
import { ScaleManager } from '../xr/ScaleManager';

export class Step1CubeScene extends xb.Script {
  private scaleManager = new ScaleManager();
  private cubeRoot = new THREE.Group();
  private cubeCore!: THREE.Mesh;
  private cubeFrame!: THREE.LineSegments;
  private shadowMesh!: THREE.Mesh;
  private galleryGrid?: THREE.GridHelper;
  private envRT?: THREE.WebGLRenderTarget;

  private infoCard!: xb.UICard;
  private statusText!: xb.UIText;
  private scaleText!: xb.UIText;
  private validatedOnce = false;
  private isPlacing = false;
  private readonly disposables: { dispose: () => void }[] = [];

  async init() {
    this.setupMuseumLighting();
    this.setupGalleryFloorGrid();
    this.buildMuseumCube();
    this.buildSpatialCard();

    // Attempt AR floor/table plane placement, otherwise 1.5m front / 1.2m height
    await this.spawnCubeInRoom();
  }

  private setupMuseumLighting() {
    const renderer = xb.core.renderer;
    if (renderer && renderer instanceof THREE.WebGLRenderer) {
      try {
        const pmrem = new THREE.PMREMGenerator(renderer);
        this.envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
        xb.core.scene.environment = this.envRT.texture;
        pmrem.dispose();
      } catch {
        // Ignore if PMREM is unavailable
      }
    }

    const hemi = new THREE.HemisphereLight(0xffffff, 0xe2e8f0, 1.5);
    const key = new THREE.DirectionalLight(0xfff7ea, 2.0);
    key.position.set(2.2, 3.8, 2.4);
    const rim = new THREE.DirectionalLight(0xdbeafe, 0.85);
    rim.position.set(-2.4, 2.0, -2.0);

    this.add(hemi, key, rim);
  }

  private setupGalleryFloorGrid() {
    // Clean white museum gallery floor grid for desktop preview (hidden in AR passthrough)
    const grid = new THREE.GridHelper(10, 20, 0xc9a86a, 0xcbd5e1);
    grid.position.y = 0;
    const mats = Array.isArray(grid.material) ? grid.material : [grid.material];
    mats.forEach((m) => {
      m.transparent = true;
      m.opacity = 0.45;
    });
    this.galleryGrid = grid;
    this.add(grid);
  }

  private buildMuseumCube() {
    this.cubeRoot.name = 'MuseumCube';
    const size = 0.3;

    const coreGeo = new THREE.BoxGeometry(size, size, size);
    const coreMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(THEME.accent),
      metalness: 0.45,
      roughness: 0.28,
    });
    this.cubeCore = new THREE.Mesh(coreGeo, coreMat);
    this.cubeCore.position.y = size / 2;

    const edgesGeo = new THREE.EdgesGeometry(coreGeo);
    const edgesMat = new THREE.LineBasicMaterial({
      color: new THREE.Color(THEME.primary),
    });
    this.cubeFrame = new THREE.LineSegments(edgesGeo, edgesMat);
    this.cubeFrame.position.copy(this.cubeCore.position);

    const shadowGeo = new THREE.CircleGeometry(0.24, 32);
    const shadowMat = new THREE.MeshBasicMaterial({
      color: 0x0f172a,
      transparent: true,
      opacity: 0.18,
      depthWrite: false,
    });
    this.shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
    this.shadowMesh.rotation.x = -Math.PI / 2;
    this.shadowMesh.position.y = 0.002;
    this.shadowMesh.xb = { pointerEvents: 'none' };

    this.cubeRoot.add(this.cubeCore, this.cubeFrame, this.shadowMesh);
    enableExhibitManipulation(this.cubeRoot);
    this.add(this.cubeRoot);

    this.disposables.push(
      coreGeo,
      coreMat,
      edgesGeo,
      edgesMat,
      shadowGeo,
      shadowMat
    );
  }

  private buildSpatialCard() {
    this.statusText = new xb.UIText({
      text: 'Scanning room planes...',
      style: { fontSize: 24, color: '#0F172A', width: '100%' },
    });

    this.scaleText = new xb.UIText({
      text: `Scale Mode: ${this.scaleManager.getMode()} · 0.30m Cube`,
      style: { fontSize: 24, color: '#475569', width: '100%' },
    });

    const spawnBtn = new xb.UIButton({
      label: 'Spawn / Place Cube',
      icon: 'view_in_ar',
      style: {
        flexGrow: 1,
        flexBasis: 0,
        height: 84,
        backgroundColor: '#0F172A',
        color: '#FFFFFF',
      },
      onClick: () => {
        void this.spawnCubeInRoom();
      },
    });

    const resetBtn = new xb.UIButton({
      label: 'Reset Cube',
      icon: 'restart_alt',
      style: {
        flexGrow: 1,
        flexBasis: 0,
        height: 84,
        backgroundColor: '#C9A86A',
        color: '#0F172A',
      },
      onClick: () => this.resetCubePose(),
    });

    this.infoCard = new xb.UICard({
      size: { width: 0.72, height: 'auto' },
      manipulation: true,
      edge: true,
      style: {
        flexDirection: 'column',
        gap: 14,
        padding: 22,
        backgroundColor: '#FFFFFF',
        borderRadius: 24,
      },
      children: [
        new xb.UIText({
          text: 'Spatial Museum · Step 1',
          style: { fontSize: 28, fontWeight: 'bold', color: '#0F172A' },
        }),
        this.statusText,
        this.scaleText,
        new xb.UIPanel({
          style: { width: '100%', flexDirection: 'row', gap: 12 },
          children: [spawnBtn, resetBtn],
        }),
      ],
    });

    this.infoCard.position.set(0.56, 1.32, -1.35);
    this.infoCard.rotation.y = -0.32;
    this.add(this.infoCard);
  }

  public async spawnCubeInRoom() {
    if (this.isPlacing) return;
    this.isPlacing = true;
    this.statusText.text = 'Placing AR cube...';

    const result = await placeObjectInRoom(this.cubeRoot, 1.2);
    this.cubeRoot.scale.setScalar(1);
    this.statusText.text = result.usedDetectedPlane
      ? 'Anchored on detected plane (Pinch to grab/scale)'
      : 'Spawned 1.5m ahead at 1.2m height (Drag/Pinch to move)';

    trackEvent('cube_spawned', {
      usedDetectedPlane: result.usedDetectedPlane,
    });
    this.isPlacing = false;
  }

  public resetCubePose() {
    const pos = getFallbackSpawnPosition();
    this.cubeRoot.position.copy(pos);
    this.cubeRoot.rotation.set(0, 0, 0);
    this.cubeRoot.scale.setScalar(1);
    this.statusText.text = 'Reset to 1.5m ahead, 1.2m height.';
  }

  onXRSessionStarted() {
    if (this.galleryGrid) {
      this.galleryGrid.visible = false;
    }
  }

  onXRSessionEnded() {
    if (this.galleryGrid) {
      this.galleryGrid.visible = true;
    }
  }

  onObjectManipulate(event: xb.ManipulationEvent) {
    if (event.owner === this.cubeRoot) {
      if (event.phase === 'start') {
        triggerGrabHaptic(event.source, 0.35, 35);
      }
      const s = event.owner.scale.x;
      const cm = Math.round(30 * s);
      this.scaleText.text = `Scale Mode: ${this.scaleManager.getMode()} · ${(0.3 * s).toFixed(2)}m (${cm} cm)`;
    }
  }

  update() {
    const dt = Math.min(xb.core.timer.getDelta(), 0.05);
    if (!xb.user.isManipulating(this.cubeRoot)) {
      this.cubeCore.rotation.y += dt * 0.35;
      this.cubeFrame.rotation.y = this.cubeCore.rotation.y;
    }

    if (!this.validatedOnce) {
      const report = xb.ui.validate(this.infoCard);
      if (report.ready) {
        this.validatedOnce = true;
        if (!report.ok) {
          console.warn('Step 1 Spatial UI validation issues:', report.issues);
        }
      }
    }
  }

  dispose() {
    this.galleryGrid?.geometry.dispose();
    if (this.galleryGrid) {
      const mats = Array.isArray(this.galleryGrid.material)
        ? this.galleryGrid.material
        : [this.galleryGrid.material];
      mats.forEach((m) => m.dispose());
    }
    this.envRT?.dispose();
    this.disposables.forEach((d) => d.dispose());
    super.dispose();
  }
}
