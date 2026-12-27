// Studio light: feathered softboxes, reflections captured inside the case, and contact-hardening shadows.
import * as THREE from 'three';

// Shadows that are crisp where parts touch and melt with distance, as under a real softbox.
// shadow.radius is reused as the angular size of the light.
const SOFT = /* glsl */`
float ignoise( vec2 p ) { return fract( 52.9829189 * fract( dot( p, vec2( .06711056, .00583715 ) ) ) ); }
float getShadow( sampler2D shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) {
  vec3 c = shadowCoord.xyz / shadowCoord.w; vec3 dx = dFdx( c ), dy = dFdy( c );
  float det = dx.x * dy.y - dx.y * dy.x;
  vec2 slope = abs( det ) < 1e-14 ? vec2( 0. ) : clamp( vec2( dy.y * dx.z - dx.y * dy.z, dx.x * dy.z - dy.x * dx.z ) / det, -1.1, 1.1 );
  c.z += shadowBias;
  if ( shadowIntensity <= 0. || c.x < 0. || c.x > 1. || c.y < 0. || c.y > 1. || c.z > 1. ) return 1.;
  float reach = shadowRadius * .0235, turn = ignoise( gl_FragCoord.xy ) * 6.2831853, sum = 0., n = 0.;
  for ( int i = 0; i < 6; i ++ ) {
    float r = sqrt( ( float( i ) + .5 ) / 6. ), a = float( i ) * 2.3999632 + turn; vec2 o = vec2( cos( a ), sin( a ) ) * r * reach;
    float z = unpackRGBAToDepth( textureLod( shadowMap, c.xy + o, 0. ) ); if ( z < c.z + dot( slope, o ) - .0006 ) { sum += z; n += 1.; }
  }
  if ( n < .5 ) return 1.;
  float pen = clamp( ( c.z - sum / n ) * shadowRadius, 1.4 / shadowMapSize.x, reach * 1.6 ), lit = 0.;
  for ( int i = 0; i < 9; i ++ ) {
    float r = sqrt( ( float( i ) + .5 ) / 9. ), a = float( i ) * 2.3999632 + turn; vec2 o = vec2( cos( a ), sin( a ) ) * r * pen;
    lit += step( c.z + dot( slope, o ) - pen * .06, unpackRGBAToDepth( textureLod( shadowMap, c.xy + o, 0. ) ) );
  }
  vec2 rim = min( c.xy, 1. - c.xy ); // fade out at the edge of the shadow map instead of cutting off
  return mix( 1., lit / 9., shadowIntensity * smoothstep( 0., .09, min( rim.x, rim.y ) ) );
}
`;
// The second shadow light carries no energy. It measures how much open sky each point sees, and dims the reflections there.
const SKY = /* glsl */`
#if defined( STANDARD ) && defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 1
  if ( receiveShadow ) {
    float facing = smoothstep( .0, .55, dot( normal, directionalLights[ 1 ].direction ) );
    float open = facing <= 0. ? 1. : getShadow( directionalShadowMap[ 1 ], directionalLightShadows[ 1 ].shadowMapSize, directionalLightShadows[ 1 ].shadowIntensity, directionalLightShadows[ 1 ].shadowBias, directionalLightShadows[ 1 ].shadowRadius, vDirectionalShadowCoord[ 1 ] );
    float occ = mix( 1., mix( .16, 1., open ), facing );
    reflectedLight.indirectDiffuse *= occ; reflectedLight.indirectSpecular *= occ;
    #ifdef USE_CLEARCOAT
      clearcoatSpecularIndirect *= occ;
    #endif
  }
#endif
`;
export function patchShaders() {
  const C = THREE.ShaderChunk, s = C.shadowmap_pars_fragment, a = s.indexOf('float getShadow('), b = s.indexOf('vec2 cubeToUV(');
  if (a < 0 || b < 0) return; // another three version: keep its own shadows
  const mark = s.lastIndexOf('}', b) + 1; C.shadowmap_pars_fragment = s.slice(0, a) + SOFT + s.slice(mark);
  C.aomap_fragment += SKY;
}

export function studio(renderer) {
  const s = new THREE.Scene(); s.background = new THREE.Color(.028, .029, .034);
  // a softbox: bright core, feathered edge, brighter towards one end
  const box = (x, y, z, w, h, I, tint = [1, 1, 1], grad = 0, feather = .25) => {
    const g = new THREE.PlaneGeometry(w, h, 28, 28), col = [], P = g.attributes.position, sm = (e, v) => { const t = Math.min(1, Math.max(0, v / e)); return t * t * (3 - 2 * t); };
    for (let i = 0; i < P.count; i++) { const u = P.getX(i) / w + .5, v = P.getY(i) / h + .5, k = I * (1 - grad * (1 - v)) * sm(feather, Math.min(u, 1 - u)) * sm(feather, Math.min(v, 1 - v)); col.push(tint[0] * k, tint[1] * k, tint[2] * k); }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m);
  };
  const warm = [1, .955, .9], cool = [.9, .955, 1];
  box(-1, 9.5, 6, 15, 8, 7.5, [1, .985, .96], .45, .3);  // key overhead
  box(-11, 1, 4, 3.6, 17, 6.5, cool, .35, .35);           // tall strip, left
  box(10.5, -1, 3, 1.7, 16, 8.5, warm, .2, .4);           // slim strip, right
  box(1.5, 2.6, 14, 25, 20, 1.7, [1, .99, .975], .8, .45);// big silk behind the lens
  box(0, -9, 9, 18, 7, 2.1, warm, 0, .45);                // table bounce
  box(-11, -3.4, 7.6, 11, 12, 1.25, cool, .2, .45);       // side fill, for the view with the watch apart
  box(0, 9.5, -7, 14, 7, 6.5, [1, 1, 1], .5, .3);
  box(-10, -1, -8, 3, 15, 5, cool, .3, .35); box(9.5, 2, -9, 2.2, 14, 6, warm, .3, .35);
  box(0, -9, -9, 18, 7, 1.9, warm, 0, .45);
  box(-1, 2.5, -14, 24, 19, 1.2, [1, 1, 1], .8, .45);
  const rt = new THREE.WebGLCubeRenderTarget(512, { type: THREE.HalfFloatType }), cam = new THREE.CubeCamera(.1, 60, rt); cam.update(renderer, s);
  return rt.texture;
}
const filtered = (renderer, cube) => { const p = new THREE.PMREMGenerator(renderer), t = p.fromCubemap(cube).texture; p.dispose(); return t; };
export const environment = filtered;
// What the movement really sees: dial ring, bezel wall, its own wheels, and the studio through the crystal
export async function interior(renderer, scene, cube, at, hide) {
  const was = hide.map(o => o.visible); hide.forEach(o => o.visible = false); scene.background = cube;
  const rt = new THREE.WebGLCubeRenderTarget(512, { type: THREE.HalfFloatType }), cam = new THREE.CubeCamera(.05, 400, rt); cam.position.copy(at);
  // every finish needs one program for this capture and one for the screen: start them all together, so they compile side by side
  renderer.compile(scene, cam.children[0]); renderer.setRenderTarget(rt, 0); const ready = renderer.compileAsync(scene, cam.children[0]); renderer.setRenderTarget(null); await ready.catch(() => {});
  cam.update(renderer, scene);
  scene.background = null; hide.forEach((o, i) => o.visible = was[i]);
  const t = filtered(renderer, rt.texture); rt.dispose(); return t;
}
