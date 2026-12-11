shader_type spatial;
render_mode unshaded, cull_back, shadows_disabled;

#include "res://shaders/common.gdshaderinc"

uniform vec4 top_color : source_color = vec4(0.25, 0.75, 0.95, 1.0);
uniform vec4 bottom_color : source_color = vec4(0.02, 0.18, 0.35, 1.0);
uniform vec4 caustic_color : source_color = vec4(0.75, 0.95, 1.0, 1.0);
uniform float caustic_strength = 1.0;
uniform float night = 0.0;
uniform float far_hills = 1.0; // 0 = phong nen mo trang nhu be thuy sinh that

void fragment() {
	vec2 uv = UV;
	float y = 1.0 - uv.y; // 0 duoi, 1 tren
	vec3 col = mix(bottom_color.rgb, top_color.rgb, pow(y, 1.3));
	// tia sang xa xa
	float shafts = 0.0;
	for (int i = 0; i < 3; i++) {
		float fi = float(i);
		float x = uv.x * (4.0 + fi * 2.0) + y * (0.8 + fi * 0.3) + TIME * (0.02 + fi * 0.01);
		shafts += pow(vnoise(vec3(x, fi * 7.0, TIME * 0.05)), 3.0);
	}
	col += top_color.rgb * shafts * pow(y, 2.0) * 0.35 * (0.3 + 0.7 * far_hills);
	// day bien xa: hai lop doi da mo
	float far1 = 0.3 + fbm3(vec3(uv.x * 4.0, 1.0, 0.0)) * 0.25;
	float far2 = 0.15 + fbm3(vec3(uv.x * 7.0 + 3.0, 2.0, 0.0)) * 0.2;
	col = mix(col, mix(bottom_color.rgb, top_color.rgb, 0.25) * 0.75, smoothstep(far1 + 0.01, far1 - 0.01, y) * 0.55 * far_hills);
	col = mix(col, bottom_color.rgb * 0.6, smoothstep(far2 + 0.01, far2 - 0.01, y) * 0.75 * far_hills);
	// dom sang lung linh
	float c = caustic(uv * vec2(3.0, 1.5), TIME * 0.4);
	col += caustic_color.rgb * c * 0.06 * caustic_strength * y;
	// sinh vat phu du phat sang khi dem
	float star = step(0.9965, hash13(floor(vec3(uv * vec2(320.0, 180.0), 0.0))));
	col += vec3(0.3, 0.7, 1.0) * star * night * (0.5 + 0.5 * sin(TIME * 2.0 + uv.x * 50.0));
	// vien toi
	float vig = smoothstep(0.0, 0.25, uv.x) * smoothstep(1.0, 0.75, uv.x);
	col *= 0.7 + 0.3 * vig;
	ALBEDO = col;
}
