--!nocheck
--[[
	Ambient — chuyển động trang trí chỉ chạy trên máy người chơi (không ảnh hưởng luật):
	tinh thể giữa quảng trường xoay và nhấp nhô, 5 mảnh Tinh Thạch bay vòng,
	linh thú và chim bay vòng tròn, thú nhỏ nhún nhảy.
]]

local RunService = game:GetService("RunService")

local Ambient = {}

function Ambient.start()
	local world = workspace:WaitForChild("CardLegendsWorld", 30)
	if not world then
		return
	end
	-- Bản đồ đã trang trí bằng model thật (tools/studio/DressWorld.luau) không còn
	-- cột pha lê hay linh thú khối: khi đó không có gì để chạy.
	local mon = world:FindFirstChild("CrystalMonument")
	local spirits = world:FindFirstChild("Spirits")
	if not mon or not spirits then
		return
	end
	local crystal = mon:WaitForChild("FloatingCrystal")
	local halo = mon:FindFirstChild("CrystalHalo")
	local orbit = mon:WaitForChild("Orbit")
	local crystalBase = crystal.CFrame

	local shards = {}
	for _, s in ipairs(orbit:GetChildren()) do
		local p = s.Position
		table.insert(shards, { part = s, angle = math.atan2(p.Z, p.X), radius = Vector3.new(p.X, 0, p.Z).Magnitude, y = p.Y })
	end

	local orbiters, hoppers = {}, {}
	for _, m in ipairs(spirits:GetChildren()) do
		if m:IsA("Model") and m.PrimaryPart then
			if m:GetAttribute("OrbitRadius") then
				table.insert(orbiters, {
					model = m,
					center = Vector3.new(m:GetAttribute("OrbitCenterX"), m:GetAttribute("OrbitCenterY"), m:GetAttribute("OrbitCenterZ")),
					radius = m:GetAttribute("OrbitRadius"),
					speed = m:GetAttribute("OrbitSpeed"),
					phase = m:GetAttribute("OrbitPhase") or 0,
					-- hướng ban đầu của model so với trục bay
					rest = m:GetPivot().Rotation,
				})
			elseif m:GetAttribute("Hop") then
				table.insert(hoppers, { model = m, base = m:GetPivot(), phase = math.random() * 10 })
			end
		end
	end

	local t = 0
	RunService.RenderStepped:Connect(function(dt)
		t += dt
		local cf = crystalBase * CFrame.new(0, math.sin(t * 1.3) * 0.8, 0) * CFrame.Angles(0, t * 0.6, 0)
		crystal.CFrame = cf
		if halo then
			halo.CFrame = cf
		end
		for i, s in ipairs(shards) do
			local a = s.angle + t * 0.5
			s.part.CFrame = CFrame.new(math.cos(a) * s.radius, s.y + math.sin(t * 2 + i) * 0.6, math.sin(a) * s.radius)
				* CFrame.Angles(0, -a + t, math.rad(20))
		end
		for _, o in ipairs(orbiters) do
			local a = o.phase + t * o.speed
			local pos = o.center + Vector3.new(math.cos(a) * o.radius, math.sin(t * 1.7 + o.phase) * 1.5, math.sin(a) * o.radius)
			-- hướng bay = tiếp tuyến của vòng tròn
			local dir = Vector3.new(-math.sin(a), 0, math.cos(a)) * (o.speed >= 0 and 1 or -1)
			o.model:PivotTo(CFrame.lookAt(pos, pos + dir))
		end
		for _, h in ipairs(hoppers) do
			local hop = math.max(0, math.sin(t * 3 + h.phase)) * 0.7
			h.model:PivotTo(h.base * CFrame.new(0, hop, 0))
		end
	end)
end

return Ambient
