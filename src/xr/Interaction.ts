import * as THREE from 'three';
import * as xb from 'xrblocks';

export interface ManipulationConfig {
  minScale?: number;
  maxScale?: number;
  minDistance?: number;
  maxDistance?: number;
}

/**
 * Configures XR Blocks automatic manipulation on an exhibit object:
 * - Pinch / drag to grab and move
 * - Two-hand pinch or scroll wheel to scale
 * - Rotate handle / Y-axis rotation
 */
export function enableExhibitManipulation(
  object: THREE.Object3D,
  config: ManipulationConfig = {}
): void {
  const {
    minScale = 0.25,
    maxScale = 3.5,
    minDistance = 0.5,
    maxDistance = 5.0,
  } = config;

  object.xb = {
    manipulation: {
      actions: {
        translate: {
          raySmoothing: true,
          minDistance,
          maxDistance,
        },
        rotate: {
          axis: 'y',
          space: 'local',
          sensitivity: 1.5,
        },
        scale: {
          minScale,
          maxScale,
        },
      },
    },
  };
}

/**
 * Triggers subtle WebXR controller haptic feedback on grab if supported by the device.
 */
export function triggerGrabHaptic(
  source: xb.InteractionSource | undefined,
  intensity = 0.35,
  durationMs = 40
): void {
  const controller = source?.controller as
    | (THREE.Object3D & {
        gamepad?: Gamepad;
        inputSource?: XRInputSource;
      })
    | undefined;
  const gamepad = controller?.gamepad ?? controller?.inputSource?.gamepad;
  const actuators = gamepad?.hapticActuators;
  if (actuators && actuators.length > 0) {
    const actuator = actuators[0] as GamepadHapticActuator & {
      pulse?: (value: number, duration: number) => Promise<boolean>;
    };
    if (typeof actuator.pulse === 'function') {
      void actuator.pulse(intensity, durationMs).catch(() => {});
    }
  }
}
