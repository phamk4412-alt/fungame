--[[
	Motion: lướt, nhảy, hất văng một nhân vật.
	Nhân vật người chơi do máy người chơi điều khiển vật lý, nên server gửi lệnh
	cho client tự gọi các hàm này; bot do server điều khiển nên server gọi trực tiếp.
]]

local Combat = require(script.Parent.Combat)

local Motion = {}

--- Lướt theo hướng `dir` (đã chuẩn hoá, nằm ngang) quãng `dist` trong `dur` giây.
function Motion.dash(root: BasePart, dir: Vector3, dist: number, dur: number)
	if dir.Magnitude < 0.01 or dur <= 0 then
		return
	end
	local att = Instance.new("Attachment")
	att.Name = "DashAttachment"
	att.Parent = root
	local lv = Instance.new("LinearVelocity")
	lv.Name = "Dash"
	lv.Attachment0 = att
	lv.RelativeTo = Enum.ActuatorRelativeTo.World
	lv.VelocityConstraintMode = Enum.VelocityConstraintMode.Line
	lv.LineDirection = dir.Unit
	lv.LineVelocity = dist / dur
	lv.MaxForce = 1e6
	lv.Parent = root
	root.CFrame = CFrame.lookAt(root.Position, root.Position + dir)
	task.delay(dur, function()
		lv:Destroy()
		att:Destroy()
		if root.Parent then
			-- hãm lại để không trượt quá xa
			local v = root.AssemblyLinearVelocity
			root.AssemblyLinearVelocity = Vector3.new(v.X * 0.2, v.Y, v.Z * 0.2)
		end
	end)
end

--- Nhảy vồng tới điểm `target` trong `dur` giây.
function Motion.leap(root: BasePart, target: Vector3, dur: number)
	local from = root.Position
	local flat = Vector3.new(target.X - from.X, 0, target.Z - from.Z)
	local horiz = flat.Magnitude
	local vh, vy = Combat.leapVelocity(horiz, target.Y + 3 - from.Y, dur, workspace.Gravity)
	local dir = horiz > 0.01 and flat.Unit or Vector3.zero
	local hum = root.Parent and root.Parent:FindFirstChildOfClass("Humanoid")
	if hum then
		hum:ChangeState(Enum.HumanoidStateType.Freefall)
	end
	root.AssemblyLinearVelocity = dir * vh + Vector3.new(0, vy, 0)
	if horiz > 0.01 then
		root.CFrame = CFrame.lookAt(root.Position, root.Position + dir)
	end
end

--- Hất văng với vận tốc `vel`.
function Motion.knock(root: BasePart, vel: Vector3)
	local hum = root.Parent and root.Parent:FindFirstChildOfClass("Humanoid")
	if hum and vel.Y > 5 then
		hum:ChangeState(Enum.HumanoidStateType.Freefall)
	end
	root.AssemblyLinearVelocity = vel
end

--- Quay mặt về phía `point` (chỉ xoay quanh trục đứng).
function Motion.face(root: BasePart, point: Vector3)
	local p = root.Position
	local d = Vector3.new(point.X - p.X, 0, point.Z - p.Z)
	if d.Magnitude > 0.05 then
		root.CFrame = CFrame.lookAt(p, p + d)
	end
end

return Motion
