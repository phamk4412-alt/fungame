shader_type spatial;
render_mode blend_add, unshaded, cull_disabled, depth_draw_never, shadows_disabled;

uniform vec4 ray_color : source_color = vec4(0.6, 0.9, 1.0, 1.0);
uniform float strength = 0.35;
uniform float offset = 0.0;

void fragment() {
	float top = pow(1.0 - UV.y, 1.6);
	float side = sin(UV.x * 3.14159);
	side = side * side;
	float flick = 0.55 + 0.45 * sin(TIME * 0.6 + offset + UV.x * 5.0) * sin(TIME * 0.37 + offset * 2.0);
	float face = abs(dot(NORMAL, VIEW));
	float a = top * side * flick * face * strength;
	ALBEDO = ray_color.rgb * a;
}
