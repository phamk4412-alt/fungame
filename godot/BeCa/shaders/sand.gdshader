shader_type spatial;
render_mode cull_back;

// Nen be thuy sinh: phan nen (aquasoil) hat den nau, phia truoc la dai cat trang.
// Forward+. Mot lan fbm + caustics moi diem anh.

#include "res://shaders/common.gdshaderinc"

uniform vec4 soil_a : source_color = vec4(0.27, 0.2, 0.14, 1.0);
uniform vec4 soil_b : source_color = vec4(0.11, 0.08, 0.06, 1.0);
uniform vec4 sand_a : source_color = vec4(0.72, 0.66, 0.56, 1.0);
uniform vec4 sand_b : source_color = vec4(0.48, 0.43, 0.36, 1.0);
uniform float front_sand_z = 2.0;   // tu z nay ra kinh truoc la cat
uniform vec4 caustic_color : source_color = vec4(0.75, 0.95, 1.0, 1.0);
uniform float caustic_strength = 1.0;
uniform float night = 0.0;
uniform float side_dark = 0.0; // vach nen nhin qua kinh

varying vec3 wpos;
varying vec3 wnrm;

void vertex() {
	wpos = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	wnrm = normalize((MODEL_MATRIX * vec4(NORMAL, 0.0)).xyz);
}

void fragment() {
	// hat phan nen: o luoi Voronoi gia bang hash theo o
	vec3 g = wpos * 55.0;
	float grain = hash13(floor(g));
	float grain2 = hash13(floor(g * 0.5 + 7.0));
	vec3 fg = fract(g) - 0.5;
	float bump = 1.0 - smoothstep(0.25, 0.5, length(fg.xz));
	float big = fbm3(wpos * 1.1);
	vec3 soil = mix(soil_b.rgb, soil_a.rgb, grain * 0.7 + big * 0.3);
	soil *= 0.75 + bump * 0.35;
	vec3 sand = mix(sand_b.rgb, sand_a.rgb, hash13(floor(wpos * 140.0)) * 0.6 + big * 0.4);
	// ranh gioi cat / phan nen gon song tu nhien
	float edge = front_sand_z + (fbm3(vec3(wpos.x * 0.9, 0.0, 3.0)) - 0.5) * 1.2;
	float s = smoothstep(edge - 0.08, edge + 0.08, wpos.z);
	vec3 col = mix(soil, sand, s);
	// vach nhin qua kinh: cac lop nen
	float layers = sin(wpos.y * 30.0 + big * 4.0) * 0.5 + 0.5;
	col = mix(col, mix(soil_b.rgb, soil_a.rgb, layers) * (0.7 + grain2 * 0.5), side_dark * (1.0 - s * 0.6));
	ALBEDO = col;
	ROUGHNESS = mix(0.85, 0.95, s) - bump * 0.15 * (1.0 - s);
	SPECULAR = 0.35;
	float up = clamp(wnrm.y, 0.0, 1.0);
	float c = caustic2(wpos, TIME);
	EMISSION = caustic_color.rgb * c * caustic_strength * up * mix(0.25, 0.55, s) * (1.0 - side_dark);
	EMISSION += vec3(0.2, 0.5, 1.0) * step(0.998, grain) * night * 0.4;
}
