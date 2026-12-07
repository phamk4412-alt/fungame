// Chuyen dong uon luon cua ca. u = 0 o chop duoi, 1 o mui.
instance uniform float swim_phase = 0.0;
instance uniform float swim_amp = 1.0;
instance uniform float bend = 0.0;

uniform float wiggle = 0.08;
uniform float wave_len = 5.0;
uniform float night = 0.0;

vec3 fish_wiggle(vec3 v, float u) {
	float k = 1.0 - u;
	float amp = wiggle * swim_amp * (0.12 + k * k * 1.1);
	v.z += sin(swim_phase - u * wave_len) * amp;
	v.z += bend * k * k * 0.35;
	return v;
}
