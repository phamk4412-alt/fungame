--!nocheck
-- Chép code mới (src/) vào CardLegends.rbxlx mà KHÔNG đụng tới bản đồ và model trong place.
-- Chạy từ thư mục roblox/CardLegends:
--   rojo build default.project.json -o build/code.rbxlx
--   lune run tools/sync-code.luau [đường dẫn place, mặc định CardLegends.rbxlx]
local fs = require("@lune/fs")
local process = require("@lune/process")
local roblox = require("@lune/roblox")

local placePath = process.args[1] or "CardLegends.rbxlx"
local place = roblox.deserializePlace(fs.readFile(placePath))
local code = roblox.deserializePlace(fs.readFile("build/code.rbxlx"))

-- đường dẫn tính từ DataModel; phần tử cuối là thư mục code
local targets = {
	{ "ReplicatedStorage", "CardLegends" },
	{ "ServerScriptService", "CardLegends" },
	{ "StarterPlayer", "StarterPlayerScripts", "CardLegends" },
}
for _, t in ipairs(targets) do
	local parent = place
	for i = 1, #t - 1 do
		parent = parent:FindFirstChild(t[i])
	end
	local src = code
	for i = 1, #t do
		src = src:FindFirstChild(t[i])
	end
	assert(parent and src, "thiếu " .. table.concat(t, "."))
	local old = parent:FindFirstChild(t[#t])
	if old then
		old:Destroy()
	end
	src:Clone().Parent = parent
	print("  đã thay " .. table.concat(t, "."))
end

fs.writeFile(placePath, roblox.serializePlace(place, true))
print("Đã cập nhật code trong " .. placePath)
