'use strict';

(() => {
  const canvas = document.querySelector('#aquarium');
  const stage = canvas.parentElement;
  const status = document.querySelector('#status');
  const controls = document.querySelector('#controls');
  const fullscreenButton = document.querySelector('#fullscreen');
  const settingsButton = document.querySelector('#settingsButton');
  const settings = document.querySelector('#settings');
  const diameter = document.querySelector('#diameter');
  const length = document.querySelector('#length');
  const diameterValue = document.querySelector('#diameterValue');
  const lengthValue = document.querySelector('#lengthValue');
  const portraitPhone = matchMedia('(max-width: 599px) and (orientation: portrait) and (pointer: coarse)');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const THREE = window.THREE;
  let renderer;

  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'low-power' });
  } catch {
    canvas.hidden = true;
    status.hidden = false;
    return;
  }

  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.04;

  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-5, 5, 21, .25, .1, 60);
  camera.position.z = 30;

  const time = { value: 0 };
  const aspect = { value: 1 };
  const water = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: { time, aspect },
    depthTest: false,
    depthWrite: false,
    vertexShader: `
      varying vec2 uvScreen;
      void main() {
        uvScreen = uv;
        gl_Position = vec4(position.xy, .999, 1.);
      }
    `,
    fragmentShader: `
      uniform float time;
      uniform float aspect;
      varying vec2 uvScreen;

      float ray(float x, float center, float spread) {
        float distanceToRay = (x - center) / spread;
        return exp(-distanceToRay * distanceToRay);
      }

      void main() {
        vec2 uv = uvScreen;
        float depth = 1. - uv.y;
        float x = (uv.x - .40) * sqrt(aspect) + .40;
        float beamX = x - depth * .38;
        float sway = .013 * sin(time * .29 + depth * 4.5);
        float shafts = ray(beamX, .12 + sway, .043 + depth * .043) * .30
          + ray(beamX, .27 - sway, .079 + depth * .050) * .49
          + ray(beamX, .39 + sway, .025 + depth * .060) * .25
          + ray(beamX, .58 - sway, .115 + depth * .040) * .21;
        float glow = ray(x, .29, .54) * exp(-depth * 3.5);
        float vignette = 1. - .23 * pow(abs(uv.x * 2. - 1.), 1.55);
        float ripple = .5 + .5 * sin(x * 39. + depth * 29. + 1.4 * sin(x * 15. - time * .48) - time * .52);
        float surface = .45 + .55 * ripple * ripple;
        float dither = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5;

        vec3 color = mix(vec3(.015, .045, .075), vec3(.034, .168, .216), pow(uv.y, 1.45));
        color += vec3(.100, .259, .250) * glow;
        color += vec3(.098, .221, .222) * shafts * exp(-depth * 2.7);
        color += vec3(.045, .10, .096) * surface * glow * exp(-depth * 19.);
        gl_FragColor = vec4(color * vignette + dither * .006, 1.);
      }
    `
  }));
  water.renderOrder = -10;
  water.frustumCulled = false;
  scene.add(water);

  const particles = new THREE.BufferGeometry();
  const seeds = [];
  let seed = 64729;
  for (let i = 0; i < 104 * 3; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    seeds.push(seed / 4294967296);
  }
  particles.setAttribute('position', new THREE.Float32BufferAttribute(seeds, 3));
  const pixelRatio = { value: 1 };
  const plankton = new THREE.Points(particles, new THREE.ShaderMaterial({
    uniforms: { time, pixelRatio },
    transparent: true,
    depthTest: false,
    depthWrite: false,
    vertexShader: `
      uniform float time;
      uniform float pixelRatio;
      varying float brightness;

      void main() {
        float seed = position.z;
        vec2 drift = vec2((.008 + seed * .010) * time, sin(time * .38 + seed * 63.) * .013);
        vec2 uv = fract(position.xy + drift);
        gl_Position = vec4(uv * 2. - 1., .998, 1.);
        gl_PointSize = pixelRatio * (1.3 + pow(seed, 5.) * 3.8);
        brightness = (.06 + seed * .23) * smoothstep(.01, .8, uv.y);
      }
    `,
    fragmentShader: `
      varying float brightness;

      void main() {
        float distanceToCenter = length(gl_PointCoord - .5) * 2.;
        float opacity = exp(-distanceToCenter * distanceToCenter * 4.6);
        gl_FragColor = vec4(.59, .84, .83, opacity * brightness);
      }
    `
  }));
  plankton.frustumCulled = false;
  scene.add(plankton);

  const size = { diameter: diameter.valueAsNumber, length: length.valueAsNumber };
  const eel = window.createGardenEel(THREE, size);
  const seaweed = window.createSeaweed(THREE);
  scene.add(eel.group, seaweed.mesh);
  scene.add(new THREE.HemisphereLight(0xe8f7e8, 0x426375, 1.62));

  function light(color, intensity, x, y, z) {
    const source = new THREE.DirectionalLight(color, intensity);
    source.position.set(x, y, z);
    scene.add(source);
  }

  light(0xfff2d6, 2.04, -3, 6, 5);
  light(0x8de2de, 1.27, 3, 3, -4);
  light(0x9cc8e5, .35, 4, 1, 5);

  const interval = 33.3;
  let elapsed = 0;
  let previousTick = null;
  let previousRender = -Infinity;
  let needsResize = true;
  let request = 0;
  let contextLost = false;
  let compact = false;
  const renderSize = new THREE.Vector2();

  // Pixel 8a's short side is 1080 physical pixels at 430 pixels per inch.
  const pixel8aWidthCm = 1080 / 430 * 2.54;

  function resize() {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width || !height) return false;

    aspect.value = width / height;
    pixelRatio.value = Math.min(devicePixelRatio || 1, 1.75, Math.sqrt(1800000 / (width * height)));
    renderer.getSize(renderSize);
    if (renderer.getPixelRatio() !== pixelRatio.value) renderer.setPixelRatio(pixelRatio.value);
    if (renderSize.x !== width || renderSize.y !== height) renderer.setSize(width, height, false);

    compact = portraitPhone.matches;
    const widthToFit = compact
      ? Math.max(6.7, size.diameter + 1.7)
      : Math.max(10.2, size.diameter + size.length * .28 + .2);
    const heightToFit = compact
      ? Math.max(15.35, size.length + .35, height * pixel8aWidthCm / (screen.width || width))
      : Math.max(20.5, size.length + .6);
    const viewHeight = Math.max(heightToFit, widthToFit / aspect.value);
    const halfWidth = viewHeight * aspect.value / 2;
    const center = compact ? 0 : .2;
    camera.left = center - halfWidth;
    camera.right = center + halfWidth;
    camera.bottom = compact ? .18 : .25;
    camera.top = viewHeight + camera.bottom;
    camera.updateProjectionMatrix();
    seaweed.place(center, halfWidth * 2, camera.bottom);
    needsResize = false;
    return true;
  }

  function render(timestamp) {
    request = 0;
    if (contextLost || document.hidden) return;
    if (!reducedMotion.matches) {
      if (previousTick !== null) elapsed += Math.min(timestamp - previousTick, 100) / 1000;
      previousTick = timestamp;
    }

    if (timestamp - previousRender >= interval) {
      if (needsResize && !resize()) return;
      time.value = elapsed;
      eel.pose(elapsed, compact);
      seaweed.pose(elapsed);
      renderer.render(scene, camera);
      previousRender = timestamp;
    } else if (reducedMotion.matches) {
      schedule();
      return;
    }

    if (!reducedMotion.matches) schedule();
  }

  function schedule() {
    if (!request && !contextLost && !document.hidden) request = requestAnimationFrame(render);
  }

  function pause() {
    cancelAnimationFrame(request);
    request = 0;
    previousTick = null;
  }

  function queueResize() {
    needsResize = true;
    schedule();
  }

  addEventListener('resize', queueResize);
  portraitPhone.addEventListener('change', queueResize);

  function showSettings(open) {
    settings.hidden = !open;
    settingsButton.setAttribute('aria-expanded', String(open));
  }

  function updateSize() {
    size.diameter = diameter.valueAsNumber;
    size.length = length.valueAsNumber;
    diameterValue.value = `${size.diameter} cm`;
    lengthValue.value = `${size.length} cm`;
    queueResize();
  }

  controls.hidden = false;
  settingsButton.addEventListener('click', () => showSettings(settings.hidden));
  diameter.addEventListener('input', updateSize);
  length.addEventListener('input', updateSize);
  document.addEventListener('click', (event) => {
    if (!settings.hidden && !controls.contains(event.target)) showSettings(false);
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !settings.hidden) {
      showSettings(false);
      settingsButton.focus();
    }
  });

  if (document.fullscreenEnabled && stage.requestFullscreen) {
    fullscreenButton.hidden = false;
    fullscreenButton.addEventListener('click', async () => {
      try {
        if (document.fullscreenElement === stage) {
          await document.exitFullscreen();
        } else {
          await stage.requestFullscreen({ navigationUI: 'hide' });
        }
      } catch {
        status.textContent = 'このブラウザーでは全画面に切り替えられません。';
        status.hidden = false;
      }
    });
  }
  document.addEventListener('fullscreenchange', () => {
    const active = document.fullscreenElement === stage;
    const label = active ? '全画面を終了' : '全画面表示';
    fullscreenButton.title = label;
    fullscreenButton.setAttribute('aria-label', label);
    fullscreenButton.setAttribute('aria-pressed', String(active));
    if (!contextLost) status.hidden = true;
    queueResize();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pause();
    else schedule();
  });
  reducedMotion.addEventListener('change', () => {
    pause();
    schedule();
  });
  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    contextLost = true;
    pause();
    status.textContent = '3D表示を再開しています。';
    status.hidden = false;
  });
  canvas.addEventListener('webglcontextrestored', () => {
    contextLost = false;
    needsResize = true;
    status.hidden = true;
    schedule();
  });
  schedule();
})();
