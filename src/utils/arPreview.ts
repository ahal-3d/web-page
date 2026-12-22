import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';

/**
 * Exports a Three.js Group to a binary .glb Blob URL (mm -> meters for 1:1 AR scale).
 */
export function exportGroupToGlbUrl(group: THREE.Group): Promise<string> {
  return new Promise((resolve, reject) => {
    const clone = group.clone();
    // WebXR / AR uses meters; storefront models use millimeters
    clone.scale.setScalar(0.001);
    clone.updateMatrixWorld(true);

    const exporter = new GLTFExporter();
    exporter.parse(
      clone,
      (result) => {
        if (result instanceof ArrayBuffer) {
          const blob = new Blob([result], { type: 'model/gltf-binary' });
          resolve(URL.createObjectURL(blob));
        } else {
          const blob = new Blob([JSON.stringify(result)], { type: 'model/gltf+json' });
          resolve(URL.createObjectURL(blob));
        }
      },
      (err) => reject(err),
      { binary: true }
    );
  });
}
