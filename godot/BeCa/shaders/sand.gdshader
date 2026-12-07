shader_type spatial;
render_mode cull_back;

#include "res://shaders/common.gdshaderinc"

uniform vec4 sand_a : source_color = vec4(0.86, 0.76, 0.58, 1.0);
uniform vec4 sand_b : source_color = vec4(0.62, 0.52, 0.38, 1.0);
uniform vec4 pebble : source_color = vec4(0.35, 0.32, 0.3, 1.0);
uniform vec4 caustic_color : source_color = vec4(0.75, 0.95, 1.0, 1.0);
uniform float caustic_strength = 1.0;
uniform float night = 0.0;
uniform float side_dark = 0.0; // vach cat nhin qua kinh truoc

varying vec3 wpos;
varying vec3 wnrm;

void vertex() {
	wpos = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	wnrm = normalize((MODEL_MATRIX * vec4(NORMAL, 0.0)).xyz);
}

void fragment() {
	float grain = hash13(floor(wpos * 140.0));
	float big = fbm3(wpos * 1.3);
	float ripple = sin(wpos.x * 5.0 + fbm3(wpos * 0.8) * 6.0) * 0.5 + 0.5;
	vec3 col = mix(sand_b.rgb, sand_a.rgb, smoothstep(0.25, 0.75, big));
	col *= 0.85 + grain * 0.3;
	col *= 0.92 + ripple * 0.1;
	float peb = smoothstep(0.78, 0.82, vnoise(wpos * 9.0 + vec3(3.0)));
	col = mix(col, pebble.rgb * (0.7 + grain * 0.6), peb * 0.8);
	// lop soi nhin tu ben canh
	float layers = sin(wpos.y * 38.0 + big * 4.0) * 0.5 + 0.5;
	col = mix(col, col * (0.7 + layers * 0.35), side_dark);
	ALBEDO = col;
	ROUGHNESS = 0.92 - peb * 0.3;
	SPECULAR = 0.3;
	float up = clamp(wnrm.y, 0.0, 1.0);
	float c = caustic2(wpos, TIME);
	EMISSION = caustic_color.rgb * c * caustic_strength * up * 0.55 * (1.0 - side_dark);
	// hat cat lap lanh nhe vao ban dem
	EMISSION += vec3(0.2, 0.5, 1.0) * step(0.997, grain) * night * 0.6;
}
