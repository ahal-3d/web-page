import React, { useEffect, useImperativeHandle, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

export interface Viewport3DHandle {
  captureScreenshot: () => string;
  resetView: () => void;
  setFrontView: () => void;
  setSideView: () => void;
}

interface Viewport3DProps {
  meshGroup: THREE.Group | null;
  darkRoom?: boolean;
  showSizeRef?: boolean;
  wallMode?: boolean;
  ledZ?: number;
  frameKey?: string;
}

export const Viewport3D = React.forwardRef<Viewport3DHandle, Viewport3DProps>(
  (
    { meshGroup, darkRoom = false, showSizeRef = false, wallMode = false, ledZ = 32, frameKey },
    ref
  ) => {
    const containerRef = useRef<HTMLDivElement>(null);
    const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
    const sceneRef = useRef<THREE.Scene | null>(null);
    const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
    const controlsRef = useRef<OrbitControls | null>(null);
    const modelRootRef = useRef<THREE.Group | null>(null);
    const lastFramedKeyRef = useRef<string | null>(null);
    const sizeRefGroupRef = useRef<THREE.Group | null>(null);
    const groundRef = useRef<THREE.Mesh | null>(null);
    const gridRef = useRef<THREE.GridHelper | null>(null);
    const wallRef = useRef<THREE.Mesh | null>(null);
    const lightsRef = useRef<{
      ambient: THREE.AmbientLight;
      key: THREE.DirectionalLight;
      fill: THREE.DirectionalLight;
      led: THREE.PointLight;
    } | null>(null);

    const frameCurrentModel = (direction?: THREE.Vector3) => {
      const camera = cameraRef.current;
      const controls = controlsRef.current;
      const root = modelRootRef.current;
      if (!camera || !controls) return;

      if (wallMode) {
        controls.target.set(0, 0, 0);
        if (direction && Math.abs(direction.x) > 0.5) {
          camera.position.set(Math.sign(direction.x) * 460, 0, 120);
        } else {
          camera.position.set(0, 0, 500);
        }
        controls.update();
        return;
      }

      if (root && root.children.length > 0) {
        const box = new THREE.Box3().setFromObject(root);
        if (!box.isEmpty()) {
          const size = new THREE.Vector3();
          const center = new THREE.Vector3();
          box.getSize(size);
          box.getCenter(center);
          const maxDim = Math.max(size.x, size.y, size.z, 60);
          const dist = Math.max(125, maxDim * 1.48);
          const dir = direction ? direction.clone().normalize() : new THREE.Vector3(0.45, 0.65, 1).normalize();
          controls.target.copy(center);
          camera.position.copy(center).add(dir.multiplyScalar(dist));
          controls.update();
          return;
        }
      }

      controls.target.set(0, 0, 0);
      camera.position.set(0, 85, 130);
      controls.update();
    };

    useImperativeHandle(ref, () => ({
      captureScreenshot: () => {
        if (!rendererRef.current || !sceneRef.current || !cameraRef.current) return '';
        rendererRef.current.render(sceneRef.current, cameraRef.current);
        return rendererRef.current.domElement.toDataURL('image/png');
      },
      resetView: () => frameCurrentModel(new THREE.Vector3(0.45, 0.62, 1)),
      setFrontView: () => frameCurrentModel(new THREE.Vector3(0, 0.14, 1)),
      setSideView: () => frameCurrentModel(new THREE.Vector3(1, 0.16, 0.08)),
    }));

    useEffect(() => {
      const container = containerRef.current;
      if (!container) return;

      const scene = new THREE.Scene();
      scene.background = new THREE.Color('#ECEEF2');
      sceneRef.current = scene;

      const camera = new THREE.PerspectiveCamera(
        45,
        container.clientWidth / Math.max(container.clientHeight, 1),
        0.5,
        2500
      );
      camera.position.set(0, 85, 130);
      cameraRef.current = camera;

      const renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: 'high-performance',
        preserveDrawingBuffer: true,
      });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer.setSize(container.clientWidth, container.clientHeight);
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      container.appendChild(renderer.domElement);
      rendererRef.current = renderer;

      const controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = true;
      controls.dampingFactor = 0.08;
      controlsRef.current = controls;

      // Bright Clean Light Studio lighting
      const ambient = new THREE.AmbientLight(0xffffff, 0.95);
      scene.add(ambient);

      const key = new THREE.DirectionalLight(0xffffff, 1.35);
      key.position.set(80, 140, 100);
      key.castShadow = true;
      key.shadow.mapSize.set(2048, 2048);
      key.shadow.camera.left = -150;
      key.shadow.camera.right = 150;
      key.shadow.camera.top = 150;
      key.shadow.camera.bottom = -150;
      key.shadow.camera.near = 1;
      key.shadow.camera.far = 500;
      key.shadow.normalBias = 0.05;
      key.shadow.bias = -0.0005;
      scene.add(key);

      const fill = new THREE.DirectionalLight(0xe2e8f0, 0.65);
      fill.position.set(-80, 70, -80);
      scene.add(fill);

      // Internal LED PointLight for Wall-Mounted Shadow Lamp (decay = 0 for mm-scale walls)
      const led = new THREE.PointLight(0xffe4b5, 0, 0, 0);
      led.position.set(0, 0, 32);
      led.castShadow = true;
      led.shadow.mapSize.set(2048, 2048);
      led.shadow.camera.near = 1;
      led.shadow.camera.far = 1000;
      led.shadow.bias = -0.0005;
      scene.add(led);

      lightsRef.current = { ambient, key, fill, led };

      // Build plate grid (standard mode only)
      const grid = new THREE.GridHelper(256, 16, 0xcbd5e1, 0xdce1e8);
      scene.add(grid);
      gridRef.current = grid;

      // Ground plane (standard mode only)
      const groundGeo = new THREE.PlaneGeometry(600, 600);
      const groundMat = new THREE.MeshStandardMaterial({
        color: 0xe4e7ec,
        roughness: 0.92,
        metalness: 0.0,
      });
      const ground = new THREE.Mesh(groundGeo, groundMat);
      ground.rotation.x = -Math.PI / 2;
      ground.position.y = -0.05;
      ground.receiveShadow = true;
      scene.add(ground);
      groundRef.current = ground;

      // Single flat matte-light Wall Plane on XY plane at Z = 0 (wallMode only)
      const wallGeo = new THREE.PlaneGeometry(800, 800);
      const wallMat = new THREE.MeshStandardMaterial({
        color: 0xe5e7eb,
        roughness: 0.95,
        metalness: 0.0,
      });
      const wall = new THREE.Mesh(wallGeo, wallMat);
      wall.position.set(0, 0, 0);
      wall.receiveShadow = true;
      wall.visible = false;
      scene.add(wall);
      wallRef.current = wall;

      const modelRoot = new THREE.Group();
      scene.add(modelRoot);
      modelRootRef.current = modelRoot;

      // Real-world credit card reference (85.6mm x 53.98mm)
      const sizeRefGroup = new THREE.Group();
      const cardGeo = new THREE.BoxGeometry(85.6, 0.8, 53.98);
      const cardEdges = new THREE.EdgesGeometry(cardGeo);
      const cardLine = new THREE.LineSegments(
        cardEdges,
        new THREE.LineBasicMaterial({ color: 0x38bdf8 })
      );
      const cardMesh = new THREE.Mesh(
        cardGeo,
        new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.12 })
      );
      sizeRefGroup.add(cardLine, cardMesh);
      sizeRefGroup.position.set(0, 0.4, 55);
      sizeRefGroup.visible = false;
      scene.add(sizeRefGroup);
      sizeRefGroupRef.current = sizeRefGroup;

      let animId = 0;
      const animate = () => {
        animId = requestAnimationFrame(animate);
        controls.update();
        renderer.render(scene, camera);
      };
      animate();

      const handleResize = () => {
        if (!container) return;
        const w = container.clientWidth;
        const h = Math.max(container.clientHeight, 1);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      };
      const observer = new ResizeObserver(handleResize);
      observer.observe(container);

      return () => {
        cancelAnimationFrame(animId);
        observer.disconnect();
        controls.dispose();
        renderer.dispose();
        if (renderer.domElement.parentNode === container) {
          container.removeChild(renderer.domElement);
        }
      };
    }, []);

    // Switch between standard build-plate mode and Wall-Mounted Shadow Lamp mode
    useEffect(() => {
      const camera = cameraRef.current;
      const controls = controlsRef.current;
      if (!camera || !controls) return;

      if (wallMode) {
        if (gridRef.current) gridRef.current.visible = false;
        if (groundRef.current) groundRef.current.visible = false;
        if (wallRef.current) wallRef.current.visible = true;
        controls.maxPolarAngle = Math.PI;
        camera.position.set(0, 0, 500);
        controls.target.set(0, 0, 0);
        controls.update();
      } else {
        if (gridRef.current) gridRef.current.visible = true;
        if (groundRef.current) groundRef.current.visible = true;
        if (wallRef.current) wallRef.current.visible = false;
        controls.maxPolarAngle = Math.PI * 0.49;
        camera.position.set(0, 85, 130);
        controls.target.set(0, 0, 0);
        controls.update();
      }
    }, [wallMode]);

    // Update model group
    useEffect(() => {
      const root = modelRootRef.current;
      if (!root) return;
      while (root.children.length > 0) {
        root.remove(root.children[0]);
      }
      if (meshGroup) {
        meshGroup.traverse((obj) => {
          const m = obj as THREE.Mesh;
          if (m.isMesh) {
            m.castShadow = !m.userData?.noShadow;
            m.receiveShadow = true;
            if (m.material) {
              if (Array.isArray(m.material)) {
                m.material.forEach((mat) => (mat.side = THREE.DoubleSide));
              } else {
                m.material.side = THREE.DoubleSide;
              }
            }
          }
        });
        root.add(meshGroup);

        // Auto-frame camera ONLY when switching to a different product (frameKey changes) —
        // never re-frame when the user tweaks dimensions or sliders!
        const currentKey = frameKey ?? null;
        const shouldFrame = currentKey !== null && currentKey !== lastFramedKeyRef.current;
        if (shouldFrame && !wallMode && cameraRef.current && controlsRef.current) {
          const box = new THREE.Box3().setFromObject(meshGroup);
          if (!box.isEmpty()) {
            const size = new THREE.Vector3();
            const center = new THREE.Vector3();
            box.getSize(size);
            box.getCenter(center);
            const maxDim = Math.max(size.x, size.y, size.z, 60);
            const dist = Math.max(125, maxDim * 1.45);
            controlsRef.current.target.copy(center);
            const dir = cameraRef.current.position.clone().sub(controlsRef.current.target);
            if (dir.lengthSq() < 1) dir.set(0, 0.65, 1);
            dir.normalize().multiplyScalar(dist);
            cameraRef.current.position.copy(center).add(dir);
            controlsRef.current.update();
            lastFramedKeyRef.current = currentKey;
          }
        }
      }
    }, [meshGroup, wallMode, frameKey]);

    // Update Dark Room / LED On mode vs Bright Light Studio mode
    useEffect(() => {
      const scene = sceneRef.current;
      const lights = lightsRef.current;
      const ground = groundRef.current;
      const grid = gridRef.current;
      if (!scene || !lights) return;

      if (darkRoom) {
        scene.background = new THREE.Color('#0D1117');
        if (ground) {
          (ground.material as THREE.MeshStandardMaterial).color.set('#161b22');
        }
        if (grid) {
          const mats = Array.isArray(grid.material) ? grid.material : [grid.material];
          mats.forEach((m, i) => (m as THREE.LineBasicMaterial).color.set(i === 0 ? '#30363d' : '#21262d'));
        }
        lights.ambient.intensity = wallMode ? 0.15 : 0.18;
        lights.key.intensity = wallMode ? 0.0 : 0.18;
        lights.fill.intensity = wallMode ? 0.0 : 0.1;
        if (wallMode) {
          lights.led.position.set(0, 0, ledZ);
          lights.led.intensity = 3.0;
        } else {
          lights.led.intensity = 0;
        }
      } else {
        scene.background = new THREE.Color('#ECEEF2');
        if (ground) {
          (ground.material as THREE.MeshStandardMaterial).color.set('#E4E7EC');
        }
        if (grid) {
          const mats = Array.isArray(grid.material) ? grid.material : [grid.material];
          mats.forEach((m, i) => (m as THREE.LineBasicMaterial).color.set(i === 0 ? '#CBD5E1' : '#DCE1E8'));
        }
        lights.ambient.intensity = 0.95;
        lights.key.intensity = 1.35;
        lights.fill.intensity = 0.65;
        lights.led.intensity = 0;
      }
    }, [darkRoom, ledZ, wallMode]);

    // Update size reference visibility
    useEffect(() => {
      if (sizeRefGroupRef.current) {
        sizeRefGroupRef.current.visible = showSizeRef && !wallMode;
      }
    }, [showSizeRef, wallMode]);

    return <div ref={containerRef} className="w-full h-full relative select-none" />;
  }
);

Viewport3D.displayName = 'Viewport3D';
