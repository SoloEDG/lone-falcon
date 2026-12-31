import * as T from './three.js';

// One depth-aware lens pass for the full-quality tracking camera. The rest
// of play goes straight to the default framebuffer, including fast mode.
export function flightLens(renderer) {
  const supported =
    renderer.extensions.has('EXT_color_buffer_float') ||
    renderer.extensions.has('EXT_color_buffer_half_float');
  let target,
    badFrames = 0,
    bypass = false;
  const scene = new T.Scene();
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const uniforms = {
    image: { value: null },
    depth: { value: null },
    parameters: { value: new T.Vector3() },
    pixel: { value: new T.Vector2() },
  };
  const mat = new T.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms,
    vertexShader: `
      varying vec2 v;
      void main(){
        v=uv;
        gl_Position=vec4(position.xy,0.,1.);
      }`,
    fragmentShader: `
      varying vec2 v;
      uniform sampler2D image,depth;
      uniform vec2 pixel;
      uniform vec3 parameters;
      void main(){
        // Use the actual forward depth. A distance along the far corner ray
        // would put the projectile out of focus when the camera moves aside.
        float n=parameters.x, f=parameters.y;
        float z=n*f/(f-(f-n)*texture2D(depth,v).x);
        float blur=smoothstep(.055,.96,abs(1.-parameters.z/z));
        vec3 colour=texture2D(image,v).rgb;
        if(blur>.035) {
          vec2 ray=vec2(.32,.0);
          vec2 radius=pixel*blur;
          // Nine golden-angle samples. Keep the centre of the circle sharp
          // around the in-focus subject, including the helmet after contact.
          for(int i=0;i<9;i++){
            colour+=texture2D(image,v+ray*radius).rgb;
            ray=mat2(-.73737,.67549,-.67549,-.73737)*ray*1.153;
          }
          colour*=.1;
        }
        vec2 q=2.*v-1.;
        colour*=1.-.18*smoothstep(.26,1.8,dot(q,q));
        gl_FragColor=vec4(colour,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  scene.add(new T.Mesh(new T.PlaneGeometry(2, 2), mat));
  function prepare() {
    if (!supported) return false;
    const { width: w, height: h } = renderer.domElement;
    const scale = Math.min(1, Math.sqrt(1040000 / (w * h)));
    const width = Math.max(1, Math.floor(w * scale)),
      height = Math.max(1, Math.floor(h * scale));
    if (target?.width === width && target.height === height) return false;
    release();
    const depthTexture = new T.DepthTexture(width, height, T.UnsignedIntType);
    target = new T.WebGLRenderTarget(width, height, { type: T.HalfFloatType, depthTexture });
    // Framebuffer dimensions may change without changing a single shader.
    // Allocate just the attachments before the first live tracking frame.
    renderer.initRenderTarget(target);
    uniforms.image.value = target.texture;
    uniforms.depth.value = depthTexture;
    uniforms.pixel.value.set((4.5 * height) / (720 * width), 4.5 / 720);
    return true;
  }
  function release() {
    target?.dispose();
    uniforms.image.value = uniforms.depth.value = target = null;
  }
  function render(world, view, distance, dt, ready = true) {
    if (!distance || !target) {
      bypass = false;
      badFrames = 0;
      return false;
    }
    // Avoid repeated quality changes within a single shot.
    badFrames = dt > 0.04 ? badFrames + 1 : 0;
    if (!ready || badFrames >= 4) bypass = true;
    if (bypass) return false;
    uniforms.parameters.value.set(view.near, view.far, distance);
    renderer.setRenderTarget(target);
    renderer.render(world, view);
    renderer.setRenderTarget(null);
    renderer.render(scene, camera);
    return true;
  }
  // A compile alone skips the driver’s first draw and framebuffer setup.
  // Use the same colour/depth attachments as a real flight, at a tiny viewport.
  function warm(view, world, offscreenOnly) {
    if (!target) return;
    target.viewport.set(0, 0, 2, 2);
    try {
      if (offscreenOnly) {
        renderer.setRenderTarget(target);
        renderer.render(world, view);
      } else render(world, view, 1, 0);
    } finally {
      target.viewport.set(0, 0, target.width, target.height);
      renderer.setRenderTarget(null);
    }
  }
  // compileAsync still submits every program synchronously on some phones.
  // Exercise real draws one variant at a time, using the yard lights without
  // reparenting any objects. The direct camera stays live until completion.
  function compileLater(view, world, roots, ready) {
    const buffer = target;
    const stage = new T.Scene();
    stage.matrixWorldAutoUpdate = false;
    stage.fog = world.fog;
    stage.environment = world.environment;
    stage.children = world.children.filter((part) => part.isLight);
    const pending = [];
    for (const root of roots)
      root.traverse((part) => {
        if (part.isMesh || part.isSprite || part.isPoints || part.isLine) pending.push(part);
      });
    // Driver compilation can still take more than one frame per program.
    // Keep all preparation in menus; shots use the direct camera until the
    // whole set is ready. Preserve the queue when the player resumes early.
    const sheet = document.getElementById('sheet');
    function schedule(task) {
      function onFrame() {
        if (buffer !== target) return;
        if (sheet?.hidden || document.hidden) requestAnimationFrame(onFrame);
        else task();
      }
      requestAnimationFrame(onFrame);
    }
    const empty = [];
    function step() {
      if (!pending.length) return ready();
      const shadows = renderer.shadowMap;
      const dynamic = shadows.autoUpdate,
        dirty = shadows.needsUpdate;
      shadows.autoUpdate = shadows.needsUpdate = false;
      buffer.viewport.set(0, 0, 2, 2);
      try {
        renderer.setRenderTarget(buffer);
        const programs = renderer.info.programs.length;
        const deadline = performance.now() + 2;
        for (let i = 0; i < 16 && pending.length; i++) {
          const part = pending.pop();
          const { visible, frustumCulled, children } = part;
          stage.children.push(part);
          part.children = empty;
          part.visible = true;
          part.frustumCulled = false;
          try {
            renderer.render(stage, view);
          } finally {
            stage.children.pop();
            part.children = children;
            part.visible = visible;
            part.frustumCulled = frustumCulled;
          }
          if (renderer.info.programs.length !== programs || performance.now() >= deadline) break;
        }
      } finally {
        shadows.autoUpdate = dynamic;
        shadows.needsUpdate = dirty;
        buffer.viewport.set(0, 0, buffer.width, buffer.height);
        renderer.setRenderTarget(null);
      }
      schedule(step);
    }
    schedule(async () => {
      try {
        await renderer.compileAsync(scene, camera);
      } catch (error) {
        if (target === buffer && !renderer.getContext().isContextLost()) throw error;
        return;
      }
      schedule(step);
    });
  }
  return { prepare, warm, compileLater, render, release };
}
