--!nocheck
-- Tạo CardLegends.rbxlx (mở thẳng trong Roblox Studio), chạy từ thư mục roblox/CardLegends:
--   rojo build default.project.json -o build/code.rbxlx
--   lune run tools/build.luau
-- Bước 2 nạp file của Rojo, dựng sẵn làng + đấu trường vào Workspace và ghi ra CardLegends.rbxlx.
local fs = require("@lune/fs")
local roblox = require("@lune/roblox")

local WorldBuilder = require("../src/server/WorldBuilder")

local game = roblox.deserializePlace(fs.readFile("build/code.rbxlx"))
local workspace = game:GetService("Workspace")
local lighting = game:GetService("Lighting")

local old = workspace:FindFirstChild("CardLegendsWorld")
if old then
	old:Destroy()
end
WorldBuilder.build(workspace, {
	Instance = roblox.Instance, Vector3 = roblox.Vector3, CFrame = roblox.CFrame, Color3 = roblox.Color3,
	Enum = roblox.Enum, UDim2 = roblox.UDim2, ColorSequence = roblox.ColorSequence,
	NumberSequence = roblox.NumberSequence, NumberRange = roblox.NumberRange,
	Vector2 = roblox.Vector2, NumberSequenceKeypoint = roblox.NumberSequenceKeypoint,
}, lighting)

-- Bỏ Baseplate mặc định nếu có (làng có mặt đất riêng)
local bp = workspace:FindFirstChild("Baseplate")
if bp then
	bp:Destroy()
end

local count = #workspace:GetDescendants()
fs.writeFile("CardLegends.rbxlx", roblox.serializePlace(game, true))
print(("Đã tạo CardLegends.rbxlx (%d đối tượng trong Workspace)"):format(count))
