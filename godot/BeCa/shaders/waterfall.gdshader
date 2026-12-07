shader_type spatial;
render_mode blend_mix, cull_disabled, depth_draw_never, unshaded, shadows_disabled;

// Dong thac nuoc (thac cat) chay xuong vach da. UV.x = ngang dong, UV.y = 0 tren -> 1 duoi.

#include "res://shaders/common.gdshaderinc"

uniform vec4 water_tint : source_color = vec4(0.75, 0.88, 1.0, 1.0);
uniform float brightness = 1.3;
uniform float speed = 1.6;
uniform float opacity = 0.85;
uniform float caustic_strength = 1.0;
uniform vec4 caustic_color : source_color = vec4(0.75, 0.95, 1.0, 1.0);
uniform float night = 0.0;

void fragment() {
	vec2 uv = UV;
	float t = TIME * speed;
	float n1 = vnoise(vec3(uv.x * 16.0, uv.y * 2.5 - t, 0.0));
	float n2 = vnoise(vec3(uv.x * 38.0 + 7.0, uv.y * 5.0 - t * 1.5, 3.0));
	float n3 = vnoise(vec3(uv.x * 6.0 + 2.0, uv.y * 1.2 - t * 0.7, 9.0));
	float s = n1 * 0.5 + n2 * 0.3 + n3 * 0.2;
	float streak = smoothstep(0.35, 0.8, s);
	float edge = smoothstep(0.0, 0.2, uv.x) * smoothstep(1.0, 0.8, uv.x);
	float top = smoothstep(0.0, 0.05, uv.y);
	float foam = smoothstep(0.8, 1.0, uv.y);
	float a = (0.22 + streak * 0.78) * edge * top;
	a = mix(a, a * 0.6 + foam * 0.55 * edge, foam);
	vec3 col = mix(water_tint.rgb * 0.7, vec3(1.0), streak * 0.65 + foam * 0.5);
	ALBEDO = col * brightness * (1.0 - night * 0.35);
	ALPHA = clamp(a * opacity, 0.0, 0.95);
}
