// Mar, rio e lago: malha radial com ondas, cor por profundidade, espuma na costa e reflexos do céu.
import * as THREE from 'three';
import { heightGrid, BOUNDS, CELL, WATER } from './map.js';
import { waterNormal } from './textures.js';
export class Water {
  constructor(scene) {
    const R = 56, S = 72, p = [], idx = []; for (let i = 0; i <= R; i++) { const r = i === 0 ? 0 : 2.5 * Math.pow(1.125, i) + i * 1.6; for (let j = 0; j < S; j++) { const a = (j / S) * Math.PI * 2; p.push(Math.cos(a) * r, 0, Math.sin(a) * r); } }
    for (let i = 0; i < R; i++) for (let j = 0; j < S; j++) { const a = i * S + j, b = i * S + ((j + 1) % S), c = a + S, d = b + S; idx.push(a, b, c, b, d, c); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); const n = new Float32Array(p.length); for (let i = 1; i < n.length; i += 3) n[i] = 1; g.setAttribute('normal', new THREE.BufferAttribute(n, 3)); g.setIndex(idx);
    const hd = new Float32Array(heightGrid.data); const ht = new THREE.DataTexture(hd, heightGrid.w, heightGrid.h, THREE.RedFormat, THREE.FloatType); ht.minFilter = ht.magFilter = THREE.NearestFilter; ht.needsUpdate = true;
    const hb = new Uint8Array(hd.length); for (let i = 0; i < hd.length; i++) hb[i] = Math.max(0, Math.min(255, (hd[i] + 10) * 20)); const h8 = new THREE.DataTexture(hb, heightGrid.w, heightGrid.h, THREE.RedFormat, THREE.UnsignedByteType); h8.minFilter = h8.magFilter = THREE.LinearFilter; h8.unpackAlignment = 1; h8.needsUpdate = true;
    this.u = { uT: { value: 0 }, uH: { value: h8 }, uN: { value: waterNormal() }, uO: { value: new THREE.Vector4(BOUNDS.minX, BOUNDS.minZ, 1 / (heightGrid.w * CELL), 1 / (heightGrid.h * CELL)) } };
    const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.09, metalness: 0.02, transparent: true, envMapIntensity: 1.35 });
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.u);
      s.vertexShader = 'uniform float uT; varying vec3 vW;\n' + s.vertexShader.replace('#include <begin_vertex>', `vec3 transformed=position; vec3 wp=(modelMatrix*vec4(position,1.)).xyz; float fd=1.-smoothstep(120.,420.,length(position.xz));
        transformed.y+=fd*(.16*sin(wp.x*.11+uT*1.1)+.12*sin(wp.z*.15+wp.x*.05+uT*1.45)+.07*sin((wp.x-wp.z)*.27-uT*1.9)); vW=vec3(wp.x,transformed.y,wp.z);`);
      s.fragmentShader = 'uniform float uT; uniform sampler2D uH,uN; uniform vec4 uO; varying vec3 vW; float dep; float foam;\n' + s.fragmentShader
        .replace('#include <color_fragment>', `vec2 hu=(vW.xz-uO.xy+4.)*uO.zw; float gh=texture2D(uH,hu).r*12.75-10.; dep=max(0.,${WATER.toFixed(2)}-gh); if(hu.x<0.||hu.y<0.||hu.x>1.||hu.y>1.) dep=12.;
          vec3 sh=vec3(.10,.62,.60), dp=vec3(.006,.075,.13); diffuseColor.rgb=mix(sh,dp,smoothstep(.2,6.5,dep));
          float w=texture2D(uN,vW.xz*.045+uT*.012).r, w2=texture2D(uN,vW.zx*.09-uT*.02).g; float line=sin(dep*5.-uT*1.3+w*7.); foam=smoothstep(.95,.05,dep)*smoothstep(.1,.75,w*.7+w2*.7+line*.22); foam=max(foam,smoothstep(.16,.0,dep)*.8); foam=max(foam,smoothstep(.71,.82,w)*smoothstep(.6,.75,w2)*.18*smoothstep(3.,8.,dep));
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.95),foam); diffuseColor.a=mix(.42,.96,smoothstep(0.,3.6,dep)); diffuseColor.a=max(diffuseColor.a,foam);`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(roughness,.8,foam);')
        .replace('#include <normal_fragment_maps>', `{ float far=smoothstep(20.,500.,length(vViewPosition)); vec3 a=texture2D(uN,vW.xz*.06+vec2(uT*.018,uT*.011)).xyz*2.-1., b=texture2D(uN,vW.zx*.13-vec2(uT*.022,-uT*.017)).xyz*2.-1., c2=texture2D(uN,vW.xz*.013+uT*.004).xyz*2.-1.; vec3 q=a+b*.6+c2*1.2; vec3 wn=normalize(vec3(q.x*mix(.34,.12,far),1.,q.y*mix(.34,.12,far))); normal=normalize((viewMatrix*vec4(wn,0.)).xyz); }`);
    };
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.receiveShadow = false; this.mesh.renderOrder = 1; scene.add(this.mesh);
    // leito distante para fora do mapa
    const bed = new THREE.Mesh(new THREE.CircleGeometry(4000, 32), new THREE.MeshStandardMaterial({ color: 0x0a2c3c, roughness: 1 })); bed.rotation.x = -Math.PI / 2; bed.position.y = -16; scene.add(bed); this.bed = bed;
  }
  update(t, f) { this.u.uT.value = t; this.mesh.position.set(Math.round(f.x / 4) * 4, WATER, Math.round(f.z / 4) * 4); this.bed.position.x = f.x; this.bed.position.z = f.z; }
}
