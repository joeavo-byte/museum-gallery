import * as THREE from 'three';
import * as xb from 'xrblocks';

export interface PlacementResult {
  usedDetectedPlane: boolean;
  position: THREE.Vector3;
}

const FALLBACK_DISTANCE_METERS = 1.5;
const FALLBACK_HEIGHT_METERS = 1.2;

const _forward = new THREE.Vector3();
const _camPos = new THREE.Vector3();

/**
 * Computes fallback spawn pose: 1.5m in front of the user at 1.2m height.
 */
export function getFallbackSpawnPosition(target = new THREE.Vector3()): THREE.Vector3 {
  const camera = xb.core.camera;
  camera.getWorldPosition(_camPos);
  camera.getWorldDirection(_forward);
  _forward.y = 0;
  if (_forward.lengthSq() < 1e-5) {
    _forward.set(0, 0, -1);
  } else {
    _forward.normalize();
  }

  target.copy(_camPos).addScaledVector(_forward, FALLBACK_DISTANCE_METERS);
  target.y = FALLBACK_HEIGHT_METERS;
  return target;
}

/**
 * Places an object onto a detected horizontal floor/table plane using XR Blocks.
 * If no plane is detected within timeoutSeconds, falls back to 1.5m in front of the user at 1.2m height.
 */
export async function placeObjectInRoom(
  object: THREE.Object3D,
  timeoutSeconds = 1.5
): Promise<PlacementResult> {
  try {
    const placed = await xb.world.placeOnHorizontalSurface(object, {
      seconds: timeoutSeconds,
    });
    if (placed) {
      return {
        usedDetectedPlane: true,
        position: object.position.clone(),
      };
    }
  } catch {
    // Gracefully fall back when plane detection is unavailable
  }

  const fallback = getFallbackSpawnPosition();
  object.position.copy(fallback);
  object.rotation.set(0, 0, 0);
  object.updateMatrixWorld(true);
  return {
    usedDetectedPlane: false,
    position: fallback,
  };
}
