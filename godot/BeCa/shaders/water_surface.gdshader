shader_type spatial;
render_mode cull_disabled, depth_draw_never, specular_schlick_ggx;

#include "res://shaders/common.gdshaderinc"

uniform vec4 water_color : source_color = vec4(0.1, 0.5, 0.65, 1.0);
uniform vec4 caustic_color : source_color = vec4(0.75, 0.95, 1.0, 1.0);
uniform float caustic_strength = 1.0;
uniform float night = 0.0;

varying vec3 wpos;

float wave(vec2 p, float t) {
	return sin(p.x * 1.3 + t * 1.1) * 0.03 + sin(p.y * 1.7 - t * 0.9) * 0.025 + sin((p.x + p.y) * 3.1 + t * 1.9) * 0.012;
}

void vertex() {
	vec3 w = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	VERTEX.y += wave(w.xz, TIME);
	float e = 0.05;
	float dx = (wave(w.xz + vec2(e, 0.0), TIME) - wave(w.xz - vec2(e, 0.0), TIME)) / (2.0 * e);
	float dz = (wave(w.xz + vec2(0.0, e), TIME) - wave(w.xz - vec2(0.0, e), TIME)) / (2.0 * e);
	NORMAL = normalize(vec3(-dx, 1.0, -dz));
	wpos = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
}

void fragment() {
	float n = fbm3(vec3(wpos.xz * 2.0, TIME * 0.3));
	NORMAL = normalize(NORMAL + vec3(n - 0.5, 0.0, n - 0.5) * 0.15);
	float fres = pow(1.0 - clamp(abs(dot(NORMAL, VIEW)), 0.0, 1.0), 4.0);
	float c = caustic(wpos.xz * 0.35, TIME * 0.6);
	if (FRONT_FACING) {
		ALBEDO = water_color.rgb * 0.6;
		ALPHA = 0.35 + fres * 0.5;
		EMISSION = caustic_color.rgb * c * 0.15 * caustic_strength;
	} else {
		// nhin tu duoi len: mat guong lap lanh
		ALBEDO = water_color.rgb * 1.2;
		ALPHA = 0.55 + fres * 0.4;
		EMISSION = mix(water_color.rgb, caustic_color.rgb, 0.5) * (0.35 + c * 0.9) * caustic_strength;
	}
	ROUGHNESS = 0.04;
	METALLIC = 0.1;
	SPECULAR = 1.0;
}
