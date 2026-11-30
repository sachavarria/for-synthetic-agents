(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const range = (key, label, value, min, max, step = 1, rebuild = false) => ({ key, label, value, min, max, step, rebuild, type: 'range' });
  const color = (key, label, value, rebuild = false) => ({ key, label, value, rebuild, type: 'color' });
  const definitions = {
    birds: { title: 'Birds', description: 'A flock shaped by separation, alignment, and cohesion. Use the side pad to steer the flock.', note: 'Changing flock size or color starts a new flock.', controls: [color('backgroundColor', 'Background', '#07192f'), color('color1', 'First color', '#ff0000', true), color('color2', 'Second color', '#00d1ff', true), range('quantity', 'Flock size', 3, 2, 4, 1, true), range('birdSize', 'Bird size', 1, .25, 4, .05, true), range('wingSpan', 'Wingspan', 30, 5, 60, 1, true), range('speedLimit', 'Speed limit', 5, 1, 12, .1), range('separation', 'Separation', 20, 1, 100), range('alignment', 'Alignment', 20, 1, 100), range('cohesion', 'Cohesion', 20, 1, 100)] },
    waves: { title: 'Waves', description: 'A continuous triangulated surface. Adjust its movement, height, and reflected light.', controls: [color('color', 'Surface color', '#005588'), range('waveHeight', 'Wave height', 15, 0, 40, .5), range('waveSpeed', 'Wave speed', 1, 0, 3, .05), range('shininess', 'Shininess', 30, 0, 150), range('zoom', 'Zoom', 1, .5, 2, .05)] },
    fog: { title: 'Fog', description: 'Layered noise in motion. Adjust the color intervals, softness, and spatial scale.', controls: [color('highlightColor', 'Highlights', '#ffc300'), color('midtoneColor', 'Midtones', '#ff1f00'), color('lowlightColor', 'Low tones', '#2d00ff'), color('baseColor', 'Base color', '#ffebeb'), range('blurFactor', 'Softness', .6, .1, .9, .01), range('speed', 'Speed', 1, .1, 3, .05), range('zoom', 'Zoom', 1, .4, 3, .05)] }
  };
  let key = new URLSearchParams(location.search).get('effect');
  if (key === 'clouds') { key = 'fog'; history.replaceState(null, '', '?effect=fog'); }
  if (!Object.hasOwn(definitions, key)) return;
  $('collection').hidden = true;
  $('workspace').hidden = false;
  $('collection-link').hidden = false;
  const settings = {};
  const { clamp, pointerPosition, renderSize } = window.ToolsMath;
  let pointer = { x: .5, y: .5 }, resizeObserver, captureSize = null, exportBusy = false, rebuildPending = false;
  let effect, paused = matchMedia('(prefers-reduced-motion: reduce)').matches, restartTimer, recorder, recordTimer, recordStart, recordStream;
  const status = (message) => { $('status').textContent = message; };
  const setExportState = (enabled) => { for (const id of ['png', 'record', 'play', 'restart', 'fullscreen']) $(id).disabled = !enabled; };
  const download = (blob, filename) => {
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a'); anchor.href = url; anchor.download = filename; anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  };
  const stamp = () => new Date().toISOString().replace(/[:.]/g, '-');
  const readOptions = () => Object.fromEntries(Object.entries(settings[key]).map(([name, value]) => [name, typeof value === 'string' && value.startsWith('#') ? parseInt(value.slice(1), 16) : value]));
  function applyPointer() {
    if (!effect) return;
    effect.triggerMouseMove(pointer.x * effect.width, pointer.y * effect.height);
    if (effect.uniforms?.iMouse) {
      const canvas = effect.renderer.domElement;
      effect.uniforms.iMouse.value.set(pointer.x * canvas.width, pointer.y * canvas.height);
    }
  }
  function movePointer(x, y) {
    pointer = { x: clamp(x), y: clamp(y) };
    $('pad-dot').style.left = `${pointer.x * 100}%`; $('pad-dot').style.top = `${pointer.y * 100}%`;
    for (const axis of ['x', 'y']) { $(`pointer-${axis}`).value = pointer[axis] * 100; $(`pointer-${axis}-value`).value = `${Math.round(pointer[axis] * 100)}%`; }
    applyPointer();
    if (paused) { effect?.onUpdate?.(); renderStill(); }
  }
  function maxRenderEdge() { return Math.min(4096, effect.renderer.capabilities.maxTextureSize, effect.renderer.getContext().getParameter(effect.renderer.getContext().MAX_RENDERBUFFER_SIZE)); }
  function outputSize(longEdge = 0) {
    return renderSize($('viewport').clientWidth, $('viewport').clientHeight, Number($('preview-quality').value), longEdge, maxRenderEdge());
  }
  function resizeOutput() {
    if (!effect?.renderer) return;
    effect.setSize();
    const size = captureSize || outputSize();
    effect.renderer.setPixelRatio(1); effect.renderer.setSize(size.width, size.height, false);
    if (effect.camera?.updateProjectionMatrix) { effect.camera.aspect = size.width / size.height; effect.camera.updateProjectionMatrix(); }
    effect.uniforms?.iResolution?.value.set(size.width, size.height);
    if (effect.uniforms?.iDpr) effect.uniforms.iDpr.value = 1;
    applyPointer();
    $('resolution').textContent = `${size.width} × ${size.height} pixels${captureSize ? ' · Export' : ' · Preview'}`;
    if (paused) renderStill();
  }
  function beginCapture() {
    if (rebuildPending) startEffect();
    captureSize = outputSize(Number($('export-size').value)); resizeOutput(); renderStill();
    return { ...captureSize };
  }
  function endCapture() { captureSize = null; exportBusy = false; resizeOutput(); }
  const pad = $('pointer-pad');
  const steer = event => {
    if ($('pointer-mode').value !== 'pad') return;
    const position = pointerPosition(event.clientX, event.clientY, pad.getBoundingClientRect()); movePointer(position.x, position.y);
  };
  pad.addEventListener('pointermove', steer);
  pad.addEventListener('pointerdown', event => { if ($('pointer-mode').value !== 'pad') return; pad.focus(); pad.setPointerCapture(event.pointerId); steer(event); });
  pad.addEventListener('pointerup', event => { if (pad.hasPointerCapture(event.pointerId)) pad.releasePointerCapture(event.pointerId); });
  pad.addEventListener('keydown', event => {
    if ($('pointer-mode').value !== 'pad') return;
    const step = event.shiftKey ? .1 : .025;
    const delta = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[event.key];
    if (event.key === 'Home') { event.preventDefault(); movePointer(.5, .5); }
    else if (delta) { event.preventDefault(); movePointer(pointer.x + delta[0], pointer.y + delta[1]); }
  });
  $('center-pointer').addEventListener('click', () => movePointer(.5, .5));
  for (const axis of ['x', 'y']) $(`pointer-${axis}`).addEventListener('input', event => movePointer(axis === 'x' ? Number(event.target.value) / 100 : pointer.x, axis === 'y' ? Number(event.target.value) / 100 : pointer.y));
  $('pointer-mode').addEventListener('change', () => {
    const remote = $('pointer-mode').value === 'pad';
    pad.classList.toggle('inactive', !remote); pad.setAttribute('aria-disabled', String(!remote));
    $('viewport').classList.toggle('side-pad', remote); $('hint').textContent = remote ? 'Steer with the side pad.' : 'Move on the canvas to steer.';
  });
  $('viewport').classList.add('side-pad');
  $('viewport').addEventListener('pointermove', event => {
    if ($('pointer-mode').value !== 'canvas') return;
    const position = pointerPosition(event.clientX, event.clientY, $('viewport').getBoundingClientRect()); movePointer(position.x, position.y);
  });
  $('preview-quality').addEventListener('change', resizeOutput);
  function destroy() {
    resizeObserver?.disconnect();
    if (!effect) return;
    const renderer = effect.renderer;
    for (const variable of effect.gpuCompute?.variables || []) {
      variable.initialValueTexture?.dispose();
      variable.material?.dispose();
      for (const target of variable.renderTargets || []) target.dispose();
    }
    effect.destroy(); renderer?.dispose(); renderer?.forceContextLoss(); effect = null;
  }
  function renderStill() { if (effect?.renderer && effect.scene && effect.camera) effect.renderer.render(effect.scene, effect.camera); }
  function setPaused(value) {
    paused = value;
    $('play').textContent = paused ? 'Play' : 'Pause';
    $('play').setAttribute('aria-label', paused ? 'Play animation' : 'Pause animation');
    if (!effect) return;
    cancelAnimationFrame(effect.req);
    if (!paused) { effect.prevNow = performance.now(); effect.last = performance.now(); effect.animationLoop(); }
    status(paused ? 'Paused. Save a still or continue editing.' : 'Live · Steer with the side pad');
  }
  function startEffect() {
    clearTimeout(restartTimer); rebuildPending = false;
    destroy(); $('error').hidden = true;
    try {
      const create = window.VANTA?.[key.toUpperCase()];
      if (!create) throw new Error('The effect files could not be loaded. Reload this page to try again.');
      effect = create({ el: $('viewport'), THREE: window.THREE, ...readOptions(), minHeight: 100, minWidth: 100, scale: 1, scaleMobile: 1, mouseControls: false, touchControls: false, gyroControls: false, mouseEase: false, forceAnimate: true });
      if (!effect.renderer || !$('viewport').querySelector('canvas')) throw new Error('This effect needs WebGL. Try a browser with hardware acceleration enabled.');
      // Fog's original shader is time-only. Give it a held view offset from the pad.
      if (key === 'fog') effect.scene.traverse(object => {
        const material = object.material;
        if (material?.fragmentShader?.includes('vec2 st = gl_FragCoord.xy / iResolution.xy*3.;')) {
          material.fragmentShader = material.fragmentShader.replace('vec2 st = gl_FragCoord.xy / iResolution.xy*3.;', 'vec2 st = (gl_FragCoord.xy / iResolution.xy + (iMouse.xy / iResolution.xy - 0.5) * 0.5) * 3.;');
          material.needsUpdate = true;
        }
      });
      const nativeUpdate = effect.onUpdate;
      effect.onUpdate = function () { applyPointer(); return nativeUpdate?.call(this); };
      window.removeEventListener('resize', effect.resize);
      effect.resize = resizeOutput;
      window.addEventListener('resize', effect.resize);
      resizeObserver = new ResizeObserver(resizeOutput); resizeObserver.observe($('viewport'));
      resizeOutput(); requestAnimationFrame(resizeOutput);
      setExportState(true); setPaused(paused);
      $('viewport').setAttribute('aria-label', `${definitions[key].title}: interactive generative effect`);
    } catch (error) {
      destroy(); setExportState(false); $('error').textContent = error.message; $('error').hidden = false; status('Effect unavailable on this device.');
    }
  }
  function updateValue(control, input, output) {
    const value = control.type === 'color' ? input.value : Number(input.value);
    settings[key][control.key] = value;
    output.value = control.key === 'quantity' ? `${4 ** value} birds` : control.type === 'color' ? value.toUpperCase() : String(value);
    if (!effect) return;
    if (control.rebuild) {
      clearTimeout(restartTimer); rebuildPending = true; restartTimer = setTimeout(startEffect, 180);
    } else {
      effect.setOptions(readOptions()); effect.valuesChanger?.(); applyPointer();
      // Waves updates material/camera options inside its animation step.
      if (paused) { effect.onUpdate?.(); renderStill(); }
    }
  }
  function choose(next, updateHistory = true) {
    clearTimeout(restartTimer);
    key = next;
    const def = definitions[key];
    settings[key] ||= Object.fromEntries(def.controls.map(control => [control.key, control.value]));
    $('effect-select').value = key; $('effect-title').textContent = def.title; $('effect-description').textContent = def.description; $('parameter-note').textContent = def.note || '';
    document.title = `${def.title} — Tools`;
    if (updateHistory) history.replaceState(null, '', `?effect=${key}`);
    const controls = def.controls.map(control => {
      const row = document.createElement('div'); row.className = 'parameter';
      const label = document.createElement('label'); label.htmlFor = `param-${control.key}`; label.append(document.createTextNode(control.label));
      const output = document.createElement('output'); output.htmlFor = label.htmlFor;
      const input = document.createElement('input'); input.id = label.htmlFor; input.type = control.type;
      if (control.type === 'range') { input.min = control.min; input.max = control.max; input.step = control.step; }
      input.value = settings[key][control.key];
      output.value = control.key === 'quantity' ? `${4 ** Number(input.value)} birds` : control.type === 'color' ? input.value.toUpperCase() : input.value;
      input.addEventListener('input', () => updateValue(control, input, output));
      label.append(output); row.append(label, input); return row;
    });
    $('parameters').replaceChildren(...controls); startEffect();
  }
  $('parameters').addEventListener('submit', event => event.preventDefault());
  $('effect-select').addEventListener('change', event => choose(event.target.value));
  $('play').addEventListener('click', () => setPaused(!paused));
  $('restart').addEventListener('click', startEffect);
  $('reset').addEventListener('click', () => { delete settings[key]; choose(key); });
  $('fullscreen').addEventListener('click', async () => {
    try { await $('viewport').requestFullscreen(); } catch { status('Fullscreen is unavailable in this browser.'); }
  });
  $('png').addEventListener('click', () => {
    if (exportBusy || recorder?.state === 'recording' || !effect?.renderer) return;
    try {
      const size = beginCapture(), recordingKey = key;
      exportBusy = true; $('png').disabled = true; $('record').disabled = true;
      effect.renderer.domElement.toBlob(blob => {
        endCapture(); $('png').disabled = false; $('record').disabled = false;
        if (!blob) { status('Could not save this image. Try again.'); return; }
        download(blob, `${recordingKey}-${size.width}x${size.height}-${stamp()}.png`); status(`Saved PNG · ${size.width} × ${size.height}`);
      }, 'image/png');
    } catch (error) { endCapture(); setExportState(true); status(`Could not save image: ${error.message}`); }
  });
  function finishRecording() { if (recorder?.state === 'recording') recorder.stop(); }
  $('record').addEventListener('click', () => {
    if (recorder?.state === 'recording') { finishRecording(); return; }
    if (exportBusy) return;
    if (!effect?.renderer?.domElement?.captureStream || !window.MediaRecorder) { status('Video recording is unavailable in this browser. Save a PNG instead.'); return; }
    try {
      const size = beginCapture(), canvas = effect.renderer.domElement;
      const mimeType = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/mp4', 'video/webm'].find(type => MediaRecorder.isTypeSupported(type));
      if (!mimeType) throw new Error('No supported video format was found.');
      const recordingKey = key, chunks = [];
      recordStream = canvas.captureStream(Number($('record-fps').value)); recorder = new MediaRecorder(recordStream, { mimeType, videoBitsPerSecond: Math.max(size.width, size.height) >= 3000 ? 60000000 : 24000000 });
      recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
      const restore = () => {
        clearInterval(recordTimer); recordStream?.getTracks().forEach(track => track.stop());
        $('record').textContent = 'Record video'; $('record').classList.remove('recording');
        for (const id of ['effect-select', 'reset', 'restart', 'play', 'preview-quality', 'export-size', 'record-fps', 'png', 'fullscreen']) $(id).disabled = false;
        for (const input of $('parameters').querySelectorAll('input')) input.disabled = false;
        endCapture();
      };
      recorder.onstop = () => {
        restore();
        if (chunks.length) { download(new Blob(chunks, { type: mimeType }), `${recordingKey}-${size.width}x${size.height}-${stamp()}.${mimeType.includes('mp4') ? 'mp4' : 'webm'}`); status(`Video saved · ${size.width} × ${size.height} · Visuals only`); }
        else status('No video frames were captured. Try recording again.');
      };
      recorder.onerror = () => { restore(); status('Recording failed. Try Save PNG instead.'); };
      if (paused) setPaused(false);
      recorder.start(250); recordStart = performance.now(); $('record').textContent = 'Stop recording'; $('record').classList.add('recording');
      for (const id of ['effect-select', 'reset', 'restart', 'play', 'preview-quality', 'export-size', 'record-fps', 'png', 'fullscreen']) $(id).disabled = true;
      for (const input of $('parameters').querySelectorAll('input')) input.disabled = true;
      recordTimer = setInterval(() => { const seconds = (performance.now() - recordStart) / 1000; status(`Recording · ${seconds.toFixed(1)} / 30 seconds · Keep this tab open`); if (seconds >= 30) finishRecording(); }, 100);
    } catch (error) { recordStream?.getTracks().forEach(track => track.stop()); endCapture(); status(`Could not start recording: ${error.message}`); }
  });
  document.addEventListener('keydown', event => {
    if (event.code === 'Space' && !['INPUT', 'SELECT', 'BUTTON', 'TEXTAREA'].includes(event.target.tagName) && !event.ctrlKey && !event.metaKey && !event.altKey && recorder?.state !== 'recording') { event.preventDefault(); setPaused(!paused); }
  });
  // Stop capture before navigating, so no silent background recording continues.
  window.addEventListener('pagehide', () => { finishRecording(); clearInterval(recordTimer); recordStream?.getTracks().forEach(track => track.stop()); clearTimeout(restartTimer); destroy(); });
  choose(key, false);
})();
