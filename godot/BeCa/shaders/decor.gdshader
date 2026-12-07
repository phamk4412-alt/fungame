shader_type spatial;
render_mode cull_back;

#include "res://shaders/common.gdshaderinc"

uniform vec4 albedo : source_color = vec4(0.5, 0.5, 0.5, 1.0);
uniform vec4 albedo2 : source_color = vec4(0.35, 0.35, 0.35, 1.0);
uniform float noise_scale = 2.5;
uniform float roughness_v = 0.85;
uniform float metallic_v = 0.0;
uniform vec4 moss_color : source_color = vec4(0.18, 0.4, 0.12, 1.0);
uniform float moss = 0.0;
uniform vec4 emission_color : source_color = vec4(0.0, 0.0, 0.0, 1.0);
uniform float emission_energy = 0.0;
uniform float night_emission = 0.0; // phat sang them khi dem
uniform float stripes = 0.0;        // van go / van gach
uniform vec4 vein_color : source_color = vec4(0.9, 0.9, 0.88, 1.0);
uniform float veins = 0.0;          // van trang cua da Seiryu
uniform float scales = 0.0;         // vay (tuong rong): dung UV cua ong than
uniform vec2 scale_rep = vec2(9.0, 10.0);
uniform float scale_bump = 0.012;  // do noi cua vay
uniform vec4 belly_color : source_color = vec4(0.8, 0.78, 0.7, 1.0);
uniform float belly = 0.0;          // bung sang mau co khoanh
uniform vec4 caustic_color : source_color = vec4(0.75, 0.95, 1.0, 1.0);
uniform float caustic_strength = 1.0;
uniform float night = 0.0;

varying vec3 wpos;
varying vec3 wnrm;
varying vec3 lpos;

void vertex() {
	lpos = VERTEX;
	wpos = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	wnrm = normalize((MODEL_MATRIX * vec4(NORMAL, 0.0)).xyz);
}

void fragment() {
	float n = fbm3(wpos * noise_scale);
	float fine = vnoise(wpos * noise_scale * 6.0);
	vec3 col = mix(albedo2.rgb, albedo.rgb, smoothstep(0.3, 0.7, n));
	col *= 0.85 + fine * 0.3;
	if (stripes > 0.0) {
		float s = sin(lpos.y * 40.0 * stripes + n * 8.0) * 0.5 + 0.5;
		col *= 0.8 + s * 0.3;
	}
	if (veins > 0.0) {
		float vn = fbm3(wpos * noise_scale * 0.8 + vec3(0.0, wpos.y * 2.0, 0.0));
		float v = smoothstep(0.035, 0.0, abs(vn - 0.5));
		col = mix(col, vein_color.rgb, v * veins);
		// ranh nut tren mat da
		float cr = smoothstep(0.02, 0.0, abs(fbm3(wpos * noise_scale * 2.2) - 0.5));
		col *= 1.0 - cr * 0.45 * veins;
	}
	if (scales > 0.0) {
		vec2 g = UV * scale_rep;
		g.x += step(1.0, mod(floor(g.y), 2.0)) * 0.5;
		vec2 f = fract(g);
		float d = length(vec2(f.x - 0.5, f.y * 0.9));
		float rim = smoothstep(0.42, 0.58, d);
		col *= mix(1.0, 0.45, rim * scales) * (0.85 + 0.3 * f.y);
		// vay noi: bump map tu do cao cua tung vay
		float hgt = (1.0 - smoothstep(0.0, 0.6, d)) * scale_bump * scales;
		vec3 dpdx = dFdx(VERTEX);
		vec3 dpdy = dFdy(VERTEX);
		vec3 r1 = cross(dpdy, NORMAL);
		vec3 r2 = cross(NORMAL, dpdx);
		float det = dot(dpdx, r1);
		vec3 grad = sign(det) * (dFdx(hgt) * r1 + dFdy(hgt) * r2);
		NORMAL = normalize(abs(det) * NORMAL - grad);
	}
	if (belly > 0.0) {
		float bm = belly * smoothstep(-0.05, -0.55, wnrm.y);
		float plate = 0.78 + 0.22 * smoothstep(0.1, 0.0, abs(fract(UV.x * 7.0) - 0.5) - 0.38);
		col = mix(col, belly_color.rgb * plate, bm);
	}
	float up = clamp(wnrm.y, 0.0, 1.0);
	float m = moss * smoothstep(0.35, 0.8, up + (n - 0.5) * 0.8);
	col = mix(col, moss_color.rgb * (0.7 + fine * 0.6), m);
	ALBEDO = col;
	ROUGHNESS = mix(roughness_v, 0.95, m);
	METALLIC = metallic_v;
	float c = caustic2(wpos, TIME);
	vec3 e = caustic_color.rgb * c * caustic_strength * up * 0.45;
	e += emission_color.rgb * (emission_energy + night_emission * night);
	EMISSION = e;
}
