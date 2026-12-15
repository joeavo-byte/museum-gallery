import * as THREE from 'three';

export type ExhibitWing = 'landmarks' | 'planets';

export type ExhibitId =
  | 'eiffel'
  | 'pyramid'
  | 'burj'
  | 'colosseum'
  | 'earth'
  | 'saturn'
  | 'jupiter'
  | 'mars';

export interface ExhibitSpec {
  id: ExhibitId;
  wing: ExhibitWing;
  title: string;
  subtitle: string;
  eraOrClass: string;
  truePrimaryMeters: number; // Height for landmarks; Equatorial diameter for planets
  trueSpanMeters: number; // Base width / span (ring diameter for Saturn)
  dimensionReadout: string;
  axialTiltDeg?: number;
  plinthFitMeters: number; // Normalized primary dimension when fitted comfortably to plinth
  sharedScaleMetersPerTrueMeter: number; // Locked wing-wide scale for True Relative Scale mode
  accentColor: string;
  summary: string;
  scaleNote: string;
}

export interface BuiltExhibit {
  id: ExhibitId;
  root: THREE.Group;
  guideGroup: THREE.Group;
  primarySizeLocal: number;
  baseRadiusLocal: number;
  update: (dt: number, elapsed: number, spinEnabled: boolean) => void;
  dispose: () => void;
}

export const WING_SHARED_SCALES: Record<ExhibitWing, number> = {
  // 1 : 1,000 -> 1 m in real life = 1 mm in gallery (Burj = 0.828m, Eiffel = 0.330m, Pyramid = 0.147m, Colosseum = 0.048m)
  landmarks: 1 / 1000,
  // 1 : 300,000,000 -> Jupiter = 0.466m, Saturn globe = 0.402m (rings 0.94m), Earth = 0.042m, Mars = 0.023m
  planets: 1 / 300_000_000,
};

export const EXHIBITS: Record<ExhibitId, ExhibitSpec> = {
  eiffel: {
    id: 'eiffel',
    wing: 'landmarks',
    title: 'Eiffel Tower',
    subtitle: 'Paris, France · 1889',
    eraOrClass: 'Wrought-Iron Lattice',
    truePrimaryMeters: 330,
    trueSpanMeters: 125,
    dimensionReadout: '330 m tall · 125 m base',
    plinthFitMeters: 0.62,
    sharedScaleMetersPerTrueMeter: WING_SHARED_SCALES.landmarks,
    accentColor: '#e6b86a',
    summary:
      'Gustave Eiffel’s 18,038-piece puddled-iron lattice tower. Its sweeping hyperbolic leg profile resists wind shear across three public observation decks.',
    scaleNote: '188× taller than a 1.75 m human silhouette.',
  },
  pyramid: {
    id: 'pyramid',
    wing: 'landmarks',
    title: 'Great Pyramid of Giza',
    subtitle: 'Giza Necropolis · c. 2560 BC',
    eraOrClass: 'Limestone Monument',
    truePrimaryMeters: 146.6,
    trueSpanMeters: 230.3,
    dimensionReadout: '146.6 m tall · 230.3 m base',
    plinthFitMeters: 0.34,
    sharedScaleMetersPerTrueMeter: WING_SHARED_SCALES.landmarks,
    accentColor: '#f0c975',
    summary:
      'Built from 2.3 million limestone blocks for Pharaoh Khufu. Originally crowned with gleaming Tura casing stone and an electrum pyramidion.',
    scaleNote: 'Base footprint spans over 5.3 hectares.',
  },
  burj: {
    id: 'burj',
    wing: 'landmarks',
    title: 'Burj Khalifa',
    subtitle: 'Dubai, UAE · 2010',
    eraOrClass: 'Supertall Bundled Tube',
    truePrimaryMeters: 828,
    trueSpanMeters: 155,
    dimensionReadout: '828 m tall · 163 floors',
    plinthFitMeters: 0.72,
    sharedScaleMetersPerTrueMeter: WING_SHARED_SCALES.landmarks,
    accentColor: '#7dc8ff',
    summary:
      'The tallest human structure ever built. Its Y-shaped bundled-tube core steps back in 27 spiral tiers to confuse vortex shedding in desert winds.',
    scaleNote: '2.51× taller than the Eiffel Tower.',
  },
  colosseum: {
    id: 'colosseum',
    wing: 'landmarks',
    title: 'Roman Colosseum',
    subtitle: 'Rome, Italy · 80 AD',
    eraOrClass: 'Travertine Amphitheatre',
    truePrimaryMeters: 48,
    trueSpanMeters: 189,
    dimensionReadout: '48 m tall · 189 × 156 m',
    plinthFitMeters: 0.13,
    sharedScaleMetersPerTrueMeter: WING_SHARED_SCALES.landmarks,
    accentColor: '#e2b587',
    summary:
      'The Flavian Amphitheatre held 65,000 spectators across three travertine arcades above the subterranean hypogeum machinery beneath the arena.',
    scaleNote: 'Low 48 m height contrasts with its 189 m ellipse.',
  },
  earth: {
    id: 'earth',
    wing: 'planets',
    title: 'Earth & Moon',
    subtitle: 'Terrestrial Planet · 1.00 AU',
    eraOrClass: 'Oceanic Biosphere',
    truePrimaryMeters: 12_742_000,
    trueSpanMeters: 12_742_000,
    dimensionReadout: '12,742 km dia · 23.44° tilt',
    axialTiltDeg: 23.44,
    plinthFitMeters: 0.36,
    sharedScaleMetersPerTrueMeter: WING_SHARED_SCALES.planets,
    accentColor: '#5cb8ff',
    summary:
      '71% liquid water surface beneath a nitrogen-oxygen atmosphere. Its 23.44° axial obliquity drives seasonal cycles, stabilized by our Moon.',
    scaleNote: 'Moon diameter (3,474 km) is 27% of Earth’s.',
  },
  saturn: {
    id: 'saturn',
    wing: 'planets',
    title: 'Saturn & Rings',
    subtitle: 'Gas Giant · 9.58 AU',
    eraOrClass: 'Oblate Ringed Giant',
    truePrimaryMeters: 120_536_000,
    trueSpanMeters: 282_000_000,
    dimensionReadout: '120,536 km · Rings 282,000 km',
    axialTiltDeg: 26.73,
    plinthFitMeters: 0.34,
    sharedScaleMetersPerTrueMeter: WING_SHARED_SCALES.planets,
    accentColor: '#f3d28f',
    summary:
      'Rapid 10.7-hour rotation flattens Saturn at its poles (0.902×). Its razor-thin water-ice A, B, and C rings span 282,000 km around a 26.73° tilt.',
    scaleNote: '9.46× wider than Earth; rings span 22× Earth.',
  },
  jupiter: {
    id: 'jupiter',
    wing: 'planets',
    title: 'Jupiter & Galilean Moons',
    subtitle: 'Gas Giant · 5.20 AU',
    eraOrClass: 'Jovian Giant',
    truePrimaryMeters: 139_820_000,
    trueSpanMeters: 139_820_000,
    dimensionReadout: '139,820 km dia · 3.13° tilt',
    axialTiltDeg: 3.13,
    plinthFitMeters: 0.44,
    sharedScaleMetersPerTrueMeter: WING_SHARED_SCALES.planets,
    accentColor: '#e8a87c',
    summary:
      'More massive than all other planets combined. Alternating ammonia jet streams frame the Great Red Spot alongside Io, Europa, Ganymede, and Callisto.',
    scaleNote: '10.97× Earth’s diameter — 1,300 Earths fit inside.',
  },
  mars: {
    id: 'mars',
    wing: 'planets',
    title: 'Mars & Phobos',
    subtitle: 'Terrestrial Planet · 1.52 AU',
    eraOrClass: 'Iron-Oxide World',
    truePrimaryMeters: 6_779_000,
    trueSpanMeters: 6_779_000,
    dimensionReadout: '6,779 km dia · 25.19° tilt',
    axialTiltDeg: 25.19,
    plinthFitMeters: 0.32,
    sharedScaleMetersPerTrueMeter: WING_SHARED_SCALES.planets,
    accentColor: '#e67855',
    summary:
      'Home to Olympus Mons and the 4,000 km Valles Marineris rift canyon. CO₂ polar caps wax and wane across an Earth-like 25.19° seasonal tilt.',
    scaleNote: '53% of Earth’s diameter (approx. half Earth size).',
  },
};

export const WING_EXHIBITS: Record<ExhibitWing, ExhibitId[]> = {
  landmarks: ['eiffel', 'pyramid', 'burj', 'colosseum'],
  planets: ['earth', 'saturn', 'jupiter', 'mars'],
};
