'use strict';
/* Light, drawn by one small fragment shader per canvas. Each site supplies its own shape as `scene`. */
const Light = (() => {
  const VERT = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
  const HEAD = `precision highp float;
uniform vec2 size; uniform float ratio, time;
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){return noise(p)*.5+noise(p*2.1+7.)*.3+noise(p*4.3+3.)*.2;}
float fade(float d,float s){return exp(-min(max(d,0.)/s,40.));}
`;
  const TAIL = `
void main(){vec2 p=vec2(gl_FragCoord.x,size.y*ratio-gl_FragCoord.y)/ratio;vec3 c=scene(p);c=c/(1.+max(max(c.r,c.g),c.b)*.06);c+=(hash(gl_FragCoord.xy+fract(time))-.5)/180.;gl_FragColor=vec4(c,1.);}`;
  function start(canvas, scene, names) {
    const gl = canvas.getContext('webgl', { alpha: false, antialias: false, powerPreference: 'low-power' });
    if (!gl) return null;
    const program = gl.createProgram(), source = HEAD + `uniform float ${names.join(',')};\n` + scene + TAIL;
    for (const [type, code] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, source]]) { const s = gl.createShader(type); gl.shaderSource(s, code); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { console.error(gl.getShaderInfoLog(s)); return null; } gl.attachShader(program, s); }
    gl.linkProgram(program); gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const at = gl.getAttribLocation(program, 'p'); gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
    const u = {}; for (const n of ['size', 'ratio', 'time', ...names]) u[n] = gl.getUniformLocation(program, n);
    return (s, time) => {
      const w = canvas.clientWidth, h = canvas.clientHeight, ratio = Math.min(devicePixelRatio || 1, 2);
      if (!w || !h) return;
      if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) { canvas.width = Math.round(w * ratio); canvas.height = Math.round(h * ratio); }
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(u.size, w, h); gl.uniform1f(u.ratio, ratio); gl.uniform1f(u.time, time);
      for (const n of names) gl.uniform1f(u[n], s[n]);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
  }
  return { start };
})();
