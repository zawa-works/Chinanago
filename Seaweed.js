'use strict';

window.createSeaweed = function createSeaweed(THREE) {
  // Root position, height, half-width, lean, depth offset, phase, and leaf color.
  const blades = [
    [-.91, 2.6, .28, -.45, .4, .4, 0x24574a],
    [-.85, 3.8, .32, .44, .7, 1.7, 0x326a55],
    [-.81, 2.9, .25, -.66, 1.2, 2.2, 0x41745b],
    [-.74, 2.2, .23, .56, .9, 2.8, 0x23574b],
    [-.69, 3.3, .26, .88, .2, 3.2, 0x315e48],
    [-.52, 1.8, .26, -.66, .3, 3.9, 0x316452],
    [-.38, 2.4, .22, .66, -.3, .9, 0x214e47],
    [.28, 1.8, .21, -.48, -.2, 4.2, 0x29584d],
    [.50, 2.5, .29, .53, .3, 4.8, 0x38654e],
    [.65, 2.9, .25, -.77, .1, .3, 0x265948],
    [.73, 3.5, .31, -.51, .9, 1.3, 0x438267],
    [.79, 2.2, .23, .78, .6, 2.4, 0x295747],
    [.87, 3.2, .33, .47, 1.2, 2.9, 0x376e53],
    [.92, 1.9, .23, .21, .8, 3.8, 0x42765b],

    // Taller leaves across the middle and along the two edges.
    [-.97, 3.3, .25, .74, .4, 4.9, 0x2e6854],
    [-.92, 2.2, .28, .44, 1.3, 3.3, 0x2b6653],
    [-.62, 2.7, .29, -.43, .9, 2.8, 0x38745d],
    [-.46, 3.0, .28, .51, .3, 1.1, 0x376b54],
    [-.32, 3.6, .29, -.49, .6, 2.6, 0x285c4d],
    [-.22, 2.7, .32, .46, .9, .5, 0x3d775e],
    [-.11, 3.3, .27, -.27, .4, 3.5, 0x346b51],
    [.01, 2.9, .33, .50, .9, 1.5, 0x316650],
    [.15, 3.4, .29, -.35, .5, 2.4, 0x326b56],
    [.27, 2.8, .31, .63, .8, 4.0, 0x39745c],
    [.42, 3.4, .27, -.37, .5, .9, 0x28614f],
    [.57, 2.8, .29, .38, 1.1, 2.1, 0x386a51],
    [.92, 2.6, .28, -.31, 1.3, 1.4, 0x34705b],
    [.95, 3.6, .23, -.45, .5, 3.6, 0x2b6555],

    // Broad, low fronds overlap across the eel's base.
    [-.60, 1.9, .48, -.19, 1.5, 1.3, 0x346a50],
    [-.50, 2.1, .49, .23, 1.8, 2.0, 0x3e795e],
    [-.40, 1.5, .48, -.14, 1.6, .7, 0x2a5e50],
    [-.30, 1.9, .48, .22, 1.9, 1.1, 0x457c57],
    [-.20, 1.6, .50, -.12, 1.7, 2.8, 0x326a55],
    [-.10, 2.0, .49, .16, 1.9, .5, 0x367158],
    [0, 1.5, .49, -.10, 1.7, 1.8, 0x2e6450],
    [.10, 1.9, .52, .13, 2.0, 1.2, 0x407758],
    [.20, 1.6, .51, -.17, 1.6, 2.5, 0x316d59],
    [.30, 2.0, .48, .20, 1.9, .6, 0x3e7457],
    [.40, 1.5, .49, -.18, 1.7, 1.9, 0x2d6452],
    [.50, 2.1, .50, .19, 1.9, 2.7, 0x3a775e],
    [.60, 1.7, .48, .18, 1.6, .9, 0x33705a]
  ];
  const segments = 28;
  const verticesPerBlade = (segments + 1) * 3;
  const geometry = new THREE.BufferGeometry();
  const positions = new THREE.Float32BufferAttribute(blades.length * verticesPerBlade * 3, 3);
  const colors = [];
  const indices = [];
  const rootColor = new THREE.Color(0x102f2b);
  const leafColor = new THREE.Color();
  const tint = new THREE.Color();

  for (const [index, blade] of blades.entries()) {
    leafColor.setHex(blade[6]);
    for (let row = 0; row <= segments; row++) {
      const along = row / segments;
      const first = index * verticesPerBlade + row * 3;
      for (const shade of [.77, 1.08, .93]) {
        tint.copy(rootColor).lerp(leafColor, .18 + .82 * Math.sqrt(along)).multiplyScalar(shade);
        colors.push(tint.r, tint.g, tint.b);
      }
      if (row < segments) {
        indices.push(first, first + 1, first + 3, first + 1, first + 4, first + 3);
        indices.push(first + 1, first + 2, first + 4, first + 2, first + 5, first + 4);
      }
    }
  }

  positions.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('position', positions);
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({
    vertexColors: true,
    side: THREE.DoubleSide,
    roughness: .86
  }));
  mesh.frustumCulled = false;

  let spread = 3.4;

  function place(center, width, bottom) {
    mesh.position.set(center, bottom - .50, 6);
    spread = Math.min(width * .5, 6.1);
  }

  function pose(time) {
    for (const [index, [root, height, halfWidth, lean, depth, phase]] of blades.entries()) {
      for (let row = 0; row <= segments; row++) {
        const along = row / segments;
        const flex = along * along;
        const flow = time * .94 + phase - along * 3.2;
        const x = root * spread + along * lean + flex * .48 * Math.sin(flow);
        const y = height * along - .10 * flex * Math.sin(flow) ** 2;
        const z = depth + .42 * flex * Math.cos(flow + .5);
        const twist = phase * .18 + along * (.28 + .50 * Math.sin(flow));
        const edge = Math.sin(Math.PI * (.13 + .87 * along)) ** .82;
        const width = halfWidth * Math.max(.005, edge * (.88 + .12 * Math.sin(along * 19 + phase)));
        const wingX = width * Math.cos(twist);
        const wingZ = width * Math.sin(twist);
        const first = index * verticesPerBlade + row * 3;
        positions.setXYZ(first, x - wingX, y, z - wingZ);
        positions.setXYZ(first + 1, x, y, z + edge * .075);
        positions.setXYZ(first + 2, x + wingX, y, z + wingZ);
      }
    }
    positions.needsUpdate = true;
    geometry.computeVertexNormals();
  }

  return { mesh, place, pose };
};
