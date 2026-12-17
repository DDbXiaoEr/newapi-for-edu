/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
GNU Affero General Public License for more details.

You should have received a copy of the GNU Affero General Public License
along with this program. If not, see <https://www.gnu.org/licenses/>.

For commercial licensing, please contact support@quantumnous.com
*/
import { useEffect, useRef } from 'react'

import { cn } from '@/lib/utils'

const VERTEX_SHADER = `
attribute vec2 position;
attribute vec2 uv;

varying vec2 vUv;

void main() {
  vUv = uv;
  gl_Position = vec4(position, 0.0, 1.0);
}
`

const FRAGMENT_SHADER = `
precision highp float;

uniform float uTime;
uniform vec2 uResolution;
uniform vec2 uMouse;    // damped pointer, [-1, 1], +y up
uniform vec2 uCenter;   // hole center offset from screen center (scene units)
uniform float uSeed;
uniform vec3 uTintA;    // logo cyan  #59dbee
uniform vec3 uTintB;    // logo pink  #fc73bf
uniform vec3 uTintC;    // logo purple (arc bottoms)

varying vec2 vUv;

const float DISK_IN = 2.6;   // inner disk edge (units of rs)
const float DISK_OUT = 10.0; // outer disk edge
const float CAM_DIST = 26.0;
const float FOCAL = 1.4;
const int STEPS = 110;

// ---------------------------------------------------------------- simplex 3D
// Ashima Arts / Ian McEwan simplex noise (MIT licensed).
vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 mod289(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 permute(vec4 x) { return mod289(((x * 34.0) + 1.0) * x); }
vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }

float snoise(vec3 v) {
  const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
  const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);

  vec3 i = floor(v + dot(v, C.yyy));
  vec3 x0 = v - i + dot(i, C.xxx);

  vec3 g = step(x0.yzx, x0.xyz);
  vec3 l = 1.0 - g;
  vec3 i1 = min(g.xyz, l.zxy);
  vec3 i2 = max(g.xyz, l.zxy);

  vec3 x1 = x0 - i1 + C.xxx;
  vec3 x2 = x0 - i2 + C.yyy;
  vec3 x3 = x0 - D.yyy;

  i = mod289(i);
  vec4 p = permute(permute(permute(
      i.z + vec4(0.0, i1.z, i2.z, 1.0))
    + i.y + vec4(0.0, i1.y, i2.y, 1.0))
    + i.x + vec4(0.0, i1.x, i2.x, 1.0));

  float n_ = 0.142857142857;
  vec3 ns = n_ * D.wyz - D.xzx;

  vec4 j = p - 49.0 * floor(p * ns.z * ns.z);

  vec4 x_ = floor(j * ns.z);
  vec4 y_ = floor(j - 7.0 * x_);

  vec4 x = x_ * ns.x + ns.yyyy;
  vec4 y = y_ * ns.x + ns.yyyy;
  vec4 h = 1.0 - abs(x) - abs(y);

  vec4 b0 = vec4(x.xy, y.xy);
  vec4 b1 = vec4(x.zw, y.zw);

  vec4 s0 = floor(b0) * 2.0 + 1.0;
  vec4 s1 = floor(b1) * 2.0 + 1.0;
  vec4 sh = -step(h, vec4(0.0));

  vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
  vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;

  vec3 p0 = vec3(a0.xy, h.x);
  vec3 p1 = vec3(a0.zw, h.y);
  vec3 p2 = vec3(a1.xy, h.z);
  vec3 p3 = vec3(a1.zw, h.w);

  vec4 norm = taylorInvSqrt(vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));
  p0 *= norm.x;
  p1 *= norm.y;
  p2 *= norm.z;
  p3 *= norm.w;

  vec4 m = max(0.6 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);
  m = m * m;
  return 42.0 * dot(m * m, vec4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3)));
}

float hash21(vec2 p) {
  p = fract(p * vec2(234.34, 435.345));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}

// ------------------------------------------------------------ accretion disk
const float FLOW_CYCLE = 16.0;
const float FLOW_FADE = 3.0;
const float FLOW_SHEAR_MIN = 1.0;

vec3 flowPhase(float offset) {
  float cycles = uTime / FLOW_CYCLE + offset;
  float age = fract(cycles) * FLOW_CYCLE;
  float halfCycle = 0.5 * FLOW_CYCLE;
  float w = smoothstep(0.0, FLOW_FADE, age)
          * (1.0 - smoothstep(halfCycle, halfCycle + FLOW_FADE, age));
  return vec3(FLOW_SHEAR_MIN + age, mod(floor(cycles), 64.0) * 7.3, w);
}

float diskNoise(float ang, float logR, float omega, vec3 flow) {
  float sa = ang + flow.x * omega;
  vec3 np = vec3(cos(sa) * 1.15, sin(sa) * 1.15, logR * 4.6 + uSeed + flow.y);
  return 0.52 * snoise(np)
       + 0.31 * snoise(np * vec3(2.3, 2.3, 2.7))
       + 0.17 * snoise(np * vec3(5.1, 5.1, 5.6));
}

vec4 diskShade(vec3 hit, vec3 rd, vec3 flowA, vec3 flowB) {
  float hr = length(hit.xz);
  float ang = atan(hit.z, hit.x);

  float omega = 2.8 * pow(hr, -1.5);
  float logR = log(hr);

  float n = 0.0;
  if (flowA.z > 0.0) n += flowA.z * diskNoise(ang, logR, omega, flowA);
  if (flowB.z > 0.0) n += flowB.z * diskNoise(ang, logR, omega, flowB);
  n = 0.5 + 0.5 * n / length(vec2(flowA.z, flowB.z));
  float streak = 0.25 + 0.75 * pow(n, 2.2);

  float clump = smoothstep(0.74, 0.95, n);

  float fade = smoothstep(DISK_IN, DISK_IN + 1.0, hr)
             * (1.0 - smoothstep(6.0, DISK_OUT, hr));
  float density = fade * pow(DISK_IN / hr, 1.7);

  float t = clamp((hr - DISK_IN) / (DISK_OUT - DISK_IN), 0.0, 1.0);
  vec3 brand = mix(uTintA, uTintB, 0.54 + 0.46 * sin(ang - uTime * 0.05));
  vec3 inner = vec3(1.0, 0.97, 1.0);
  vec3 outer = mix(brand, uTintC, 0.70);
  vec3 base = mix(inner, brand, smoothstep(0.02, 0.35, t));
  base = mix(base, outer, smoothstep(0.40, 0.95, t));

  vec3 tangent = normalize(vec3(-hit.z, 0.0, hit.x));
  float dop = dot(tangent, normalize(rd));
  float beam = pow(clamp(1.0 - 0.62 * dop, 0.4, 2.2), 3.0);
  base = mix(base, uTintA, clamp(-dop * 0.36, 0.0, 0.36));
  base = mix(base, mix(uTintB, uTintC, 0.35), clamp(dop * 0.38, 0.0, 0.38));

  float flick = 0.93 + 0.07 * sin(uTime * 0.9 + sin(uTime * 0.37) * 2.2);

  float e = density * streak * beam * flick * (1.0 + 0.9 * clump);
  return vec4(base * e * 1.4, clamp(e * 1.5, 0.0, 1.0));
}

// ------------------------------------------------------- lensed background
vec3 starLayer(vec2 sc, float scale, float threshold, float sharp) {
  vec2 cell = floor(sc * scale);
  vec2 cuv = fract(sc * scale);
  float sh = hash21(cell + floor(uSeed));
  vec2 spos = vec2(hash21(cell + 7.13), hash21(cell + 3.71));
  float sd = length(cuv - spos);
  float star = step(threshold, sh) * exp(-sd * sd * sharp);
  float tw = 0.6 + 0.4 * sin(uTime * (0.3 + sh * 2.0) + sh * 41.0);
  vec3 tintC = mix(uTintA, uTintB, 0.15 + hash21(cell + 11.7) * 0.55);
  tintC = mix(vec3(0.86, 0.90, 1.0), tintC, 0.45);
  return tintC * star * tw;
}

vec3 background(vec3 dir) {
  vec3 d = normalize(dir);
  vec2 sc = vec2(atan(d.z, d.x) * 3.2, asin(clamp(d.y, -1.0, 1.0)) * 6.4);

  vec3 col = starLayer(sc, 14.0, 0.92, 380.0) * 0.6;
  col += starLayer(sc + 17.3, 31.0, 0.80, 520.0) * 0.22;

  float nn = snoise(d * 2.3 + uSeed) * 0.5 + 0.5;
  float nn2 = snoise(d * 5.9 - uSeed) * 0.5 + 0.5;
  vec3 nebula = mix(uTintA, uTintB, clamp(0.54 + 0.76 * d.x, 0.0, 1.0));
  nebula = mix(nebula, uTintC, 0.18);
  col += nebula * 0.050 * nn * nn * (0.5 + 0.5 * nn2);

  return col;
}

void main() {
  float aspect = uResolution.x / max(uResolution.y, 1.0);
  vec2 sp = (vUv - 0.5) * vec2(aspect, 1.0) - uCenter;

  float az = uMouse.x * 0.20;
  float el = 0.115 + uMouse.y * 0.05;
  vec3 ro = CAM_DIST * vec3(cos(el) * sin(az), sin(el), -cos(el) * cos(az));
  vec3 fwd = normalize(-ro);
  vec3 right = normalize(cross(fwd, vec3(0.0, 1.0, 0.0)));
  vec3 up = cross(right, fwd);
  vec3 rd = normalize(fwd * FOCAL + right * sp.x + up * sp.y);

  vec3 pos = ro;
  float b = dot(ro, rd);
  float disc = b * b - (dot(ro, ro) - 225.0);
  if (disc > 0.0) {
    float tEnter = -b - sqrt(disc);
    if (tEnter > 0.0) pos = ro + rd * tEnter;
  }

  vec3 hv = cross(pos, rd);
  float h2 = dot(hv, hv);

  vec3 vel = rd;
  vec3 col = vec3(0.0);
  float through = 1.0;
  bool captured = false;

  vec3 flowA = flowPhase(FLOW_FADE / FLOW_CYCLE);
  vec3 flowB = flowPhase(FLOW_FADE / FLOW_CYCLE + 0.5);

  for (int i = 0; i < STEPS; i++) {
    float r2 = dot(pos, pos);
    float r = sqrt(r2);

    if (r < 1.0) { captured = true; break; }
    if (r > 15.5 && dot(pos, vel) > 0.0) break;

    float dt = clamp(0.30 * (r - 1.0), 0.04, 0.8);

    vel += (-1.5 * h2 * pos / (r2 * r2 * r)) * dt;
    vec3 next = pos + vel * dt;

    if (pos.y * next.y < 0.0) {
      vec3 hit = mix(pos, next, pos.y / (pos.y - next.y));
      float hr = length(hit.xz);
      if (hr > DISK_IN && hr < DISK_OUT) {
        vec4 e = diskShade(hit, vel, flowA, flowB);
        col += e.rgb * through;
        through *= 1.0 - e.a;
        if (through < 0.03) break;
      }
    }
    pos = next;
  }

  if (!captured) col += background(vel) * through;

  vec2 hp = sp * vec2(1.0, 1.9);
  float halo = exp(-length(hp) * 3.2) * 0.10 + exp(-length(hp) * 7.5) * 0.09;
  vec3 brandHalo = mix(mix(uTintA, uTintB, 0.55), uTintC, 0.18);
  col += brandHalo * halo * smoothstep(0.10, 0.17, length(sp));

  col = 1.0 - exp(-col * 1.7);

  col *= 0.94 + 0.12 * hash21(gl_FragCoord.xy * 0.71);
  col += (hash21(gl_FragCoord.xy) - 0.5) * 0.004;

  gl_FragColor = vec4(col, 1.0);
}
`

const TINT_A = [0.349, 0.859, 0.933]
const TINT_B = [0.988, 0.451, 0.749]
const TINT_C = [0.42, 0.298, 1.0]

type UniformName =
  | 'uTime'
  | 'uResolution'
  | 'uMouse'
  | 'uCenter'
  | 'uSeed'
  | 'uTintA'
  | 'uTintB'
  | 'uTintC'

function compileShader(
  gl: WebGLRenderingContext,
  type: number,
  source: string
): WebGLShader | null {
  const shader = gl.createShader(type)
  if (!shader) return null
  gl.shaderSource(shader, source)
  gl.compileShader(shader)
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader)
    return null
  }
  return shader
}

interface BlackHoleProps {
  className?: string
}

/**
 * Decorative Gargantua-style black hole rendered with a WebGL fragment shader.
 * Falls back to the CSS glow behind it when WebGL is unavailable.
 */
export function BlackHole(props: BlackHoleProps) {
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const container = containerRef.current
    if (!container) return
    if (typeof WebGLRenderingContext === 'undefined') return

    const canvas = document.createElement('canvas')
    const contextOptions: WebGLContextAttributes = {
      alpha: false,
      depth: false,
      stencil: false,
      antialias: false,
      premultipliedAlpha: false,
      powerPreference: 'high-performance',
    }
    const gl = canvas.getContext('webgl', contextOptions)
    if (!gl) return

    const vertexShader = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER)
    const fragmentShader = compileShader(
      gl,
      gl.FRAGMENT_SHADER,
      FRAGMENT_SHADER
    )
    if (!vertexShader || !fragmentShader) {
      if (vertexShader) gl.deleteShader(vertexShader)
      if (fragmentShader) gl.deleteShader(fragmentShader)
      return
    }

    const program = gl.createProgram()
    if (!program) {
      gl.deleteShader(vertexShader)
      gl.deleteShader(fragmentShader)
      return
    }
    gl.attachShader(program, vertexShader)
    gl.attachShader(program, fragmentShader)
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      gl.deleteProgram(program)
      gl.deleteShader(vertexShader)
      gl.deleteShader(fragmentShader)
      return
    }

    const buffer = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
      gl.STATIC_DRAW
    )
    const uvBuffer = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, uvBuffer)
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]),
      gl.STATIC_DRAW
    )

    const positionLoc = gl.getAttribLocation(program, 'position')
    const uvLoc = gl.getAttribLocation(program, 'uv')
    const getUniform = (name: UniformName) =>
      gl.getUniformLocation(program, name)
    const uniforms = {
      uTime: getUniform('uTime'),
      uResolution: getUniform('uResolution'),
      uMouse: getUniform('uMouse'),
      uCenter: getUniform('uCenter'),
      uSeed: getUniform('uSeed'),
      uTintA: getUniform('uTintA'),
      uTintB: getUniform('uTintB'),
      uTintC: getUniform('uTintC'),
    }

    canvas.style.display = 'block'
    canvas.style.width = '100%'
    canvas.style.height = '100%'
    canvas.style.opacity = '0'
    container.appendChild(canvas)

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
    const desktopQuery = window.matchMedia('(min-width: 1024px)')

    const baseDpr = Math.min(window.devicePixelRatio || 1, 1.25)
    let qualityScale = 1
    let time = 0
    let lastFrame = 0
    let rafId = 0
    let fadeRaf = 0
    let running = false
    let visible = true
    let frameAccum = 0
    let frameCount = 0
    let loweredQuality = false

    const pointerTarget = { x: 0, y: 0 }
    const pointer = { x: 0, y: 0 }

    const updateCenter = () => {
      let center: [number, number] = [0, 0.15]
      if (desktopQuery.matches) {
        const fs =
          Number.parseFloat(
            getComputedStyle(document.documentElement).fontSize
          ) || 16
        const height = Math.max(container.clientHeight, 1)
        center = [Math.max(0.34, (21 * fs) / height), (-2 * fs) / height]
      }
      gl.uniform2f(uniforms.uCenter, center[0], center[1])
    }

    const render = () => {
      if (!gl) return
      gl.useProgram(program)
      gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight)
      gl.clearColor(0, 0, 0, 1)
      gl.clear(gl.COLOR_BUFFER_BIT)

      gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
      gl.enableVertexAttribArray(positionLoc)
      gl.vertexAttribPointer(positionLoc, 2, gl.FLOAT, false, 0, 0)

      gl.bindBuffer(gl.ARRAY_BUFFER, uvBuffer)
      gl.enableVertexAttribArray(uvLoc)
      gl.vertexAttribPointer(uvLoc, 2, gl.FLOAT, false, 0, 0)

      gl.uniform1f(uniforms.uTime, reducedMotion.matches ? 8 : time)
      gl.uniform2f(uniforms.uMouse, pointer.x, pointer.y)
      gl.uniform3fv(uniforms.uTintA, TINT_A)
      gl.uniform3fv(uniforms.uTintB, TINT_B)
      gl.uniform3fv(uniforms.uTintC, TINT_C)

      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    }

    const resize = () => {
      const width = container.clientWidth
      const height = container.clientHeight
      if (!width || !height) return
      const dpr = baseDpr * qualityScale
      const pixelWidth = Math.max(1, Math.round(width * dpr))
      const pixelHeight = Math.max(1, Math.round(height * dpr))
      if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
        canvas.width = pixelWidth
        canvas.height = pixelHeight
      }
      gl.uniform2f(uniforms.uResolution, pixelWidth, pixelHeight)
      updateCenter()
      render()
    }

    const tick = (now: number) => {
      if (!running) return
      rafId = requestAnimationFrame(tick)
      const elapsed = now - lastFrame
      if (elapsed < 10.5) return
      lastFrame = now
      const delta = Math.min(elapsed / 1000, 0.05)
      time += delta
      const ease = 1 - Math.pow(0.955, 60 * delta)
      pointer.x += (pointerTarget.x - pointer.x) * ease
      pointer.y += (pointerTarget.y - pointer.y) * ease
      render()

      frameAccum += elapsed
      frameCount += 1
      if (!loweredQuality && frameCount >= 30) {
        const avg = frameAccum / frameCount
        frameAccum = 0
        frameCount = 0
        if (avg > 32 && qualityScale > 0.55) {
          qualityScale = Math.max(0.55, qualityScale * 0.75)
          loweredQuality = true
          resize()
        }
      }
    }

    const syncPlayback = () => {
      const shouldRun = visible && !document.hidden && !reducedMotion.matches
      if (shouldRun && !running) {
        running = true
        lastFrame = performance.now()
        rafId = requestAnimationFrame(tick)
      } else if (!shouldRun && running) {
        running = false
        cancelAnimationFrame(rafId)
        if (reducedMotion.matches) {
          render()
        }
      }
    }

    const onPointerMove = (event: PointerEvent) => {
      pointerTarget.x = (event.clientX / window.innerWidth) * 2 - 1
      pointerTarget.y = -(event.clientY / window.innerHeight) * 2 + 1
    }

    const onResize = () => {
      updateCenter()
      resize()
    }

    const resizeObserver = new ResizeObserver(onResize)
    resizeObserver.observe(container)

    const intersectionObserver = new IntersectionObserver(([entry]) => {
      visible = entry?.isIntersecting ?? true
      syncPlayback()
    })
    intersectionObserver.observe(container)

    window.addEventListener('pointermove', onPointerMove, { passive: true })
    document.addEventListener('visibilitychange', syncPlayback)
    reducedMotion.addEventListener('change', syncPlayback)
    desktopQuery.addEventListener('change', onResize)

    gl.uniform1f(uniforms.uSeed, 100 * Math.random())
    resize()
    if (reducedMotion.matches) {
      canvas.style.opacity = '1'
    } else {
      canvas.style.transition = 'opacity 900ms ease'
      fadeRaf = requestAnimationFrame(() => {
        fadeRaf = requestAnimationFrame(() => {
          canvas.style.opacity = '1'
        })
      })
    }
    syncPlayback()

    return () => {
      running = false
      cancelAnimationFrame(rafId)
      cancelAnimationFrame(fadeRaf)
      resizeObserver.disconnect()
      intersectionObserver.disconnect()
      window.removeEventListener('pointermove', onPointerMove)
      document.removeEventListener('visibilitychange', syncPlayback)
      reducedMotion.removeEventListener('change', syncPlayback)
      desktopQuery.removeEventListener('change', onResize)
      gl.deleteBuffer(buffer)
      gl.deleteBuffer(uvBuffer)
      gl.deleteProgram(program)
      gl.deleteShader(vertexShader)
      gl.deleteShader(fragmentShader)
      gl.getExtension('WEBGL_lose_context')?.loseContext()
      canvas.remove()
    }
  }, [])

  return (
    <div
      ref={containerRef}
      aria-hidden='true'
      className={cn('pointer-events-none absolute inset-0', props.className)}
    />
  )
}
