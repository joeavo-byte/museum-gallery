import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import * as xb from 'xrblocks';
import { MuseumAudio } from './audio';
import {
  buildBurjKhalifa,
  buildColosseum,
  buildEiffelTower,
  buildGreatPyramid,
} from './landmarks';
import {
  buildEarthSystem,
  buildJupiterSystem,
  buildMarsSystem,
  buildSaturnSystem,
} from './planets';
import { createScaleGridDiscMaterial } from './shaders';
import { createContactShadowTexture } from './textures';
import {
  EXHIBITS,
  WING_EXHIBITS,
  type BuiltExhibit,
  type ExhibitId,
  type ExhibitWing,
} from './types';

const PLINTH_HEIGHT = 0.046;
const PLINTH_RADIUS = 0.34;

function formatScaleDenominator(denom: number): string {
  if (denom >= 1_000_000) {
    const m = denom / 1_000_000;
    return `1 : ${m >= 100 ? Math.round(m) : m.toFixed(1)}M`;
  }
  if (denom >= 1_000) {
    return `1 : ${Math.round(denom).toLocaleString('en-US')}`;
  }
  return `1 : ${Math.max(1, Math.round(denom))}`;
}

function buildExhibitById(id: ExhibitId): BuiltExhibit {
  switch (id) {
    case 'eiffel':
      return buildEiffelTower();
    case 'pyramid':
      return buildGreatPyramid();
    case 'burj':
      return buildBurjKhalifa();
    case 'colosseum':
      return buildColosseum();
    case 'earth':
      return buildEarthSystem();
    case 'saturn':
      return buildSaturnSystem();
    case 'jupiter':
      return buildJupiterSystem();
    case 'mars':
      return buildMarsSystem();
  }
}

export class MuseumGallery extends xb.Script {
  private audio = new MuseumAudio();
  private envRenderTarget?: THREE.WebGLRenderTarget;

  // Museum Stage & Pedestal
  private stageGroup = new THREE.Group();
  private plinthGroup = new THREE.Group();
  private plinthSlate!: THREE.Mesh;
  private plinthCollar!: THREE.Mesh;
  private gridDiscMat!: THREE.ShaderMaterial;
  private gridDisc!: THREE.Mesh;
  private contactShadow!: THREE.Mesh;

  private primaryTurntable = new THREE.Group();
  private compareTurntable = new THREE.Group();
  private primaryHitProxy!: THREE.Mesh;
  private compareHitProxy!: THREE.Mesh;
  private compareBridgeGroup = new THREE.Group();
  private compareBridgeBar!: THREE.Mesh;

  // Exhibit Cache & Active State
  private exhibitCache = new Map<ExhibitId, BuiltExhibit>();
  private activeWing: ExhibitWing = 'landmarks';
  private activeId: ExhibitId = 'eiffel';
  private compareId: ExhibitId = 'burj';

  private compareMode = false;
  private trueRelativeScale = false;
  private guidesEnabled = true;
  private autoRotate = true;
  private userScale = 1.0;

  // Smooth Damping Targets
  private currentPrimaryScale = 1;
  private currentCompareScale = 1;
  private currentPrimaryX = 0;
  private currentCompareX = 0;
  private currentPlinthScaleX = 1;
  private validatedOnce = false;
  private elapsedSeconds = 0;
  private placingSurface = false;

  // Spatial UI Elements
  private curatorCard!: xb.UICard;
  private landmarksWingBtn!: xb.UIButton;
  private planetsWingBtn!: xb.UIButton;
  private slotButtons: xb.UIButton[] = [];

  private exhibitTitleText!: xb.UIText;
  private exhibitMetaText!: xb.UIText;
  private scaleBadgeText!: xb.UIText;
  private summaryText!: xb.UIText;
  private compareInfoText!: xb.UIText;
  private scaleValueText!: xb.UIText;
  private scaleSlider!: xb.UISlider;
  private compareToggle!: xb.UIToggle;
  private cycleCompareBtn!: xb.UIButton;
  private trueScaleToggle!: xb.UIToggle;
  private guidesToggle!: xb.UIToggle;
  private spinToggle!: xb.UIToggle;
  private placeBtn!: xb.UIButton;
  private statusText!: xb.UIText;

  private readonly disposables: { dispose: () => void }[] = [];

  init() {
    this.setupLightingAndEnvironment();
    this.setupStage();
    this.setupCuratorUI();
    this.applyWingAndExhibits(true);
  }

  private setupLightingAndEnvironment() {
    // Procedural RoomEnvironment for crisp PBR metallic, glass, and ocean reflections
    const renderer = xb.core.renderer;
    if (renderer && renderer instanceof THREE.WebGLRenderer) {
      try {
        const pmrem = new THREE.PMREMGenerator(renderer);
        this.envRenderTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
        xb.core.scene.environment = this.envRenderTarget.texture;
        pmrem.dispose();
      } catch {
        // Fallback gracefully if PMREM is unavailable
      }
    }

    // Warm/Cool 3-Point Museum Lighting Rig
    const hemi = new THREE.HemisphereLight(0xdbe8ff, 0x3a2f25, 1.45);
    const keyLight = new THREE.DirectionalLight(0xfff0d8, 2.35);
    keyLight.position.set(2.4, 3.8, 2.2);

    const rimLight = new THREE.DirectionalLight(0x8ec2ff, 1.05);
    rimLight.position.set(-2.5, 2.2, -2.0);

    const fillLight = new THREE.DirectionalLight(0xffffff, 0.55);
    fillLight.position.set(0, -1.5, 2.5);

    this.add(hemi, keyLight, rimLight, fillLight);
  }

  private setupStage() {
    const defaultY = xb.user.height - 0.54;
    this.stageGroup.name = 'MuseumStage';
    this.stageGroup.position.set(-0.24, defaultY, -1.25);

    // Enable automatic manipulation: base moves stage, exhibit spins turntable, pinch/wheel scales
    this.stageGroup.xb = {
      manipulation: {
        actions: {
          translate: {
            raySmoothing: true,
            minDistance: 0.65,
            maxDistance: 3.6,
          },
          rotate: {
            axis: 'y',
            space: 'local',
            sensitivity: 1.75,
          },
          scale: {
            minScale: 0.4,
            maxScale: 2.5,
          },
        },
      },
    };

    // Pedestal Plinth Assembly (acts as Translate handle)
    this.plinthGroup.name = 'MuseumPlinth';
    this.plinthGroup.xb = { manipulationHandle: { action: 'translate' } };

    const slateMat = new THREE.MeshStandardMaterial({
      color: 0x1d2129,
      roughness: 0.52,
      metalness: 0.28,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xd4af68,
      roughness: 0.24,
      metalness: 0.9,
    });

    const slateGeo = new THREE.CylinderGeometry(
      PLINTH_RADIUS,
      PLINTH_RADIUS * 1.06,
      PLINTH_HEIGHT,
      48
    );
    this.plinthSlate = new THREE.Mesh(slateGeo, slateMat);
    this.plinthSlate.position.y = -PLINTH_HEIGHT / 2;

    const collarGeo = new THREE.CylinderGeometry(
      PLINTH_RADIUS * 1.015,
      PLINTH_RADIUS * 1.015,
      0.008,
      48
    );
    this.plinthCollar = new THREE.Mesh(collarGeo, brassMat);
    this.plinthCollar.position.y = -0.005;

    this.gridDiscMat = createScaleGridDiscMaterial(0xe6b86a);
    const gridGeo = new THREE.CircleGeometry(PLINTH_RADIUS * 0.96, 48);
    this.gridDisc = new THREE.Mesh(gridGeo, this.gridDiscMat);
    this.gridDisc.rotation.x = -Math.PI / 2;
    this.gridDisc.position.y = 0.0015;
    this.gridDisc.xb = { pointerEvents: 'none' };

    const shadowTex = createContactShadowTexture();
    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    });
    const shadowGeo = new THREE.PlaneGeometry(
      PLINTH_RADIUS * 2.8,
      PLINTH_RADIUS * 2.8
    );
    this.contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
    this.contactShadow.rotation.x = -Math.PI / 2;
    this.contactShadow.position.y = -PLINTH_HEIGHT - 0.004;
    this.contactShadow.xb = { pointerEvents: 'none' };

    this.plinthGroup.add(
      this.plinthSlate,
      this.plinthCollar,
      this.gridDisc,
      this.contactShadow
    );
    this.stageGroup.add(this.plinthGroup);

    // Turntables & Invisible Hit Proxies for effortless Y-axis spin
    const proxyMat = new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const proxyGeo = new THREE.CylinderGeometry(0.26, 0.26, 0.64, 16);

    this.primaryHitProxy = new THREE.Mesh(proxyGeo, proxyMat);
    this.primaryHitProxy.position.y = 0.32;
    this.primaryHitProxy.xb = { manipulationHandle: { action: 'rotate' } };
    this.primaryTurntable.xb = { manipulationHandle: { action: 'rotate' } };
    this.primaryTurntable.add(this.primaryHitProxy);

    this.compareHitProxy = new THREE.Mesh(proxyGeo, proxyMat);
    this.compareHitProxy.position.y = 0.32;
    this.compareHitProxy.xb = { manipulationHandle: { action: 'rotate' } };
    this.compareTurntable.xb = { manipulationHandle: { action: 'rotate' } };
    this.compareTurntable.add(this.compareHitProxy);
    this.compareTurntable.visible = false;

    // Height comparison bridge beam (visible in Compare Mode)
    const bridgeMat = new THREE.MeshBasicMaterial({
      color: 0x7dc8ff,
      transparent: true,
      opacity: 0.78,
    });
    this.compareBridgeBar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0014, 0.0014, 1, 8),
      bridgeMat
    );
    this.compareBridgeBar.rotation.z = Math.PI / 2;
    this.compareBridgeGroup.add(this.compareBridgeBar);
    this.compareBridgeGroup.xb = { pointerEvents: 'none' };
    this.compareBridgeGroup.visible = false;

    this.stageGroup.add(
      this.primaryTurntable,
      this.compareTurntable,
      this.compareBridgeGroup
    );
    this.add(this.stageGroup);

    this.disposables.push(
      slateGeo,
      slateMat,
      collarGeo,
      brassMat,
      gridGeo,
      this.gridDiscMat,
      shadowGeo,
      shadowMat,
      shadowTex,
      proxyGeo,
      proxyMat,
      this.compareBridgeBar.geometry,
      bridgeMat
    );
  }

  private setupCuratorUI() {
    xb.ui.theme = 'grayGlass';

    this.landmarksWingBtn = new xb.UIButton({
      label: 'Landmarks',
      icon: 'account_balance',
      style: { flexGrow: 1, flexBasis: 0, height: 42 },
      onClick: () => this.selectWing('landmarks'),
    });
    this.planetsWingBtn = new xb.UIButton({
      label: 'Planets',
      icon: 'public',
      style: { flexGrow: 1, flexBasis: 0, height: 42 },
      onClick: () => this.selectWing('planets'),
    });

    // Four reusable exhibit buttons (2x2 grid)
    for (let i = 0; i < 4; i++) {
      const btn = new xb.UIButton({
        label: `Exhibit ${i + 1}`,
        style: { flexGrow: 1, flexBasis: 0, height: 38 },
        onClick: () => {
          const list = WING_EXHIBITS[this.activeWing];
          if (list[i]) this.selectExhibit(list[i]);
        },
      });
      this.slotButtons.push(btn);
    }

    this.exhibitTitleText = new xb.UIText({
      text: 'Eiffel Tower',
      style: { fontSize: 24, fontWeight: 'bold', color: '#ffffff' },
    });
    this.exhibitMetaText = new xb.UIText({
      text: 'Paris, France · 1889',
      style: { fontSize: 15, color: '#cbd5e1' },
    });
    this.scaleBadgeText = new xb.UIText({
      text: '330 m tall · Scale 1 : 532',
      style: { fontSize: 16, fontWeight: 'bold', color: '#e6b86a' },
    });
    this.summaryText = new xb.UIText({
      text: '',
      style: {
        width: '100%',
        fontSize: 15,
        lineHeight: 1.32,
        color: '#e2e8f0',
        whiteSpace: 'pre-line',
      },
    });
    this.compareInfoText = new xb.UIText({
      text: '',
      style: {
        width: '100%',
        fontSize: 14,
        color: '#93c5fd',
        whiteSpace: 'pre-line',
      },
    });

    this.scaleValueText = new xb.UIText({
      text: '1.00×',
      style: { fontSize: 15, fontWeight: 'bold', color: '#ffffff' },
    });
    this.scaleSlider = new xb.UISlider({
      ariaLabel: 'Exhibit zoom scale',
      min: 0.4,
      max: 2.5,
      step: 0.05,
      value: 1.0,
      style: { width: '100%', height: 34 },
      onInput: (val) => {
        this.userScale = val;
        this.stageGroup.scale.setScalar(val);
        this.scaleValueText.text = `${val.toFixed(2)}×`;
        this.refreshScaleReadout();
      },
    });

    this.compareToggle = new xb.UIToggle({
      ariaLabel: 'Compare side-by-side',
      checked: false,
      style: { ':checked': { backgroundColor: '#3b82f6', color: '#ffffff' } },
      onChange: (checked) => {
        this.compareMode = checked;
        this.audio.playSelectChime(checked ? 659.25 : 440);
        this.applyWingAndExhibits(false);
      },
    });
    this.cycleCompareBtn = new xb.UIButton({
      label: 'Pair: Burj',
      style: { height: 32, paddingLeft: 12, paddingRight: 12 },
      onClick: () => this.cycleComparisonExhibit(),
    });

    this.trueScaleToggle = new xb.UIToggle({
      ariaLabel: 'True wing relative scale',
      checked: false,
      style: { ':checked': { backgroundColor: '#d4af68', color: '#111827' } },
      onChange: (checked) => {
        this.trueRelativeScale = checked;
        this.audio.playSelectChime(checked ? 587.33 : 493.88);
        this.refreshPlaqueAndTargets();
      },
    });

    this.guidesToggle = new xb.UIToggle({
      ariaLabel: 'Museum scale guides',
      checked: true,
      style: { ':checked': { backgroundColor: '#10b981', color: '#ffffff' } },
      onChange: (checked) => {
        this.guidesEnabled = checked;
        this.audio.playSelectChime(checked ? 554.37 : 415.3);
        this.syncGuideVisibility();
      },
    });

    this.spinToggle = new xb.UIToggle({
      ariaLabel: 'Auto-rotate exhibit',
      checked: true,
      style: { ':checked': { backgroundColor: '#8b5cf6', color: '#ffffff' } },
      onChange: (checked) => {
        this.autoRotate = checked;
      },
    });

    this.placeBtn = new xb.UIButton({
      label: 'Place on Surface',
      icon: 'layers',
      style: { flexGrow: 1, flexBasis: 0, height: 38 },
      onClick: () => {
        void this.handlePlaceOnSurface();
      },
    });
    const resetBtn = new xb.UIButton({
      label: 'Reset Pose',
      icon: 'restart_alt',
      style: { flexGrow: 1, flexBasis: 0, height: 38 },
      onClick: () => this.resetPose(),
    });

    this.statusText = new xb.UIText({
      text: 'Drag plinth to move · Drag model to spin · Pinch to scale',
      style: {
        width: '100%',
        fontSize: 13,
        color: '#94a3b8',
        textAlign: 'center',
      },
    });

    this.curatorCard = new xb.UICard({
      size: { width: 0.58, height: 'auto' },
      manipulation: true,
      edge: true,
      style: {
        flexDirection: 'column',
        gap: 10,
        padding: 18,
        backgroundColor: 'rgba(18, 22, 30, 0.92)',
        borderRadius: 22,
      },
      children: [
        // Wing Header Row
        new xb.UIPanel({
          style: { width: '100%', flexDirection: 'row', gap: 8 },
          children: [this.landmarksWingBtn, this.planetsWingBtn],
        }),
        // 2x2 Exhibit Selector
        new xb.UIPanel({
          style: { width: '100%', flexDirection: 'column', gap: 6 },
          children: [
            new xb.UIPanel({
              style: { width: '100%', flexDirection: 'row', gap: 8 },
              children: [this.slotButtons[0], this.slotButtons[1]],
            }),
            new xb.UIPanel({
              style: { width: '100%', flexDirection: 'row', gap: 8 },
              children: [this.slotButtons[2], this.slotButtons[3]],
            }),
          ],
        }),
        // Curated Info Plaque
        new xb.UIPanel({
          style: {
            width: '100%',
            flexDirection: 'column',
            gap: 4,
            padding: 12,
            borderRadius: 14,
            backgroundColor: 'rgba(255, 255, 255, 0.06)',
          },
          children: [
            this.exhibitTitleText,
            this.exhibitMetaText,
            this.scaleBadgeText,
            this.summaryText,
            this.compareInfoText,
          ],
        }),
        // Zoom Scale Slider
        new xb.UIPanel({
          style: {
            width: '100%',
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
          },
          children: [
            new xb.UIText({
              text: 'Inspect Magnification',
              style: { fontSize: 15, color: '#e2e8f0' },
            }),
            this.scaleValueText,
          ],
        }),
        this.scaleSlider,
        // Compare Side-by-Side Row
        new xb.UIPanel({
          style: {
            width: '100%',
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 8,
          },
          children: [
            new xb.UIText({
              text: 'Compare Side-by-Side',
              style: { fontSize: 15, color: '#e2e8f0', flexGrow: 1 },
            }),
            this.cycleCompareBtn,
            this.compareToggle,
          ],
        }),
        // True Relative Scale Row
        new xb.UIPanel({
          style: {
            width: '100%',
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
          },
          children: [
            new xb.UIText({
              text: 'True Wing Relative Scale',
              style: { fontSize: 15, color: '#e2e8f0' },
            }),
            this.trueScaleToggle,
          ],
        }),
        // Scale Guides & Auto-Rotate Row
        new xb.UIPanel({
          style: {
            width: '100%',
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 12,
          },
          children: [
            new xb.UIPanel({
              style: {
                flexGrow: 1,
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'center',
              },
              children: [
                new xb.UIText({
                  text: 'Guides / Tilt',
                  style: { fontSize: 14, color: '#e2e8f0' },
                }),
                this.guidesToggle,
              ],
            }),
            new xb.UIPanel({
              style: {
                flexGrow: 1,
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'center',
              },
              children: [
                new xb.UIText({
                  text: 'Spin',
                  style: { fontSize: 14, color: '#e2e8f0' },
                }),
                this.spinToggle,
              ],
            }),
          ],
        }),
        // Action Footer
        new xb.UIPanel({
          style: { width: '100%', flexDirection: 'row', gap: 8 },
          children: [this.placeBtn, resetBtn],
        }),
        this.statusText,
      ],
    });

    this.curatorCard.position.set(0.46, xb.user.height - 0.28, -1.1);
    this.curatorCard.rotation.y = -0.34;
    this.add(this.curatorCard);
  }

  private getOrCreateExhibit(id: ExhibitId): BuiltExhibit {
    let built = this.exhibitCache.get(id);
    if (!built) {
      built = buildExhibitById(id);
      this.exhibitCache.set(id, built);
    }
    return built;
  }

  private selectWing(wing: ExhibitWing) {
    if (this.activeWing === wing) return;
    this.activeWing = wing;
    const list = WING_EXHIBITS[wing];
    this.activeId = list[0];
    this.compareId = list[1];
    this.audio.playWingTransition(wing === 'planets');
    this.applyWingAndExhibits(false);
  }

  private selectExhibit(id: ExhibitId) {
    if (this.activeId === id) return;
    this.activeId = id;
    if (this.compareId === id) {
      const list = WING_EXHIBITS[this.activeWing];
      this.compareId = list.find((x) => x !== id) ?? list[0];
    }
    this.audio.playSelectChime(523.25);
    this.applyWingAndExhibits(false);
  }

  private cycleComparisonExhibit() {
    const list = WING_EXHIBITS[this.activeWing].filter(
      (id) => id !== this.activeId
    );
    const idx = list.indexOf(this.compareId);
    this.compareId = list[(idx + 1) % list.length];
    if (!this.compareMode) {
      this.compareMode = true;
      this.compareToggle.checked = true;
    }
    this.audio.playSelectChime(622.25);
    this.applyWingAndExhibits(false);
  }

  private clearTurntableModels(turntable: THREE.Group, hitProxy: THREE.Mesh) {
    for (let i = turntable.children.length - 1; i >= 0; i--) {
      const child = turntable.children[i];
      if (child !== hitProxy) {
        turntable.remove(child);
      }
    }
  }

  private applyWingAndExhibits(immediate: boolean) {
    // Update Wing tab button colors
    this.landmarksWingBtn.style.backgroundColor =
      this.activeWing === 'landmarks'
        ? 'rgba(230, 184, 106, 0.32)'
        : 'rgba(255, 255, 255, 0.08)';
    this.planetsWingBtn.style.backgroundColor =
      this.activeWing === 'planets'
        ? 'rgba(92, 184, 255, 0.32)'
        : 'rgba(255, 255, 255, 0.08)';

    // Update 4 slot button labels & highlight active
    const list = WING_EXHIBITS[this.activeWing];
    const shortLabels: Record<ExhibitId, string> = {
      eiffel: 'Eiffel Tower',
      pyramid: 'Great Pyramid',
      burj: 'Burj Khalifa',
      colosseum: 'Colosseum',
      earth: 'Earth & Moon',
      saturn: 'Saturn & Rings',
      jupiter: 'Jupiter',
      mars: 'Mars & Phobos',
    };

    list.forEach((id, idx) => {
      const btn = this.slotButtons[idx];
      btn.label = shortLabels[id];
      btn.style.backgroundColor =
        id === this.activeId
          ? 'rgba(255, 255, 255, 0.24)'
          : 'rgba(255, 255, 255, 0.06)';
    });

    // Mount primary exhibit
    this.clearTurntableModels(this.primaryTurntable, this.primaryHitProxy);
    const primaryBuilt = this.getOrCreateExhibit(this.activeId);
    this.primaryTurntable.add(primaryBuilt.root);

    // Mount comparison exhibit if enabled
    this.clearTurntableModels(this.compareTurntable, this.compareHitProxy);
    if (this.compareMode) {
      const compBuilt = this.getOrCreateExhibit(this.compareId);
      this.compareTurntable.add(compBuilt.root);
      this.compareTurntable.visible = true;
      this.compareBridgeGroup.visible = true;
    } else {
      this.compareTurntable.visible = false;
      this.compareBridgeGroup.visible = false;
    }

    // Update pedestal grid shader accent color
    const spec = EXHIBITS[this.activeId];
    this.gridDiscMat.uniforms.uColor.value.set(spec.accentColor);

    this.cycleCompareBtn.label = `Pair: ${shortLabels[this.compareId].split(' ')[0]}`;
    this.syncGuideVisibility();
    this.refreshPlaqueAndTargets();

    if (immediate) {
      this.currentPrimaryScale = this.computeTargetScale(this.activeId);
      this.currentCompareScale = this.computeTargetScale(this.compareId);
      this.primaryTurntable.scale.setScalar(this.currentPrimaryScale);
      this.compareTurntable.scale.setScalar(this.currentCompareScale);
    }
  }

  private computeTargetScale(id: ExhibitId): number {
    const spec = EXHIBITS[id];
    const built = this.getOrCreateExhibit(id);
    if (this.compareMode || this.trueRelativeScale) {
      // Shared locked wing scale (1.0 in native local wing units)
      return 1.0;
    }
    return spec.plinthFitMeters / built.primarySizeLocal;
  }

  private syncGuideVisibility() {
    const primary = this.getOrCreateExhibit(this.activeId);
    primary.guideGroup.visible = this.guidesEnabled;
    if (this.compareMode) {
      const comp = this.getOrCreateExhibit(this.compareId);
      comp.guideGroup.visible = this.guidesEnabled;
    }
  }

  private refreshScaleReadout() {
    const spec = EXHIBITS[this.activeId];
    const lockedWing = this.compareMode || this.trueRelativeScale;
    const baseMetersPerTrueMeter = lockedWing
      ? spec.sharedScaleMetersPerTrueMeter
      : spec.plinthFitMeters / spec.truePrimaryMeters;
    const effective = baseMetersPerTrueMeter * this.userScale;
    const denom = 1 / effective;
    const modeLabel = this.compareMode
      ? 'Locked Compare'
      : this.trueRelativeScale
        ? 'True Wing Scale'
        : 'Plinth Fit';
    this.scaleBadgeText.text = `${spec.dimensionReadout} · ${modeLabel} (${formatScaleDenominator(denom)})`;
  }

  private refreshPlaqueAndTargets() {
    const spec = EXHIBITS[this.activeId];
    this.exhibitTitleText.text = spec.title;
    this.exhibitMetaText.text = `${spec.subtitle} · ${spec.eraOrClass}`;
    this.scaleBadgeText.style.color = spec.accentColor;
    this.summaryText.text = spec.summary;

    if (this.compareMode) {
      const compSpec = EXHIBITS[this.compareId];
      const ratio = spec.truePrimaryMeters / compSpec.truePrimaryMeters;
      const metric = this.activeWing === 'landmarks' ? 'taller' : 'wider';
      const relStr =
        ratio >= 1
          ? `${ratio.toFixed(2)}× ${metric} than ${compSpec.title}`
          : `${(1 / ratio).toFixed(2)}× smaller than ${compSpec.title}`;
      this.compareInfoText.text = `Comparing (${this.activeWing === 'landmarks' ? '1 : 1,000' : '1 : 300M'}): ${spec.title} is ${relStr}.`;
      this.compareInfoText.style.color = '#93c5fd';
    } else {
      this.compareInfoText.text = spec.scaleNote;
      this.compareInfoText.style.color = '#a7f3d0';
    }

    this.refreshScaleReadout();
  }

  private async handlePlaceOnSurface() {
    if (this.placingSurface) return;
    this.placingSurface = true;
    this.placeBtn.disabled = true;
    this.statusText.text = 'Scanning for a horizontal table or floor plane...';

    try {
      const placed = await xb.world.placeOnHorizontalSurface(this.stageGroup, {
        seconds: 2.5,
      });
      if (placed) {
        this.stageGroup.position.y += PLINTH_HEIGHT;
        this.audio.playSelectChime(659.25);
        this.statusText.text =
          'Pedestal anchored on detected surface. Drag plinth to adjust.';
      } else {
        this.audio.playSelectChime(392.0);
        this.statusText.text =
          'No physical planes detected (simulator/AR pending). Drag plinth to place manually.';
      }
    } catch {
      this.statusText.text =
        'Surface detection unavailable here. Drag plinth to move freely.';
    } finally {
      this.placingSurface = false;
      this.placeBtn.disabled = false;
    }
  }

  private resetPose() {
    this.audio.playSelectChime(440);
    this.userScale = 1.0;
    this.scaleSlider.value = 1.0;
    this.scaleValueText.text = '1.00×';
    this.stageGroup.position.set(-0.24, xb.user.height - 0.54, -1.25);
    this.stageGroup.rotation.set(0, 0, 0);
    this.stageGroup.scale.setScalar(1.0);
    this.curatorCard.position.set(0.46, xb.user.height - 0.28, -1.1);
    this.curatorCard.rotation.set(0, -0.34, 0);
    this.curatorCard.scale.setScalar(1.0);
    this.primaryTurntable.rotation.set(0, 0, 0);
    this.compareTurntable.rotation.set(0, 0, 0);
    this.statusText.text = 'Gallery pose reset.';
    this.refreshScaleReadout();
  }

  onObjectManipulate(event: xb.ManipulationEvent) {
    if (event.owner === this.stageGroup && event.action === 'scale') {
      const s = THREE.MathUtils.clamp(event.scale.x, 0.4, 2.5);
      this.userScale = s;
      this.scaleSlider.value = s;
      this.scaleValueText.text = `${s.toFixed(2)}×`;
      this.refreshScaleReadout();
    }
  }

  update() {
    const dt = Math.min(xb.core.timer.getDelta(), 0.05);
    this.elapsedSeconds += dt;

    // Validate spatial UI layout once ready
    if (!this.validatedOnce) {
      const report = xb.ui.validate(this.curatorCard);
      if (report.ready) {
        this.validatedOnce = true;
        if (!report.ok) {
          console.warn('Spatial UI validation issues:', report.issues);
        }
      }
    }

    this.gridDiscMat.uniforms.uTime.value = this.elapsedSeconds;

    // Smooth scale & side-by-side separation damping
    const targetPrimaryScale = this.computeTargetScale(this.activeId);
    const targetCompareScale = this.computeTargetScale(this.compareId);
    const primaryBuilt = this.getOrCreateExhibit(this.activeId);
    const compBuilt = this.getOrCreateExhibit(this.compareId);

    this.currentPrimaryScale = THREE.MathUtils.damp(
      this.currentPrimaryScale,
      targetPrimaryScale,
      8,
      dt
    );
    this.currentCompareScale = THREE.MathUtils.damp(
      this.currentCompareScale,
      targetCompareScale,
      8,
      dt
    );

    this.primaryTurntable.scale.setScalar(this.currentPrimaryScale);
    this.compareTurntable.scale.setScalar(this.currentCompareScale);

    // Separation distance in Compare Mode accounts for Saturn rings or wide bases
    const pHalfSpan = primaryBuilt.baseRadiusLocal * targetPrimaryScale;
    const cHalfSpan = compBuilt.baseRadiusLocal * targetCompareScale;
    const targetSep = this.compareMode
      ? Math.max(0.24, (pHalfSpan + cHalfSpan) * 0.65 + 0.08)
      : 0;
    const targetPrimaryX = this.compareMode ? -targetSep * 0.55 : 0;
    const targetCompareX = this.compareMode ? targetSep * 0.55 : 0;
    const targetPlinthX = this.compareMode
      ? Math.max(1.45, (targetSep + pHalfSpan + cHalfSpan) / PLINTH_RADIUS)
      : 1.0;

    this.currentPrimaryX = THREE.MathUtils.damp(
      this.currentPrimaryX,
      targetPrimaryX,
      8,
      dt
    );
    this.currentCompareX = THREE.MathUtils.damp(
      this.currentCompareX,
      targetCompareX,
      8,
      dt
    );
    this.currentPlinthScaleX = THREE.MathUtils.damp(
      this.currentPlinthScaleX,
      targetPlinthX,
      8,
      dt
    );

    this.primaryTurntable.position.x = this.currentPrimaryX;
    this.compareTurntable.position.x = this.currentCompareX;
    this.plinthSlate.scale.set(this.currentPlinthScaleX, 1, 1);
    this.plinthCollar.scale.set(this.currentPlinthScaleX, 1, 1);
    this.gridDisc.scale.set(this.currentPlinthScaleX, 1, 1);
    this.contactShadow.scale.set(this.currentPlinthScaleX, 1, 1);

    // Update Comparison Height Bridge
    if (this.compareMode) {
      const heightMul = this.activeWing === 'planets' ? 1.24 : 1.0;
      const topA =
        primaryBuilt.primarySizeLocal * heightMul * this.currentPrimaryScale;
      const topB =
        compBuilt.primarySizeLocal * heightMul * this.currentCompareScale;
      const topY = Math.max(topA, topB) + 0.03;
      const span = Math.max(
        0.02,
        Math.abs(this.currentCompareX - this.currentPrimaryX)
      );
      this.compareBridgeBar.position.set(
        (this.currentPrimaryX + this.currentCompareX) * 0.5,
        topY,
        0
      );
      this.compareBridgeBar.scale.set(1, span, 1);
    }

    // Turntable gentle auto-spin (for landmarks) & internal celestial motion (for planets)
    if (this.autoRotate && !xb.user.isManipulating(this.stageGroup)) {
      if (this.activeWing === 'landmarks') {
        this.primaryTurntable.rotation.y += dt * 0.22;
        if (this.compareMode) {
          this.compareTurntable.rotation.y += dt * 0.22;
        }
      }
    }

    primaryBuilt.update(dt, this.elapsedSeconds, this.autoRotate);
    if (this.compareMode) {
      compBuilt.update(dt, this.elapsedSeconds, this.autoRotate);
    }
  }

  dispose() {
    this.audio.dispose();
    this.envRenderTarget?.dispose();
    this.exhibitCache.forEach((ex) => ex.dispose());
    this.exhibitCache.clear();
    this.disposables.forEach((d) => d.dispose());
    super.dispose();
  }
}
