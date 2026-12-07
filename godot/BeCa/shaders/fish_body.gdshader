shader_type spatial;
render_mode cull_back;

#include "res://shaders/common.gdshaderinc"
#include "res://shaders/fish_common.gdshaderinc"

uniform vec4 top_color : source_color = vec4(1.0, 0.5, 0.1, 1.0);
uniform vec4 belly_color : source_color = vec4(1.0, 0.85, 0.5, 1.0);
uniform float body_h = 0.5;
uniform vec4 rear_color : source_color = vec4(1.0, 0.0, 0.0, 1.0);
uniform float rear_amount = 0.0;
uniform float rear_u = 0.45;
uniform vec4 front_color : source_color = vec4(1.0, 0.0, 0.0, 1.0);
uniform float front_amount = 0.0; // dau mau khac (ca Mui Do)
uniform float front_u = 0.85;
uniform vec4 stripe_color : source_color = vec4(1.0, 1.0, 1.0, 1.0);
uniform vec4 stripe_edge : source_color = vec4(0.0, 0.0, 0.0, 1.0);
uniform float stripe_count = 0.0;
uniform float stripe_width = 0.25;
uniform float stripe_edge_w = 0.0;
uniform float stripe_u0 = 0.25;
uniform float stripe_u1 = 0.95;
uniform float stripe_wave = 0.0;
uniform vec4 spot_color : source_color = vec4(0.9, 0.1, 0.05, 1.0);
uniform float spots = 0.0;
uniform float spot_scale = 6.0;
uniform float seed = 0.0;
uniform vec4 glow_color : source_color = vec4(0.1, 0.6, 1.0, 1.0);
uniform float glow = 0.0;
uniform float glow_y = 0.08;
uniform float glow_w = 0.03;
uniform float glow_u0 = 0.35;
uniform float glow_u1 = 0.88;
uniform vec4 sheen_color : source_color = vec4(0.6, 0.8, 1.0, 1.0);
uniform float sheen = 0.3;
uniform float metal = 0.25;
uniform float eye_u = 0.88;
uniform float eye_y = 0.03;
uniform float eye_r = 0.045;

varying vec3 lp;
varying float uu;

void vertex() {
	lp = VERTEX;
	uu = UV.x;
	VERTEX = fish_wiggle(VERTEX, UV.x);
}

void fragment() {
	float g = smoothstep(-0.45 * body_h, 0.35 * body_h, lp.y);
	vec3 col = mix(belly_color.rgb, top_color.rgb, g);
	// phan duoi doi mau (vd: ca neon do o bung sau)
	float rear = rear_amount * smoothstep(rear_u + 0.05, rear_u - 0.05, uu) * smoothstep(0.2 * body_h, -0.05 * body_h, lp.y);
	col = mix(col, rear_color.rgb, clamp(rear, 0.0, 1.0));
	col = mix(col, front_color.rgb, front_amount * smoothstep(front_u - 0.04, front_u + 0.04, uu));
	// dom (ca koi)
	if (spots > 0.0) {
		float n = fbm3(vec3(lp.x * spot_scale, lp.y * spot_scale * 1.3, seed) + vec3(0.0, 0.0, abs(lp.z) * 2.0));
		float s = smoothstep(0.52 - spots * 0.2, 0.56 - spots * 0.2, n);
		col = mix(col, spot_color.rgb, s);
	}
	// soc
	if (stripe_count > 0.0) {
		float span = clamp((uu - stripe_u0) / (stripe_u1 - stripe_u0), 0.0, 1.0);
		float inside = step(stripe_u0, uu) * step(uu, stripe_u1);
		float x = span * stripe_count + lp.y * stripe_wave * 3.0 + sin(lp.y * 25.0) * stripe_wave * 0.15;
		float d = abs(fract(x) - 0.5) * 2.0; // 0 o giua soc
		float band = smoothstep(stripe_width + 0.02, stripe_width - 0.02, 1.0 - d);
		float edge = smoothstep(stripe_width + stripe_edge_w + 0.02, stripe_width + stripe_edge_w - 0.02, 1.0 - d) - band;
		col = mix(col, stripe_edge.rgb, clamp(edge, 0.0, 1.0) * inside * step(0.001, stripe_edge_w));
		col = mix(col, stripe_color.rgb, band * inside);
	}
	// vay ca li ti
	float sc = sin(lp.x * 160.0 + sin(lp.y * 160.0) * 1.5) * sin(lp.y * 160.0);
	col *= 0.93 + sc * 0.07;
	// mat
	vec2 ed = vec2(lp.x - (eye_u - 0.5), lp.y - eye_y * body_h * 2.0);
	float er = length(ed);
	float side = smoothstep(0.0, 0.3, abs(normalize(lp + vec3(0.0001)).z));
	float iris = smoothstep(eye_r, eye_r * 0.9, er) * side;
	float pupil = smoothstep(eye_r * 0.62, eye_r * 0.52, er) * side;
	float hl = smoothstep(eye_r * 0.22, eye_r * 0.1, length(ed - vec2(eye_r * 0.3, eye_r * 0.3))) * side;
	col = mix(col, vec3(0.85, 0.7, 0.25), iris);
	col = mix(col, vec3(0.01), pupil);
	col = mix(col, vec3(1.0), hl);
	ALBEDO = col;
	METALLIC = metal * (1.0 - pupil);
	ROUGHNESS = mix(0.32, 0.08, pupil + hl);
	SPECULAR = 0.65;
	float rim = pow(1.0 - clamp(dot(NORMAL, VIEW), 0.0, 1.0), 3.0);
	vec3 e = sheen_color.rgb * rim * sheen;
	// dai phat sang (ca neon)
	float gl = smoothstep(glow_w, glow_w * 0.3, abs(lp.y - glow_y * body_h * 2.0)) * step(glow_u0, uu) * step(uu, glow_u1);
	e += glow_color.rgb * gl * glow * (1.0 + night * 1.5);
	col = mix(col, glow_color.rgb, gl * min(glow, 1.0) * 0.7);
	ALBEDO = col;
	// dem toi: ca van hien ro nho anh sang ho ca
	EMISSION = e + col * 0.12 * night;
}
