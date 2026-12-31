// Reused by the drawing code, so that it makes nothing new on every frame. Never keep a value in one.
import * as THREE from 'three/webgpu';
export const M = new THREE.Matrix4(),
  Q = new THREE.Quaternion(),
  E = new THREE.Euler(),
  V1 = new THREE.Vector3(),
  V2 = new THREE.Vector3(),
  S1 = new THREE.Vector3(),
  COL = new THREE.Color();
