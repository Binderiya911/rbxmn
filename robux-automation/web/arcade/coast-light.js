import * as T from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

// Keep the car and track at display resolution. Only the bright pass and its blur run downsampled.
export function optics(renderer, small) {
  const hdr = renderer.extensions.has('EXT_color_buffer_float');
  const options = { type: hdr ? T.HalfFloatType : T.UnsignedByteType };
  const source = new T.WebGLRenderTarget(1, 1, { ...options, samples: small ? 0 : 2 });
  const bloom = new T.WebGLRenderTarget(1, 1, { ...options, depthBuffer: false });
  const temp = bloom.clone();
  const vs = 'varying vec2 tex; void main(){tex=uv;gl_Position=vec4(position.xy,0.,1.);}';
  const pass = (uniforms, fragmentShader) =>
    new T.ShaderMaterial({
      uniforms,
      vertexShader: vs,
      fragmentShader: 'varying vec2 tex;\n' + fragmentShader,
      depthTest: false,
      depthWrite: false
    });
  const bright = pass(
    {
      frame: { value: source.texture },
      offset: { value: new T.Vector2() },
      cutoff: { value: hdr ? 1.07 : 0.85 }
    },
    `
    uniform sampler2D frame;
    uniform vec2 offset;
    uniform float cutoff;
    vec3 extract(vec2 delta){
      vec3 c=texture2D(frame,tex+delta).rgb;
      float v=max(max(c.r,c.g),c.b);
      return c*max(0.,1.-cutoff/max(.001,v));
    }
    void main(){
      vec2 d=vec2(offset.x,-offset.y);
      gl_FragColor=vec4((extract(offset)+extract(-offset)+extract(d)+extract(-d))*.25,1.);
    }`
  );
  const soften = pass(
    { src: { value: null }, stepUV: { value: new T.Vector2() } },
    `
    uniform sampler2D src;
    uniform vec2 stepUV;
    void main(){
      vec3 c=texture2D(src,tex).rgb*.227027;
      vec2 a=stepUV*1.384615,b=stepUV*3.230769;
      c+=(texture2D(src,tex+a).rgb+texture2D(src,tex-a).rgb)*.316216;
      c+=(texture2D(src,tex+b).rgb+texture2D(src,tex-b).rgb)*.070270;
      gl_FragColor=vec4(c,1.);
    }`
  );
  const grade = pass(
    {
      frame: { value: source.texture },
      glow: { value: bloom.texture },
      strength: { value: hdr ? 0.42 : 0.95 }
    },
    `
    uniform sampler2D frame,glow;
    uniform float strength;
    void main(){
      vec3 c=texture2D(frame,tex).rgb+strength*texture2D(glow,tex).rgb;
      // Photographic shoulder for the hot rim lighting and projector lenses.
      c*=.93;
      c=clamp((c*(2.51*c+.03))/(c*(2.43*c+.59)+.14),0.,1.);
      vec2 d=tex-.5;
      c*=1.-.64*dot(d,d);
      gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
    }`
  );
  const quad = new FullScreenQuad(null);
  function draw(material, target) {
    renderer.setRenderTarget(target);
    quad.material = material;
    quad.render(renderer);
  }
  return {
    resize() {
      const { width: w, height: h } = renderer.domElement;
      source.setSize(w, h);
      const factor = small ? 6 : 4;
      for (const rt of [bloom, temp]) rt.setSize(Math.ceil(w / factor), Math.ceil(h / factor));
      bright.uniforms.offset.value.set(1 / w, 1 / h);
    },
    render(scene, camera) {
      renderer.setRenderTarget(source);
      renderer.render(scene, camera);
      draw(bright, bloom);
      soften.uniforms.src.value = bloom.texture;
      soften.uniforms.stepUV.value.set(1.65 / bloom.width, 0);
      draw(soften, temp);
      soften.uniforms.src.value = temp.texture;
      soften.uniforms.stepUV.value.set(0, 1.65 / bloom.height);
      draw(soften, bloom);
      draw(grade, null);
    },
    dispose() {
      for (const r of [source, bloom, temp, bright, soften, grade, quad]) r.dispose();
    }
  };
}

export function coastalWater(mesh) {
  const clock = { value: 0 };
  mesh.material = new T.ShaderMaterial({
    uniforms: { clock },
    vertexShader: `varying vec3 p;void main(){
      p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
    }`,
    fragmentShader: `varying vec3 p;uniform float clock;
    void main(){
      vec3 v=normalize(cameraPosition-p);
      float tide=clock*.6;
      float a=sin(dot(p.xz,vec2(.37,.21))+tide)+cos(p.z*.32-tide+.42*sin(p.x*2.));
      float b=cos(dot(p.xz,vec2(.14,1.03))+tide)+sin(p.x*.71-tide+a);
      vec3 n=normalize(vec3(a*.055,1.,b*.085));
      float spec=pow(max(dot(reflect(-v,n),normalize(vec3(-.56,.33,-1.))),.0),95.);
      vec3 c=mix(vec3(.006,.13,.164),vec3(.09,.43,.55),pow(1.-max(.0,dot(v,n)),5.));
      c+=spec*vec3(3.,2.1,1.4);
      c=mix(c,vec3(.97,.7,.49),smoothstep(40.,380.,length(cameraPosition-p)));
      gl_FragColor=vec4(c,1.);
    }`
  });
  return clock;
}
