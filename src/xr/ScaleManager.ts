import modelsManifest from '../data/models.json';

export type ScaleMode = 'TABLETOP' | 'TRUE_SCALE';
export type ModelCategory = 'landmark' | 'planet';

export interface ModelDefinition {
  id: string;
  category: ModelCategory;
  name: string;
  location: string;
  year: string;
  realHeightMeters?: number;
  realWidthMeters?: number;
  realDepthMeters?: number;
  realDiameterKm?: number;
  glbPath: string;
  placeholderColor: string;
  subtitle: string;
}

export interface ComputedDimensionsMeters {
  width: number;
  height: number;
  depth: number;
  scaleFactorFromReal: number;
  scaleLabel: string;
  realPrimaryLabel: string;
}

const TABLETOP_MAX_METERS = 1.2;
const PLANET_TRUE_SCALE_DIVISOR = 10_000_000; // 1 : 10,000,000

const ALL_MODELS: ModelDefinition[] =
  modelsManifest.models as ModelDefinition[];

export function getAllModels(): ModelDefinition[] {
  return ALL_MODELS;
}

export function getModelById(id: string): ModelDefinition | undefined {
  return ALL_MODELS.find((m) => m.id === id);
}

export function getRealSizeMeters(model: ModelDefinition): {
  width: number;
  height: number;
  depth: number;
  longest: number;
} {
  if (model.category === 'planet') {
    const d = (model.realDiameterKm ?? 12_742) * 1000;
    return { width: d, height: d, depth: d, longest: d };
  }
  const h = model.realHeightMeters ?? 10;
  const w = model.realWidthMeters ?? h;
  const d = model.realDepthMeters ?? w;
  return {
    width: w,
    height: h,
    depth: d,
    longest: Math.max(w, h, d),
  };
}

export class ScaleManager {
  private mode: ScaleMode = 'TABLETOP';

  getMode(): ScaleMode {
    return this.mode;
  }

  setMode(mode: ScaleMode): void {
    this.mode = mode;
  }

  toggleMode(): ScaleMode {
    this.mode = this.mode === 'TABLETOP' ? 'TRUE_SCALE' : 'TABLETOP';
    return this.mode;
  }

  computeDimensions(model: ModelDefinition): ComputedDimensionsMeters {
    const real = getRealSizeMeters(model);

    if (this.mode === 'TABLETOP') {
      const factor = TABLETOP_MAX_METERS / real.longest;
      const denom = Math.round(1 / factor);
      return {
        width: real.width * factor,
        height: real.height * factor,
        depth: real.depth * factor,
        scaleFactorFromReal: factor,
        scaleLabel: `Tabletop (1 : ${denom.toLocaleString('en-US')})`,
        realPrimaryLabel:
          model.category === 'planet'
            ? `Diameter: ${(model.realDiameterKm ?? 0).toLocaleString('en-US')} km`
            : `Height: ${model.realHeightMeters ?? 0}m`,
      };
    }

    // TRUE_SCALE
    if (model.category === 'planet') {
      const factor = 1 / PLANET_TRUE_SCALE_DIVISOR;
      return {
        width: real.width * factor,
        height: real.height * factor,
        depth: real.depth * factor,
        scaleFactorFromReal: factor,
        scaleLabel: 'True Planet Ratio (1 : 10,000,000)',
        realPrimaryLabel: `Diameter: ${(model.realDiameterKm ?? 0).toLocaleString('en-US')} km`,
      };
    }

    return {
      width: real.width,
      height: real.height,
      depth: real.depth,
      scaleFactorFromReal: 1,
      scaleLabel: 'True Scale (1 : 1)',
      realPrimaryLabel: `Height: ${model.realHeightMeters ?? 0}m`,
    };
  }

  /**
   * Dynamically compares two models using real dimensions from models.json.
   */
  compareModels(idA: string, idB: string): string {
    const a = getModelById(idA);
    const b = getModelById(idB);
    if (!a || !b) return 'Select two exhibits to compare.';

    if (a.category === 'landmark' && b.category === 'landmark') {
      const ha = a.realHeightMeters ?? 0;
      const hb = b.realHeightMeters ?? 0;
      const diff = Math.abs(ha - hb);
      if (diff === 0) return `${a.name} and ${b.name} are the exact same height (${ha}m).`;
      const taller = ha > hb ? a : b;
      const shorter = ha > hb ? b : a;
      return `${taller.name} is ${diff}m taller than ${shorter.name}`;
    }

    if (a.category === 'planet' && b.category === 'planet') {
      const da = a.realDiameterKm ?? 0;
      const db = b.realDiameterKm ?? 0;
      const diff = Math.abs(da - db);
      const larger = da >= db ? a : b;
      const smaller = da >= db ? b : a;
      const ratio = (Math.max(da, db) / Math.max(1, Math.min(da, db))).toFixed(1);
      return `${larger.name} is ${diff.toLocaleString('en-US')} km (${ratio}×) wider than ${smaller.name}`;
    }

    const sizeA = getRealSizeMeters(a).height;
    const sizeB = getRealSizeMeters(b).height;
    const ratio = (Math.max(sizeA, sizeB) / Math.max(1, Math.min(sizeA, sizeB))).toFixed(0);
    const larger = sizeA >= sizeB ? a : b;
    const smaller = sizeA >= sizeB ? b : a;
    return `${larger.name} is ${ratio}× larger than ${smaller.name}`;
  }
}
