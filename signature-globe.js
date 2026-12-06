'use strict';
(() => {
  const hero = document.querySelector('.hero');
  const sphere = document.querySelector('.hero-globe');
  const canvas = sphere?.querySelector('canvas');
  if (!hero || !sphere || !canvas) return;

  // Render the map on the GPU at screen resolution, rather than enlarging
  // a 260px CPU bitmap. The photographed glow remains the ONLY outer rim.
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
      if (r2>=1.0) discard;
      float z=sqrt(max(0.0,1.0-r2));
      float lon=atan(q.x,z)+longitude;
      float lat=asin(clamp(q.y,-1.0,1.0));
      vec2 texcoord=vec2(fract(0.5+lon/6.28318530718),0.5+lat/3.14159265359);
      vec3 color=texture2D(earth,texcoord).rgb;
      float light=clamp(0.82+0.20*z+0.04*q.x,0.0,1.1);
      float gold=smoothstep(0.09,0.38,color.r-color.b);
      color=color*light+gold*vec3(0.09,0.055,0.005);
      // Hide the photo/textured transition inside the existing halo,
      // without painting a second blue outline or hard CSS border.
      float radius=sqrt(r2);
      float alpha=1.0-smoothstep(0.94,0.982,radius);
      gl_FragColor=vec4(color,alpha);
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
  let startTime=null;
  let angle= -Math.PI / 2;
  let lastFrame=-Infinity;
  let textureReady=false;
  function place(){
    const w=hero.clientWidth,h=hero.clientHeight;
    const mobile=window.matchMedia('(max-width:820px)').matches;
    const scale=mobile ? w/1672 : Math.max(w/1672,h/941);
    const dx=mobile ? 0 : w-1672*scale;
    const dy=mobile ? 0 : (h-941*scale)/2;
    // Slightly inset the generated sphere to preserve the photographic rim.
    const diameter=478*scale;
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
    if(textureReady) render();
  }
  function render(){
    gl.clearColor(0,0,0,0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform1f(rotationUniform,angle);
    gl.drawArrays(gl.TRIANGLES,0,6);
    sphere.dataset.rendered='true';
  }
  // Adaptive GPU cadence: up to 60fps desktop, ~30fps on mobile.
  // Browser screenshot comparisons verify real output without preserving the GPU buffer.
  function frame(t){
    if(motion.matches){ render();return; }
    if(startTime===null)startTime=t;
    const frameInterval=window.innerWidth<=820 ? 30 : 16;
    if(t-lastFrame>=frameInterval){
      angle=-Math.PI/2 + (t-startTime)*0.000035;
      render();lastFrame=t;
    }
    animationId=requestAnimationFrame(frame);
  }
  function start(){
    cancelAnimationFrame(animationId);
    if(!textureReady)return;
    if(motion.matches){angle=-Math.PI/2;render();return;}
    animationId=requestAnimationFrame(frame);
  }
  const image=new Image();
  image.decoding='async';
  image.onload=()=>{
    gl.bindTexture(gl.TEXTURE_2D,tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);
    textureReady=true;
    place();start();
  };
  image.onerror=()=>{sphere.dataset.globeError='texture-load-failed';sphere.hidden=true;};
  image.src='/assets/globe-earth-texture.webp';
  window.addEventListener('resize',place,{passive:true});
  motion.addEventListener?.('change',start);
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden)cancelAnimationFrame(animationId);
    else start();
  });
  place();
})();
