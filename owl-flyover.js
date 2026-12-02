(() => {
  const canvas = document.querySelector(".owl-flyover");
  const ctx = canvas.getContext("2d");
  const replay = document.querySelector(".owl-replay");
  if (!ctx) return;
  const hero = document.querySelector(".aegis");
  const root = document.documentElement;
  const owl = new Image();
  let frame = 0;
  let loaded = false;
  let introduced = false;
  const smooth = x => { x = Math.max(0, Math.min(1, x)); return x*x*(3-2*x); };
  const enabled = () => root.dataset.motion === "on" && !document.hidden;

  function stop() {
    cancelAnimationFrame(frame);
    frame = 0;
    canvas.hidden = true;
    canvas.width = canvas.height = 1;
  }

  function fly() {
    if (!enabled() || !loaded) return;
    stop();
    introduced = true;
    const w = window.innerWidth, h = window.innerHeight;
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 1.5);
    canvas.width = Math.round(w*pixelRatio);
    canvas.height = Math.round(h*pixelRatio);
    canvas.hidden = false;
    const rect = hero.getBoundingClientRect();
    const originX = rect.left + rect.width*.57;
    const originY = Math.max(0, rect.top + rect.height*.28);
    const start = performance.now();

    function draw(now) {
      const t = (now-start)/1000;
      if (t >= 5.6 || !enabled()) { stop(); return; }
      const approach = smooth(t/3.2);
      const exit = Math.max(0,(t-4.15)/1.45);
      // Perspective projection: decreasing camera distance accelerates the final pass.
      const nearWidth = Math.min(w*1.18,h*1.7);
      const width = nearWidth / (5.8 - 4.8*approach - .88*exit*exit);
      const height = width * owl.naturalHeight/owl.naturalWidth;
      const centerX = originX + (w*.5-originX)*approach + w*.12*exit*exit;
      const eyeY = originY + (h*.43-originY)*approach - h*2.85*exit*exit*exit;
      ctx.setTransform(pixelRatio,0,0,pixelRatio,0,0);
      ctx.clearRect(0,0,w,h);
      ctx.translate(centerX,eyeY);
      ctx.rotate(.048*Math.sin(t*1.8)*(1-approach) - .14*exit);
      ctx.globalAlpha = smooth(t/.35)*(1-smooth((exit-.8)/.2));
      const strips = 96, stride = owl.naturalWidth/strips;
      // Each wing section folds toward the viewer with a delayed stroke at its tip.
      function point(u) {
        const span = Math.max(0,(Math.abs(u)-.23)/.77);
        const stroke = Math.sin(t*4.4-span*.9);
        const lift = span**1.5*stroke;
        const depth = 1/(1-.10*span*stroke);
        return {x:u*width*.5*(1-.17*span*stroke*stroke)*depth,
                y:height*lift*.26, scale:depth};
      }
      let a = point(-1);
      for (let i=0;i<strips;i++) {
        const b = point((i+1)*2/strips-1);
        const stripHeight = height*(a.scale+b.scale)/2;
        ctx.drawImage(owl,i*stride,0,stride,owl.naturalHeight,
          a.x,(a.y+b.y)/2-stripHeight*.37,b.x-a.x+.45,stripHeight);
        a=b;
      }
      frame=requestAnimationFrame(draw);
    }
    frame=requestAnimationFrame(draw);
  }

  function sync() {
    replay.hidden = !enabled() || !loaded;
    if (!enabled()) { stop(); return; }
    if (!owl.src) owl.src = "assets/owl-approach.webp";
    if (loaded && !introduced && hero.getBoundingClientRect().bottom > 0) fly();
  }
  owl.onload = () => { loaded=true; sync(); };
  replay.addEventListener("click",fly);
  document.addEventListener("visibilitychange",sync);
  window.addEventListener("pagehide",stop);
  window.addEventListener("resize",() => { if (frame) stop(); });
  new MutationObserver(sync).observe(root,{attributes:true,attributeFilter:["data-motion"]});
  sync();
})();