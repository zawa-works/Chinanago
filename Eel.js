'use strict';

// The model is a textured 3D mesh. Each cross-section follows the animated spine.
window.createGardenEel = function createGardenEel(THREE, size) {
  const rings = 176;
  const sides = 36;
  const stride = sides + 1;
  const tau = Math.PI * 2;

  function makeSkin() {
    const canvas = document.createElement('canvas');
    canvas.width = 768;
    canvas.height = 1536;
    const ctx = canvas.getContext('2d');
    const { width, height } = canvas;
    const yAt = (along) => (1 - along) * height;
    const xAt = (angle) => (.5 + angle / tau) * width;
    let seed = 47285;

    function random() {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    }

    const skin = ctx.createLinearGradient(0, 0, width, 0);
    skin.addColorStop(0, '#8e9381');
    skin.addColorStop(.22, '#a6ac98');
    skin.addColorStop(.43, '#dad7bd');
    skin.addColorStop(.52, '#eae2c8');
    skin.addColorStop(.64, '#cecdb1');
    skin.addColorStop(.82, '#9ba391');
    skin.addColorStop(1, '#8e9381');
    ctx.fillStyle = skin;
    ctx.fillRect(0, 0, width, height);

    const tipTint = ctx.createLinearGradient(0, 0, 0, 190);
    tipTint.addColorStop(0, '#c0b6959e');
    tipTint.addColorStop(.55, '#c2c2a342');
    tipTint.addColorStop(1, '#c2c2a300');
    ctx.fillStyle = tipTint;
    ctx.fillRect(0, 0, width, 190);

    for (let i = 0; i < 6600; i++) {
      const x = random() * width;
      const y = random() * height;
      ctx.fillStyle = i % 3 ? '#393e3416' : '#fff5d321';
      ctx.fillRect(x, y, 1 + random() * 4, .5 + random() * 1.7);
    }

    function spot(x, y, rx, ry, color) {
      const phase = random() * tau;
      ctx.beginPath();
      for (let i = 0; i < 28; i++) {
        const angle = i / 28 * tau;
        const edge = 1 + .09 * Math.sin(angle * 3 + phase) + .075 * Math.sin(angle * 5 - phase);
        ctx.lineTo(x + rx * edge * Math.cos(angle), y + ry * edge * Math.sin(angle));
      }
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();
    }

    for (let i = 0; i < 485; i++) {
      const angle = (random() - .5) * tau;
      const along = random() * .98;
      const size = .48 + random() * .88;
      if (along > .837 && Math.abs(angle) < 1.45) continue;
      if (Math.abs(angle) < .56 && i % 5 === 0) continue;

      const x = xAt(angle);
      const y = yAt(along);
      const rx = size * (4 + random() * 7);
      const ry = size * (6 + random() * 16);
      const color = i % 6 ? '#242b27dd' : '#555d4cad';
      spot(x, y, rx, ry, color);
      if (x < rx * 1.2) spot(x + width, y, rx, ry, color);
      if (x > width - rx * 1.2) spot(x - width, y, rx, ry, color);
    }

    for (const side of [-1, 1]) {
      spot(xAt(side * 1.03), yAt(.723), 37, 66, '#262a25');
      spot(xAt(side * 1.29), yAt(.472), 28, 48, '#232824');

      ctx.beginPath();
      ctx.moveTo(xAt(side * 1.51), yAt(.822));
      ctx.quadraticCurveTo(xAt(side * 1.72), yAt(.797), xAt(side * 1.22), yAt(.768));
      ctx.strokeStyle = '#646c5669';
      ctx.lineWidth = 2.4;
      ctx.stroke();

      spot(xAt(side * .36), yAt(.957), 3, 4.3, '#584f3fbd');
    }

    function traceMouth(offset, stroke, weight) {
      ctx.beginPath();
      ctx.moveTo(xAt(-.83), yAt(.888) + offset);
      ctx.bezierCurveTo(
        xAt(-.62), yAt(.886) + offset, xAt(-.47), yAt(.936) + offset, xAt(0), yAt(.936) + offset
      );
      ctx.bezierCurveTo(
        xAt(.47), yAt(.936) + offset, xAt(.62), yAt(.886) + offset, xAt(.83), yAt(.888) + offset
      );
      ctx.strokeStyle = stroke;
      ctx.lineWidth = weight;
      ctx.lineCap = 'round';
      ctx.stroke();
    }

    traceMouth(3, '#e8d3b8', 5.4);
    traceMouth(0, '#51493f', 3.8);

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    return texture;
  }

  const body = new THREE.BufferGeometry();
  const positions = new THREE.Float32BufferAttribute((rings + 1) * stride * 3, 3);
  const uv = [];
  const indices = [];
  for (let ring = 0; ring <= rings; ring++) {
    for (let side = 0; side <= sides; side++) {
      uv.push(side / sides, ring / rings);
      if (ring === rings || side === sides) continue;
      const vertex = ring * stride + side;
      indices.push(vertex, vertex + 1, vertex + stride, vertex + 1, vertex + stride + 1, vertex + stride);
    }
  }
  positions.setUsage(THREE.DynamicDrawUsage);
  body.setAttribute('position', positions);
  body.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  body.setIndex(indices);

  const group = new THREE.Group();
  const bodyMesh = new THREE.Mesh(body, new THREE.MeshStandardMaterial({
    map: makeSkin(), roughness: .43, metalness: .02
  }));
  bodyMesh.frustumCulled = false;
  group.add(bodyMesh);

  const fin = new THREE.BufferGeometry();
  const finStart = 24;
  const finEnd = 143;
  const finPositions = new THREE.Float32BufferAttribute((finEnd - finStart + 1) * 6, 3);
  const finIndices = [];
  for (let i = 0; i < (finEnd - finStart) * 2; i += 2) {
    finIndices.push(i, i + 1, i + 2, i + 1, i + 3, i + 2);
  }
  finPositions.setUsage(THREE.DynamicDrawUsage);
  fin.setAttribute('position', finPositions);
  fin.setIndex(finIndices);
  const finMesh = new THREE.Mesh(fin, new THREE.MeshStandardMaterial({
    color: 0x919981, roughness: .55, side: THREE.DoubleSide,
    transparent: true, opacity: .68, depthWrite: false
  }));
  finMesh.frustumCulled = false;
  group.add(finMesh);

  const sphere = new THREE.SphereGeometry(1, 28, 20);
  const eyeRim = new THREE.MeshStandardMaterial({ color: 0x665b40, roughness: .57 });
  const iris = new THREE.MeshStandardMaterial({ color: 0xb7a667, roughness: .44 });
  const pupil = new THREE.MeshPhysicalMaterial({
    color: 0x101817, roughness: .18, clearcoat: .8, clearcoatRoughness: .18
  });
  const glint = new THREE.MeshBasicMaterial({ color: 0xe2f8ef });
  const eyes = [];

  for (const side of [-1, 1]) {
    const eye = new THREE.Group();
    const layers = [
      [eyeRim, .080, .083, .039, 0, 0, 0],
      [iris, .066, .068, .041, 0, .002, .012],
      [pupil, .054, .057, .042, -side * .007, .004, .026],
      [glint, .014, .012, .006, -.022, .024, .063]
    ];
    for (const [material, sx, sy, sz, x, y, z] of layers) {
      const part = new THREE.Mesh(sphere, material);
      part.scale.set(sx, sy, sz);
      part.position.set(x, y, z);
      eye.add(part);
    }
    eyes.push({ eye, angle: side * .92 });
    group.add(eye);
  }

  const center = new THREE.Vector3();
  const tangent = new THREE.Vector3();
  const across = new THREE.Vector3();
  const front = new THREE.Vector3();
  const normal = new THREE.Vector3();
  const eyeAcross = new THREE.Vector3();
  const basis = new THREE.Matrix4();
  const cosines = Array.from({ length: stride }, (_, side) => Math.cos((side / sides - .5) * tau));
  const sines = Array.from({ length: stride }, (_, side) => Math.sin((side / sides - .5) * tau));
  const eyeRing = Math.round(rings * .921);
  const bendAngle = window.gardenEelBendAngle;

  function pose(lateralBends, depthBends, sideLimit) {
    // One scene unit represents one centimeter.
    const { length, diameter } = size;
    const bodyRadius = diameter / 2;
    const widthScale = diameter / 5;
    const lengthScale = length / 15;
    const eyeScale = Math.min(widthScale, lengthScale * 1.2);
    const step = length / rings;
    let previousLateralAngle = 0;
    let previousDepthAngle = 0;
    let unboundedX = 0;
    let centerX = 0;
    let centerY = 0;
    let centerZ = 0;
    for (let ring = 0; ring <= rings; ring++) {
      const along = ring / rings;
      const lateralAngle = bendAngle(along, ...lateralBends);
      const depthAngle = bendAngle(along, ...depthBends);
      const head = Math.exp(-((along - .925) ** 2) / .008);
      const taper = .87 + .13 * Math.sin(Math.min(along / .8, 1) * Math.PI * .5);
      const cap = Math.max(0, (along - .84) / .16);
      const radius = Math.max(.001, bodyRadius * taper * Math.sqrt(Math.max(0, 1 - cap * cap)));
      const depth = radius * (1 - head * .13);
      const nose = head * .49 * widthScale;

      let sideways = 0;
      if (ring) {
        unboundedX += Math.sin((previousLateralAngle + lateralAngle) / 2) * step * .48;
        // Ease the bend as each ring approaches the edge, without changing the camera scale.
        const room = Math.max(0, sideLimit - radius - .06);
        const wantedX = room > 0 ? room * Math.tanh(unboundedX / room) : 0;
        const shift = THREE.MathUtils.clamp(wantedX - centerX, -step * .86, step * .86);
        const nextX = THREE.MathUtils.clamp(centerX + shift, -room, room);
        sideways = (nextX - centerX) / step;
        centerX = nextX;

        const segmentDepthAngle = (previousDepthAngle + depthAngle) / 2;
        const depthPlaneStep = step * Math.sqrt(1 - sideways * sideways);
        centerY += Math.cos(segmentDepthAngle) * depthPlaneStep;
        centerZ += Math.sin(segmentDepthAngle) * depthPlaneStep;
      }
      previousLateralAngle = lateralAngle;
      previousDepthAngle = depthAngle;

      const up = Math.cos(depthAngle);
      const forward = Math.sin(depthAngle);
      const depthPlane = Math.sqrt(1 - sideways * sideways);
      center.set(centerX, centerY, centerZ);
      tangent.set(sideways, depthPlane * up, depthPlane * forward);
      across.set(depthPlane, -sideways * up, -sideways * forward);
      front.set(0, -forward, up);

      for (let side = 0; side <= sides; side++) {
        const x = sines[side] * radius;
        const z = cosines[side] * depth + nose;
        positions.setXYZ(
          ring * stride + side,
          center.x + across.x * x + front.x * z,
          center.y + across.y * x + front.y * z,
          center.z + across.z * x + front.z * z
        );
      }

      if (ring >= finStart && ring <= finEnd) {
        const index = (ring - finStart) * 2;
        const fade = Math.sin(Math.PI * (ring - finStart) / (finEnd - finStart));
        const height = fade * (.18 + .035 * Math.sin(along * 90)) * widthScale;
        const back = nose - depth;
        finPositions.setXYZ(index, center.x + front.x * back, center.y + front.y * back, center.z + front.z * back);
        finPositions.setXYZ(
          index + 1,
          center.x + front.x * (back - height),
          center.y + front.y * (back - height),
          center.z + front.z * (back - height)
        );
      }

      if (ring === eyeRing) {
        for (const { eye, angle } of eyes) {
          const x = Math.sin(angle);
          const z = Math.cos(angle);
          normal.copy(across).multiplyScalar(x / radius).addScaledVector(front, z / depth).normalize();
          eye.position.copy(center)
            .addScaledVector(across, x * radius)
            .addScaledVector(front, z * depth + nose)
            .addScaledVector(normal, -.16 * eyeScale);
          eye.scale.setScalar(6.4 * eyeScale);
          eyeAcross.crossVectors(tangent, normal).normalize();
          eye.quaternion.setFromRotationMatrix(basis.makeBasis(eyeAcross, tangent, normal));
        }
      }
    }
    positions.needsUpdate = true;
    body.computeVertexNormals();
    const normals = body.getAttribute('normal');
    for (let ring = 0; ring <= rings; ring++) {
      const first = ring * stride;
      const last = first + sides;
      normal.fromBufferAttribute(normals, first).add(front.fromBufferAttribute(normals, last)).normalize();
      normals.setXYZ(first, normal.x, normal.y, normal.z);
      normals.setXYZ(last, normal.x, normal.y, normal.z);
    }
    normals.needsUpdate = true;
    finPositions.needsUpdate = true;
    fin.computeVertexNormals();
  }

  return { group, pose };
};
