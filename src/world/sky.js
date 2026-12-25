// Céu, sol/lua, nuvens, ciclo dia-noite, clima, chuva e mapa de ambiente (reflexos).
import * as THREE from 'three';
import { clamp, lerp, damp, smooth, rng } from '../util.js';

const C = (h) => new THREE.Color(h);
// chaves por altura do sol (sen): topo, horizonte, luz, intensidade, ambiente
const KEYS = [
  { e: -0.3, top: C(0x050a1c), hor: C(0x1a1f45), sun: C(0x8fa8ff), si: 0.35, ai: 0.62 },
  { e: -0.08, top: C(0x16204a), hor: C(0x86608f), sun: C(0xb8a4d8), si: 0.35, ai: 0.72 },
  { e: 0.03, top: C(0x2f4d8c), hor: C(0xf7a487), sun: C(0xffb27c), si: 1.7, ai: 0.95 },
  { e: 0.2, top: C(0x3a78bd), hor: C(0xffc99a), sun: C(0xffc78a), si: 3.1, ai: 0.95 },
  { e: 0.5, top: C(0x2b74c6), hor: C(0xbfe0ee), sun: C(0xfff1d8), si: 4.0, ai: 1.0 },
];
export const WEATHERS = { limpo: { cloud: 0.32, rain: 0, fog: 0.00062 }, nublado: { cloud: 0.78, rain: 0, fog: 0.0011 }, chuva: { cloud: 1, rain: 1, fog: 0.0026 }, neblina: { cloud: 0.6, rain: 0, fog: 0.0052 } };

export class Sky {
  constructor(scene, renderer) {
    this.scene = scene; this.renderer = renderer; this.hour = 16.8; this.weather = 'limpo'; this.cloud = 0.32; this.rain = 0; this.wet = 0; this.fogD = 0.0007; this.nextWeather = 220; this.night = 0; this.flash = 0; this.time = 0;
    this.sunDir = new THREE.Vector3(); this.lightDir = new THREE.Vector3(0, 1, 0);
    this.u = { top: { value: C(0) }, hor: { value: C(0) }, sunDir: { value: this.sunDir }, sunCol: { value: C(0) }, cloud: { value: 0.3 }, time: { value: 0 }, night: { value: 0 }, flash: { value: 0 } };
    const mat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: this.u,
      vertexShader: 'varying vec3 d; void main(){ d=position; vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.); gl_Position=p.xyww; }',
      fragmentShader: `varying vec3 d; uniform vec3 top,hor,sunDir,sunCol; uniform float cloud,time,night,flash;
      float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
      float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
      float fb(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*n(p);p=mat2(1.6,1.2,-1.2,1.6)*p;a*=.5;}return s;}
      void main(){ vec3 v=normalize(d); float y=max(v.y,0.);
        vec3 c=mix(hor,top,pow(smoothstep(0.,.75,y),.55)); float sd=max(dot(v,sunDir),0.);
        c+=sunCol*(pow(sd,6.)*.22+pow(sd,48.)*.35)*(1.-cloud*.6)*(1.-night);
        c+=sunCol*smoothstep(.9994,.9997,sd)*14.*(1.-cloud*.85)*step(-.06,sunDir.y);
        vec3 md=normalize(vec3(-sunDir.x,max(.25,-sunDir.y),-sunDir.z+.3)); float m=dot(v,md);
        c+=vec3(.8,.87,1.)*smoothstep(.9991,.9994,m)*night*1.6*(1.-cloud*.8)+vec3(.25,.3,.5)*pow(max(m,0.),60.)*night*.4;
        vec2 g=v.xz/(v.y+.25)*90.; vec2 id=floor(g); float s=h(id); vec2 sp=fract(g)-.5; c+=vec3(1.)*step(.985,s)*smoothstep(.22,0.,length(sp))*night*(1.-cloud)*smoothstep(.05,.3,v.y)*(.6+.4*sin(time*2.+s*90.));
        if(v.y>.01){ vec2 p=v.xz/(v.y+.09)*1.15+time*.0045; float q=fb(p),q2=fb(p+sunDir.xz*.16); float cov=smoothstep(.72-cloud*.5,.98-cloud*.32,q+.06); float lit=clamp(.62+(q-q2)*2.4,0.,1.3);
          vec3 cl=mix(mix(top,hor,.55)*.75,sunCol*.85+hor*.35,lit)*(1.-night*.72); cl=mix(cl,vec3(dot(cl,vec3(.33)))*.62,smoothstep(.7,1.,cloud)); c=mix(c,cl,cov*smoothstep(.01,.16,v.y)*.94); }
        c+=flash*vec3(.6,.65,.9)*(.4+y); gl_FragColor=vec4(c,1.); }` });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 24), mat); this.dome.frustumCulled = false; this.dome.renderOrder = -10; this.dome.matrixAutoUpdate = false; scene.add(this.dome);
    this.sun = new THREE.DirectionalLight(0xffffff, 3); this.sun.castShadow = true; const sh = this.sun.shadow; sh.mapSize.set(2048, 2048); sh.camera.near = 20; sh.camera.far = 480; this.setShadowRange(85); sh.bias = -0.00006; sh.normalBias = 0.035; scene.add(this.sun, this.sun.target);
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x8a7a66, 0.6); scene.add(this.hemi);
    scene.fog = new THREE.FogExp2(0xffffff, 0.0008);
    this.pmrem = new THREE.PMREMGenerator(renderer); this.envScene = new THREE.Scene(); this.envDome = new THREE.Mesh(this.dome.geometry, mat); this.envDome.frustumCulled = false; this.envScene.add(this.envDome);
    const gm = new THREE.Mesh(new THREE.CircleGeometry(40, 24), (this.envGround = new THREE.MeshBasicMaterial({ color: 0x666666 }))); gm.rotation.x = -Math.PI / 2; gm.position.y = -2; this.envScene.add(gm); this.envT = 0; this.envKey = 1e9;
    // chuva: linhas instanciadas em torno da câmera
    const N = 1800, r = rng(5), p = new Float32Array(N * 6), q = new Float32Array(N * 2); for (let i = 0; i < N; i++) { const x = r.range(-18, 18), y = r.range(0, 16), z = r.range(-18, 18); p.set([x, y, z, x, y, z], i * 6); q.set([0, 1], i * 2); }
    const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.BufferAttribute(p, 3)); rg.setAttribute('k', new THREE.BufferAttribute(q, 1));
    this.rainU = { t: { value: 0 }, a: { value: 0 }, cam: { value: new THREE.Vector3() }, col: { value: C(0xaebfd0) } };
    this.rainMesh = new THREE.LineSegments(rg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: this.rainU, vertexShader: 'attribute float k; uniform float t; uniform vec3 cam; varying float f; void main(){ vec3 p=position; p.y=mod(p.y-t*17.-cam.y,16.); p.x=mod(p.x-cam.x+18.,36.)-18.; p.z=mod(p.z-cam.z+18.,36.)-18.; p.y-=6.; p.y+=k*.62; p.x+=k*.06; f=1.-length(p.xz)/18.; gl_Position=projectionMatrix*viewMatrix*vec4(p+cam,1.); }', fragmentShader: 'varying float f; uniform float a; uniform vec3 col; void main(){ gl_FragColor=vec4(col,a*f*.42); }' }));
    this.rainMesh.frustumCulled = false; this.rainMesh.visible = false; scene.add(this.rainMesh);
    this.k = { top: C(0), hor: C(0), sun: C(0), si: 0, ai: 0 }; this.apply(0, new THREE.Vector3());
  }
  baseRange(r) { this.base = r; this.setShadowRange(r); }
  setShadowRange(r) { const c = this.sun.shadow.camera; c.left = c.bottom = -r; c.right = c.top = r; c.updateProjectionMatrix(); this.range = r; }
  setWeather(w, now) { this.weather = w; const t = WEATHERS[w]; if (now) { this.cloud = t.cloud; this.rain = t.rain; this.fogD = t.fog; this.wet = t.rain; this.envKey = 1e9; } }
  update(dt, cam, focus, cycle = true) {
    this.time += dt; if (cycle) this.hour = (this.hour + dt / 60) % 24; // 1 min real = 1 h de jogo
    this.nextWeather -= dt; if (this.nextWeather < 0) { const r = Math.random(); this.setWeather(r < 0.55 ? 'limpo' : r < 0.78 ? 'nublado' : r < 0.95 ? 'chuva' : 'neblina'); this.nextWeather = this.weather === 'limpo' ? 200 + Math.random() * 160 : 90 + Math.random() * 80; }
    const w = WEATHERS[this.weather]; this.cloud = damp(this.cloud, w.cloud, 0.12, dt); this.rain = damp(this.rain, this.cloud > 0.85 ? w.rain : 0, 0.25, dt); this.fogD = damp(this.fogD, w.fog, 0.12, dt); this.wet = this.rain > 0.2 ? Math.min(1, this.wet + dt / 14) : Math.max(0, this.wet - dt / 70);
    this.thunder = false; this.flash = Math.max(0, this.flash - dt * 4); if (this.rain > 0.7 && Math.random() < dt * 0.05) { this.flash = 1; this.thunder = true; }
    this.apply(dt, focus, cam);
  }
  apply(dt, focus, cam) {
    const a = ((this.hour - 6) / 12) * Math.PI, el = Math.sin(a), k = this.k;
    this.sunDir.set(Math.cos(a) * 0.86, el, 0.42).normalize();
    let i = 0; while (i < KEYS.length - 2 && el > KEYS[i + 1].e) i++; const A = KEYS[i], B = KEYS[i + 1], t = clamp((el - A.e) / (B.e - A.e), 0, 1);
    k.top.copy(A.top).lerp(B.top, t); k.hor.copy(A.hor).lerp(B.hor, t); k.sun.copy(A.sun).lerp(B.sun, t); k.si = lerp(A.si, B.si, t); k.ai = lerp(A.ai, B.ai, t); this.night = 1 - smooth(-0.1, 0.12, el); this.dusk = smooth(-0.12, 0.06, el) * (1 - smooth(0.12, 0.45, el));
    const g = smooth(0.6, 1, this.cloud), lum = (k.hor.r + k.hor.g + k.hor.b) / 3 * 0.72; k.hor.lerp(C(0).setRGB(lum, lum * 1.03, lum * 1.08), g * 0.85); k.top.lerp(C(0).setRGB(lum * 0.6, lum * 0.64, lum * 0.7), g * 0.85); k.si *= 1 - g * 0.8; k.ai *= 1 - g * 0.12;
    this.u.top.value.copy(k.top); this.u.hor.value.copy(k.hor); this.u.sunCol.value.copy(k.sun); this.u.cloud.value = this.cloud; this.u.time.value = this.time; this.u.night.value = this.night; this.u.flash.value = this.flash;
    // luz: sol de dia, lua à noite; troca suave quando a intensidade é mínima
    const ld = this.lightDir; if (el > -0.02) ld.copy(this.sunDir); else ld.set(-this.sunDir.x, Math.max(0.35, -this.sunDir.y), -this.sunDir.z + 0.3); ld.y = Math.max(ld.y, 0.09); ld.normalize();
    this.sun.color.copy(k.sun); this.sun.intensity = k.si * (el > -0.02 ? smooth(-0.02, 0.06, el) * 0.9 + 0.1 : smooth(-0.02, -0.12, el)) + this.flash * 2;
    const wantR = (this.base || 85) * (this.onFoot ? 0.6 : 1) * (this.night > 0.6 ? 1.5 : 1 + this.dusk * 0.8); if (Math.abs(wantR - this.range) > 6) this.setShadowRange(wantR);
    const T = (2 * this.range) / this.sun.shadow.mapSize.x, f = focus; this.sun.target.position.set(Math.round(f.x / T) * T, Math.round(f.y / T) * T, Math.round(f.z / T) * T); this.sun.position.copy(this.sun.target.position).addScaledVector(ld, 260);
    this.hemi.color.copy(k.top).lerp(k.hor, 0.5).lerp(C(0xffffff), 0.3 * this.dusk); this.hemi.groundColor.copy(k.hor).multiplyScalar(0.5); this.hemi.intensity = 1.05 * k.ai + this.night * 0.75; this.scene.environmentIntensity = 0.7 * k.ai + 0.2;
    this.scene.fog.color.copy(k.hor).lerp(k.top, 0.12); this.scene.fog.density = this.fogD * (1 + this.night * 0.25);
    this.rainU.a.value = this.rain; this.rainU.t.value = this.time; this.rainMesh.visible = this.rain > 0.03; if (cam) this.rainU.cam.value.copy(cam);
    this.envT -= dt; const key = this.hour * 3 + this.cloud * 6; if (this.envT <= 0 && Math.abs(key - this.envKey) > 0.5) { this.envT = 2; this.envKey = key; this.envGround.color.copy(k.hor).multiplyScalar(0.3); const old = this.env; this.env = this.pmrem.fromScene(this.envScene, 0, 0.1, 100); this.scene.environment = this.env.texture; old?.dispose(); }
  }
  get clock() { const h = Math.floor(this.hour), m = Math.floor((this.hour % 1) * 60); return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`; }
}
