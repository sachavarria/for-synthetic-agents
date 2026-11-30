(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const range = (key, label, value, min, max, step = 1, rebuild = false) => ({ key, label, value, min, max, step, rebuild, type: 'range' });
  const color = (key, label, value, rebuild = false) => ({ key, label, value, rebuild, type: 'color' });
  const definitions = {
    birds: { title: 'Birds', description: 'A flock shaped by separation, alignment, and cohesion. Move the pointer through the field.', note: 'Changing flock size or color starts a new flock.', controls: [color('backgroundColor', 'Background', '#07192f'), color('color1', 'First color', '#ff0000', true), color('color2', 'Second color', '#00d1ff', true), range('quantity', 'Flock size', 3, 2, 4, 1, true), range('birdSize', 'Bird size', 1, .25, 4, .05, true), range('wingSpan', 'Wingspan', 30, 5, 60, 1, true), range('speedLimit', 'Speed limit', 5, 1, 12, .1), range('separation', 'Separation', 20, 1, 100), range('alignment', 'Alignment', 20, 1, 100), range('cohesion', 'Cohesion', 20, 1, 100)] },
    waves: { title: 'Waves', description: 'A continuous triangulated surface. Adjust its movement, height, and reflected light.', controls: [color('color', 'Surface color', '#005588'), range('waveHeight', 'Wave height', 15, 0, 40, .5), range('waveSpeed', 'Wave speed', 1, 0, 3, .05), range('shininess', 'Shininess', 30, 0, 150), range('zoom', 'Zoom', 1, .5, 2, .05)] },
    clouds: { title: 'Clouds', description: 'A volumetric cloud field. Move the pointer to change the view through the sky.', controls: [color('skyColor', 'Sky', '#68b8d7'), color('cloudColor', 'Clouds', '#adc1de'), color('cloudShadowColor', 'Cloud shadows', '#183550'), color('sunColor', 'Sun', '#ff9919'), color('sunlightColor', 'Sunlight', '#ff9933'), color('sunGlareColor', 'Sun glare', '#ff6633'), range('speed', 'Speed', 1, .1, 3, .05)] },
    fog: { title: 'Fog', description: 'Layered noise in motion. Adjust the color intervals, softness, and spatial scale.', controls: [color('highlightColor', 'Highlights', '#ffc300'), color('midtoneColor', 'Midtones', '#ff1f00'), color('lowlightColor', 'Low tones', '#2d00ff'), color('baseColor', 'Base color', '#ffebeb'), range('blurFactor', 'Softness', .6, .1, .9, .01), range('speed', 'Speed', 1, .1, 3, .05), range('zoom', 'Zoom', 1, .4, 3, .05)] }
  };
  let key = new URLSearchParams(location.search).get('effect');
  if (!Object.hasOwn(definitions, key)) return;
  $('collection').hidden = true;
  $('workspace').hidden = false;
  $('collection-link').hidden = false;
  const settings = {};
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
  function destroy() {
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
    status(paused ? 'Paused. Save a still or continue editing.' : 'Live · Pointer interaction enabled');
  }
  function startEffect() {
    clearTimeout(restartTimer);
    destroy(); $('error').hidden = true;
    try {
      const create = window.VANTA?.[key.toUpperCase()];
      if (!create) throw new Error('The effect files could not be loaded. Reload this page to try again.');
      effect = create({ el: $('viewport'), THREE: window.THREE, ...readOptions(), minHeight: 100, minWidth: 100, scale: key === 'clouds' ? 3 : 1, scaleMobile: key === 'clouds' ? 6 : 2, mouseControls: true, touchControls: true, gyroControls: false });
      if (!effect.renderer || !$('viewport').querySelector('canvas')) throw new Error('This effect needs WebGL. Try a browser with hardware acceleration enabled.');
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
      clearTimeout(restartTimer); restartTimer = setTimeout(startEffect, 180);
    } else {
      effect.setOptions(readOptions()); effect.valuesChanger?.();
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
    clearTimeout(restartTimer);
    if (!effect?.renderer) return;
    renderStill();
    const canvas = effect.renderer.domElement;
    canvas.toBlob(blob => {
      if (!blob) { status('Could not save this image. Try again.'); return; }
      download(blob, `${key}-${stamp()}.png`); status(`Saved PNG · ${canvas.width} × ${canvas.height}`);
    }, 'image/png');
  });
  function finishRecording() { if (recorder?.state === 'recording') recorder.stop(); }
  $('record').addEventListener('click', () => {
    if (recorder?.state === 'recording') { finishRecording(); return; }
    const canvas = effect?.renderer?.domElement;
    if (!canvas?.captureStream || !window.MediaRecorder) { status('Video recording is unavailable in this browser. Save a PNG instead.'); return; }
    clearTimeout(restartTimer);
    try {
      const mimeType = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/mp4', 'video/webm'].find(type => MediaRecorder.isTypeSupported(type));
      if (!mimeType) throw new Error('No supported video format was found.');
      const recordingKey = key, chunks = [];
      recordStream = canvas.captureStream(30); recorder = new MediaRecorder(recordStream, { mimeType });
      recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
      const restore = () => {
        clearInterval(recordTimer); recordStream?.getTracks().forEach(track => track.stop());
        $('record').textContent = 'Record video'; $('record').classList.remove('recording');
        for (const id of ['effect-select', 'reset', 'restart', 'play']) $(id).disabled = false;
        for (const input of $('parameters').querySelectorAll('input')) input.disabled = false;
        $('collection-link').removeAttribute('aria-disabled');
      };
      recorder.onstop = () => {
        restore();
        if (chunks.length) { download(new Blob(chunks, { type: mimeType }), `${recordingKey}-${stamp()}.${mimeType.includes('mp4') ? 'mp4' : 'webm'}`); status('Video saved · Visuals only, up to 30 seconds.'); }
        else status('No video frames were captured. Try recording again.');
      };
      recorder.onerror = () => { restore(); status('Recording failed. Try Save PNG instead.'); };
      if (paused) setPaused(false);
      recorder.start(250); recordStart = performance.now(); $('record').textContent = 'Stop recording'; $('record').classList.add('recording');
      for (const id of ['effect-select', 'reset', 'restart', 'play']) $(id).disabled = true;
      for (const input of $('parameters').querySelectorAll('input')) input.disabled = true;
      recordTimer = setInterval(() => { const seconds = (performance.now() - recordStart) / 1000; status(`Recording · ${seconds.toFixed(1)} / 30 seconds · Keep this tab open`); if (seconds >= 30) finishRecording(); }, 100);
    } catch (error) { recordStream?.getTracks().forEach(track => track.stop()); status(`Could not start recording: ${error.message}`); }
  });
  document.addEventListener('keydown', event => {
    if (event.code === 'Space' && !['INPUT', 'SELECT', 'BUTTON', 'TEXTAREA'].includes(event.target.tagName) && !event.ctrlKey && !event.metaKey && !event.altKey && recorder?.state !== 'recording') { event.preventDefault(); setPaused(!paused); }
  });
  // Stop capture before navigating, so no silent background recording continues.
  window.addEventListener('pagehide', () => { finishRecording(); clearInterval(recordTimer); recordStream?.getTracks().forEach(track => track.stop()); clearTimeout(restartTimer); destroy(); });
  choose(key, false);
})();
