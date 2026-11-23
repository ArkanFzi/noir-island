// noir-island — Apple OLED × Signature Red Rim 3D Lighting & Materials.
//
// Studio Lighting Rig & Material Shading for Micro-3D Visual System:
//   - Cool-white top-left rim light (#FFFFFF) carving razor-sharp silhouettes
//   - Smoked frosted dark glass with Fresnel Schlick edge transmission
//   - Anodized dark titanium / matte carbon (#141416)
//   - Polished obsidian with deep specular reflections
//   - Functional accent bounce light (Scuderia Red, Emerald, Amber, AI Purple)

export const APPLE_3D_DECLS = `
// Studio Lighting Vectors
const vec3 APPLE_RIM_DIR   = vec3(-0.577, 0.707, 0.408); // Top-left high rim
const vec3 APPLE_KEY_DIR   = vec3(-0.350, 0.850, 0.380); // Diffuse key light
const vec3 APPLE_FILL_DIR  = vec3( 0.450,-0.200, 0.870); // Soft front fill

// Apple Color Swatches
const vec3 MATTE_TITANIUM  = vec3(0.082, 0.082, 0.090); // #151517
const vec3 SMOKED_GLASS    = vec3(0.040, 0.040, 0.045); // Deep translucent glass
const vec3 POLISHED_OBSID  = vec3(0.020, 0.020, 0.025); // Volcanic deep black

// Dynamic Parallax Tilt (±8 deg max)
vec3 appleParallaxTilt(vec3 p, float tilt) {
  vec3 q = p;
  float rad = clamp(tilt, -0.14, 0.14);
  q.xz = rot2(rad) * q.xz;
  q.yz = rot2(rad * 0.5) * q.yz;
  return q;
}

// Physically-inspired Apple Studio PBR Shading
vec4 appleShadePBR(
  vec3 pos,
  vec3 n,
  vec3 rd,
  vec3 baseCol,
  float roughness,
  float metallic,
  vec3 accentCol,
  float accentGlow,
  float alpha
) {
  vec3 v = -rd;
  float ndotv = max(dot(n, v), 1e-4);

  // 1. Top-left Cool-White Rim Light
  float rimDot = max(dot(n, APPLE_RIM_DIR), 0.0);
  float rim = pow(1.0 - ndotv, 3.2) * (0.35 + 0.65 * rimDot);
  vec3 rimCol = vec3(1.0, 1.0, 1.0) * rim * 1.4;

  // 2. Diffuse & Fill Lighting
  float diff = max(dot(n, APPLE_KEY_DIR), 0.0) * 0.75;
  float fill = max(dot(n, APPLE_FILL_DIR), 0.0) * 0.25;
  vec3 directLight = (diff + fill) * baseCol;

  // 3. Specular Highlight (Blinn-Phong approximation)
  vec3 h = normalize(APPLE_KEY_DIR + v);
  float spec = pow(max(dot(n, h), 0.0), mix(64.0, 8.0, roughness));
  vec3 specCol = mix(vec3(0.04), baseCol, metallic) * spec * 2.0;

  // 4. Fresnel Reflection
  vec3 f0 = mix(vec3(0.04), baseCol, metallic);
  vec3 fresnel = fresnelSchlick(ndotv, f0);

  // 5. Ambient & Ground Bounce
  vec3 ambient = envAmbient(n) * (1.0 - metallic) * baseCol;

  // 6. Accent Bounce / Inner Micro-Core Glow
  vec3 accentGlowCol = accentCol * (accentGlow + max(dot(n, -APPLE_KEY_DIR), 0.0) * 0.4);

  // Combined Shading
  vec3 rgb = directLight + specCol + rimCol + ambient + accentGlowCol;

  return vec4(rgb, alpha);
}
`;
