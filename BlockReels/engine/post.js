// "Maxed out" look: image-based reflections on the plastic, ground-truth ambient occlusion (soft contact shadows
// in every corner and under every character), gentle bloom on bright windows/skies, multisampled anti-aliasing.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { W, H } from './core.js';
import { setToyEnv } from './actors.js';

export function createPost(renderer, scene, cam, { quality = 'high' } = {}) {
  const F = q => quality.includes(q);
  // reflections only on the characters' plastic (a whole-scene environment map is too slow on CPU rendering)
  if (!F('noenv')) { const pmrem = new THREE.PMREMGenerator(renderer); setToyEnv(pmrem.fromScene(new RoomEnvironment(), 0.04).texture); }
  if (F('noshadow')) renderer.shadowMap.enabled = false;
  if (quality.startsWith('fast')) return { render: () => renderer.render(scene, cam), setQuality() {} };
  const rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: F('nomsaa') ? 0 : 2 });
  const comp = new EffectComposer(renderer, rt); comp.setPixelRatio(1); comp.setSize(W, H);
  comp.addPass(new RenderPass(scene, cam));
  const ao = new GTAOPass(scene, cam, W / 2, H / 2); const aoSize = ao.setSize.bind(ao); ao.setSize = (w, h) => aoSize(w / 2, h / 2); ao.output = GTAOPass.OUTPUT.Default; ao.blendIntensity = 1.0;
  ao.updateGtaoMaterial({ radius: 1.3, distanceExponent: 1.2, thickness: 1.6, scale: 1.0, samples: 8, distanceFallOff: 1, screenSpaceRadius: false });
  ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 4, rings: 2, samples: 8 });
  if (!F('noao')) comp.addPass(ao);
  const bloom = new UnrealBloomPass(new THREE.Vector2(W / 2, H / 2), 0.14, 0.45, 0.96); if (!F('nobloom')) comp.addPass(bloom);
  comp.addPass(new OutputPass());
  if (F('smaa')) comp.addPass(new SMAAPass(W, H));
  return { render: () => comp.render(), ao, bloom };
}
