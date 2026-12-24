--!nocheck
--[[
	SwapNPCs — chạy trong Studio (Edit). Thay NPC dựng bằng khối bằng nhân vật mặc đồ
	thật trong ServerStorage.CardLegendsAssets (NPC_ElderRig, NPC_ChampionRig, đã xoá script).
	Giữ ProximityPrompt "Prompt" dưới PrimaryPart (HumanoidRootPart) và dấu "!" QuestMark,
	vì Main.server.luau chỉ dùng NPC.PrimaryPart.Prompt.
]]
local lib = game:GetService("ServerStorage"):WaitForChild("CardLegendsAssets")
local npcs = workspace:WaitForChild("CardLegendsWorld"):WaitForChild("NPCs")

local function swap(oldName, rigName)
	local old = npcs:FindFirstChild(oldName)
	local tpl = lib:FindFirstChild(rigName)
	if not old or not tpl or old:GetAttribute("CL_Rig") then
		return oldName .. ": bỏ qua"
	end
	local oldRoot = old.PrimaryPart
	local _, oldSize = old:GetBoundingBox()
	local groundY = old:GetBoundingBox().Position.Y - oldSize.Y / 2
	local look = oldRoot.CFrame.LookVector

	local rig = tpl:Clone()
	rig.Name = oldName
	rig:SetAttribute("CL_Rig", true)
	for _, d in ipairs(rig:GetDescendants()) do
		if d:IsA("LuaSourceContainer") then
			d:Destroy()
		elseif d:IsA("BasePart") then
			d.Anchored = true
		end
	end
	local root = rig:FindFirstChild("HumanoidRootPart")
	rig.PrimaryPart = root
	local hum = rig:FindFirstChildWhichIsA("Humanoid")
	if hum then
		hum.DisplayDistanceType = Enum.HumanoidDisplayDistanceType.None
		hum.HealthDisplayType = Enum.HumanoidHealthDisplayType.AlwaysOff
	end
	-- đứng đúng chỗ cũ, chân chạm đất, mặt quay như cũ
	local pos = Vector3.new(oldRoot.Position.X, 0, oldRoot.Position.Z)
	rig:PivotTo(CFrame.lookAt(pos, pos + Vector3.new(look.X, 0, look.Z)))
	local cf, size = rig:GetBoundingBox()
	rig:PivotTo(rig:GetPivot() + Vector3.new(0, groundY - (cf.Position.Y - size.Y / 2), 0))

	local prompt = oldRoot:FindFirstChild("Prompt")
	if prompt then
		prompt.Parent = root
	end
	local mark = old:FindFirstChild("QuestMark")
	if mark then
		local head = rig:FindFirstChild("Head")
		mark.Parent = rig
		if mark:IsA("BasePart") and head then
			mark.CFrame = CFrame.new(head.Position + Vector3.new(0, 3.2, 0))
		end
	end
	rig.Parent = npcs
	old:Destroy()
	return oldName .. ": xong"
end

return swap("NPC_Elder", "NPC_ElderRig") .. " | " .. swap("NPC_Champion", "NPC_ChampionRig")
