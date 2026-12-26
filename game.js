(() => {
  "use strict";

  const canvas = document.querySelector("#game");
  const gl = canvas.getContext("webgl2", { antialias: true, alpha: false });
  const overlay = document.querySelector("#overlay");
  const title = document.querySelector("#game-title");
  const message = document.querySelector("#game-message");
  const startButton = document.querySelector("#start");
  const status = document.querySelector("#status");
  const speedOutput = document.querySelector("#speed");
  const distanceOutput = document.querySelector("#distance");
  const positionOutput = document.querySelector("#position");
  const armorMeter = document.querySelector("#health-fill");
  const boostMeter = document.querySelector("#nitro-fill");

  if (!gl) {
    title.textContent = "WEBGL REQUIRED";
    message.textContent = "This game needs a browser with WebGL 2 enabled.";
    startButton.hidden = true;
    return;
  }

  const vertexSource = `#version 300 es
    in vec3 aPosition;
    in vec3 aNormal;
    in vec2 aUv;
    uniform mat4 uModel;
    uniform mat4 uViewProjection;
    uniform mat4 uView;
    out vec3 vWorld;
    out vec3 vNormal;
    out vec2 vUv;
    out float vDepth;
    void main() {
      vec4 world = uModel * vec4(aPosition, 1.0);
      vec4 viewPosition = uView * world;
      vWorld = world.xyz;
      vNormal = normalize(mat3(uModel) * aNormal);
      vUv = aUv;
      vDepth = -viewPosition.z;
      gl_Position = uViewProjection * world;
    }`;

  const fragmentSource = `#version 300 es
    precision highp float;
    in vec3 vWorld;
    in vec3 vNormal;
    in vec2 vUv;
    in float vDepth;
    uniform vec3 uColor;
    uniform vec3 uCamera;
    uniform float uTime;
    uniform float uRoughness;
    uniform float uReflect;
    uniform float uAlpha;
    uniform int uMaterial;
    out vec4 outColor;

    float hash(vec3 p) {
      p = fract(p * 0.1031);
      p += dot(p, p.yxz + 33.33);
      return fract((p.x + p.y) * p.z);
    }
    float noise(vec3 p) {
      vec3 i = floor(p), f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      return mix(mix(mix(hash(i), hash(i+vec3(1,0,0)), f.x),
                     mix(hash(i+vec3(0,1,0)), hash(i+vec3(1,1,0)), f.x), f.y),
                 mix(mix(hash(i+vec3(0,0,1)), hash(i+vec3(1,0,1)), f.x),
                     mix(hash(i+vec3(0,1,1)), hash(i+vec3(1,1,1)), f.x), f.y), f.z);
    }
    void main() {
      vec3 n = normalize(vNormal);
      vec3 viewDir = normalize(uCamera - vWorld);
      vec3 lightDir = normalize(vec3(-0.45, 0.82, -0.28));
      float ndl = max(dot(n, lightDir), 0.0);
      float wrapLight = max((dot(n, lightDir) + 0.38) / 1.38, 0.0);
      if (uMaterial == 7) {
        vec3 ray = normalize(vWorld - uCamera);
        float elevation = clamp(ray.y * 0.5 + 0.5, 0.0, 1.0);
        vec3 sky = mix(vec3(0.84,0.48,0.28),vec3(0.14,0.19,0.24),smoothstep(0.46,0.92,elevation));
        vec3 sunDirection = normalize(vec3(0.0,0.15,0.99));
        float sunAngle = 1.0-max(dot(ray,sunDirection),0.0);
        float sunGlow = exp(-sunAngle*1500.0);
        float halo = exp(-sunAngle*105.0);
        sky += vec3(1.0,.73,.44)*sunGlow + vec3(.52,.25,.12)*halo*.14;
        outColor=vec4(sky,1.0);
        return;
      }
      float ao = 0.88;
      float roughMap = uRoughness;
      if (uMaterial == 1) {
        float grain = sin(vWorld.x * 2.7 + sin(vWorld.z * 3.1)) * 0.5 + 0.5;
        ao = clamp(0.84 + (grain - 0.5) * 0.16, 0.7, 1.0);
        roughMap = clamp(uRoughness + (grain - 0.5) * 0.2, 0.08, 1.0);
      }
      float diffuse = (0.24 + ndl * 0.75) * ao;
      vec3 color = uColor * diffuse;
      vec3 halfDir = normalize(lightDir + viewDir);
      float specular = pow(max(dot(n,halfDir),0.0),mix(76.0,5.0,roughMap));
      color += vec3(.55,.37,.2)*specular*(1.0-roughMap*.78);

      if (uMaterial == 1) {
        vec2 reliefUv = vWorld.xz * 0.75;
        vec3 tangentView = normalize(vec3(viewDir.x, 0.12, viewDir.z));
        vec2 parallaxStep = tangentView.xz * 0.009;
        float layerDepth = 0.0;
        float reliefHeight = sin(reliefUv.x * 2.0 + sin(reliefUv.y * 2.0)) * 0.5 + 0.5;
        for (int i = 0; i < 3; i++) {
          if (layerDepth >= reliefHeight) break;
          reliefUv -= parallaxStep;
          layerDepth += 0.14;
          reliefHeight = sin(reliefUv.x * 2.0 + sin(reliefUv.y * 2.0)) * 0.5 + 0.5;
        }
        float grit = sin(reliefUv.x * 17.0 + sin(reliefUv.y * 11.0))
          * cos(reliefUv.y * 21.0 + sin(reliefUv.x * 9.0)) * 0.5 + 0.5;
        float aggregate = sin(vWorld.x * 5.7 + sin(vWorld.z * 2.3)) * 0.5 + 0.5;
        color *= 0.82 + grit * 0.14 + aggregate * 0.08;
        float caustic = pow(max(0.0, sin((vWorld.x + vWorld.z) * 2.1 + uTime * 1.8)
          * sin((vWorld.x - vWorld.z) * 1.6 - uTime)), 12.0);
        color += vec3(0.16, 0.11, 0.045) * caustic * 0.4;
      }

      if (uMaterial == 8) {
        float dunes = sin(vWorld.x * 0.09 + sin(vWorld.z * 0.035)) * 0.5 + 0.5;
        float pebbles = sin(vWorld.x * 1.9 + sin(vWorld.z * 2.4)) * 0.5 + 0.5;
        color *= 0.78 + dunes * 0.28 + pebbles * 0.08;
      }

      if (uMaterial == 2) {
        float flakes = smoothstep(0.92, 0.999, hash(floor(vWorld * 48.0)));
        float coat = pow(1.0 - max(dot(n, viewDir), 0.0), 3.0);
        vec3 reflectedSky = mix(vec3(0.36, 0.20, 0.12), vec3(0.96, 0.68, 0.35),
          clamp(reflect(-viewDir, n).y * 0.5 + 0.5, 0.0, 1.0));
        color += reflectedSky * (coat * uReflect + flakes * 0.42);
        color += uColor * pow(1.0 - max(dot(n, viewDir), 0.0), 4.0) * 0.26;
      }

      if (uMaterial == 3) {
        float backLight = pow(max(dot(-n, lightDir), 0.0), 1.5);
        color = uColor * (0.35 + wrapLight * 0.55 + backLight * 0.85);
      }

      if (uMaterial == 4) {
        float cloud = noise(vWorld * 1.7 + vec3(0.0, uTime * 0.25, 0.0));
        float soft = (1.0 - smoothstep(0.16, 0.78, length(vUv - 0.5))) * (0.5 + cloud * 0.8);
        outColor = vec4(uColor, uAlpha * soft);
        return;
      }

      if (uMaterial == 5) {
        float radius = length(vWorld.xz);
        float wave = abs(fract(radius * 0.34 - uTime * 0.72) - 0.5);
        float ring = 1.0 - smoothstep(0.015, 0.075, wave);
        outColor = vec4(vec3(0.88, 0.66, 0.36) * ring, ring * uAlpha);
        return;
      }

      if (uMaterial == 6) {
        float rim = pow(1.0 - max(dot(n, viewDir), 0.0), 2.3);
        color += uColor * (1.4 + rim * 2.0);
      }

      float fresnel = pow(1.0 - max(dot(n, viewDir), 0.0), 5.0);
      color += vec3(0.24, 0.19, 0.13) * fresnel * uReflect * (1.0 - roughMap * 0.65);
      float fogNoise = (uMaterial == 1 || uMaterial == 8) ? sin(vWorld.x * 0.07 + uTime * 0.2) * 0.5 + 0.5 : 0.5;
      float distanceFog = smoothstep(70.0, 230.0, vDepth) * (0.68 + fogNoise * 0.32);
      vec3 fogColor = vec3(0.77, 0.47, 0.27);
      color = mix(color, fogColor, distanceFog * 0.72);
      outColor = vec4(color, uAlpha);
    }`;

  const postVertex = `#version 300 es
    precision highp float;
    out vec2 vUv;
    void main() {
      vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
      vUv = p;
      gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
    }`;
  const postFragment = `#version 300 es
    precision highp float;
    in vec2 vUv;
    uniform sampler2D uScene;
    uniform float uTime;
    uniform float uSpeed;
    out vec4 outColor;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    void main() {
      vec2 uv = vUv;
      float roadMask = smoothstep(0.08, 0.72, vUv.y);
      float haze = sin(vUv.y * 82.0 + uTime * 7.0) * cos(vUv.x * 45.0 - uTime * 3.2);
      uv.x += haze * 0.0018 * roadMask * clamp(uSpeed / 260.0, 0.0, 1.0);
      vec3 base = texture(uScene, uv).rgb;

      vec3 bloom = max(base - vec3(0.68, 0.61, 0.50), 0.0);
      vec2 texel = 1.0 / vec2(textureSize(uScene, 0));
      for (int i = 1; i <= 1; i++) {
        float s = float(i) * 1.6;
        bloom += max(texture(uScene, uv + vec2(texel.x*s, 0.0)).rgb - 0.68, 0.0) * 0.18;
        bloom += max(texture(uScene, uv - vec2(texel.x*s, 0.0)).rgb - 0.68, 0.0) * 0.18;
        bloom += max(texture(uScene, uv + vec2(0.0, texel.y*s)).rgb - 0.68, 0.0) * 0.18;
        bloom += max(texture(uScene, uv - vec2(0.0, texel.y*s)).rgb - 0.68, 0.0) * 0.18;
      }

      vec2 sun = vec2(0.78, 0.77);
      vec2 ray = (sun - uv) * 0.11;
      vec2 sampleUv = uv;
      float rays = 0.0;
      for (int i = 0; i < 4; i++) {
        sampleUv += ray;
        rays += max(texture(uScene, sampleUv).r - 0.56, 0.0) * 0.065;
      }
      float dust = (hash(floor(uv * 250.0 + uTime)) - 0.5) * 0.018;
      vec3 result = base + bloom * 0.24 + vec3(1.0, 0.53, 0.19) * rays + dust;
      outColor = vec4(pow(max(result, 0.0), vec3(0.94)), 1.0);
    }`;

  function compile(type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      const error = gl.getShaderInfoLog(shader);
      gl.deleteShader(shader);
      throw new Error(error || "Shader compilation failed");
    }
    return shader;
  }
  function program(vs, fs) {
    const p = gl.createProgram();
    gl.attachShader(p, compile(gl.VERTEX_SHADER, vs));
    gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    return p;
  }

  const shader = program(vertexSource, fragmentSource);
  const postShader = program(postVertex, postFragment);
  const locations = {};
  for (const name of ["uModel", "uViewProjection", "uView", "uColor", "uCamera", "uTime", "uRoughness", "uReflect", "uAlpha", "uMaterial"]) {
    locations[name] = gl.getUniformLocation(shader, name);
  }
  const postLocations = {
    scene: gl.getUniformLocation(postShader, "uScene"),
    time: gl.getUniformLocation(postShader, "uTime"),
    speed: gl.getUniformLocation(postShader, "uSpeed")
  };

  function cubeMesh() {
    const faces = [
      [[1,0,0], [[.5,-.5,-.5],[.5,.5,-.5],[.5,.5,.5],[.5,-.5,.5]]],
      [[-1,0,0], [[-.5,-.5,.5],[-.5,.5,.5],[-.5,.5,-.5],[-.5,-.5,-.5]]],
      [[0,1,0], [[-.5,.5,-.5],[-.5,.5,.5],[.5,.5,.5],[.5,.5,-.5]]],
      [[0,-1,0], [[-.5,-.5,.5],[-.5,-.5,-.5],[.5,-.5,-.5],[.5,-.5,.5]]],
      [[0,0,1], [[.5,-.5,.5],[.5,.5,.5],[-.5,.5,.5],[-.5,-.5,.5]]],
      [[0,0,-1], [[-.5,-.5,-.5],[-.5,.5,-.5],[.5,.5,-.5],[.5,-.5,-.5]]]
    ];
    const positions = [], normals = [], uvs = [];
    const order = [0,1,2,0,2,3];
    for (const [normal, corners] of faces) {
      for (const idx of order) {
        positions.push(...corners[idx]);
        normals.push(...normal);
        uvs.push(idx === 0 || idx === 3 ? 0 : 1, idx < 2 ? 0 : 1);
      }
    }
    return makeMesh(positions, normals, uvs);
  }
  function sphereMesh() {
    const positions = [], normals = [], uvs = [], rows = 10, cols = 16;
    for (let y = 0; y <= rows; y++) {
      const v = y / rows, phi = v * Math.PI;
      for (let x = 0; x <= cols; x++) {
        const u = x / cols, theta = u * Math.PI * 2;
        const nx = Math.sin(phi) * Math.cos(theta), ny = Math.cos(phi), nz = Math.sin(phi) * Math.sin(theta);
        positions.push(nx * .5, ny * .5, nz * .5);
        normals.push(nx, ny, nz);
        uvs.push(u, v);
      }
    }
    const p = [], n = [], uv = [];
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const a = y * (cols + 1) + x, b = a + cols + 1;
      for (const i of [a,b,a+1, b,b+1,a+1]) {
        p.push(positions[i*3],positions[i*3+1],positions[i*3+2]);
        n.push(normals[i*3],normals[i*3+1],normals[i*3+2]);
        uv.push(uvs[i*2],uvs[i*2+1]);
      }
    }
    return makeMesh(p,n,uv);
  }
  function cylinderMesh() {
    const p=[],n=[],uv=[],steps=16;
    for(let i=0;i<steps;i++) {
      const a=i/steps*Math.PI*2,b=(i+1)/steps*Math.PI*2;
      const ya=Math.cos(a)*.5,za=Math.sin(a)*.5,yb=Math.cos(b)*.5,zb=Math.sin(b)*.5;
      const a0=[-.5,ya,za],a1=[.5,ya,za],b0=[-.5,yb,zb],b1=[.5,yb,zb];
      const na=[0,Math.cos(a),Math.sin(a)],nb=[0,Math.cos(b),Math.sin(b)];
      for(const v of [a0,b0,b1,a0,b1,a1]) {
        p.push(...v); const normal=v===a0||v===a1?na:nb; n.push(...normal); uv.push((v[0]+.5), (v[2]+.5));
      }
      const left=[-.5,0,0],right=[.5,0,0],cap0=[-.5,ya,za],cap1=[-.5,yb,zb];
      for(const v of [left,cap1,cap0]) {p.push(...v);n.push(-1,0,0);uv.push(.5+v[1],.5+v[2]);}
      const cap2=[.5,ya,za],cap3=[.5,yb,zb];
      for(const v of [right,cap2,cap3]) {p.push(...v);n.push(1,0,0);uv.push(.5+v[1],.5+v[2]);}
    }
    return makeMesh(p,n,uv);
  }
  function bodyMesh() {
    const p=[],n=[],uv=[];
    const rings=[
      [-.5,.35,-.22],[-.38,.49,.1],[-.16,.5,.46],[.18,.48,.44],[.39,.42,.23],[.5,.29,.06]
    ];
    function tri(a,b,c,uvs) {
      const ab=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],ac=[c[0]-a[0],c[1]-a[1],c[2]-a[2]];
      const nn=[ab[1]*ac[2]-ab[2]*ac[1],ab[2]*ac[0]-ab[0]*ac[2],ab[0]*ac[1]-ab[1]*ac[0]];
      const len=Math.hypot(...nn)||1;
      for(const [v,coord] of [[a,uvs[0]],[b,uvs[1]],[c,uvs[2]]]) {p.push(...v);n.push(nn[0]/len,nn[1]/len,nn[2]/len);uv.push(...coord);}
    }
    for(let i=0;i<rings.length-1;i++) {
      const [z0,w0,t0]=rings[i],[z1,w1,t1]=rings[i+1];
      const corners0=[[-w0,-.5,z0],[-w0,t0,z0],[w0,t0,z0],[w0,-.5,z0]];
      const corners1=[[-w1,-.5,z1],[-w1,t1,z1],[w1,t1,z1],[w1,-.5,z1]];
      const vertices=[...corners0,...corners1];
      for(const [a,b,c,d] of [[0,4,5,1],[1,5,6,2],[2,6,7,3],[3,7,4,0]]) {
        tri(vertices[a],vertices[b],vertices[c],[[0,0],[1,0],[1,1]]);
        tri(vertices[a],vertices[c],vertices[d],[[0,0],[1,1],[0,1]]);
      }
    }
    return makeMesh(p,n,uv);
  }
  function ridgeMesh() {
    const p=[],n=[],uv=[],count=32,heights=[];
    for(let i=0;i<=count;i++) {
      const x=i/count;
      heights.push(-.18+Math.max(0,Math.sin(x*17+1.2)*.42+Math.sin(x*31)*.2));
    }
    function tri(a,b,c,normal) {
      for(const v of [a,b,c]) {p.push(...v);n.push(...normal);uv.push(v[0]+.5,v[1]+.5);}
    }
    for(let i=0;i<count;i++) {
      const x0=i/count-.5,x1=(i+1)/count-.5,y0=heights[i],y1=heights[i+1];
      const bl=[x0,-.5,0],tl=[x0,y0,0],tr=[x1,y1,0],br=[x1,-.5,0];
      tri(bl,tl,tr,[0,0,-1]);tri(bl,tr,br,[0,0,-1]);
      const back0=[x0,y0,.5],back1=[x1,y1,.5];
      tri(tl,back0,back1,[0,1,0]);tri(tl,back1,tr,[0,1,0]);
    }
    return makeMesh(p,n,uv);
  }
  function makeMesh(p, n, uv) {
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const addBuffer = (name, data, size) => {
      const buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(shader, name);
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
    };
    addBuffer("aPosition", p, 3);
    addBuffer("aNormal", n, 3);
    addBuffer("aUv", uv, 2);
    gl.bindVertexArray(null);
    return { vao, count: p.length / 3 };
  }

  const box = cubeMesh();
  const sphere = sphereMesh();
  const tire = cylinderMesh();
  const carBody = bodyMesh();
  const ridge = ridgeMesh();
  const fullscreenVao = gl.createVertexArray();
  gl.bindVertexArray(fullscreenVao);
  const sceneTexture = gl.createTexture();
  const sceneFramebuffer = gl.createFramebuffer();
  let targetWidth = 0, targetHeight = 0;
  let sceneDepthBuffer = null, renderScale = 1, renderLast = 0, slowFrames = 0, fastFrames = 0;
  function resizeTarget() {
    const dpr = Math.min(window.devicePixelRatio || 1, renderScale);
    const width = Math.max(1, Math.floor(canvas.clientWidth * dpr));
    const height = Math.max(1, Math.floor(canvas.clientHeight * dpr));
    if (canvas.width === width && canvas.height === height && targetWidth === width) return;
    canvas.width = width;
    canvas.height = height;
    targetWidth = width;
    targetHeight = height;
    gl.bindTexture(gl.TEXTURE_2D, sceneTexture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.bindFramebuffer(gl.FRAMEBUFFER, sceneFramebuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, sceneTexture, 0);
    if(sceneDepthBuffer) gl.deleteRenderbuffer(sceneDepthBuffer);
    sceneDepthBuffer = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, sceneDepthBuffer);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, width, height);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, sceneDepthBuffer);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  function identity() {
    return new Float32Array([1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1]);
  }
  function multiply(a, b) {
    const out = new Float32Array(16);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
      out[c*4+r] = a[r]*b[c*4] + a[4+r]*b[c*4+1] + a[8+r]*b[c*4+2] + a[12+r]*b[c*4+3];
    }
    return out;
  }
  function perspective(fov, aspect, near, far) {
    const f = 1 / Math.tan(fov / 2), nf = 1 / (near - far);
    return new Float32Array([f/aspect,0,0,0, 0,f,0,0, 0,0,(far+near)*nf,-1, 0,0,2*far*near*nf,0]);
  }
  function lookAt(eye, center, up = [0,1,0]) {
    const norm = v => { const l = Math.hypot(...v) || 1; return v.map(x => x/l); };
    const cross = (a,b) => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
    const z = norm(eye.map((v,i) => v-center[i]));
    const x = norm(cross(up,z));
    const y = cross(z,x);
    return new Float32Array([
      x[0],y[0],z[0],0, x[1],y[1],z[1],0, x[2],y[2],z[2],0,
      -x.reduce((s,v,i)=>s+v*eye[i],0), -y.reduce((s,v,i)=>s+v*eye[i],0), -z.reduce((s,v,i)=>s+v*eye[i],0),1
    ]);
  }
  function transform(x,y,z,sx,sy,sz,rotation=0) {
    const c = Math.cos(rotation), s = Math.sin(rotation);
    return new Float32Array([c*sx,0,-s*sx,0, 0,sy,0,0, s*sz,0,c*sz,0, x,y,z,1]);
  }

  let player, rivals, particles, ripples, progress, raceTime, running = false, paused = false, lastTime = 0;
  let cameraMode = 0, hornSound, keys = new Set();
  const finish = 2600;
  function reset() {
    player = { lane: 0, speed: 0, armor: 100, nitro: 100 };
    rivals = [
      { name:"VEX", lane:-.55, progress:-150, pace:275, color:[.72,.16,.09], phase:1, active:true },
      { name:"RUST", lane:.52, progress:-35, pace:270, color:[.11,.36,.48], phase:3, active:true },
      { name:"JUNO", lane:.04, progress:115, pace:282, color:[.81,.56,.16], phase:5, active:true }
    ];
    particles = [];
    ripples = [];
    progress = 0;
    raceTime = 0;
    speedOutput.textContent = "000";
    distanceOutput.textContent = "0";
    positionOutput.textContent = "1 / 4";
    armorMeter.style.transform = "scaleX(1)";
    boostMeter.style.transform = "scaleX(1)";
  }
  function centerAt(z) { return Math.sin(z * .0017) * 9 + Math.sin(z * .00075) * 4; }
  function item(items, mesh, x,y,z,sx,sy,sz,color,material=0,alpha=1,rough=.7,reflect=0,ry=0) {
    items.push({ mesh, model:transform(x,y,z,sx,sy,sz,ry), color, material, alpha, rough, reflect });
  }
  function addCar(items,x,z,color,isPlayer=false,ghost=false) {
    const y = .55;
    item(items,sphere,x,.03,z,2.55,.045,4.25,[.025,.02,.018],0,.42,.95,0);
    const paintType = ghost ? 6 : 2;
    item(items,carBody,x,y,z,2.05,.62,3.9,color,paintType,ghost?.22:1,.22,.78);
    item(items,box,x,y+.36,z-.55,1.55,.38,1.72,color,paintType,ghost?.18:1,.28,.7);
    item(items,box,x,y+.55,z-.54,1.25,.06,1.34,[.12,.19,.2],0,1,.18,.3);
    item(items,box,x,y+.5,z+1.18,1.4,.12,.78,[.45,.38,.28],0,1,.5,.1);
    const wheel=[.055,.05,.045];
    for(const side of [-1,1]) for(const fore of [-1,1]) {
      item(items,tire,x+side*1.02,.32,z+fore*1.25,.36,.52,.72,wheel,0,1,.85);
      item(items,tire,x+side*1.23,.32,z+fore*1.25,.09,.22,.3,[.64,.54,.34],0,1,.45);
    }
    if(isPlayer) {
      item(items,sphere,x-.55,y+.12,z-1.62,.28,.14,.12,[1,.27,.08],6,1,.2);
      item(items,sphere,x+.55,y+.12,z-1.62,.28,.14,.12,[1,.27,.08],6,1,.2);
    }
  }
  function buildWorld() {
    const items = [];
    const start = Math.floor((progress-85)/16)*16;
    const end = progress + 310;
    item(items,box,0,-1.55,progress+110,420,2,480,[.55,.31,.17],8,1,.98,0);
    for(let z=start;z<end;z+=60) {
      const center=centerAt(z);
      item(items,box,center,-.15,z,14,.3,60,[.25,.23,.21],1,1,.86,.18);
      item(items,box,center-7.3,-.05,z,.65,.16,60,[.72,.45,.24],0,1,.94);
      item(items,box,center+7.3,-.05,z,.65,.16,60,[.72,.45,.24],0,1,.94);
      if(Math.floor(z/60)%2===0) {
        for(const lane of [-1,1]) item(items,box,center+lane*2.35,.035,z,.12,.04,7,[.78,.67,.49],1,1,.7);
      }
    }
    for(let z=Math.floor((progress-45)/100)*100;z<end;z+=100) {
      const seed=Math.sin(z*12.9898)*43758.5453;
      const r=seed-Math.floor(seed);
      for(const side of [-1,1]) {
        const x=centerAt(z)+side*(12+r*12);
        if(r>.28) {
          item(items,box,x,-.28,z,.6+r*.7,.4+r*.5,.7+r*.9,[.31+r*.12,.22+r*.09,.14+r*.06],0,1,.98);
        } else {
          item(items,box,x,.48,z,.35,.95,.35,[.27,.3,.13],3,1,.92);
          item(items,box,x-side*.36,.60,z,.38,.12,.28,[.27,.3,.13],3,1,.9);
          item(items,box,x+side*.31,.73,z,.3,.12,.25,[.27,.3,.13],3,1,.9);
        }
        if(Math.abs(z%140)<1) {
          item(items,box,x+side*1.5,.2,z+4,1.8,.4,1.1,[.3,.34,.17],3,1,.92);
        }
      }
    }
    item(items,ridge,centerAt(progress+340)+82,8,progress+350,136,36,24,[.39,.22,.16],0,1,.9);
    item(items,ridge,centerAt(progress+430)-106,7,progress+440,164,32,28,[.46,.26,.17],0,1,.95);

    const px=centerAt(progress)+player.lane*5;
    addCar(items,px,progress,[.64,.19,.1],true);
    for(const rival of rivals) {
      if(!rival.active) continue;
      const rel=rival.progress-progress;
      if(rel>-15&&rel<260) addCar(items,centerAt(rival.progress)+rival.lane*5,rival.progress,rival.color,false);
    }
    if(player.speed>240) {
      for(let i=1;i<=2;i++) {
        const ghostZ=progress-i*(1.3+player.speed/130);
        addCar(items,centerAt(ghostZ)+player.lane*5,ghostZ,[.64,.19,.1],false,true);
      }
    }
    for(const p of particles) {
      if(p.life<=0) continue;
      item(items,sphere,p.x,p.y,p.z,p.size,p.size,p.size,p.color||[.44,.39,.34],p.material??4,Math.max(.04,p.life),1,0);
    }
    for(const r of ripples) {
      item(items,sphere,r.x,.025,r.z,r.radius,.02,r.radius,[.8,.65,.4],5,Math.max(0,1-r.age/1.7),.4,.4);
    }
    return items;
  }

  function drawItems(items, view, viewProjection, camera, time) {
    gl.useProgram(shader);
    gl.uniformMatrix4fv(locations.uViewProjection,false,viewProjection);
    gl.uniformMatrix4fv(locations.uView,false,view);
    gl.uniform3f(locations.uCamera,camera[0],camera[1],camera[2]);
    gl.uniform1f(locations.uTime,time);
    for(const object of items) {
      gl.uniformMatrix4fv(locations.uModel,false,object.model);
      gl.uniform3f(locations.uColor,object.color[0],object.color[1],object.color[2]);
      gl.uniform1f(locations.uRoughness,object.rough);
      gl.uniform1f(locations.uReflect,object.reflect);
      gl.uniform1f(locations.uAlpha,object.alpha);
      gl.uniform1i(locations.uMaterial,object.material);
      gl.bindVertexArray(object.mesh.vao);
      if(object.alpha<1) {
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
        gl.depthMask(false);
      }
      gl.drawArrays(gl.TRIANGLES,0,object.mesh.count);
      if(object.alpha<1) {
        gl.depthMask(true);
        gl.disable(gl.BLEND);
      }
    }
    gl.bindVertexArray(null);
  }

  function render(now) {
    resizeTarget();
    const width=canvas.width, height=canvas.height;
    gl.bindFramebuffer(gl.FRAMEBUFFER,sceneFramebuffer);
    gl.viewport(0,0,width,height);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    gl.clearColor(.64,.36,.21,1);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    const px=centerAt(progress)+player.lane*5;
    const lookingBack=keys.has("b");
    let eye,target;
    if(cameraMode===1) {
      eye=[px,1.65,progress+(lookingBack?2.2:-1.15)];
      target=[px+(lookingBack?0:player.lane*.35),1.1,progress+(lookingBack?-24:24)];
    } else {
      eye=[px*.65,4.1,progress+(lookingBack?11:-11)];
      target=[px,1.0,progress+(lookingBack?-30:24)];
    }
    const view=lookAt(eye,target,lookingBack?[0,1,0]:[0,1,0]);
    const projection=perspective(1.08,width/height,.1,500);
    const vp=multiply(projection,view);
    const objects=buildWorld();
    const skyItem={mesh:sphere,model:transform(eye[0],eye[1],eye[2],700,700,700,0),color:[.7,.4,.2],material:7,alpha:1,rough:1,reflect:0};
    gl.disable(gl.CULL_FACE);
    gl.depthMask(false);
    drawItems([skyItem],view,vp,eye,raceTime);
    gl.depthMask(true);
    gl.enable(gl.CULL_FACE);
    drawItems(objects,view,vp,eye,raceTime);

    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    gl.viewport(0,0,width,height);
    gl.disable(gl.DEPTH_TEST);
    gl.useProgram(postShader);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D,sceneTexture);
    gl.uniform1i(postLocations.scene,0);
    gl.uniform1f(postLocations.time,raceTime);
    gl.uniform1f(postLocations.speed,player.speed);
    gl.bindVertexArray(fullscreenVao);
    gl.drawArrays(gl.TRIANGLES,0,3);
    gl.bindVertexArray(null);
  }

  function burst(x,z) {
    for(let i=0;i<24;i++) particles.push({
      x:x+(Math.random()-.5)*1.7,y:.3+Math.random()*1.3,z:z+(Math.random()-.5)*1.7,
      size:.3+Math.random()*1.4,life:.5+Math.random()*1.6,
      vx:(Math.random()-.5)*3,vy:1+Math.random()*3,vz:(Math.random()-.5)*3,
      material:i<8?6:4,color:i<8?[1,.32+Math.random()*.3,.05]:[.39,.34,.29]
    });
    ripples.push({x,z,age:0,radius:1.6});
    status.textContent="Explosive impact!";
  }
  function finishRace(won,text) {
    running=false; paused=false;
    title.textContent=won?"WASTELAND CHAMPION":"RACE OVER";
    message.textContent=text;
    startButton.textContent="RACE AGAIN";
    overlay.hidden=false;
    status.textContent=text;
    startButton.focus();
  }
  function update(dt) {
    raceTime+=dt;
    const throttle=keys.has("w");
    const brake=keys.has("s");
    const drift=keys.has(" ");
    const nitro=keys.has("shift")&&player.nitro>0;
    const turbo=keys.has("e");
    const steer=Number(keys.has("a"))-Number(keys.has("d"));
    const reversing=brake&&player.speed<8;
    const acceleration=reversing?-88:(throttle?230:-25)-(brake?310:0)+(nitro?100:0)+(turbo?155:0)-player.speed*.035;
    player.speed=Math.max(reversing?-40:0,Math.min(turbo?420:(nitro?385:330),player.speed+acceleration*dt));
    if(nitro) player.nitro=Math.max(0,player.nitro-25*dt);
    else player.nitro=Math.min(100,player.nitro+4*dt);
    player.lane+=steer*(.43+player.speed/210)*(drift?.72:1)*dt;
    player.lane=Math.max(-1.25,Math.min(1.25,player.lane));
    progress=Math.max(0,progress+player.speed*dt/3.6);
    if(player.speed>225&&(turbo||nitro)&&Math.random()<dt*14) {
      particles.push({
        x:centerAt(progress)+player.lane*5+(Math.random()-.5)*1.5,y:.25+Math.random()*.55,z:progress-2.1,
        size:.3+Math.random()*.65,life:.45+Math.random()*.55,
        vx:(Math.random()-.5)*1.2,vy:.4+Math.random()*1.2,vz:-1-Math.random()*2
      });
    }
    for(const rival of rivals) {
      if(!rival.active) continue;
      rival.progress+=rival.pace*dt/3.6;
      rival.lane+=Math.sin(raceTime*.8+rival.phase)*.035*dt;
      const zGap=Math.abs(rival.progress-progress);
      const xGap=Math.abs(rival.lane-player.lane);
      if(zGap<4.2&&xGap<.25) {
        if(nitro&&player.speed>250) {
          rival.active=false;
          burst(centerAt(rival.progress)+rival.lane*5,rival.progress);
        } else {
          player.speed=Math.max(50,player.speed-125);
          player.armor=Math.max(0,player.armor-22);
          player.lane+=player.lane>=rival.lane?.18:-.18;
          burst(centerAt(progress)+player.lane*5,progress);
        }
      }
      if(rival.progress>=finish) return finishRace(false,`${rival.name} reached the finish first. Restart and take the lead.`);
    }
    for(const p of particles) {
      p.x+=p.vx*dt;p.y+=p.vy*dt;p.z+=p.vz*dt;p.vy-=2.2*dt;p.life-=dt;
    }
    particles=particles.filter(p=>p.life>0);
    for(const r of ripples) { r.age+=dt;r.radius+=dt*4.5; }
    ripples=ripples.filter(r=>r.age<1.7);
    if(player.armor<=0) return finishRace(false,"Your car is wrecked. Restart and protect your armor.");
    if(progress>=finish) return finishRace(true,"You outran the pack and conquered the wasteland.");
    const place=1+rivals.filter(r=>r.active&&r.progress>progress).length;
    const roundedSpeed=Math.round(player.speed);
    speedOutput.textContent=roundedSpeed<0?`-${String(Math.abs(roundedSpeed)).padStart(2,"0")}`:String(roundedSpeed).padStart(3,"0");
    distanceOutput.textContent=String(Math.floor(progress));
    positionOutput.textContent=`${place} / 4`;
    armorMeter.style.transform=`scaleX(${player.armor/100})`;
    boostMeter.style.transform=`scaleX(${player.nitro/100})`;
  }
  function tick(now) {
    const frameMillis=renderLast?now-renderLast:0;
    renderLast=now;
    if(frameMillis>55) {
      slowFrames++;
      fastFrames=0;
      if(slowFrames>=10&&renderScale>.6) { renderScale=Math.max(.6,renderScale-.1);slowFrames=0; }
    } else {
      slowFrames=0;
      if(frameMillis<25&&renderScale<1) {
        fastFrames++;
        if(fastFrames>=180) { renderScale=Math.min(1,renderScale+.05);fastFrames=0; }
      }
    }
    if(running&&!paused) {
      const dt=Math.min((now-lastTime)/1000,.08);
      lastTime=now;
      update(dt);
    }
    render(now/1000);
    requestAnimationFrame(tick);
  }
  function begin() {
    reset();
    running=true;
    paused=false;
    overlay.hidden=true;
    status.textContent="Race started.";
    lastTime=performance.now();
  }
  function togglePause() {
    if(!running) return;
    paused=!paused;
    if(paused) {
      title.textContent="PAUSED";
      message.textContent="Race paused. Take a breath, then get back on the road.";
      startButton.textContent="RESUME RACE";
      overlay.hidden=false;
      startButton.focus();
    } else {
      overlay.hidden=true;
      lastTime=performance.now();
    }
  }
  function exitVehicle() {
    if(!running||paused) return;
    paused=true;
    title.textContent="OUT OF VEHICLE";
    message.textContent="You stepped away from the wheel. The race is paused.";
    startButton.textContent="GET BACK IN";
    overlay.hidden=false;
    startButton.focus();
  }
  function horn() {
    try {
      const AudioContext=window.AudioContext||window.webkitAudioContext;
      if(!AudioContext) return;
      hornSound ||= new AudioContext();
      const oscillator=hornSound.createOscillator();
      const gain=hornSound.createGain();
      oscillator.type="sawtooth";
      oscillator.frequency.setValueAtTime(210,hornSound.currentTime);
      oscillator.frequency.setValueAtTime(175,hornSound.currentTime+.22);
      gain.gain.setValueAtTime(.0001,hornSound.currentTime);
      gain.gain.exponentialRampToValueAtTime(.12,hornSound.currentTime+.025);
      gain.gain.exponentialRampToValueAtTime(.0001,hornSound.currentTime+.35);
      oscillator.connect(gain);gain.connect(hornSound.destination);
      oscillator.start();oscillator.stop(hornSound.currentTime+.36);
      status.textContent="Horn!";
    } catch(error) {
      status.textContent="Horn audio is unavailable in this browser.";
    }
  }

  startButton.addEventListener("click",()=> paused ? (paused=false,overlay.hidden=true,lastTime=performance.now()) : begin());
  window.addEventListener("keydown",event=>{
    const key=event.key===" "?" ":event.key.toLowerCase();
    if(["w","a","s","d","e","b","c","f","h","shift"," ","escape"].includes(key)) event.preventDefault();
    if(key==="enter") {
      if(!running) begin();
      else if(paused) { paused=false;overlay.hidden=true;lastTime=performance.now(); }
      return;
    }
    if(key==="escape") { togglePause(); return; }
    if(key==="c"&&running&&!paused) { cameraMode=1-cameraMode;status.textContent=cameraMode?"Hood camera":"Chase camera";return; }
    if(key==="f") { exitVehicle();return; }
    if(key==="h") { if(!keys.has("h")) horn();keys.add("h");return; }
    if(!paused) keys.add(key);
  });
  window.addEventListener("keyup",event=>keys.delete(event.key===" "?" ":event.key.toLowerCase()));
  window.addEventListener("blur",()=>keys.clear());
  for(const button of document.querySelectorAll("[data-key]")) {
    const key=button.dataset.key==="shift"?"shift":button.dataset.key;
    button.addEventListener("pointerdown",event=>{
      event.preventDefault();keys.add(key);button.dataset.active="true";button.setPointerCapture(event.pointerId);
    });
    const release=()=>{keys.delete(key);delete button.dataset.active;};
    button.addEventListener("pointerup",release);
    button.addEventListener("pointercancel",release);
    button.addEventListener("lostpointercapture",release);
  }
  reset();
  requestAnimationFrame(tick);
})();
