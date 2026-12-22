import Module, { type ManifoldToplevel } from 'manifold-3d';

let cachedModule: ManifoldToplevel | null = null;
let loadingPromise: Promise<ManifoldToplevel> | null = null;

export function getManifoldSync(): ManifoldToplevel | null {
  return cachedModule;
}

export async function ensureManifoldReady(): Promise<ManifoldToplevel> {
  if (cachedModule) return cachedModule;
  if (!loadingPromise) {
    loadingPromise = Module({
      locateFile: () => '/manifold.wasm',
    }).then((mod) => {
      mod.setup();
      cachedModule = mod;
      return mod;
    });
  }
  return loadingPromise;
}
