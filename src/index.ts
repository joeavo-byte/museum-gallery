import * as xb from 'xrblocks';
import { Lobby } from './components/Lobby';
import { Step1CubeScene } from './xr/Step1CubeScene';

document.addEventListener('DOMContentLoaded', () => {
  const options = new xb.Options();
  options.enableReticles();
  options.reticles.hoverRing = true;
  options.enableHands();
  options.enableDepth();
  options.enablePlaneDetection();
  options.lighting.enabled = true;
  options.lighting.useAmbientSH = true;
  options.lighting.useDirectionalLight = true;

  const sceneScript = new Step1CubeScene();
  const lobby = new Lobby({
    onEnterFreeExplore: () => {
      void sceneScript.spawnCubeInRoom();
    },
    onStartGuidedTour: () => {
      void sceneScript.spawnCubeInRoom();
    },
  });

  // Hide 2D Lobby automatically once an immersive WebXR session starts
  const origStart = sceneScript.onXRSessionStarted.bind(sceneScript);
  sceneScript.onXRSessionStarted = () => {
    lobby.hide();
    origStart();
  };

  xb.add(sceneScript);
  void xb.init(options);
});
