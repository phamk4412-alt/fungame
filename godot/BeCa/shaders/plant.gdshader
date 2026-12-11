shader_type spatial;
render_mode cull_disabled;

#include "res://shaders/common.gdshaderinc"

uniform vec4 base_color : source_color = vec4(0.05, 0.25, 0.08, 1.0);
uniform vec4 tip_color : source_color = vec4(0.4, 0.85, 0.3, 1.0);
uniform float sway_amp = 0.25;
uniform float sway_speed = 1.0;
uniform float stiffness = 1.5;
uniform vec4 glow_color : source_color = vec4(0.0, 0.0, 0.0, 1.0);
uniform float glow = 0.0;
uniform float night_glow = 0.0;
uniform float veins = 1.0;
uniform vec4 caustic_color : source_color = vec4(0.75, 0.95, 1.0, 1.0);
uniform float caustic_strength = 1.0;
uniform float night = 0.0;

varying vec3 wpos;
varying float h;

void vertex() {
	h = UV.y;
	vec3 wbase = (MODEL_MATRIX * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
	float k = pow(UV.y, stiffness);
	float t = TIME * sway_speed;
	float ph = wbase.x * 0.7 + wbase.z * 0.45;
	VERTEX.x += (sin(t + ph + UV.y * 2.2) * 0.7 + sin(t * 1.7 + ph * 1.3) * 0.3) * sway_amp * k;
	VERTEX.z += (cos(t * 0.8 + ph + UV.y * 1.7)) * sway_amp * 0.6 * k;
	wpos = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
}

void fragment() {
	vec3 col = mix(base_color.rgb, tip_color.rgb, smoothstep(0.0, 1.0, h));
	float mid = smoothstep(0.06, 0.0, abs(UV.x - 0.5));
	col = mix(col, col * 1.35 + vec3(0.03), mid * veins * 0.6);
	float n = vnoise(wpos * 9.0);
	col *= 0.85 + n * 0.3;
	ALBEDO = col;
	ROUGHNESS = 0.55;
	SPECULAR = 0.4;
	BACKLIGHT = col * 0.6;
	float c = caustic2(wpos, TIME);
	vec3 e = caustic_color.rgb * c * caustic_strength * 0.18;
	float tip = smoothstep(0.55, 1.0, h);
	e += glow_color.rgb * tip * (glow + night_glow * night);
	EMISSION = e;
}
