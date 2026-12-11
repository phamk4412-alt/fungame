shader_type spatial;
render_mode cull_disabled;

// La cay thuy sinh ve bang MultiMesh (hang nghin la mot luc).
// INSTANCE_CUSTOM: r = do cao goc la / chieu cao cay, g = bien thien mau,
//                  b = pha dung dua, a = phan chieu cao ma ca la chiem.

#include "res://shaders/common.gdshaderinc"

uniform vec4 base_color : source_color = vec4(0.05, 0.22, 0.05, 1.0);
uniform vec4 tip_color : source_color = vec4(0.35, 0.75, 0.2, 1.0);
uniform vec4 red_color : source_color = vec4(0.85, 0.2, 0.15, 1.0);
uniform float red_amount = 0.0;
uniform float color_var = 0.25;
uniform float sway_amp = 0.12;
uniform float sway_speed = 0.8;
uniform float translucency = 0.6;
uniform float gloss = 0.45;
uniform float midrib = 0.5;
uniform vec4 caustic_color : source_color = vec4(0.75, 0.95, 1.0, 1.0);
uniform float caustic_strength = 1.0;
uniform float night = 0.0;

varying float hh;
varying float cv;
varying vec3 wpos;
varying vec2 luv;

void vertex() {
	float h = clamp(INSTANCE_CUSTOM.r + UV.y * INSTANCE_CUSTOM.a, 0.0, 1.0);
	hh = h;
	cv = INSTANCE_CUSTOM.g;
	luv = UV;
	vec3 w = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	float t = TIME * sway_speed;
	float ph = INSTANCE_CUSTOM.b * 6.2831 * 0.15 + w.x * 0.55 + w.z * 0.35;
	float k = h * h;
	vec3 off = vec3(sin(t + ph) * 0.7 + sin(t * 1.7 + ph * 1.3) * 0.3, 0.0, cos(t * 0.8 + ph) * 0.6) * sway_amp * k;
	// la run nhe rieng tung chiec
	off.y += sin(t * 2.6 + INSTANCE_CUSTOM.b * 40.0) * 0.006 * UV.y;
	VERTEX += inverse(mat3(MODEL_MATRIX)) * off;
	wpos = w + off;
}

void fragment() {
	vec3 col = mix(base_color.rgb, tip_color.rgb, smoothstep(0.0, 1.0, hh));
	col = mix(col, red_color.rgb, red_amount * smoothstep(0.35, 1.0, hh) * (0.7 + cv * 0.6));
	col *= 1.0 - color_var * 0.5 + cv * color_var;
	// goc la sam hon, gan giua la sang hon
	col *= 0.72 + 0.28 * luv.y;
	float rib = smoothstep(0.08, 0.0, abs(luv.x - 0.5));
	col = mix(col, col * 1.35 + vec3(0.02, 0.04, 0.0), rib * midrib);
	ALBEDO = col;
	ROUGHNESS = 1.0 - gloss;
	SPECULAR = 0.55;
	BACKLIGHT = col * translucency;
	float c = caustic2(wpos, TIME);
	EMISSION = caustic_color.rgb * c * caustic_strength * 0.12 * (0.4 + hh);
}
