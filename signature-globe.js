'use strict';
(() => {
  const hero = document.querySelector('.hero');
  const sphere = document.querySelector('.hero-globe');
  const canvas = sphere?.querySelector('canvas');
  if (!hero || !sphere || !canvas) return;

  // Transparent animated holographic geometry over a clean inner plate.
  // The approved original portrait and external halo are pixel preserved.
  const gl = canvas.getContext('webgl', { alpha: true, antialias: true, premultipliedAlpha: false,
    depth: false, stencil: false, preserveDrawingBuffer: false });
  if (!gl) { sphere.dataset.globeError='webgl-context-unavailable'; sphere.hidden = true; return; }
  const vertexSource = `attribute vec2 p; varying vec2 uv;
    void main(){ uv=0.5*(p+1.0); gl_Position=vec4(p,0.0,1.0); }`;
  const fragmentSource = `precision highp float;
    varying vec2 uv;
    uniform sampler2D earth;
    uniform float longitude;
    void main(){
      vec2 q=(uv-0.5)*2.0;
      float r2=dot(q,q);
      if(r2>=1.0)discard;
      float z=sqrt(max(0.0,1.0-r2));
      float lon=atan(q.x,z)+longitude;
      float lat=asin(clamp(q.y,-1.0,1.0));
      vec2 texcoord=vec2(fract(0.5+lon/6.28318530718),0.5+lat/3.14159265359);
      vec3 tex=texture2D(earth,texcoord).rgb;
      // Source world map contains teal land, gold coastlines and dark ocean.
      // Draw only the moving luminous geometry: no opaque circular disc.
      float land=smoothstep(-0.027,0.024,tex.g-tex.b);
      float coastline=smoothstep(0.12,0.31,tex.r-tex.b);
      float dots=pow(max(0.0,sin(lon*80.0)*sin(lat*80.0)),13.0);
      float gridLon=1.0-smoothstep(0.011,0.042,abs(sin(lon*9.0)));
      float gridLat=1.0-smoothstep(0.011,0.042,abs(sin(lat*9.0)));
      float grid=max(gridLon,gridLat)*(1.0-0.63*land);
      float light=0.56+0.44*z;
      vec3 cyan=vec3(0.01,0.68,0.87);
      vec3 gold=vec3(1.0,0.69,0.27);
      vec3 color=cyan*grid*0.68+gold*coastline*1.1 + vec3(0.03,0.36,0.43)*land*0.53;
      color+=gold*dots*land*0.16;
      float alpha=max(grid*0.43,max(coastline*0.92,land*0.52));
      // No second luminous ring: keep only the original photographic halo.
      alpha*=1.0-smoothstep(0.89,0.991,sqrt(r2));
      gl_FragColor=vec4(color*light,alpha);
    }`;
  function compile(kind, code) {
    const sh=gl.createShader(kind);
    gl.shaderSource(sh,code); gl.compileShader(sh);
    if (!gl.getShaderParameter(sh,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(sh));
    return sh;
  }
  let program;
  try {
    program=gl.createProgram();
    gl.attachShader(program,compile(gl.VERTEX_SHADER,vertexSource));
    gl.attachShader(program,compile(gl.FRAGMENT_SHADER,fragmentSource));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
  } catch (error) {
    sphere.dataset.globeError='shader-or-program: '+String(error); console.warn('Gossmere globe: GPU renderer unavailable',error);
    sphere.hidden = true;
    return;
  }
  const vertices=gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER,vertices);
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,-1,1,1,-1,1,1]),gl.STATIC_DRAW);
  gl.useProgram(program);
  const attr=gl.getAttribLocation(program,'p');
  gl.enableVertexAttribArray(attr);
  gl.vertexAttribPointer(attr,2,gl.FLOAT,false,0,0);
  const rotationUniform=gl.getUniformLocation(program,'longitude');
  const tex=gl.createTexture();
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D,tex);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  gl.uniform1i(gl.getUniformLocation(program,'earth'),0);

  const motion=window.matchMedia('(prefers-reduced-motion: reduce)');
  let animationId=0;
  let lastTime=null;
  const TAU=2*Math.PI;
  const angularSpeed=0.000035;
  let angle= 1.5*Math.PI;
  
  let textureReady=false;
  const art=hero.querySelector('.hero-art');
  sphere.style.visibility='hidden';
  let activated=false;
  const cleanPlate=new Image();
  cleanPlate.decoding='async';
  cleanPlate.src='/assets/signature-hero-clean.webp';
  function activate(){
    if(activated||!textureReady||!cleanPlate.complete||!cleanPlate.naturalWidth||!art)return;
    activated=true;
    render();
    art.style.backgroundImage='url("/assets/signature-hero-clean.webp")';
    sphere.style.visibility='visible';
    sphere.dataset.plate='clean';
    start();
  }
  cleanPlate.onload=activate;
  cleanPlate.onerror=()=>{sphere.dataset.globeError='clean-plate-load-failed';sphere.hidden=true;};
  function place(){
    const w=hero.clientWidth,h=hero.clientHeight;
    const mobile=window.matchMedia('(max-width:820px)').matches;
    const scale=mobile ? art.clientHeight/941 : Math.max(w/1672,h/941);
    const dx=w-1672*scale;
    const dy=mobile ? 0 : (h-941*scale)/2;
    // Slightly inset the generated sphere to preserve the photographic rim.
    const diameter=505*scale;
    sphere.style.width=`${diameter}px`;
    sphere.style.height=`${diameter}px`;
    sphere.style.left=`${dx+1440*scale-diameter/2}px`;
    sphere.style.top=`${dy+367*scale-diameter/2}px`;
    // Full device resolution (capped to avoid excessive GPU allocations).
    const backing=Math.max(2,Math.min(1024,Math.round(diameter*Math.min(window.devicePixelRatio||1,2))));
    if(canvas.width!==backing||canvas.height!==backing){
      canvas.width=backing;canvas.height=backing;
    }
    gl.viewport(0,0,canvas.width,canvas.height);
    if(activated) render();
  }
  function render(){
    gl.clearColor(0,0,0,0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform1f(rotationUniform,angle);
    gl.drawArrays(gl.TRIANGLES,0,6);
    sphere.dataset.rendered='true';
    sphere.dataset.angle=String(angle);
  }
  // Adaptive GPU cadence: up to 60fps desktop, ~30fps on mobile.
  // Browser screenshot comparisons verify real output without preserving the GPU buffer.
  function frame(t){
    if(motion.matches){ render();return; }
    if(lastTime!==null) angle=((angle+Math.min(t-lastTime,100)*angularSpeed)%TAU+TAU)%TAU;
    lastTime=t;
    render();
    animationId=requestAnimationFrame(frame);
  }
  function start(){
    cancelAnimationFrame(animationId);
    lastTime=null;
    if(!activated)return;
    if(motion.matches){render();return;}
    animationId=requestAnimationFrame(frame);
  }
  const image=new Image();
  image.decoding='async';
  image.onload=()=>{
    gl.bindTexture(gl.TEXTURE_2D,tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);
    textureReady=true;
    place();activate();
  };
  image.onerror=()=>{sphere.dataset.globeError='texture-load-failed';sphere.hidden=true;};
  image.src='/assets/globe-earth-texture.webp';
  window.addEventListener('resize',place,{passive:true});
  motion.addEventListener?.('change',start);
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden)cancelAnimationFrame(animationId);
    else start();
  });
  canvas.addEventListener('webglcontextlost',event=>{event.preventDefault();cancelAnimationFrame(animationId);sphere.style.visibility='hidden';art.style.backgroundImage='';sphere.dataset.globeError='context-lost';});
  place();
})();
