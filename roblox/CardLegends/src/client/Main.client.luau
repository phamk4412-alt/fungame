--!nocheck
--[[
	Main (Client) — dựng giao diện và nối RemoteEvent.
	Client chỉ hiển thị và gửi yêu cầu; mọi quyết định nằm ở máy chủ.
]]

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local player = Players.LocalPlayer
local remotesFolder = ReplicatedStorage:WaitForChild("CardLegendsRemotes")
local Remotes = {}
for _, name in ipairs({ "DuelAction", "DuelUpdate", "DuelEnd", "Notify", "ProfileUpdate", "Dialogue", "DialogueChoice" }) do
	Remotes[name] = remotesFolder:WaitForChild(name)
end
local Request = remotesFolder:WaitForChild("Request")

local UI = require(script.Parent.UI)
local Hud = require(script.Parent.Hud)
local Collection = require(script.Parent.Collection)
local DuelScreen = require(script.Parent.DuelScreen)
local Ambient = require(script.Parent.Ambient)

task.spawn(Ambient.start)

local gui = UI.new("ScreenGui", {
	Name = "CardLegendsUI",
	ResetOnSpawn = false,
	IgnoreGuiInset = true,
	ZIndexBehavior = Enum.ZIndexBehavior.Sibling,
	Parent = player:WaitForChild("PlayerGui"),
})

local collection
local hud = Hud.new(gui, Remotes, {
	openCollection = function()
		collection:open()
	end,
})
collection = Collection.new(gui, Request, hud)
local duel = DuelScreen.new(gui, Remotes)

Remotes.ProfileUpdate.OnClientEvent:Connect(function(p)
	hud:setProfile(p)
	collection:setProfile(p)
end)

Remotes.Notify.OnClientEvent:Connect(function(text, kind)
	hud:toast(text, kind)
end)

Remotes.Dialogue.OnClientEvent:Connect(function(data)
	if not duel:isOpen() then
		hud:openDialogue(data)
	end
end)

-- Ẩn khung chat khi đang đấu để không che bảng thông tin
local TextChatService = game:GetService("TextChatService")
local function setChatVisible(v)
	pcall(function()
		TextChatService.ChatWindowConfiguration.Enabled = v
	end)
end

Remotes.DuelUpdate.OnClientEvent:Connect(function(view)
	if not duel:isOpen() then
		collection:close()
		hud:setVisible(false)
		setChatVisible(false)
	end
	duel:update(view)
end)

Remotes.DuelEnd.OnClientEvent:Connect(function(result)
	duel:ended(result, function()
		hud:setVisible(true)
		setChatVisible(true)
	end)
end)

-- Lần đầu vào game: mở bảng cách chơi
task.delay(1.5, function()
	if not duel:isOpen() then
		hud:showHelp()
	end
end)

Request:InvokeServer("Profile")
