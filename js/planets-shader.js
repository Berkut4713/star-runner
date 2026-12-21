// Шейдерные планеты (WebGL): объём, вращение, атмосфера и кольца считаются
// прямо на видеокарте, поэтому детализация не зависит от размера текстуры.
// Если WebGL недоступен — Background использует обычные canvas-планеты.

const PLANET_VERT = [
  'precision mediump float;',
  'uniform mat4 uProjectionMatrix;',
  'uniform mat4 uViewMatrix;',
  'uniform vec2 uResolution;',
  'attribute vec2 inPosition;',
  'varying vec2 fragCoord;',
  'varying vec2 outTexCoord;',
  'void main () {',
  '  gl_Position = uProjectionMatrix * uViewMatrix * vec4(inPosition, 1.0, 1.0);',
  '  fragCoord = vec2(inPosition.x, uResolution.y - inPosition.y);',
  '  outTexCoord = vec2(inPosition.x / uResolution.x, fragCoord.y / uResolution.y);',
  '}'
].join('\n');

const PLANET_FRAG = [
  'precision highp float;',
  'uniform vec2 resolution;',
  'uniform float time;',
  'uniform float planetType;', // 0 — газовый гигант, 1 — кольцевая, 2 — луна
  'uniform vec3 lightDir;',
  'uniform vec3 uTint;', // цветовой оттенок палитры сектора
  'varying vec2 fragCoord;',
  '',
  'float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }',
  '',
  'float noise(vec2 p) {',
  '  vec2 i = floor(p);',
  '  vec2 f = fract(p);',
  '  f = f * f * (3.0 - 2.0 * f);',
  '  float a = hash(i);',
  '  float b = hash(i + vec2(1.0, 0.0));',
  '  float c = hash(i + vec2(0.0, 1.0));',
  '  float d = hash(i + vec2(1.0, 1.0));',
  '  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);',
  '}',
  '',
  'float fbm(vec2 p) {',
  '  float v = 0.0;',
  '  float a = 0.5;',
  '  for (int i = 0; i < 4; i++) {',
  '    v += a * noise(p);',
  '    p *= 2.03;',
  '    a *= 0.5;',
  '  }',
  '  return v;',
  '}',
  '',
  '// Тёплые пояса газового гиганта',
  'vec3 gasPalette(float t) {',
  '  vec3 dark = vec3(0.24, 0.13, 0.09);',
  '  vec3 mid = vec3(0.63, 0.40, 0.25);',
  '  vec3 light = vec3(0.98, 0.86, 0.66);',
  '  vec3 c = mix(dark, mid, smoothstep(0.15, 0.55, t));',
  '  return mix(c, light, smoothstep(0.55, 0.95, t));',
  '}',
  '',
  'void main() {',
  '  vec2 res = resolution;',
  '  vec2 p = (fragCoord - res * 0.5) / (res.y * 0.5);',
  '  // Кольцевой планете квад увеличен: приводим uv к радиусу диска',
  '  if (planetType > 0.5 && planetType < 1.5) { p *= 2.42; }',
  '  float d = length(p);',
  '  vec3 L = normalize(lightDir);',
  '  vec3 col = vec3(0.0);',
  '  float alpha = 0.0;',
  '',
  '  // ---- Кольца (сначала задняя половина) ----',
  '  float ringAlpha = 0.0;',
  '  vec3 ringCol = vec3(0.0);',
  '  if (planetType > 0.5 && planetType < 1.5) {',
  '    float a = -0.26;',
  '    mat2 rot = mat2(cos(a), -sin(a), sin(a), cos(a));',
  '    vec2 r = rot * p;',
  '    r.y /= 0.19;',
  '    float rd = length(r);',
  '    if (rd > 1.45 && rd < 2.42) {',
  '      float band = fbm(vec2(rd * 26.0, 3.0)) * 0.75 + fbm(vec2(rd * 90.0, 7.0)) * 0.25;',
  '      float gap = smoothstep(0.045, 0.015, abs(rd - 1.92));',
  '      ringAlpha = (0.16 + 0.74 * band) * (1.0 - gap);',
  '      ringCol = mix(vec3(0.40, 0.35, 0.27), vec3(0.96, 0.91, 0.78), band);',
  '      // Тень планеты на дальнем от света крае колец',
  '      float sh = smoothstep(-0.15, 0.35, dot(normalize(r + vec2(0.001)), L.xy));',
  '      ringCol *= 0.45 + 0.55 * sh;',
  '      ringAlpha *= 0.55 + 0.45 * sh;',
  '    }',
  '  }',
  '',
  '  // Задняя половина колец видна только вне диска и над ним',
  '  if (ringAlpha > 0.0 && (d > 1.0 || p.y > 0.0)) {',
  '    col = mix(col, ringCol, ringAlpha);',
  '    alpha = max(alpha, ringAlpha);',
  '  }',
  '',
  '  // ---- Сам диск планеты ----',
  '  if (d < 1.0) {',
  '    float z = sqrt(max(0.0, 1.0 - d * d));',
  '    vec3 n = normalize(vec3(p, z));',
  '    float diff = clamp(dot(n, L), 0.0, 1.0);',
  '    float lit = smoothstep(0.02, 0.45, diff);',
  '    float lat = asin(clamp(p.y, -1.0, 1.0));',
  '    float lon = atan(p.x, z) + time * 0.05;',
  '    vec3 base = vec3(0.5);',
  '',
  '    // Искажение координат: убирает «линейку» из полос',
  '    vec2 warp = vec2(',
  '      fbm(vec2(lon * 1.3, lat * 2.6)),',
  '      fbm(vec2(lon * 1.7 + 3.7, lat * 2.2 + 1.5))',
  '    ) - 0.5;',
  '',
  '    if (planetType < 0.5) {',
  '      // Газовый гигант: пояса из синуса с искажёнными краями + вихри',
  '      float bandCoord = lat * 5.6',
  '        + warp.x * 6.0',
  '        + sin(lon * 1.7 + warp.y * 5.0) * 1.1;',
  '      float bands = 0.5 + 0.5 * sin(bandCoord);',
  '      float turb = fbm(vec2(lon * 2.4 + warp.x * 3.0, lat * 3.8 + warp.y * 2.2));',
  '      float t = clamp(bands * 0.42 + turb * 0.8, 0.0, 1.0);',
  '      base = gasPalette(t);',
  '      float stormD = length((p - vec2(0.34, -0.03)) * vec2(1.0, 1.7));',
  '      base = mix(base, vec3(0.56, 0.20, 0.14), smoothstep(0.24, 0.02, stormD) * 0.8);',
  '      // Две слоя мелкой ряби + тени облаков',
  '      base *= 0.93 + 0.14 * fbm(vec2(lon * 9.0, lat * 13.0));',
  '      base *= 0.94 + 0.12 * fbm(vec2(lon * 21.0, lat * 28.0));',
  '      float cloudShade = fbm(vec2(lon * 3.2 + warp.y * 2.0, lat * 7.5));',
  '      base *= 0.94 + 0.12 * cloudShade;',
  '    } else if (planetType < 1.5) {',
  '      // Кольцевая: бледные облачные пояса',
  '      float bandCoord = lat * 5.0 + warp.x * 2.2;',
  '      float bands = 0.5 + 0.5 * sin(bandCoord);',
  '      float fine = fbm(vec2(lon * 4.0 + warp.y * 1.5, lat * 6.0));',
  '      float t = clamp(bands * 0.5 + fine * 0.5, 0.0, 1.0);',
  '      base = mix(vec3(0.58, 0.51, 0.36), vec3(0.92, 0.87, 0.70), t);',
  '      base *= 0.96 + 0.08 * fbm(vec2(lon * 16.0, lat * 24.0));',
  '    } else {',
  '      // Луна: каменистая поверхность с мягкими кратерами',
  '      float nl = lon * 1.5 + warp.x * 1.6;',
  '      float nt = lat * 1.5 + warp.y * 1.6;',
  '      float n1 = fbm(vec2(nl * 2.0, nt * 2.0));',
  '      base = mix(vec3(0.22, 0.24, 0.25), vec3(0.62, 0.64, 0.63), n1);',
  '      float cr = fbm(vec2(nl * 3.6, nt * 3.6));',
  '      float cf = smoothstep(0.5, 0.72, cr);',
  '      base = mix(base, base * 0.62, cf);',
  '      base *= 0.93 + 0.14 * fbm(vec2(nl * 7.0, nt * 7.0));',
  '      base *= 0.97 + 0.06 * fbm(vec2(nl * 18.0, nt * 18.0));',
  '      // Мелкие кратеры вторым слоем',
  '      float cr2 = fbm(vec2(nl * 12.0, nt * 12.0));',
  '      float cf2 = smoothstep(0.58, 0.76, cr2);',
  '      base = mix(base, base * 0.72, cf2 * 0.8);',
  '      float rim2 = smoothstep(0.52, 0.58, cr2) * (1.0 - smoothstep(0.58, 0.63, cr2));',
  '      base += vec3(0.06) * rim2;',
  '    }',
  '',
  '    // Освещение: дневная сторона, терминатор, слабый отражённый свет',
  '    col = base * (0.08 + 0.98 * lit);',
  '    col += base * 0.05;',
  '    // Атмосферная кромка только на освещённой стороне',
  '    float rimGlow = pow(1.0 - z, 3.2) * lit;',
  '    col += vec3(0.42, 0.58, 0.72) * rimGlow * 0.6;',
  '    // Блик',
  '    vec3 H = normalize(L + vec3(0.0, 0.0, 1.0));',
  '    col += vec3(0.20) * pow(clamp(dot(n, H), 0.0, 1.0), 42.0) * lit;',
  '    alpha = 1.0;',
  '  }',
  '',
  '  // Передняя половина колец ложится поверх нижней части диска',
  '  if (ringAlpha > 0.0 && d <= 1.0 && p.y <= 0.0) {',
  '    col = mix(col, ringCol, ringAlpha);',
  '    alpha = max(alpha, ringAlpha);',
  '  }',
  '',
  '  // Мягкая кромка, чтобы диск не выглядел вырезанным',
  '  float edge = smoothstep(1.0, 0.985, d);',
  '  if (alpha > 0.0) {',
  '    alpha *= mix(1.0, edge, step(d, 1.0));',
  '  }',
  '',
  '  gl_FragColor = vec4(col * uTint, alpha);',
  '}'
].join('\n');

// Упрощённый шейдер (диагностика на программном GL): диски без шума
const PLANET_FRAG_SIMPLE = [
  'precision mediump float;',
  'uniform vec2 resolution;',
  'uniform float time;',
  'uniform float planetType;',
  'uniform vec3 lightDir;',
  'uniform vec3 uTint;',
  'varying vec2 fragCoord;',
  'void main() {',
  '  vec2 res = resolution;',
  '  vec2 p = (fragCoord - res * 0.5) / (res.y * 0.5);',
  '  if (planetType > 0.5 && planetType < 1.5) { p *= 2.42; }',
  '  float d = length(p);',
  '  vec3 L = normalize(lightDir);',
  '  vec3 col = vec3(0.0);',
  '  float alpha = 0.0;',
  '  if (planetType > 0.5 && planetType < 1.5) {',
  '    float rd = length(vec2(p.x, p.y / 0.19));',
  '    if (rd > 1.45 && rd < 2.42) {',
  '      col = vec3(0.75, 0.70, 0.58);',
  '      alpha = 0.55;',
  '    }',
  '  }',
  '  if (d < 1.0) {',
  '    float z = sqrt(max(0.0, 1.0 - d * d));',
  '    float lit = clamp(dot(normalize(vec3(p, z)), L), 0.0, 1.0);',
  '    vec3 base = planetType < 0.5 ? vec3(0.78, 0.56, 0.36)',
  '              : planetType < 1.5 ? vec3(0.85, 0.78, 0.60)',
  '              : vec3(0.55, 0.57, 0.57);',
  '    col = base * (0.12 + 0.95 * lit);',
  '    col += vec3(0.4, 0.55, 0.7) * pow(1.0 - z, 3.0) * lit * 0.5;',
  '    alpha = 1.0;',
  '  }',
  '  gl_FragColor = vec4(col * uTint, alpha);',
  '}'
].join(String.fromCharCode(10));

// Счётчик экземпляров: у каждого свой набор uniform-ов
let planetShaderSeq = 0;

// Доступны ли шейдерные планеты (WebGL + включённые эффекты)
function shaderPlanetsAvailable(scene) {
  if (window.__fxOff) return false;
  const renderer = scene.game && scene.game.renderer;
  if (!renderer || renderer.type !== Phaser.WEBGL) return false;
  if (typeof Storage !== 'undefined' && !Storage.getSettings().fx) return false;
  return !!(Phaser.Display && Phaser.Display.BaseShader);
}

// Создаёт шейдерную планету. type: 0 газовый гигант, 1 кольцевая, 2 луна.
// size — диаметр диска в пикселях мира (кольца выходят за него).
function createShaderPlanet(scene, type, size) {
  planetShaderSeq++;
  // Свой источник на каждую планету: uniform-ы не должны пересекаться.
  // Phaser.Display.BaseShader принимает (key, fragmentSrc, vertexSrc, uniforms).
  const frag = window.__planetShaderSimple ? PLANET_FRAG_SIMPLE : PLANET_FRAG;
  const source = new Phaser.Display.BaseShader(
    'planet-shader-' + type + '-' + planetShaderSeq,
    frag,
    PLANET_VERT,
    {
      planetType: { type: '1f', value: type },
      lightDir: { type: '3f', value: { x: -0.55, y: 0.6, z: 0.75 } },
      uTint: { type: '3f', value: { x: 1, y: 1, z: 1 } }
    }
  );

  // size — диаметр диска в пикселях мира; кольцам нужен запас
  const quad = type === 1 ? size * 2.42 : size;
  const shader = scene.add.shader(source, 0, 0, quad, quad);
  shader.setData('planetType', type);
  shader.setData('discSize', size);
  return shader;
}

// Обновляет время шейдера (медленное вращение поверхности)
function updateShaderPlanet(shader, seconds) {
  if (!shader || !shader.uniforms || !shader.uniforms.time) return;
  shader.uniforms.time.value = seconds;
}

// Меняет цветовой оттенок шейдерной планеты (палитра сектора)
function setShaderPlanetTint(shader, color) {
  if (!shader || !shader.uniforms || !shader.uniforms.uTint) return;
  const u = shader.uniforms.uTint.value;
  u.x = ((color >> 16) & 255) / 255;
  u.y = ((color >> 8) & 255) / 255;
  u.z = (color & 255) / 255;
}
