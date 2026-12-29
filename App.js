'use strict';

(() => {
  const canvas = document.querySelector('#aquarium');
  const stage = canvas.parentElement;
  const status = document.querySelector('#status');
  const deviceSetup = document.querySelector('#deviceSetup');
  const motionNotice = document.querySelector('#motionNotice');
  const startAppButton = document.querySelector('#startApp');
  const controls = document.querySelector('#controls');
  const saveImageButton = document.querySelector('#saveImage');
  const fullscreenButton = document.querySelector('#fullscreen');
  const settingsButton = document.querySelector('#settingsButton');
  const settings = document.querySelector('#settings');
  const enableMotionButton = document.querySelector('#enableMotion');
  const changePhoneButton = document.querySelector('#changePhone');
  const phoneSearch = document.querySelector('#phoneSearch');
  const phoneYear = document.querySelector('#phoneYear');
  const selectedPhoneChoice = document.querySelector('#selectedPhoneChoice');
  const selectedPhoneInfo = document.querySelector('#selectedPhoneInfo');
  const phoneResults = document.querySelector('#phoneResults');
  const phoneResultCount = document.querySelector('#phoneResultCount');
  const phoneMore = document.querySelector('#phoneMore');
  const diameter = document.querySelector('#diameter');
  const length = document.querySelector('#length');
  const diameterValue = document.querySelector('#diameterValue');
  const lengthValue = document.querySelector('#lengthValue');
  const phoneProfiles = window.PHONE_PROFILES || [];
  const defaultPhone = phoneProfiles.find((phone) => phone.name === 'Pixel 8a') || phoneProfiles[0];
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const motionApi = window.isSecureContext ? window.DeviceMotionEvent : null;
  const asksForMotionPermission = typeof motionApi?.requestPermission === 'function';
  const appleMobile = /iPhone|iPad|iPod/i.test(navigator.userAgent);
  const mobileBrowser = appleMobile || /Android/i.test(navigator.userAgent);
  const THREE = window.THREE;
  const size = { diameter: diameter.valueAsNumber, length: length.valueAsNumber };
  let selectedPhone = defaultPhone;
  let visiblePhoneCount = 24;
  let started = false;
  let graphicsReady = false;
  let motionListening = false;
  let motionPermissionPending = false;
  let motionSampleReceived = false;
  let motionTimer = 0;
  let motionProblem = '';
  let renderer;

  function updateMotionNotice() {
    let message = motionProblem;
    if (!message && !motionApi) {
      message = 'このブラウザーでは動作センサーを使えません。水槽は表示できます。';
      if (appleMobile) message += ' iPhoneではSafariで開いてください。';
    } else if (!message && reducedMotion.matches) {
      message = '端末で「動きを減らす」設定が有効な間は、スマホを振っても揺れません。';
    } else if (!message && appleMobile && !motionListening) {
      message = 'iPhoneではSafariで開き、開始時に動作センサーの許可が表示されたら「許可」を選んでください。';
    } else if (!message && asksForMotionPermission && !motionListening) {
      message = '開始時に動作センサーの許可が表示されたら「許可」を選んでください。';
    }
    motionNotice.textContent = message;
    motionNotice.hidden = !message;
  }

  updateMotionNotice();

  function sliderLimit(centimeters) {
    return Math.floor(centimeters * 10 + 1e-6) / 10;
  }

  function formatCentimeters(value) {
    return `${Number.isInteger(value) ? value : value.toFixed(1)} cm`;
  }

  function createPhoneOption(phone, checked) {
    const label = document.createElement('label');
    label.className = 'deviceOption';

    const input = document.createElement('input');
    input.type = 'radio';
    input.name = 'phone';
    input.value = phone.id;
    input.checked = checked;

    const text = document.createElement('span');
    text.className = 'deviceOptionText';
    const name = document.createElement('strong');
    name.textContent = phone.name;
    const limits = document.createElement('small');
    limits.textContent = `${phone.year}年 · 長さ MAX ${formatCentimeters(sliderLimit(phone.heightCm))} · 太さ MAX ${formatCentimeters(sliderLimit(phone.widthCm))}`;
    text.append(name, limits);
    label.append(input, text);
    return label;
  }

  function renderPhoneResults() {
    const query = phoneSearch.value.trim().toLowerCase();
    const year = phoneYear.value;
    const matches = phoneProfiles.filter((phone) => {
      const matchesYear = !year || String(phone.year) === year;
      const matchesQuery = !query || `${phone.name} ${phone.year}`.toLowerCase().includes(query);
      return phone.id !== selectedPhone.id && matchesYear && matchesQuery;
    });

    phoneResults.replaceChildren(...matches.slice(0, visiblePhoneCount).map((phone) => createPhoneOption(phone, false)));
    phoneResultCount.textContent = matches.length
      ? `${matches.length}件の候補${matches.length > visiblePhoneCount ? ` · 残り${matches.length - visiblePhoneCount}件` : ''}`
      : '該当する機種がありません。';
    phoneMore.hidden = matches.length <= visiblePhoneCount;
  }

  function updateSelectedPhone(phone) {
    selectedPhone = phone;
    selectedPhoneChoice.replaceChildren(createPhoneOption(phone, true));
    phoneResults.querySelectorAll('input[name="phone"]').forEach((input) => {
      input.checked = false;
    });
    selectedPhoneInfo.textContent = `選択中: ${phone.name} · ${phone.year}年 · 長さ MAX ${formatCentimeters(sliderLimit(phone.heightCm))} · 太さ MAX ${formatCentimeters(sliderLimit(phone.widthCm))}`;
  }

  function renderPhonePicker() {
    updateSelectedPhone(selectedPhone);
    renderPhoneResults();
  }

  function applyPhone(phone) {
    selectedPhone = phone;
    const phoneAspect = phone.widthCm / phone.heightCm;
    stage.style.setProperty('--phone-aspect', `${phone.widthCm} / ${phone.heightCm}`);
    stage.style.setProperty('--phone-max-width', `calc(${phoneAspect.toFixed(5)} * 94dvh)`);

    diameter.max = String(sliderLimit(phone.widthCm));
    length.max = String(sliderLimit(phone.heightCm));
    size.diameter = Math.min(size.diameter, Number(diameter.max));
    size.length = Math.min(size.length, Number(length.max));
    diameter.value = String(size.diameter);
    length.value = String(size.length);
    diameterValue.value = formatCentimeters(size.diameter);
    lengthValue.value = formatCentimeters(size.length);
  }

  function startApp() {
    applyPhone(selectedPhone);
    deviceSetup.hidden = true;
    started = true;

    if (!graphicsReady) {
      status.hidden = false;
      return;
    }

    controls.hidden = false;
    status.hidden = true;
    // Safari must receive the request directly from this trusted button click.
    enableMotion();
    queueResize();
  }

  startAppButton.addEventListener('click', startApp);

  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'low-power' });
  } catch {
    canvas.hidden = true;
    status.textContent = '3D表示にはWebGL対応のブラウザーが必要です。';
    return;
  }

  graphicsReady = true;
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
  let lastMotionAt = -Infinity;
  let motionAngle = null;
  const motionAxes = Array.from({ length: 2 }, () => ({
    gravity: null,
    acceleration: 0,
    joints: Array.from({ length: 3 }, () => ({ bend: 0, velocity: 0 }))
  }));
  const [lateralMotion, depthMotion] = motionAxes;
  const renderSize = new THREE.Vector2();

  function screenHorizontal(vector, angle) {
    const value = angle === 90 || angle === 270 ? vector?.y : vector?.x;
    if (!Number.isFinite(value)) return null;
    return angle === 90 || angle === 180 ? -value : value;
  }

  function handleMotion(event) {
    if (!started || contextLost || document.hidden || reducedMotion.matches) return;
    const { acceleration, accelerationIncludingGravity } = event;
    const angle = ((screen.orientation?.angle ?? window.orientation ?? 0) + 360) % 360;
    const lateral = screenHorizontal(acceleration, angle);
    const lateralWithGravity = screenHorizontal(accelerationIncludingGravity, angle);
    const depth = acceleration?.z;
    const depthWithGravity = accelerationIncludingGravity?.z;
    if (![lateral, lateralWithGravity, depth, depthWithGravity].some(Number.isFinite)) return;

    if (!motionSampleReceived) {
      motionSampleReceived = true;
      clearTimeout(motionTimer);
      setMotionProblem('');
    }
    const now = performance.now();
    const sampleGap = now - lastMotionAt;
    if (angle !== motionAngle || sampleGap > 250) {
      for (const axis of motionAxes) axis.gravity = null;
    }
    motionAngle = angle;

    const follow = 1 - Math.exp(-sampleGap / 450);
    readMotionAxis(lateralMotion, lateral, lateralWithGravity, follow);
    // The Z axis is perpendicular to the screen in portrait and landscape.
    readMotionAxis(depthMotion, depth, depthWithGravity, follow);
    lastMotionAt = now;
  }

  function readMotionAxis(axis, linear, total, follow) {
    // Some browsers only report acceleration with gravity. Follow its slow drift.
    if (Number.isFinite(total)) {
      axis.gravity = axis.gravity === null ? total : axis.gravity + (total - axis.gravity) * follow;
    }
    const corrected = Number.isFinite(total) ? total - axis.gravity : 0;
    axis.acceleration = Number.isFinite(linear) ? linear : corrected;
  }

  function updateBend(timestamp) {
    const dt = Math.min((timestamp - previousRender) / 1000, .04);
    const freshSample = timestamp - lastMotionAt < 120;
    for (const axis of motionAxes) {
      const acceleration = freshSample ? axis.acceleration : 0;
      const strength = Math.max(0, Math.abs(acceleration) - .25);
      let target = -Math.sign(acceleration) * Math.min(1.35, strength * .30);
      // Each joint follows the one below it, so the head reacts last.
      for (const joint of axis.joints) {
        springToward(joint, target, dt);
        target = joint.bend;
      }
    }
  }

  function springToward(joint, target, dt) {
    joint.velocity += ((target - joint.bend) * 200 - joint.velocity * 15) * dt;
    joint.bend += joint.velocity * dt;
    if (target === 0 && Math.abs(joint.bend) + Math.abs(joint.velocity) < .004) {
      joint.bend = 0;
      joint.velocity = 0;
    }
  }

  function setMotionProblem(message) {
    if (motionProblem && status.textContent === motionProblem) status.hidden = true;
    motionProblem = message;
    updateMotionNotice();
    if (started && !contextLost && message) {
      status.textContent = message;
      status.hidden = false;
    }
  }

  function checkMotionSamples() {
    clearTimeout(motionTimer);
    if (!mobileBrowser || !motionListening || motionSampleReceived || !started || document.hidden || reducedMotion.matches) return;
    motionTimer = setTimeout(() => {
      const hint = appleMobile ? ' Safariで開き、動作センサーを許可してください。' : ' ブラウザーのセンサー設定を確認してください。';
      setMotionProblem('動作センサーのデータを受け取れません。' + hint);
    }, 3500);
  }

  async function enableMotion() {
    if (!motionApi || motionPermissionPending) return;
    if (motionListening) {
      checkMotionSamples();
      return;
    }

    if (asksForMotionPermission) {
      motionPermissionPending = true;
      let granted = false;
      try {
        granted = await motionApi.requestPermission() === 'granted';
      } catch {
        // Some embedded browsers reject the request without showing a prompt.
      } finally {
        motionPermissionPending = false;
      }
      if (!granted) {
        enableMotionButton.hidden = false;
        const hint = appleMobile ? ' アプリ内で開いている場合はSafariで開き直してください。' : '';
        setMotionProblem('揺れを使うには、動作センサーへのアクセスを許可してください。' + hint);
        return;
      }
    }

    motionListening = true;
    enableMotionButton.hidden = true;
    setMotionProblem('');
    addEventListener('devicemotion', handleMotion);
    checkMotionSamples();
  }

  enableMotionButton.addEventListener('click', enableMotion);

  function resize() {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width || !height) return false;

    aspect.value = width / height;
    pixelRatio.value = Math.min(devicePixelRatio || 1, 1.75, Math.sqrt(1800000 / (width * height)));
    renderer.getSize(renderSize);
    if (renderer.getPixelRatio() !== pixelRatio.value) renderer.setPixelRatio(pixelRatio.value);
    if (renderSize.x !== width || renderSize.y !== height) renderer.setSize(width, height, false);

    const compact = aspect.value < 1;
    // Fit the full slider range so changing either dimension never changes the zoom.
    const widthToFit = compact ? selectedPhone.widthCm + .35 : selectedPhone.heightCm + .6;
    const heightToFit = compact ? selectedPhone.heightCm + .35 : selectedPhone.widthCm + 2;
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

  function renderScene() {
    time.value = elapsed;
    const sideLimit = Math.min(-camera.left, camera.right);
    eel.pose(
      lateralMotion.joints.map((joint) => joint.bend),
      depthMotion.joints.map((joint) => joint.bend),
      sideLimit
    );
    seaweed.pose(elapsed);
    renderer.render(scene, camera);
  }

  function render(timestamp) {
    request = 0;
    if (!started || contextLost || document.hidden) return;
    if (!reducedMotion.matches) {
      if (previousTick !== null) elapsed += Math.min(timestamp - previousTick, 100) / 1000;
      previousTick = timestamp;
    }

    if (timestamp - previousRender >= interval) {
      if (needsResize && !resize()) return;
      updateBend(timestamp);
      renderScene();
      previousRender = timestamp;
    } else if (reducedMotion.matches) {
      schedule();
      return;
    }

    if (!reducedMotion.matches) schedule();
  }

  function schedule() {
    if (started && !request && !contextLost && !document.hidden) request = requestAnimationFrame(render);
  }

  function pause() {
    cancelAnimationFrame(request);
    clearTimeout(motionTimer);
    request = 0;
    previousTick = null;
    lastMotionAt = -Infinity;
    for (const axis of motionAxes) {
      axis.gravity = null;
      axis.acceleration = 0;
      for (const joint of axis.joints) {
        joint.bend = 0;
        joint.velocity = 0;
      }
    }
  }

  function queueResize() {
    needsResize = true;
    schedule();
  }

  addEventListener('resize', queueResize);

  function showSettings(open) {
    settings.hidden = !open;
    settingsButton.setAttribute('aria-expanded', String(open));
  }

  function updateSize() {
    size.diameter = diameter.valueAsNumber;
    size.length = length.valueAsNumber;
    diameterValue.value = formatCentimeters(size.diameter);
    lengthValue.value = formatCentimeters(size.length);
    schedule();
  }

  function showSaveError() {
    status.textContent = '画像を保存できませんでした。もう一度お試しください。';
    status.hidden = false;
  }

  saveImageButton.addEventListener('click', () => {
    if (!started || contextLost) return;
    status.hidden = true;
    if (needsResize && !resize()) {
      showSaveError();
      return;
    }

    const image = document.createElement('canvas');
    image.width = canvas.width;
    image.height = canvas.height;
    const context = image.getContext('2d');
    if (!context) {
      showSaveError();
      return;
    }

    const scale = image.width / canvas.clientWidth;
    const label = `長さ ${formatCentimeters(size.length)}　太さ ${formatCentimeters(size.diameter)}`;
    try {
      // Copy in the same frame, before the browser clears the WebGL drawing buffer.
      renderScene();
      context.drawImage(canvas, 0, 0);
      const fontSize = Math.min(image.width * .082, 42 * scale);
      const textWidth = image.width - 24 * scale;
      context.font = `700 ${fontSize}px system-ui, sans-serif`;
      const fittedFontSize = fontSize * Math.min(1, textWidth / context.measureText(label).width);
      context.font = `700 ${fittedFontSize}px system-ui, sans-serif`;
      context.textAlign = 'center';
      context.textBaseline = 'middle';

      const bandHeight = Math.ceil(fontSize * 1.9);
      const top = image.height - bandHeight;
      context.fillStyle = '#0a202bf5';
      context.fillRect(0, top, image.width, bandHeight);
      context.fillStyle = '#ebf8f2';
      context.fillText(label, image.width / 2, top + bandHeight / 2);

      image.toBlob((blob) => {
        if (!blob) {
          showSaveError();
          return;
        }
        const url = URL.createObjectURL(blob);
        const download = document.createElement('a');
        download.href = url;
        download.download = 'Chinanago.png';
        controls.append(download);
        download.click();
        download.remove();
        setTimeout(() => URL.revokeObjectURL(url), 30000);
      }, 'image/png');
    } catch {
      showSaveError();
    }
  });

  settingsButton.addEventListener('click', () => showSettings(settings.hidden));
  phoneSearch.addEventListener('input', () => {
    visiblePhoneCount = 24;
    renderPhoneResults();
  });
  phoneYear.addEventListener('change', () => {
    visiblePhoneCount = 24;
    renderPhoneResults();
  });
  phoneResults.addEventListener('change', (event) => {
    if (event.target.name !== 'phone') return;
    const phone = phoneProfiles.find((profile) => profile.id === event.target.value);
    if (phone) {
      updateSelectedPhone(phone);
      renderPhoneResults();
      selectedPhoneChoice.querySelector('input').focus({ preventScroll: true });
    }
  });
  phoneMore.addEventListener('click', () => {
    visiblePhoneCount += 24;
    renderPhoneResults();
  });
  changePhoneButton.addEventListener('click', () => {
    started = false;
    pause();
    showSettings(false);
    controls.hidden = true;
    phoneSearch.value = '';
    phoneYear.value = '';
    visiblePhoneCount = 24;
    renderPhonePicker();
    deviceSetup.hidden = false;
  });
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
    else {
      checkMotionSamples();
      schedule();
    }
  });
  reducedMotion.addEventListener('change', () => {
    pause();
    updateMotionNotice();
    checkMotionSamples();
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
    checkMotionSamples();
    schedule();
  });
  renderPhonePicker();
  applyPhone(selectedPhone);
  schedule();
})();
