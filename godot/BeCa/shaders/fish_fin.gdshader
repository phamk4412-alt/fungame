shader_type spatial;
render_mode cull_disabled, depth_draw_opaque;

#include "res://shaders/fish_common.gdshaderinc"

uniform vec4 fin_color : source_color = vec4(1.0, 0.6, 0.2, 1.0);
uniform vec4 fin_tip : source_color = vec4(1.0, 0.9, 0.6, 1.0);
uniform float fin_alpha = 0.75;
uniform float flutter = 0.06;
uniform vec4 glow_color : source_color = vec4(0.0, 0.0, 0.0, 1.0);
uniform float fin_glow = 0.0;

varying float dist;
varying float kind;

void vertex() {
	dist = UV2.y;
	kind = UV2.x;
	vec3 v = VERTEX;
	float fl = sin(swim_phase * 1.15 + UV2.y * 3.5 + UV.x * 7.0) * flutter * UV2.y * swim_amp;
	if (kind > 2.5) {
		// vay nguc: vay nhanh
		v.z += sign(v.z) * sin(swim_phase * 1.8 + UV2.y) * 0.03 * UV2.y;
		v.y += sin(swim_phase * 1.8) * 0.015 * UV2.y;
	} else {
		v.z += fl;
	}
	VERTEX = fish_wiggle(v, UV.x);
}

void fragment() {
	vec3 col = mix(fin_color.rgb, fin_tip.rgb, smoothstep(0.1, 1.0, dist));
	float rays = 0.85 + 0.15 * sin(UV.y * 90.0);
	col *= rays;
	ALBEDO = col;
	ROUGHNESS = 0.4;
	SPECULAR = 0.5;
	BACKLIGHT = col * 0.8;
	ALPHA = fin_alpha * mix(1.0, 0.55, dist) * (0.85 + 0.15 * rays);
	EMISSION = glow_color.rgb * fin_glow * (0.4 + night) * dist;
}
