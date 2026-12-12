const vertexSource = '#version 300 es\n' + [
  'out vec2 uv;',
  'void main() {',
  '  vec2 corner = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));',
  '  uv = corner;',
  '  gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0);',
  '}',
].join('\n');

// Perspective rays sample a thick, moving volume. The near leg can occlude the
// horizon; the bent far leg makes a separate lensed arc. An artistic model.
const fragmentSource = '#version 300 es\n' + [
  'precision highp float;',
  'in vec2 uv;',
  'out vec4 pixel;',
  'uniform float aspect;',
  'uniform float time;',
  'uniform vec2 tilt;',
  'const float horizon = 1.13;',
  '',
  'float hash(vec2 p) {',
  '  vec3 q = fract(vec3(p.xyx) * .1031);',
  '  q += dot(q, q.yzx + 33.33);',
  '  return fract((q.x + q.y) * q.z);',
  '}',
  'float noise(vec2 p) {',
  '  vec2 i = floor(p), f = fract(p);',
  '  f = f * f * (3.0 - 2.0 * f);',
  '  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),',
  '             mix(hash(i + vec2(0, 1)), hash(i + 1.0), f.x), f.y);',
  '}',
  'float stars(vec2 p, float density, float rarity) {',
  '  vec2 g = p * density, id = floor(g);',
  '  vec2 offset = (vec2(hash(id), hash(id + 82.6)) - .5) * .76;',
  '  float d = length(fract(g) - .5 - offset);',
  '  float brightness = smoothstep(rarity, 1.0, hash(id + 194.4));',
  '  return (1.0 - smoothstep(.018, .067, d) + .12 * exp(-10.0 * d)) * brightness;',
  '}',
  '',
  'vec4 gas(vec3 p, vec3 sight) {',
  '  float r = length(p.xz);',
  '  if (r < 1.24 || r > 5.45) return vec4(0.0);',
  '  float a = atan(p.z, p.x) + time * (.19 + .72 / r);',
  '  float spiral = a - 1.62 * log(r);',
  '  vec2 flow = vec2(cos(spiral), sin(spiral));',
  '  float eddies = noise(flow * 5.4 + vec2(r * 2.1, r * .66));',
  '  float fine = noise(flow * 13.0 + vec2(r * 12.9, -r * 1.3));',
  '  float offset = .091 * sin(a * 2.0 - r * 1.6) + .085 * (eddies - .5);',
  '  float thickness = .054 + .032 * r;',
  '  float height = (p.y - offset) / thickness;',
  '  float fog = exp(-height * height * 1.08);',
  '  float sheet = exp(-height * height * 5.1);',
  '  float edge = smoothstep(1.24, 1.59, r) * (1.0 - smoothstep(3.05, 5.42, r));',
  '  float heat = 1.0 - smoothstep(1.44, 4.9, r);',
  '  float ripple = sin(r * 51.0 + 3.0 * eddies + 1.2 * sin(a * 5.0));',
  '  float strands = .62 + .26 * ripple + .12 * sin(r * 94.0 - a * 5.0 + eddies * 5.0);',
  '  float doppler = .85 + .25 * dot(vec3(-p.z, 0.0, p.x) / r, sight);',
  '  float density = (fog * .34 + sheet * (.45 + .61 * strands)) * edge * (.45 + fine * .67 + eddies * .44);',
  '  vec3 hot = mix(vec3(.60, .33, .18), vec3(1.0, .92, .77), heat);',
  '  vec3 vapor = mix(vec3(.145, .143, .151), vec3(.63, .37, .23), heat);',
  '  vec3 emission = mix(vapor, hot, .54 + sheet * .4) * (.4 + heat * 2.9) * doppler * doppler;',
  '  float spark = smoothstep(.85, .98, fine) * smoothstep(.86, 1.0, eddies);',
  '  return vec4(emission + vec3(1.12, .87, .60) * spark, density);',
  '}',
  '',
  'vec4 volume(vec3 from, vec3 ray, float lower, float upper, vec3 sight) {',
  '  float vy = abs(ray.y) < .001 ? (ray.y >= 0.0 ? .001 : -.001) : ray.y;',
  '  float a = (-.69 - from.y) / vy;',
  '  float b = ( .69 - from.y) / vy;',
  '  float enter = max(lower, min(a, b));',
  '  float exit = min(upper, max(a, b));',
  '  if (exit <= enter) return vec4(0.0, 0.0, 0.0, 1.0);',
  '  float stepSize = (exit - enter) / 12.0;',
  '  float transmission = 1.0;',
  '  vec3 radiance = vec3(0.0);',
  '  for (int i = 0; i < 12; i++) {',
  '    vec4 cell = gas(from + ray * (enter + (float(i) + .5) * stepSize), sight);',
  '    float absorbed = 1.0 - exp(-cell.a * stepSize * 1.77);',
  '    radiance += cell.rgb * absorbed * transmission;',
  '    transmission *= 1.0 - absorbed;',
  '  }',
  '  return vec4(radiance, transmission);',
  '}',
  '',
  'void main() {',
  '  vec2 pos = (uv * 2.0 - 1.0) * vec2(1.0, 1.0 / aspect);',
  '  pos -= vec2(.014 + tilt.x * .10, tilt.y * .075);',
  '  float roll = -.24 + tilt.x * .30;',
  '  vec2 film = mat2(cos(roll), -sin(roll), sin(roll), cos(roll)) * pos;',
  '  float pitch = .34 + .20 * tilt.y;',
  '  float yaw = -.40 + tilt.x * .95;',
  '  float lens = 1.0 + tilt.y * .10;',
  '  vec3 view = vec3(sin(yaw) * cos(pitch), sin(pitch), cos(yaw) * cos(pitch));',
  '  vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), view));',
  '  vec3 up = cross(view, right);',
  '  vec3 camera = view * 10.7;',
  '  vec3 ray = normalize(-view * lens + (right * film.x + up * film.y) * .563);',
  '  float t = -dot(camera, ray);',
  '  vec3 impact = camera + ray * t;',
  '  float b = length(impact);',
  '  float outside = smoothstep(horizon - .018, horizon + .034, b);',
  '',
  '  vec2 sky = pos + vec2(tilt.x * .075, tilt.y * .055);',
  '  float cloud = noise(sky * 2.65 + vec2(8.0, -1.65)) * exp(-abs(sky.y + sky.x * .5) * 2.15);',
  '  float star = stars(sky + .36, 43.0, .894);',
  '  float nearStar = stars(sky + tilt * .082, 18.0, .935);',
  '  vec3 result = vec3(.0024, .0024, .0029) + (vec3(.010, .011, .015) * cloud',
  '     + star * vec3(.37, .40, .45) + nearStar * vec3(.57, .52, .46)) * outside;',
  '  result *= mix(.13, 1.0, outside);',
  '',
  '  if (b < 5.84) {',
  '    float nearLimit = t - sqrt(max(horizon * horizon - b * b, 0.0));',
  '    vec4 nearLeg = volume(camera, ray, 0.0, nearLimit, view);',
  '    if (b > horizon) {',
  '      vec3 bent = normalize(ray - impact * (.99 / max(b * b - .77, .18)));',
  '      vec4 farLeg = volume(impact, bent, .04, 12.5, view);',
  '      result += farLeg.rgb * (.82 + .14 * sin(film.y * 4.8));',
  '    }',
  '    result = nearLeg.rgb * 1.31 + result * nearLeg.a;',
  '  }',
  '',
  '  float angle = atan(film.y, film.x);',
  '  float rim = b - horizon - .025 - .011 * sin(angle * 3.0 + tilt.x);',
  '  float rimBright = .42 + .32 * sin(angle + .67) + .18 * sin(angle * 5.0 - time * 1.7);',
  '  float ring = exp(-abs(rim) * 90.0) * rimBright;',
  '  float halo = exp(-abs(rim - .048) * 4.6) * outside;',
  '  float bloom = exp(-abs(b - 1.60) * 1.45) * outside;',
  '  result += vec3(1.0, .82, .66) * ring * .62;',
  '  result += vec3(.24, .14, .09) * halo * .22 + vec3(.13, .093, .066) * bloom * .11;',
  '  result += (hash(gl_FragCoord.xy) - .5) * .004;',
  '  pixel = vec4(pow(1.0 - exp(-max(result, vec3(0.0))), vec3(.91)), 1.0);',
  '}',
].join('\n');

function compile(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return shader;
  const reason = gl.getShaderInfoLog(shader);
  gl.deleteShader(shader);
  throw new Error(reason);
}

export function createTonRenderer(canvas) {
  const gl = canvas.getContext('webgl2', {
    alpha: false, depth: false, stencil: false, antialias: false, powerPreference: 'low-power',
  });
  if (!gl) return null;

  const program = gl.createProgram();
  let vertex, fragment;
  try {
    vertex = compile(gl, gl.VERTEX_SHADER, vertexSource);
    fragment = compile(gl, gl.FRAGMENT_SHADER, fragmentSource);
    gl.attachShader(program, vertex);
    gl.attachShader(program, fragment);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  } catch (error) {
    gl.deleteProgram(program);
    throw error;
  } finally {
    if (vertex) gl.deleteShader(vertex);
    if (fragment) gl.deleteShader(fragment);
  }
  gl.useProgram(program);
  const aspect = gl.getUniformLocation(program, 'aspect');
  const time = gl.getUniformLocation(program, 'time');
  const tilt = gl.getUniformLocation(program, 'tilt');

  return {
    resize(width, height) {
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      gl.viewport(0, 0, width, height);
      gl.uniform1f(aspect, width / height);
    },
    draw(seconds, x, y) {
      gl.uniform1f(time, seconds);
      gl.uniform2f(tilt, x, y);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  };
}

async function createAtlasRenderer(canvas, wide) {
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) return null;
  const image = new Image();
  image.src = new URL(wide ? './assets/ton-618-orbits-wide.webp' : './assets/ton-618-orbits.webp?v=3', import.meta.url).href;
  await image.decode();
  const columns = 9, rows = 5;
  const tileW = image.width / columns, tileH = image.height / rows;
  let cropW = tileW, cropH = tileH, cropX = 0, cropY = 0;

  function layer(col, row, weight) {
    if (weight <= .001) return;
    ctx.globalAlpha = weight;
    ctx.drawImage(image, col * tileW + cropX, row * tileH + cropY,
      cropW, cropH, 0, 0, canvas.width, canvas.height);
  }

  return {
    resize(width, height) {
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      const aspect = width / height;
      cropW = Math.min(tileW, tileH * aspect);
      cropH = Math.min(tileH, tileW / aspect);
      cropX = (tileW - cropW) / 2;
      cropY = (tileH - cropH) / 2;
    },
    draw(_seconds, x, y) {
      const col = Math.min(columns - 1, Math.max(0, (x + 1) * .5 * (columns - 1)));
      const row = Math.min(rows - 1, Math.max(0, (y + 1) * .5 * (rows - 1)));
      const left = Math.floor(col), top = Math.floor(row);
      const right = Math.min(columns - 1, left + 1), bottom = Math.min(rows - 1, top + 1);
      const dx = col - left, dy = row - top;

      // Blend adjacent renders of the same volume so unsupported WebGL
      // contexts retain the depth and continuous pointer response.
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.globalCompositeOperation = 'lighter';
      layer(left, top, (1 - dx) * (1 - dy));
      layer(right, top, dx * (1 - dy));
      layer(left, bottom, (1 - dx) * dy);
      layer(right, bottom, dx * dy);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    },
  };
}

export function mountTon(art, reduced, finePointer, pointer) {
  const volumeCanvas = art.querySelector('[data-ton-volume]');
  const fallbackCanvas = art.querySelector('[data-ton-fallback]');
  let renderer, rendererKind, atlas, atlasRequested = false, triedVolume = false;
  let visible = false, resizeNeeded = true;
  let frame = 0, drawnAt = 0, seconds = 0, x = 0, y = 0;
  let quality = 1, missed = 0;

  function shouldRender() {
    return visible && !art.hasAttribute('data-scene-off') && !document.hidden && !reduced.matches;
  }

  function fit() {
    const width = art.clientWidth, height = art.clientHeight;
    if (!width || !height) return false;
    const pixels = rendererKind === 'atlas' && !window.matchMedia('(max-width: 759px)').matches
      ? 620000 : finePointer.matches ? 394000 : 147000;
    const scale = Math.min(1.2, Math.sqrt(pixels / (width * height))) * quality;
    renderer.resize(Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale)));
    resizeNeeded = false;
    return true;
  }

  function tick(now) {
    frame = 0;
    if (!shouldRender()) return;
    const driven = finePointer.matches && pointer.overHero;
    const minInterval = driven ? 15 : finePointer.matches ? 29 : 37;
    if (drawnAt && now - drawnAt < minInterval) {
      frame = requestAnimationFrame(tick);
      return;
    }

    const elapsed = drawnAt ? now - drawnAt : minInterval;
    drawnAt = now;
    missed = elapsed > minInterval * 1.75 ? missed + 1 : Math.max(0, missed - 1);
    if (missed >= 15 && quality > .52) {
      quality *= .8;
      resizeNeeded = true;
      missed = 0;
    }
    if (resizeNeeded && !fit()) return;

    const dt = Math.min(elapsed / 1000, .07);
    const smooth = 1 - Math.exp(-dt * 7);
    const targetX = driven ? pointer.x : .34 * Math.sin(seconds * .72);
    const targetY = driven ? pointer.y : .18 * Math.sin(seconds * .55);
    x += (targetX - x) * smooth;
    y += (targetY - y) * smooth;
    seconds += dt;
    renderer.draw(seconds, x, y);
    if (!art.hasAttribute('data-live')) art.setAttribute('data-live', '');
    frame = requestAnimationFrame(tick);
  }

  function adopt(nextRenderer, kind) {
    renderer = nextRenderer;
    rendererKind = kind;
    art.dataset.renderer = kind;
    resizeNeeded = true;
  }

  function chooseRenderer() {
    if (!triedVolume) {
      triedVolume = true;
      let volume;
      try { volume = createTonRenderer(volumeCanvas); } catch {}
      if (volume) { adopt(volume, 'volume'); return; }
    }
    if (renderer) return;
    if (atlas) { adopt(atlas, 'atlas'); return; }
    if (atlasRequested) return;
    atlasRequested = true;
    const wide = window.matchMedia('(min-width: 760px)').matches;
    const loadAtlas = createAtlasRenderer(fallbackCanvas, wide);
    (wide ? loadAtlas.catch(() => createAtlasRenderer(fallbackCanvas, false)) : loadAtlas).then((result) => {
      atlas = result;
      sync();
    }).catch(() => {}); // The tilt and animated poster remain usable.
  }

  function sync() {
    if (!shouldRender()) {
      cancelAnimationFrame(frame);
      frame = drawnAt = missed = 0;
      return;
    }
    chooseRenderer();
    if (renderer && !frame) frame = requestAnimationFrame(tick);
  }

  function resize() {
    resizeNeeded = true;
    sync();
  }

  if ('ResizeObserver' in window) new ResizeObserver(resize).observe(art);
  else window.addEventListener('resize', resize, { passive: true });

  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting && entry.intersectionRatio >= .2;
      sync();
    }, { threshold: [0, .2] }).observe(art);
  } else { visible = true; sync(); }

  document.addEventListener('visibilitychange', sync);
  reduced.addEventListener('change', sync);
  art.addEventListener('scenevisibility', sync);
  finePointer.addEventListener('change', resize);
  volumeCanvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    if (rendererKind !== 'volume') return;
    cancelAnimationFrame(frame);
    frame = drawnAt = 0;
    renderer = rendererKind = null;
    art.removeAttribute('data-live');
    delete art.dataset.renderer;
    sync();
  });
  volumeCanvas.addEventListener('webglcontextrestored', () => { triedVolume = false; sync(); });
}
