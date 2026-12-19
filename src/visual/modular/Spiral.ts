import {
  Group,
  PlaneGeometry,
  Color,
  BufferGeometry,
  Float32BufferAttribute,
  Points,
  ShaderMaterial,
  AdditiveBlending,
  Mesh,
  SphereGeometry,
  RingGeometry,
  MeshBasicMaterial,
  DoubleSide,
  Vector3,
  type Raycaster,
} from 'three';

// Deux champs indépendants : portrait galactique et schéma héliocentrique.
// La spirale lointaine reste fixe pendant la révolution des planètes.
export function spiral(final = false) {
  const root = new Group(),
    disk = new Group(),
    sky = new Group(),
    solar = new Group();
  root.add(sky, solar);
  sky.add(disk);
  let seed = 2947;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const normal = () => rand() + rand() + rand() - 1.5;
  const positions: number[] = [],
    colors: number[] = [],
    sizes: number[] = [],
    alpha: number[] = [];
  // Les étoiles partagent une palette fixe. Convertir chaque teinte une seule fois.
  const palette = new Map<number, Color>();
  function emit(
    x: number,
    y: number,
    z: number,
    c: number,
    size: number,
    a: number
  ) {
    positions.push(x, y, z);
    let tint = palette.get(c);
    if (!tint) {
      tint = new Color(c);
      palette.set(c, tint);
    }
    colors.push(tint.r, tint.g, tint.b);
    sizes.push(size);
    alpha.push(a);
  }
  // Bras logarithmiques ramifiés, avec lacunes, filaments de poussière et amas de jeunes étoiles.
  for (let arm = 0; arm < 4; arm++) {
    for (let j = 0; j < 345; j++) {
      const u = (j + rand()) / 345,
        r = 0.115 + u * 0.88;
      const theta =
        (arm * Math.PI) / 2 +
        3.16 * Math.log(r + 0.072) +
        0.065 * Math.sin(16 * r + arm);
      const strength =
        (arm % 2 ? 0.62 : 1) *
        Math.pow(1 - u, 0.54) *
        (0.77 + 0.23 * Math.sin(31 * u + arm * 2)) *
        (0.32 + 1.66 * u);
      for (let i = 0; i < 24; i++) {
        const cloud = i < 3,
          spur = i % 5 === 0,
          off = normal();
        const a =
          theta +
          off * (0.11 + 0.024 / r) +
          (spur ? 0.32 * Math.sin(r * 9) : 0);
        const d = r + normal() * (0.022 + 0.052 * u);
        const x = d * Math.cos(a),
          y = d * Math.sin(a),
          z = normal() * (0.022 + 0.047 * u);
        const c =
          r < 0.26
            ? 0xffbe83
            : rand() < 0.11
              ? 0xff99ba
              : rand() < 0.38
                ? 0xdbeeff
                : 0x669aff;
        emit(
          x,
          y,
          z,
          c,
          cloud ? 18 + rand() * 28 : 1 + rand() * 2.5,
          strength *
            (cloud ? 0.051 : 0.88) *
            (off < -0.31 ? 0.14 : 1) *
            (final
              ? off > -0.29 && off < -0.12
                ? 0.13
                : cloud
                  ? 0.35
                  : 0.82
              : 1)
        );
      }
      if (rand() < 0.09) {
        const x = r * Math.cos(theta),
          y = r * Math.sin(theta);
        emit(x, y, 0, 0xff85af, 15, 0.34 * strength);
        for (let k = 0; k < 19; k++)
          emit(
            x + normal() * 0.03,
            y + normal() * 0.03,
            normal() * 0.02,
            0xffc3e3,
            2.4,
            0.74 * strength
          );
      }
    }
  }
  for (let i = 0; i < 6800; i++) {
    const r = Math.sqrt(rand()) * rand() * 0.32,
      a = rand() * 6.283;
    emit(
      r * Math.cos(a),
      r * Math.sin(a) * 0.87,
      normal() * 0.081 * (1 - r * 2),
      rand() < 0.58 ? 0xffda9b : 0xff8849,
      rand() < 0.17 ? 13 : 2.6,
      (final ? 0.108 : 0.29) * (1 - r * 2.9)
    );
  }
  for (let i = 0; i < 940; i++) {
    const a = rand() * 6.283,
      r = Math.sqrt(rand()) * 1.04;
    emit(
      Math.cos(a) * r,
      Math.sin(a) * r,
      normal() * 0.48,
      rand() < 0.23 ? 0xffdeaa : 0xaddaff,
      i % 31 === 0 ? 10 : 1 + rand() * 2.4,
      0.36 + rand() * 0.63
    );
  }
  const geo = new BufferGeometry();
  for (const [key, values, n] of [
    ['position', positions, 3],
    ['color', colors, 3],
    ['diameter', sizes, 1],
    ['power', alpha, 1],
  ] as const)
    geo.setAttribute(key, new Float32BufferAttribute(values, n));
  const field = new Points(
    geo,
    new ShaderMaterial({
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      uniforms: { gain: { value: 1 }, pixels: { value: 1 } },
      vertexShader: `attribute float diameter,power;uniform float pixels;varying vec3 tint;varying float energy;void main(){tint=color;energy=power;vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;gl_PointSize=max(1.,diameter*pixels*15./-p.z);}`,
      fragmentShader: `uniform float gain;varying vec3 tint;varying float energy;void main(){vec2 v=gl_PointCoord*2.-1.;float q=dot(v,v);gl_FragColor=vec4(tint,gain*energy*max(0.,exp(-5.*q)-.007));}`,
    })
  );
  disk.add(field);
  if (final) {
    // Même phase logarithmique que les amas. Les bandes d'absorption
    // précèdent les crêtes bleues, avec un renflement central plus chaud.
    const veil = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      vertexShader: `varying vec2 coord;
      void main(){coord=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec2 coord;
      float hash(vec2 p){vec3 q=fract(p.xyx*vec3(.1031,.103,.0973));q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
      float cloud(vec2 p){
        vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
      }
      void main(){
        vec2 p=coord;float r=length(p);
        if(r>1.08) discard;
        float s=atan(p.y,p.x)-3.16*log(r+.072);
        vec2 uv=vec2(cos(s),sin(s))*r;
        float n=.44*cloud(uv*16.)+.29*cloud(uv*41.)+.18*cloud(uv*97.)+.09*cloud(uv*186.);
        float phi=s+.49*(n-.5)+.043*sin(25.*r);
        float crest=pow(.5+.5*cos(phi*4.),4.)*(.72+.28*cos(phi*2.));
        float dust=pow(.5+.5*cos(4.*(phi+.18)),31.)*smoothstep(.06,.27,r);
        float edge=1.-smoothstep(.54,1.06,r);
        float gas=crest*(.23+1.56*n*n)*smoothstep(.055,.31,r);
        float bulge=exp(-r*r*22.);
        vec3 hue=mix(vec3(.20,.39,.82),vec3(.79,.65,1.),smoothstep(.32,.76,n));
        hue=mix(hue,vec3(1.,.51,.19),1.-smoothstep(.14,.37,r));
        vec3 color=hue*(.18+gas)+vec3(1.,.60,.28)*bulge+vec3(1.,.98,.83)*exp(-r*r*230.);
        color=mix(color,vec3(.035,.022,.042),dust*.83);
        gl_FragColor=vec4(color,edge*min(1.,.11+gas+.76*bulge+.42*dust));
      }`,
    });
    const gas = new Mesh(new PlaneGeometry(2.16, 2.16), veil);
    gas.renderOrder = -2;
    gas.position.z = -0.033;
    disk.add(gas);
    field.material.fragmentShader = `uniform float gain;varying vec3 tint;varying float energy;
      void main(){vec2 v=gl_PointCoord*2.-1.;float q=dot(v,v);
      float a=exp(-5.*q);
      if(energy>.37){
        float crossLight=exp(-24.*min(abs(v.x),abs(v.y)))*max(0.,1.-sqrt(q));
        a+=.76*crossLight;
      }
      gl_FragColor=vec4(tint,gain*energy*max(0.,a-.007));}`;
  }
  disk.rotation.set(-0.86, 0, 0.62, 'ZXY');
  solar.rotation.set(0.64, 0, 0.57, 'ZXY');
  const sphere = new SphereGeometry(1, 64, 40);
  const worlds = [0x287bbd, 0xc37845, 0x3053c4, 0xffa634].map((c, i) => {
    const orbit = new Mesh(
      new RingGeometry(1 - 0.006 / (i + 1), 1 + 0.006 / (i + 1), 256),
      new MeshBasicMaterial({
        color: 0xffdeb1,
        side: DoubleSide,
        transparent: true,
        opacity: 0.66,
        depthWrite: false,
      })
    );
    const body = new Mesh(
      sphere,
      new ShaderMaterial({
        uniforms: {
          kind: { value: i },
          base: { value: new Color(c) },
          light: { value: new Vector3() },
          time: { value: 0 },
        },
        vertexShader: `varying vec3 v,n,eye;void main(){v=position;n=normalMatrix*normal;vec4 p=modelViewMatrix*vec4(position,1.);eye=-p.xyz;gl_Position=projectionMatrix*p;}`,
        fragmentShader: `varying vec3 v,n,eye;uniform vec3 base,light;uniform int kind;uniform float time;
 float hash(vec3 p){p=fract(p*.1031);p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);}
 float noise(vec3 p){vec3 a=floor(p),b=fract(p);b=b*b*(3.-2.*b);
 vec3 x=vec3(1,0,0),y=x.zxy,z=x.yzx;
 return mix(mix(mix(hash(a),hash(a+x),b.x),mix(hash(a+y),hash(a+x+y),b.x),b.y),mix(mix(hash(a+z),hash(a+x+z),b.x),mix(hash(a+y+z),hash(a+x+y+z),b.x),b.y),b.z);}
 void main(){vec3 p=normalize(v),N=normalize(n);float rim=1.-max(0.,dot(N,normalize(eye)));
 float f=noise(p*5.)*.6+noise(p*15.)*.27+noise(p*46.)*.13;
 float lat=p.y*30.+f*4.;vec3 col=base;
 if(kind==0){col=mix(col,vec3(.18,.37,.22),smoothstep(.48,.53,f));col=mix(col,vec3(.95),smoothstep(.56,.73,noise(p*8.+sin(13.*p.y)*.45)+.12*f));}
 if(kind==1){col=mix(col,vec3(1.,.85,.61),.48+.31*sin(lat)+.13*sin(3.*lat)+.08*cos(7.*lat));col=mix(col,vec3(.65,.12,.04),1.-smoothstep(.09,.18,length((p-vec3(.43,-.29,.85))*vec3(1.,1.9,1.))));}
 if(kind==2)col+=vec3(.13,.21,.23)*(.5+sin(lat)*.24+f*.42);
 float d=dot(N,normalize(mat3(viewMatrix)*light));col=col*(.085+1.4*max(0.,d))+vec3(.25,.58,1.)*pow(rim,3.)*(.25+max(0.,d));
 if(kind==3){float h=noise(p*22.+time*.22)*.45+f*.75;col=vec3(1.7,.22+.88*h,.035+.37*h*h)*(1.-.52*rim);}
 gl_FragColor=vec4(col,1.);
 #include <colorspace_fragment>
 }`,
      })
    );
    if (i < 3) solar.add(orbit);
    solar.add(body);
    return { body, orbit };
  });
  const glowGeo = new BufferGeometry();
  glowGeo.setAttribute('position', new Float32BufferAttribute([0, 0, 0], 3));
  const glow = new Points(
    glowGeo,
    new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      uniforms: { size: { value: 100 } },
      vertexShader: `uniform float size;void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_PointSize=size;}`,
      fragmentShader: `void main(){float r=length(gl_PointCoord-.5);gl_FragColor=vec4(1.,.38,.045,2.*exp(-13.*r));}`,
    })
  );
  solar.add(glow);
  // Repère de changement d'échelle, sans prétendre localiser précisément le Soleil.
  const marker = new Points(
    glowGeo,
    new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      depthTest: false,
      uniforms: { pulse: { value: 0 } },
      vertexShader: `void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_PointSize=32.;}`,
      fragmentShader: `uniform float pulse;
      void main(){float r=length(gl_PointCoord-.5);
        float ring=1.-smoothstep(.018,.056,abs(r-.31-pulse*.052));
        float star=1.-smoothstep(.09,.14,r);
        gl_FragColor=vec4(mix(vec3(.05,.024,.01),vec3(1.,.72,.21),max(star,ring)),max(ring,1.-smoothstep(.12,.42,r)));}`,
    })
  );
  marker.position.set(0.49, -0.19, 0.015);
  marker.renderOrder = 3;
  field.add(marker);
  let tolerance = 0.1;
  return {
    root,
    pick(ray: Raycaster) {
      if (solar.visible)
        return ray.intersectObjects(solar.children, false).length ? 2 : null;
      if (
        marker.visible &&
        ray.ray.distanceToPoint(marker.getWorldPosition(new Vector3())) <
          tolerance * root.getWorldScale(new Vector3()).x
      )
        return 2;
      const plane = disk.children[1];
      if (!plane) return null;
      const hit = ray.intersectObject(plane, false)[0];
      if (!hit) return null;
      const radius = plane.worldToLocal(hit.point).length();
      return radius > 1 ? null : radius < 0.29 ? 1 : 0;
    },
    step(
      t: number,
      r: readonly number[],
      system: boolean,
      px: number,
      focus = 0,
      turn = 0,
      showMarker = false
    ) {
      marker.visible = showMarker;
      marker.material.uniforms.pulse.value = 0.5 + 0.5 * Math.sin(t * 2.7);
      tolerance = 21 / Math.max(1, px);
      solar.visible = system;
      sky.position.set(
        system ? -0.42 : 0,
        system ? 0.46 : 0,
        system ? -2.12 : 0
      );
      sky.scale.setScalar(system ? 1.45 : 1.03);
      field.material.uniforms.gain.value = system ? 0.095 : 1;
      if (final) {
        // Le schéma local est une autre échelle, le noyau n'est pas le Soleil.
        sky.visible = !system;
        solar.rotation.z = 0.57 + turn;
        disk.rotation.y = 0;
      }
      field.material.uniforms.pixels.value = Math.min(
        1.35,
        Math.max(0.57, px / 274)
      );
      disk.rotation.x = -0.86 + 0.069 * Math.sin(t * 0.21);
      disk.rotation.z = 0.62 + 0.044 * Math.sin(t * 0.15);
      if (final) {
        disk.rotation.x = -0.76 + 0.113 * Math.sin(t * 0.19) - focus * 0.32;
        disk.rotation.z = 0.52 + 0.074 * Math.sin(t * 0.13);
        field.rotation.z = turn + t * 0.023;
        if (disk.children[1]) disk.children[1].rotation.z = field.rotation.z;
        field.material.uniforms.pixels.value = Math.max(
          0.44,
          Math.min(1.42, px / 274)
        );
      }
      if (!system) return;
      // Temps accéléré commun, trajectoires circulaires coplanaires, tailles amplifiées.
      const year = 365.25;
      worlds.forEach(({ body, orbit }, i) => {
        const radius = i === 3 ? 0 : 0.89 * r[i];
        orbit.scale.setScalar(radius);
        const a =
          [2.5, -0.84, 3.54, 0][i] +
          (t * 0.34 * year) / [year, 4333, 60190, year][i];
        body.position.set(radius * Math.cos(a), radius * Math.sin(a), 0);
        // Les axes sont inclinés par rapport à la normale au plan des orbites.
        body.rotation.set(
          Math.PI / 2,
          t * [0.15, 0.36, 0.225, 0.006][i],
          [0.41, 0.054, 0.494, 0.126][i],
          'XZY'
        );
        body.material.uniforms.time.value = t;
        body.material.uniforms.light.value
          .copy(body.position)
          .negate()
          .applyQuaternion(solar.quaternion)
          .applyQuaternion(root.quaternion);
        const size =
          i === 3
            ? Math.min(0.126, r[0] * 0.5)
            : Math.min([0.047, 0.095, 0.069][i], radius * 0.21);
        body.scale.setScalar(size);
        if (i === 3) glow.material.uniforms.size.value = size * px * 7;
      });
    },
  };
}
