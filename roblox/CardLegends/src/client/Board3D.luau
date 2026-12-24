--!nocheck
--[[
	Board3D — bàn đấu 3D dựng trên sàn Đấu Trường, chỉ có trên máy người chơi.

	Chỉ HIỂN THỊ view máy chủ gửi về (như DuelScreen): ô bài phát sáng, lá bài nằm trên ô,
	quái vật 3D đứng trên bệ sáng khi được triệu hồi, hiệu ứng triệu hồi / tấn công / bị phá.
	Bấm vào ô trên bàn sẽ gọi onSlotClick(isMe, kind, slot) để DuelScreen xử lý như bấm GUI.
]]

local Players = game:GetService("Players")
local RunService = game:GetService("RunService")
local TweenService = game:GetService("TweenService")
local UserInputService = game:GetService("UserInputService")

local CardView = require(script.Parent.CardView)
local Fx = require(script.Parent.DuelFx)

local Board3D = {}
Board3D.__index = Board3D

local MINE = Color3.fromRGB(96, 190, 255)
local THEIRS = Color3.fromRGB(255, 120, 72)
local GOLD = Color3.fromRGB(255, 206, 92)

local MON = Vector3.new(7, 0, 9.6) -- kích thước ô quái vật (X, Z)
local SPL = Vector3.new(5, 0, 6.8) -- ô phép/bẫy
local MODEL_H = 7 -- chiều cao quái vật trên bàn (Huyền thoại cao hơn)
local SPACING = 8.4 -- khoảng cách tâm hai ô liền nhau (5 ô mỗi hàng)

local function part(props)
	local p = Instance.new("Part")
	p.Anchored = true
	p.CanCollide = false
	p.CastShadow = false
	p.TopSurface = Enum.SurfaceType.Smooth
	p.BottomSurface = Enum.SurfaceType.Smooth
	for k, v in pairs(props) do
		p[k] = v
	end
	return p
end

local function tween(obj, t, goal, style)
	local tw = TweenService:Create(obj, TweenInfo.new(t, style or Enum.EasingStyle.Quad, Enum.EasingDirection.Out), goal)
	tw:Play()
	return tw
end

function Board3D.new(onSlotClick)
	local self = setmetatable({}, Board3D)
	self.onSlotClick = onSlotClick
	self.slots = { me = { monsters = {}, spells = {} }, opp = { monsters = {}, spells = {} } }
	self.shown = { me = { monsters = {}, spells = {} }, opp = { monsters = {}, spells = {} } }
	self.active = false
	self.t = 0
	self.lastSeq = 0 -- sự kiện hiệu ứng cuối cùng đã diễn (view.fx[].seq)
	self.pendingAdd = { me = {}, opp = {} } -- quái vật chờ hiệu ứng triệu hồi mới hiện
	self.shakeAmp = 0
	return self
end

--- Tâm bàn: giữa sàn Đấu Trường (hoặc gốc toạ độ nếu không có).
local function arenaCenter()
	local world = workspace:FindFirstChild("CardLegendsWorld")
	local floor = world and world:FindFirstChild("Arena") and world.Arena:FindFirstChild("ArenaFloor")
	if floor then
		return floor.Position + Vector3.new(0, floor.Size.X / 2 + 0.05, 0) -- ArenaFloor là trụ nằm (trục X là chiều cao)
	end
	return Vector3.new(0, 1, -150)
end

-- Hướng "phía mình": ngược hướng tới đối thủ nếu đối thủ là người chơi, mặc định +Z (phía làng).
local function mySide(center, oppName)
	local opp = Players:FindFirstChild(oppName or "")
	local root = opp and opp.Character and opp.Character:FindFirstChild("HumanoidRootPart")
	if root and opp ~= Players.LocalPlayer then
		local d = center - root.Position
		d = Vector3.new(d.X, 0, d.Z)
		if d.Magnitude > 1 then
			return d.Unit
		end
	end
	return Vector3.new(0, 0, 1)
end

function Board3D:build(view)
	self:destroy()
	local center = arenaCenter()
	local dir = mySide(center, view.opp.name)
	self.cf = CFrame.lookAt(center, center - dir) -- local +Z = phía mình
	local cf = self.cf
	local n = math.max(#view.me.monsters, #view.me.spells)
	local W = n * SPACING + 6 -- bề ngang bàn theo số ô
	self.halfW = W / 2
	local folder = Instance.new("Folder")
	folder.Name = "CardLegendsBoard"
	folder.Parent = workspace
	self.folder = folder

	-- Mặt bàn đá tối viền vàng
	part({
		Name = "Table", Size = Vector3.new(W, 0.5, 42), CFrame = cf * CFrame.new(0, 0.25, 0),
		Material = Enum.Material.Slate, Color = Color3.fromRGB(26, 28, 38), Parent = folder,
	})
	-- lớp kính đen bóng phủ mặt bàn (phản chiếu nhẹ như sàn đấu cao cấp)
	part({
		Name = "Gloss", Size = Vector3.new(W - 1, 0.04, 41), CFrame = cf * CFrame.new(0, 0.52, 0),
		Material = Enum.Material.Glass, Color = Color3.fromRGB(14, 18, 34), Transparency = 0.25, Reflectance = 0.25, Parent = folder,
	})
	-- chân bàn khối đá vát, viền vàng hai tầng
	part({
		Name = "Plinth", Size = Vector3.new(W + 3, 1.6, 45), CFrame = cf * CFrame.new(0, -0.6, 0),
		Material = Enum.Material.Marble, Color = Color3.fromRGB(30, 26, 34), Parent = folder,
	})
	for _, x in ipairs({ -W / 2 - 0.2, W / 2 + 0.2 }) do
		part({
			Size = Vector3.new(0.4, 0.62, 42.4), CFrame = cf * CFrame.new(x, 0.3, 0),
			Material = Enum.Material.SmoothPlastic, Color = Color3.fromRGB(176, 140, 72), Reflectance = 0.1, Parent = folder,
		})
		part({
			Size = Vector3.new(0.18, 0.1, 40), CFrame = cf * CFrame.new(x * 0.985, 0.6, 0),
			Material = Enum.Material.Neon, Color = Color3.fromRGB(255, 200, 110), Transparency = 0.45, Parent = folder,
		})
	end
	for _, z in ipairs({ -21.2, 21.2 }) do
		part({
			Size = Vector3.new(W + 0.8, 0.62, 0.4), CFrame = cf * CFrame.new(0, 0.3, z),
			Material = Enum.Material.SmoothPlastic, Color = Color3.fromRGB(176, 140, 72), Reflectance = 0.1, Parent = folder,
		})
	end
	-- vòng ấn chú lớn ở giữa bàn (xoay chậm, xem Board3D:animate)
	self.sigil = self:sigilDisc(folder, cf * CFrame.new(0, 0.55, 0), 30)
	-- hai cột đèn vàng ở bốn góc bàn
	for _, x in ipairs({ -W / 2 - 1.2, W / 2 + 1.2 }) do
		for _, z in ipairs({ -22, 22 }) do
			part({
				Size = Vector3.new(1.2, 5, 1.2), CFrame = cf * CFrame.new(x, 2.3, z),
				Material = Enum.Material.Marble, Color = Color3.fromRGB(40, 34, 44), Parent = folder,
			})
			local lamp = part({
				Shape = Enum.PartType.Ball, Size = Vector3.new(1.4, 1.4, 1.4), CFrame = cf * CFrame.new(x, 5.4, z),
				Material = Enum.Material.Neon, Color = Color3.fromRGB(255, 196, 110), Parent = folder,
			})
			local light = Instance.new("PointLight")
			light.Range = 18
			light.Brightness = 1.2
			light.Color = Color3.fromRGB(255, 196, 120)
			light.Parent = lamp
		end
	end
	-- Đường sáng chia đôi bàn
	local mid = part({
		Name = "MidLine", Size = Vector3.new(W - 2, 0.06, 0.25), CFrame = cf * CFrame.new(0, 0.56, 0),
		Material = Enum.Material.Neon, Color = Color3.fromRGB(200, 220, 255), Transparency = 0.2, Parent = folder,
	})
	self.midLine = mid

	local function pad(sideKey, kind, i, size, z)
		local x = (i - (n + 1) / 2) * SPACING
		local color = sideKey == "me" and MINE or THEIRS
		local base = part({
			Name = "Pad", Size = Vector3.new(size.X, 0.12, size.Z), CFrame = cf * CFrame.new(x, 0.56, z),
			Material = Enum.Material.Glass, Color = Color3.fromRGB(20, 26, 40), Transparency = 0.1, CanQuery = true, Parent = folder,
		})
		base:SetAttribute("Side", sideKey)
		base:SetAttribute("Kind", kind)
		base:SetAttribute("Slot", i)
		-- 4 thanh viền phát sáng
		local bars = {}
		local t = 0.18
		for _, b in ipairs({
			{ Vector3.new(size.X + t, 0.1, t), Vector3.new(0, 0, size.Z / 2) },
			{ Vector3.new(size.X + t, 0.1, t), Vector3.new(0, 0, -size.Z / 2) },
			{ Vector3.new(t, 0.1, size.Z), Vector3.new(size.X / 2, 0, 0) },
			{ Vector3.new(t, 0.1, size.Z), Vector3.new(-size.X / 2, 0, 0) },
		}) do
			table.insert(bars, part({
				Size = b[1], CFrame = base.CFrame * CFrame.new(b[2] + Vector3.new(0, 0.06, 0)),
				Material = Enum.Material.Neon, Color = color, Transparency = 0.35, Parent = folder,
			}))
		end
		-- ấn ký mờ giữa ô trống
		local sg = Instance.new("SurfaceGui")
		sg.Face = Enum.NormalId.Top
		sg.CanvasSize = Vector2.new(size.X * 40, size.Z * 40)
		sg.LightInfluence = 0.2
		sg.Brightness = 1.4
		sg.Parent = base
		local slot = {
			base = base, bars = bars, gui = sg, color = color, kind = kind, side = sideKey, index = i,
			pos = base.CFrame,
		}
		self.slots[sideKey][kind][i] = slot
		return slot
	end

	for i = 1, #view.me.monsters do
		pad("me", "monsters", i, MON, 5.6)
		pad("opp", "monsters", i, MON, -5.6)
	end
	for i = 1, #view.me.spells do
		pad("me", "spells", i, SPL, 15.4)
		pad("opp", "spells", i, SPL, -15.4)
	end
	-- Chồng bài Deck và Mộ ở hai bên bàn (Deck bên phải mình, Mộ ngay trên Deck)
	self.piles = {}
	for _, sideKey in ipairs({ "me", "opp" }) do
		local sgn = sideKey == "me" and 1 or -1
		local x = sgn * (W / 2 + 4.6)
		self.piles[sideKey] = {
			deck = self:pile(folder, cf * CFrame.new(x, 0, sgn * 15.4), sideKey, "Deck"),
			grave = self:pile(folder, cf * CFrame.new(x, 0, sgn * 5.6), sideKey, "Mộ"),
		}
	end

	-- Bụi sáng lơ lửng trên bàn
	local dust = part({ Size = Vector3.new(34, 1, 40), CFrame = cf * CFrame.new(0, 6, 0), Transparency = 1, Parent = folder })
	local pe = Instance.new("ParticleEmitter")
	pe.Texture = "rbxasset://textures/particles/sparkles_main.dds"
	pe.Rate = 6
	pe.Lifetime = NumberRange.new(3, 5)
	pe.Speed = NumberRange.new(0.3, 1)
	pe.SpreadAngle = Vector2.new(180, 180)
	pe.Size = NumberSequence.new(0.25, 0)
	pe.LightEmission = 1
	pe.Color = ColorSequence.new(Color3.fromRGB(200, 230, 255))
	pe.Transparency = NumberSequence.new(0.3, 1)
	pe.Parent = dust

	-- ẩn bảng chữ "Bục A/B" của Đấu Trường để không che bàn
	self.hiddenSigns = {}
	local world = workspace:FindFirstChild("CardLegendsWorld")
	for _, name in ipairs({ "Arena", "DuelPads" }) do
		local folder = world and world:FindFirstChild(name)
		if folder then
			for _, g in ipairs(folder:GetDescendants()) do
				if g:IsA("BillboardGui") and g.Enabled then
					g.Enabled = false
					table.insert(self.hiddenSigns, g)
				end
			end
		end
	end

	self.active = true
	self:bindInput()
	self:bindCamera(center, dir)
	self.heartbeat = RunService.RenderStepped:Connect(function(dt)
		self:animate(dt)
	end)
end

-- Vòng ấn chú phát sáng (SurfaceGui trên một tấm trong suốt, xoay trong animate)
function Board3D:sigilDisc(folder, cf, size)
	local disc = part({
		Name = "Sigil", Size = Vector3.new(size, 0.02, size), CFrame = cf, Transparency = 1, Parent = folder,
	})
	local sg = Instance.new("SurfaceGui")
	sg.Face = Enum.NormalId.Top
	sg.CanvasSize = Vector2.new(600, 600)
	sg.LightInfluence = 0
	sg.Brightness = 1.6
	sg.Parent = disc
	local function ring(scale, thick, color, tr)
		local f = Instance.new("Frame")
		f.AnchorPoint = Vector2.new(0.5, 0.5)
		f.Position = UDim2.fromScale(0.5, 0.5)
		f.Size = UDim2.fromScale(scale, scale)
		f.BackgroundTransparency = 1
		f.Parent = sg
		local c = Instance.new("UICorner")
		c.CornerRadius = UDim.new(1, 0)
		c.Parent = f
		local st = Instance.new("UIStroke")
		st.Thickness = thick
		st.Color = color
		st.Transparency = tr
		st.Parent = f
		return f
	end
	local gold = Color3.fromRGB(255, 206, 120)
	ring(0.98, 4, gold, 0.55)
	ring(0.9, 2, gold, 0.7)
	ring(0.55, 3, Color3.fromRGB(160, 200, 255), 0.6)
	ring(0.2, 2, Color3.fromRGB(160, 200, 255), 0.5)
	-- ký hiệu quanh vòng
	local glyphs = { "✦", "◇", "☽", "✧", "◆", "☼", "✦", "◇", "☾", "✧", "◆", "☀" }
	for i, g in ipairs(glyphs) do
		local a = (i - 1) / #glyphs * math.pi * 2
		local l = Instance.new("TextLabel")
		l.AnchorPoint = Vector2.new(0.5, 0.5)
		l.Position = UDim2.fromScale(0.5 + math.cos(a) * 0.47, 0.5 + math.sin(a) * 0.47)
		l.Size = UDim2.fromOffset(30, 30)
		l.Rotation = math.deg(a) + 90
		l.BackgroundTransparency = 1
		l.Text = g
		l.TextScaled = true
		l.TextColor3 = gold
		l.TextTransparency = 0.35
		l.Parent = sg
	end
	-- sáu tia nối tâm
	for i = 0, 5 do
		local f = Instance.new("Frame")
		f.AnchorPoint = Vector2.new(0.5, 0.5)
		f.Position = UDim2.fromScale(0.5, 0.5)
		f.Size = UDim2.new(0.88, 0, 0, 2)
		f.Rotation = i * 30
		f.BorderSizePixel = 0
		f.BackgroundColor3 = gold
		f.BackgroundTransparency = 0.82
		f.Parent = sg
	end
	return { part = disc, base = cf }
end

-- Chồng bài 3D (Deck hoặc Mộ): độ dày theo số lá, nhãn số lá nổi phía trên
function Board3D:pile(folder, cf, sideKey, label)
	local color = sideKey == "me" and MINE or THEIRS
	local pad = part({
		Name = "PilePad", Size = Vector3.new(SPL.X + 0.6, 0.1, SPL.Z + 0.6), CFrame = cf * CFrame.new(0, 0.56, 0),
		Material = Enum.Material.Glass, Color = Color3.fromRGB(18, 20, 30), Transparency = 0.15, Parent = folder,
	})
	local edge = part({
		Size = Vector3.new(SPL.X + 0.9, 0.06, SPL.Z + 0.9), CFrame = cf * CFrame.new(0, 0.53, 0),
		Material = Enum.Material.Neon, Color = color, Transparency = 0.55, Parent = folder,
	})
	local stack = part({
		Name = "Stack", Size = Vector3.new(SPL.X - 0.2, 0.05, SPL.Z - 0.2), CFrame = cf * CFrame.new(0, 0.65, 0),
		Material = Enum.Material.SmoothPlastic, Color = Color3.fromRGB(46, 34, 30), Transparency = 1, Parent = folder,
	})
	local top = Instance.new("SurfaceGui")
	top.Face = Enum.NormalId.Top
	top.CanvasSize = Vector2.new(200, 272)
	top.LightInfluence = 0.3
	top.Parent = stack
	local bb = Instance.new("BillboardGui")
	bb.Size = UDim2.fromOffset(110, 34)
	bb.StudsOffsetWorldSpace = Vector3.new(0, 2.6, 0)
	bb.AlwaysOnTop = true
	bb.Parent = pad
	local tl = Instance.new("TextLabel")
	tl.Size = UDim2.fromScale(1, 1)
	tl.BackgroundColor3 = Color3.fromRGB(10, 12, 20)
	tl.BackgroundTransparency = 0.25
	tl.TextColor3 = Color3.fromRGB(240, 232, 210)
	tl.Font = Enum.Font.GothamBold
	tl.TextScaled = true
	tl.Text = label
	tl.Parent = bb
	local corner = Instance.new("UICorner")
	corner.CornerRadius = UDim.new(0, 8)
	corner.Parent = tl
	local st = Instance.new("UIStroke")
	st.Color = color
	st.Thickness = 1.5
	st.Parent = tl
	return { pad = pad, edge = edge, stack = stack, top = top, label = tl, name = label, base = cf, count = -1, topId = nil, kind = label }
end

--- Cập nhật chồng bài theo số lá (Deck: mặt sau; Mộ: lá trên cùng ngửa).
function Board3D:updatePile(pl, count, topId, isDeck)
	if pl.count == count and pl.topId == topId then
		return
	end
	local grew = count > pl.count and pl.count >= 0
	pl.count, pl.topId = count, topId
	pl.label.Text = pl.name .. " " .. count
	local h = math.max(0.05, count * 0.045)
	pl.stack.Transparency = count > 0 and 0 or 1
	pl.stack.Size = Vector3.new(SPL.X - 0.2, h, SPL.Z - 0.2)
	pl.stack.CFrame = pl.base * CFrame.new(0, 0.62 + h / 2, 0)
	for _, c in ipairs(pl.top:GetChildren()) do
		c:Destroy()
	end
	if count > 0 then
		local size = Vector2.new(196, 268)
		local g = (isDeck or not topId) and CardView.back(size) or CardView.create(topId, { size = size })
		g.AnchorPoint = Vector2.new(0.5, 0.5)
		g.Position = UDim2.fromScale(0.5, 0.5)
		g.Parent = pl.top
	end
	if grew and not isDeck then
		self:burst(pl.base.Position + Vector3.new(0, 1.5, 0), Color3.fromRGB(190, 160, 255), 14)
	end
end

-- ===== Camera và vị trí nhân vật =====
function Board3D:bindCamera(center, dir)
	local cam = workspace.CurrentCamera
	self.savedCam = { type = cam.CameraType, fov = cam.FieldOfView }
	local char = Players.LocalPlayer.Character
	local root = char and char:FindFirstChild("HumanoidRootPart")
	if root then
		self.savedRoot = root.CFrame
		-- đứng sau phía bàn của mình, nhìn vào bàn
		local stand = center + dir * 33 + Vector3.new(0, 3, 0)
		root.CFrame = CFrame.lookAt(stand, Vector3.new(center.X, stand.Y, center.Z))
	end
	cam.CameraType = Enum.CameraType.Scriptable
	-- nhìn chếch từ trên phía mình, tâm khung hình lệch về phía mình để chừa chỗ cho tay bài
	local target = CFrame.lookAt(center + dir * 40 + Vector3.new(0, 54, 0), center + dir * 7)
	cam.FieldOfView = 44
	tween(cam, 1.1, { CFrame = target }, Enum.EasingStyle.Sine)
	self.camBase = target
	self.camReadyAt = os.clock() + 1.15
end

--- Rung camera (cộng dồn, tự tắt dần).
function Board3D:shake(amount)
	self.shakeAmp = math.min(2.2, math.max(self.shakeAmp, 0) + amount)
end

function Board3D:restoreCamera()
	local cam = workspace.CurrentCamera
	self.camBase = nil
	self.shakeAmp = 0
	if self.savedCam then
		cam.CameraType = Enum.CameraType.Custom
		cam.FieldOfView = self.savedCam.fov
		self.savedCam = nil
	end
	local char = Players.LocalPlayer.Character
	local root = char and char:FindFirstChild("HumanoidRootPart")
	if root and self.savedRoot then
		root.CFrame = self.savedRoot
	end
	self.savedRoot = nil
end

-- ===== Bấm vào bàn =====
function Board3D:bindInput()
	local params = RaycastParams.new()
	params.FilterType = Enum.RaycastFilterType.Include
	params.FilterDescendantsInstances = { self.folder }
	self.inputConn = UserInputService.InputBegan:Connect(function(input, processed)
		if processed or not self.active then
			return
		end
		if input.UserInputType ~= Enum.UserInputType.MouseButton1 and input.UserInputType ~= Enum.UserInputType.Touch then
			return
		end
		local ray = workspace.CurrentCamera:ViewportPointToRay(input.Position.X, input.Position.Y)
		local hit = workspace:Raycast(ray.Origin, ray.Direction * 200, params)
		local p = hit and hit.Instance
		while p and p ~= self.folder and not p:GetAttribute("Slot") do
			p = p.Parent
		end
		if p and p:GetAttribute("Slot") and self.onSlotClick then
			self.onSlotClick(p:GetAttribute("Side") == "me", p:GetAttribute("Kind"), p:GetAttribute("Slot"))
		end
	end)
end

-- ===== Model quái vật =====
local function makeMonster(cardId, legendary)
	local src, tint = CardView.model(cardId)
	local m
	if src then
		m = src:Clone()
	else
		-- chưa có model: tinh thể đơn giản thay thế
		m = Instance.new("Model")
		local p = part({ Size = Vector3.new(2, 4, 2), Material = Enum.Material.Glass, Color = Color3.fromRGB(180, 220, 255), Transparency = 0.2 })
		p.Parent = m
		m.PrimaryPart = p
	end
	for _, d in ipairs(m:GetDescendants()) do
		if d:IsA("BasePart") then
			d.Anchored = true
			d.CanCollide = false
			d.CanQuery = false
		elseif d:IsA("LuaSourceContainer") then
			d:Destroy()
		end
	end
	local _, size = m:GetBoundingBox()
	local h = legendary and MODEL_H * 1.5 or MODEL_H
	local k = h / math.max(size.Y, 0.1)
	-- không để model quá rộng so với ô
	k = math.min(k, 11 / math.max(size.X, size.Z, 0.1))
	m:ScaleTo(m:GetScale() * k)
	return m, tint
end

-- Bệ tròn phát sáng dưới chân quái vật
local function pedestal(parent, cf, color)
	local ring = part({
		Shape = Enum.PartType.Cylinder, Size = Vector3.new(0.15, 6.4, 6.4),
		CFrame = cf * CFrame.new(0, 0.85, 0) * CFrame.Angles(0, 0, math.rad(90)),
		Material = Enum.Material.Neon, Color = color, Transparency = 0.55, Parent = parent,
	})
	local disc = part({
		Shape = Enum.PartType.Cylinder, Size = Vector3.new(0.3, 5.6, 5.6),
		CFrame = cf * CFrame.new(0, 0.9, 0) * CFrame.Angles(0, 0, math.rad(90)),
		Material = Enum.Material.Glass, Color = Color3.fromRGB(30, 40, 60), Transparency = 0.25, Parent = parent,
	})
	local light = Instance.new("PointLight")
	light.Color = color
	light.Range = 10
	light.Brightness = 1.4
	light.Parent = disc
	return { ring, disc }
end

-- ===== Hiệu ứng =====
function Board3D:burst(pos, color, count)
	local a = part({ Size = Vector3.new(0.2, 0.2, 0.2), CFrame = CFrame.new(pos), Transparency = 1, Parent = self.folder })
	local pe = Instance.new("ParticleEmitter")
	pe.Texture = "rbxasset://textures/particles/sparkles_main.dds"
	pe.Rate = 0
	pe.Lifetime = NumberRange.new(0.5, 1.1)
	pe.Speed = NumberRange.new(8, 18)
	pe.SpreadAngle = Vector2.new(180, 180)
	pe.Drag = 4
	pe.Size = NumberSequence.new({ NumberSequenceKeypoint.new(0, 0.8), NumberSequenceKeypoint.new(1, 0) })
	pe.LightEmission = 1
	pe.Color = ColorSequence.new(color, Color3.new(1, 1, 1))
	pe.Parent = a
	pe:Emit(count or 40)
	task.delay(1.5, function()
		a:Destroy()
	end)
end

function Board3D:summonFx(cf, color, legendary)
	-- vòng ma pháp dưới chân, cột sáng vút lên trời, sóng lan và hạt sáng
	local c = legendary and GOLD or color
	Fx.magicCircle(self.folder, cf * CFrame.new(0, 0.7, 0), c, legendary and 7.5 or 5, legendary and 1.8 or 1.3)
	Fx.pillar(self.folder, cf * CFrame.new(0, 0.6, 0), c, legendary and 70 or 42, legendary and 7 or 4.6, legendary and 1.3 or 0.9)
	Fx.shockwave(self.folder, cf * CFrame.new(0, 0.75, 0), c, legendary and 20 or 11, 0.6)
	task.delay(0.15, function()
		if self.folder then
			Fx.shockwave(self.folder, cf * CFrame.new(0, 0.75, 0), Color3.new(1, 1, 1), legendary and 14 or 8, 0.5, 0.2)
		end
	end)
	Fx.burst(self.folder, cf.Position + Vector3.new(0, 2, 0), c, legendary and 140 or 60, { speed = NumberRange.new(10, legendary and 34 or 22) })
	Fx.sound("summon", legendary and 0.85 or 1)
	if legendary then
		Fx.sound("thunder", 0.9, 0.5)
		Fx.flash(GOLD, 0.45, 0.6)
		self:shake(1.4)
		for i = 1, 3 do
			task.delay(0.1 * i, function()
				if self.folder then
					local off = Vector3.new(math.random(-4, 4), 0, math.random(-4, 4))
					Fx.lightning(self.folder, cf.Position + off + Vector3.new(0, 45, 0), cf.Position + Vector3.new(0, 1, 0), GOLD, 0.35)
				end
			end)
		end
	else
		self:shake(0.35)
	end
end

-- Phóng to model từ nhỏ xíu lên kích thước thật
local function growIn(m, t)
	local final = m:GetScale()
	m:ScaleTo(final * 0.05)
	local start = os.clock()
	local conn
	conn = RunService.RenderStepped:Connect(function()
		local a = math.clamp((os.clock() - start) / t, 0, 1)
		local e = 1 - (1 - a) ^ 3
		if m.Parent then
			m:ScaleTo(final * (0.05 + 0.95 * e) + (a < 1 and math.sin(a * math.pi) * final * 0.08 or 0))
		end
		if a >= 1 then
			conn:Disconnect()
			if m.Parent then
				m:ScaleTo(final)
			end
		end
	end)
end

local function fadeOut(m, t)
	local start = os.clock()
	local s0 = m:GetScale()
	local conn
	conn = RunService.RenderStepped:Connect(function()
		local a = math.clamp((os.clock() - start) / t, 0, 1)
		if m.Parent then
			m:ScaleTo(s0 * math.max(0.02, 1 - a))
			for _, d in ipairs(m:GetDescendants()) do
				if d:IsA("BasePart") then
					d.Transparency = math.max(d.Transparency, a)
				end
			end
		end
		if a >= 1 then
			conn:Disconnect()
			m:Destroy()
		end
	end)
end

-- ===== Vẽ theo view =====
local function clearGui(sg)
	for _, c in ipairs(sg:GetChildren()) do
		c:Destroy()
	end
end

local function cardOnPad(slot, cardId, faceDown, defPos)
	clearGui(slot.gui)
	if slot.cardPart then
		slot.cardPart:Destroy()
		slot.cardPart = nil
	end
	if not cardId and not faceDown then
		return
	end
	-- Lá bài nằm trên một tấm mỏng riêng; thế Thủ thì xoay tấm 90° trong 3D
	-- (GuiObject.Rotation không được vẽ trong SurfaceGui nên không xoay bằng GUI).
	local padSize = slot.base.Size
	local ch = math.min(padSize.Z, padSize.X * 1.4) * 0.9
	local cw = ch / 1.4
	if defPos then
		-- nằm ngang: chiều dài lá phải vừa bề ngang ô
		ch = math.min(ch, padSize.X * 0.92)
		cw = ch / 1.4
	end
	local p = part({
		Name = "PadCard", Size = Vector3.new(cw, 0.04, ch), Transparency = 1, CanQuery = false, CanTouch = false,
		CFrame = slot.pos * CFrame.new(0, 0.09, 0) * CFrame.Angles(0, defPos and math.rad(90) or 0, 0),
		Parent = slot.base.Parent,
	})
	local sg = Instance.new("SurfaceGui")
	sg.Face = Enum.NormalId.Top
	sg.CanvasSize = Vector2.new(cw * 50, ch * 50)
	sg.LightInfluence = 0.2
	sg.Brightness = 1.4
	sg.Parent = p
	local size = sg.CanvasSize
	local g = faceDown and CardView.back(size) or CardView.create(cardId, { size = size })
	g.AnchorPoint = Vector2.new(0.5, 0.5)
	g.Position = UDim2.fromScale(0.5, 0.5)
	g.Parent = sg
	slot.cardPart = p
end

--[[
	highlights = { me = { monsters = {[i] = Color3}, spells = {...} }, opp = {...} }
	— màu viền nhấp nháy cho ô đang chọn / chọn được làm mục tiêu.
]]
function Board3D:render(view, highlights)
	if not self.active then
		self:build(view)
		-- lần đầu dựng bàn: bỏ qua hiệu ứng cũ (ví dụ "đi trước"), chỉ diễn từ đây
		for _, f in ipairs(view.fx or {}) do
			self.lastSeq = math.max(self.lastSeq, f.seq or 0)
		end
	end
	highlights = highlights or {}

	-- Sự kiện mới từ máy chủ (bỏ những gì đã diễn: render được gọi lại khi chỉ đổi lựa chọn)
	local fx = {}
	for _, f in ipairs(view.fx or {}) do
		if (f.seq or 0) > self.lastSeq then
			table.insert(fx, f)
		end
	end
	if #fx > 0 then
		self.lastSeq = fx[#fx].seq
	end
	local fxRemove = { me = {}, opp = {} }
	local fxAdd = { me = {}, opp = {} }
	local hasAttack = false
	for _, f in ipairs(fx) do
		local side = f.mine and "me" or "opp"
		if f.t == "destroy" or f.t == "tribute" then
			fxRemove[side][f.slot] = true
		elseif f.t == "summon" or f.t == "reveal" then
			fxAdd[side][f.slot] = true
		elseif f.t == "attack" then
			hasAttack = true
		end
	end
	-- giữ tham chiếu quái vật trước khi đổi (để kẻ tấn công vẫn lao lên dù bị phá trong trận)
	local pre = { me = {}, opp = {} }
	local detached = { me = {}, opp = {} }
	for _, sideKey in ipairs({ "me", "opp" }) do
		for i, d in pairs(self.shown[sideKey].monsters) do
			pre[sideKey][i] = d
		end
	end

	for _, sideKey in ipairs({ "me", "opp" }) do
		local side = view[sideKey]
		local isMe = sideKey == "me"
		-- quái vật
		for i, m in ipairs(side.monsters) do
			local slot = self.slots[sideKey].monsters[i]
			local shown = self.shown[sideKey].monsters[i]
			if not slot then
				continue
			end
			-- lá khác, hoặc cùng lá nhưng vừa lật ngửa: thay quái vật hiển thị
			if shown and (not m or shown.uid ~= m.uid or (shown.faceDown or false) ~= (m.faceDown or false)) then
				if fxRemove[sideKey][i] then
					detached[sideKey][i] = shown -- hiệu ứng sẽ phá nó đúng lúc
				else
					self:removeMonster(shown)
				end
				self.shown[sideKey].monsters[i] = nil
				shown = nil
			end
			if m and not shown then
				local pend = self.pendingAdd[sideKey][i]
				if fxAdd[sideKey][i] then
					self.pendingAdd[sideKey][i] = m -- hiện ra khi tới lượt hiệu ứng triệu hồi
				elseif not (pend and pend.uid == m.uid) then
					self.pendingAdd[sideKey][i] = nil
					self.shown[sideKey].monsters[i] = self:addMonster(slot, m, isMe)
				end
			elseif m and shown then
				if shown.position ~= m.position then
					shown.position = m.position
					self:poseMonster(shown, true)
					cardOnPad(slot, m.id, false, m.position == "DEF")
					Fx.sound("card", 1.1, 0.5)
				end
				if m.attacked and not shown.attacked and not hasAttack then
					self:lunge(shown, isMe)
				end
				shown.attacked = m.attacked
			elseif not m then
				self.pendingAdd[sideKey][i] = nil
			end
		end
		-- phép/bẫy
		for i, s in ipairs(side.spells) do
			local slot = self.slots[sideKey].spells[i]
			if not slot then
				continue
			end
			local key = s and (s.hidden and "hidden" or s.uid) or nil
			if slot.key ~= key then
				if key and not slot.key then
					self:burst(slot.pos.Position + Vector3.new(0, 1, 0), slot.color, 20)
					Fx.sound("card")
				end
				slot.key = key
				cardOnPad(slot, s and s.id, s and (s.hidden or false), false)
			end
		end
		-- viền sáng theo trạng thái
		for _, kind in ipairs({ "monsters", "spells" }) do
			for i, slot in ipairs(self.slots[sideKey][kind]) do
				local hc = highlights[sideKey] and highlights[sideKey][kind] and highlights[sideKey][kind][i]
				slot.highlight = hc
				for _, b in ipairs(slot.bars) do
					b.Color = hc or slot.color
				end
			end
		end
	end
	-- chồng Deck / Mộ
	if self.piles then
		for _, sideKey in ipairs({ "me", "opp" }) do
			local side = view[sideKey]
			self:updatePile(self.piles[sideKey].deck, side.deckCount, nil, true)
			self:updatePile(self.piles[sideKey].grave, side.graveCount, side.graveTop, false)
		end
	end
	-- đường giữa đổi màu theo lượt
	if self.midLine then
		self.midLine.Color = view.yourTurn and MINE or THEIRS
	end
	return self:playFx(fx, pre, detached)
end

local function cardDef(id)
	local ok, CardData = pcall(function()
		return require(game:GetService("ReplicatedStorage").CardLegends.CardData)
	end)
	return ok and CardData.get(id) or nil
end

local RED = Color3.fromRGB(255, 70, 60)
local GREEN = Color3.fromRGB(110, 255, 150)
local DARK_FIRE = Color3.fromRGB(150, 60, 255)

-- Vị trí "người chơi" của mỗi bên (đích của đòn đánh trực tiếp, nơi hiện số LP)
function Board3D:heroPos(sideKey)
	return (self.cf * CFrame.new(0, 5, sideKey == "me" and 19 or -23)).Position
end

function Board3D:monsterPos(sideKey, i)
	local slot = self.slots[sideKey].monsters[i]
	return slot and (slot.pos.Position + Vector3.new(0, 3.5, 0)) or self:heroPos(sideKey)
end

function Board3D:camPos()
	return workspace.CurrentCamera.CFrame.Position
end

--- Đòn đánh trúng: cầu lửa nở, sóng lan, hạt tung, chớp trắng, rung.
function Board3D:impact(pos, color, heavy)
	Fx.flare(self.folder, pos, color, heavy and 18 or 12, 0.45)
	Fx.flare(self.folder, pos, Color3.new(1, 1, 1), heavy and 8 or 5, 0.2)
	local ground = self.cf.Rotation + Vector3.new(pos.X, self.cf.Position.Y + 0.8, pos.Z)
	Fx.shockwave(self.folder, ground, color, heavy and 18 or 12, 0.5)
	Fx.burst(self.folder, pos, color, heavy and 120 or 70, { speed = NumberRange.new(16, heavy and 40 or 28), size = 1 })
	Fx.sound("impact", heavy and 0.85 or 1)
	Fx.flash(Color3.new(1, 1, 1), heavy and 0.5 or 0.3, 0.25)
	self:shake(heavy and 1.6 or 0.9)
end

-- Lá bài lớn bay lên từ phía người kích hoạt, xoay rồi vỡ thành ánh sáng
function Board3D:reveal(sideKey, cardId, from, color)
	local base = from or (self.cf * CFrame.new(0, 2, sideKey == "me" and 8 or -8)).Position
	-- lá bài bay về giữa nửa sân của người kích hoạt, ngang tầm mắt camera
	local goal = (self.cf * CFrame.new(0, 9, sideKey == "me" and 3 or -3)).Position
	Fx.cardReveal(self.folder, CFrame.new(base), function()
		return self:camPos()
	end, function(size)
		return CardView.create(cardId, { size = size })
	end, color, 1.1, goal)
	Fx.magicCircle(self.folder, CFrame.new(base.X, self.cf.Position.Y + 0.7, base.Z) * self.cf.Rotation, color, 6, 1.4)
end

--[[
	Diễn lại các sự kiện của một thao tác theo đúng trình tự trên một dòng thời gian
	(tấn công → đạn bay → trúng → phá huỷ → trừ LP...). Trả về số giây tới lúc LP đổi,
	để DuelScreen cập nhật thanh LP đúng khoảnh khắc trúng đòn.
]]
function Board3D:playFx(list, pre, detached)
	local t = 0
	local lpDelay = 0
	local attackT0, attackSide
	local hasTrap = false
	-- chỉ bẫy chặn đòn mới làm đạn dừng giữa đường
	local BLOCKING = { NEGATE_ATTACK_END_BATTLE = true, TRAP_DESTROY_ATTACKER = true, TRAP_REFLECT_HALF = true }
	for _, f in ipairs(list) do
		if f.t == "trap" then
			local d = cardDef(f.id)
			if d and BLOCKING[d.EffectId] then
				hasTrap = true
			end
		end
	end
	local function at(time, fn)
		local function run()
			if self.active and self.folder then
				local ok, err = pcall(fn)
				if not ok then
					warn("[CardLegends] hiệu ứng lỗi: " .. tostring(err))
				end
			end
		end
		if time <= 0.001 then
			run()
		else
			task.delay(time, run)
		end
	end

	for _, f in ipairs(list) do
		local side = f.mine and "me" or "opp"
		local other = f.mine and "opp" or "me"
		local color = f.mine and MINE or THEIRS
		if f.t == "turn" then
			at(t, function()
				Fx.banner(f.mine and "LƯỢT CỦA BẠN" or "LƯỢT ĐỐI THỦ", f.mine and MINE or THEIRS, nil, 0.5)
				if self.midLine then
					local mid = self.midLine
					local s0 = mid.Size
					mid.Size = Vector3.new(s0.X, 0.3, 1.6)
					tween(mid, 0.6, { Size = s0 })
				end
			end)
		elseif f.t == "summon" or f.t == "reveal" then
			local legendary = f.rare == "Legendary"
			if f.flip or f.t == "reveal" then
				at(t, function()
					local def = cardDef(f.id)
					Fx.sound("card", 0.9)
					if f.flip then
						Fx.banner("LẬT!", GOLD, def and def.Name or nil, 0.5)
					end
				end)
				t += 0.25
			end
			at(t, function()
				local m = self.pendingAdd[side][f.slot]
				local slot = self.slots[side].monsters[f.slot]
				if m and slot and not self.shown[side].monsters[f.slot] then
					self.pendingAdd[side][f.slot] = nil
					self.shown[side].monsters[f.slot] = self:addMonster(slot, m, side == "me")
				end
			end)
			t += legendary and 1.0 or 0.55
		elseif f.t == "tribute" then
			local d = detached[side][f.slot]
			detached[side][f.slot] = nil
			at(t, function()
				if d then
					self:removeMonster(d, "tribute")
				end
			end)
			t += 0.75
		elseif f.t == "spell" then
			at(t, function()
				local def = cardDef(f.id)
				local isMonster = def and def.Type == "Monster"
				local sub = isMonster and (f.mine and "Hiệu ứng quái vật của bạn" or "Hiệu ứng quái vật đối thủ")
					or (f.mine and "Bạn kích hoạt Phép" or "Đối thủ kích hoạt Phép")
				Fx.sound("spell")
				Fx.banner(def and def.Name or "Phép", isMonster and GOLD or Color3.fromRGB(120, 255, 200), sub, 0.6)
				self:reveal(side, f.id, nil, isMonster and GOLD or Color3.fromRGB(80, 230, 170))
			end)
			t += 1.05
			if f.target then
				local tSide = f.targetMine and "me" or "opp"
				at(t - 0.2, function()
					local p = self:monsterPos(tSide, f.target)
					Fx.sound("thunder")
					for i = 1, 3 do
						task.delay((i - 1) * 0.08, function()
							if self.folder then
								Fx.lightning(self.folder, p + Vector3.new(math.random(-6, 6), 50, math.random(-6, 6)), p, Color3.fromRGB(170, 200, 255), 0.4)
							end
						end)
					end
					Fx.flash(Color3.fromRGB(200, 220, 255), 0.55, 0.3)
					self:shake(1.2)
				end)
			end
		elseif f.t == "equip" then
			at(t, function()
				Fx.sound("spell", 1.15)
				local p = self:monsterPos(side, f.target)
				self:reveal(side, f.id, nil, GOLD)
				task.delay(0.8, function()
					if not self.folder then
						return
					end
					Fx.lightning(self.folder, p + Vector3.new(0, 40, 0), p, GOLD, 0.35)
					Fx.pillar(self.folder, CFrame.new(p.X, self.cf.Position.Y + 0.6, p.Z), GOLD, 30, 6, 0.8)
					Fx.burst(self.folder, p, GOLD, 70, { accel = Vector3.new(0, 20, 0) })
					Fx.floatText(self.folder, p + Vector3.new(0, 4, 0), "+" .. tostring(f.amount or 0) .. " ATK", GOLD, 0.8)
					Fx.sound("charge", 1.1)
				end)
			end)
			t += 1.3
		elseif f.t == "set" then
			at(t, function()
				Fx.sound("card")
				local slot = self.slots[side].spells[f.slot]
				if slot then
					Fx.shockwave(self.folder, slot.pos * CFrame.new(0, 0.7, 0), color, 5, 0.4, 0.2)
				end
			end)
		elseif f.t == "attack" then
			local atk = pre[side][f.slot]
			attackT0, attackSide = t, side
			local from = self:monsterPos(side, f.slot) + Vector3.new(0, 1, 0)
			local to = f.target and self:monsterPos(other, f.target) or self:heroPos(other)
			local direct = f.target == nil
			if hasTrap then
				to = from:Lerp(to, 0.55) -- trúng lá chắn của bẫy giữa đường
			end
			at(t, function()
				if atk and atk.model and atk.model.Parent then
					self:lunge(atk, side == "me")
				end
				Fx.sound("whoosh")
				Fx.flare(self.folder, from, color, 6, 0.35)
				Fx.magicCircle(self.folder, CFrame.new(from.X, self.cf.Position.Y + 0.75, from.Z) * self.cf.Rotation, color, 4.5, 0.9, 400)
			end)
			at(t + 0.28, function()
				Fx.projectile(self.folder, from + Vector3.new(0, 1.5, 0), to, color, 0.36, function(p)
					if hasTrap then
						Fx.flare(self.folder, p, RED, 10, 0.35)
						Fx.burst(self.folder, p, RED, 60, { speed = NumberRange.new(10, 24) })
						Fx.sound("block")
						self:shake(0.6)
					else
						self:impact(p, color, direct)
					end
				end)
			end)
			t += 0.66
		elseif f.t == "trap" and not (cardDef(f.id) and BLOCKING[cardDef(f.id).EffectId]) then
			-- bẫy không chặn đòn: Hố Chông (sét đánh quái vừa triệu hồi), Núi Lửa (đốt LP)
			local slot = self.slots[side].spells[f.slot]
			at(t + 0.05, function()
				local def = cardDef(f.id)
				Fx.sound("block", 0.8)
				Fx.banner(def and def.Name or "Bẫy", Color3.fromRGB(255, 110, 110), f.mine and "Bẫy của bạn bật lên!" or "Bẫy của đối thủ bật lên!", 0.7)
				self:reveal(side, f.id, slot and slot.pos.Position + Vector3.new(0, 1, 0), RED)
				if f.target then
					local p = self:monsterPos(f.targetMine and "me" or "opp", f.target)
					task.delay(0.7, function()
						if self.folder then
							Fx.lightning(self.folder, p + Vector3.new(0, 45, 0), p, RED, 0.4)
							Fx.flare(self.folder, p, RED, 12, 0.4)
							self:shake(1)
						end
					end)
				end
			end)
			t += 1.0
		elseif f.t == "trap" then
			local slot = self.slots[side].spells[f.slot]
			at((attackT0 or t) + 0.05, function()
				local def = cardDef(f.id)
				Fx.sound("block", 0.8)
				Fx.banner(def and def.Name or "Bẫy", Color3.fromRGB(255, 110, 110), f.mine and "Bẫy của bạn bật lên!" or "Bẫy của đối thủ bật lên!", 0.7)
				self:reveal(side, f.id, slot and slot.pos.Position + Vector3.new(0, 1, 0), RED)
				-- lá chắn lục giác đỏ chắn ngang phía bên bị đánh
				local wallCf = self.cf * CFrame.new(0, 5, side == "me" and 1.5 or -1.5)
				local wall = Fx.part({
					Size = Vector3.new(34, 0.2, 10), CFrame = wallCf * CFrame.Angles(math.rad(90), 0, 0),
					Material = Enum.Material.ForceField, Color = RED, Transparency = 0, Parent = self.folder,
				})
				local edge = Fx.part({
					Size = Vector3.new(34, 0.25, 0.25), CFrame = wallCf * CFrame.new(0, 5, 0),
					Material = Enum.Material.Neon, Color = RED, Parent = self.folder,
				})
				tween(wall, 1.2, { Transparency = 1 }, Enum.EasingStyle.Quad, Enum.EasingDirection.In)
				tween(edge, 1.2, { Transparency = 1 })
				task.delay(1.3, function()
					wall:Destroy()
					edge:Destroy()
				end)
			end)
			t = math.max(t, (attackT0 or 0) + 0.9)
		elseif f.t == "destroy" then
			local d = detached[side][f.slot]
			detached[side][f.slot] = nil
			at(t, function()
				if d then
					self:removeMonster(d, "destroy")
				end
			end)
			t += 0.15
		elseif f.t == "damage" then
			local amount = f.amount or 0
			at(t, function()
				local p = self:heroPos(side)
				local big = amount >= 1500
				Fx.floatText(self.folder, p + Vector3.new(0, 2, 0), "-" .. amount, RED, big and 1.35 or 1)
				Fx.burst(self.folder, p, RED, big and 80 or 40, { speed = NumberRange.new(8, 20) })
				if side == "me" then
					Fx.flash(RED, big and 0.5 or 0.3, 0.45)
				end
				self:shake(math.clamp(amount / 1500, 0.4, 2))
			end)
			lpDelay = math.max(lpDelay, t)
			t += 0.2
		elseif f.t == "heal" then
			at(t, function()
				local p = self:heroPos(side)
				Fx.pillar(self.folder, CFrame.new(p.X, self.cf.Position.Y + 0.6, p.Z), GREEN, 26, 5, 0.9)
				Fx.burst(self.folder, p, GREEN, 60, { accel = Vector3.new(0, 18, 0), speed = NumberRange.new(2, 8), life = NumberRange.new(0.8, 1.4) })
				Fx.floatText(self.folder, p + Vector3.new(0, 2, 0), "+" .. tostring(f.amount or 0), GREEN, 1)
				Fx.sound("heal")
			end)
			lpDelay = math.max(lpDelay, t)
			t += 0.35
		elseif f.t == "burn" then
			at(t, function()
				local from = self:heroPos(side) + Vector3.new(0, 4, side == "me" and -8 or 8)
				local to = self:heroPos(other)
				Fx.sound("whoosh", 0.7)
				Fx.projectile(self.folder, from, to, DARK_FIRE, 0.45, function(p)
					Fx.blaze(self.folder, p - Vector3.new(0, 3, 0), DARK_FIRE, 0.7)
					Fx.flare(self.folder, p, DARK_FIRE, 14, 0.4)
					Fx.sound("explode", 0.8)
				end, 2.6)
			end)
			t += 0.5
		elseif f.t == "destroyST" then
			at(t, function()
				local slot = self.slots[side].spells[f.slot]
				if slot then
					local p = slot.pos.Position + Vector3.new(0, 1, 0)
					Fx.shatter(self.folder, p, slot.color, 12, 16)
					Fx.flare(self.folder, p, Color3.fromRGB(255, 160, 90), 8, 0.35)
					Fx.sound("shatter")
				end
			end)
			t += 0.25
		elseif f.t == "block" then
			at(t, function()
				local p = f.slot and self:monsterPos(side, f.slot) or self:heroPos(side)
				Fx.flare(self.folder, p, Color3.fromRGB(160, 200, 255), 10, 0.3)
				Fx.sound("block")
			end)
		elseif f.t == "win" then
			at(t + 0.4, function()
				if f.mine then
					Fx.sound("win")
				end
				Fx.flash(f.mine and GOLD or RED, 0.5, 0.8)
				Fx.banner(f.mine and "CHIẾN THẮNG!" or "THẤT BẠI", f.mine and GOLD or RED, nil, 1.6)
				for i = 1, 12 do
					task.delay(i * 0.15, function()
						if not self.folder then
							return
						end
						local p = (self.cf * CFrame.new(math.random(-14, 14), math.random(10, 22), math.random(-16, 16))).Position
						local c = Color3.fromHSV(math.random(), 0.7, 1)
						Fx.flare(self.folder, p, c, 6, 0.5)
						Fx.burst(self.folder, p, c, 60, { speed = NumberRange.new(10, 22), accel = Vector3.new(0, -14, 0), drag = 1.5 })
					end)
				end
			end)
		end
	end

	-- an toàn: thứ gì bị tách mà không có sự kiện phá huỷ thì dọn theo kiểu thường
	for _, sideKey in ipairs({ "me", "opp" }) do
		for i, d in pairs(detached[sideKey]) do
			detached[sideKey][i] = nil
			at(t, function()
				self:removeMonster(d, "destroy")
			end)
		end
	end
	return lpDelay
end

function Board3D:addMonster(slot, m, isMe)
	local d = { uid = m.uid, id = m.id, position = m.position, attacked = m.attacked, slot = slot, isMe = isMe, faceDown = m.faceDown or false }
	if m.faceDown then
		-- quái vật úp: chỉ có lá bài nằm ngang mặt sau, không có model
		cardOnPad(slot, nil, true, true)
		Fx.shockwave(self.folder, slot.pos * CFrame.new(0, 0.7, 0), slot.color, 7, 0.4, 0.2)
		Fx.sound("card")
		return d
	end
	cardOnPad(slot, m.id, false, m.position == "DEF")
	local legendary = false
	local ok, CardData = pcall(function()
		return require(game:GetService("ReplicatedStorage").CardLegends.CardData)
	end)
	if ok then
		local c = CardData.get(m.id)
		legendary = c and c.Rarity == "Legendary"
	end
	d.extras = pedestal(self.folder, slot.pos, slot.color)
	local tint
	d.model, tint = makeMonster(m.id, legendary)
	if tint then
		-- model dùng chung: nhuộm màu riêng của thẻ bằng Highlight (kèm viền sáng)
		local hl = Instance.new("Highlight")
		hl.FillColor = tint
		hl.FillTransparency = 0.55
		hl.OutlineColor = tint:Lerp(Color3.new(1, 1, 1), 0.4)
		hl.OutlineTransparency = 0.35
		hl.DepthMode = Enum.HighlightDepthMode.Occluded
		hl.Parent = d.model
	end
	d.model.Parent = self.folder
	self:poseMonster(d, false)
	growIn(d.model, legendary and 0.9 or 0.55)
	self:summonFx(slot.pos, slot.color, legendary)
	return d
end

-- Đặt model đứng trên bệ, quay về phía đối thủ; thế Thủ quay ngang
function Board3D:poseMonster(d, animate)
	local face = d.isMe and 0 or 180
	if d.position == "DEF" then
		face += 90
	end
	d.base = d.slot.pos * CFrame.new(0, 1.05, 0) * CFrame.Angles(0, math.rad(face), 0)
	d.bob = math.random() * 6
	if animate then
		self:burst(d.slot.pos.Position + Vector3.new(0, 2, 0), Color3.fromRGB(200, 220, 255), 15)
	end
	if d.model then
		d.model:PivotTo(d.base)
	end
end

function Board3D:removeMonster(d, how)
	if not d.model and d.slot and how then
		-- lá úp bị phá / hiến tế: lá bài vỡ thành mảnh sáng
		local pos = d.slot.pos.Position + Vector3.new(0, 1, 0)
		Fx.shatter(self.folder, pos, d.slot.color, 14, 14)
		Fx.burst(self.folder, pos, Color3.fromRGB(220, 200, 255), 40)
		Fx.sound(how == "destroy" and "shatter" or "charge", 1.1)
	end
	if d.model then
		local pos = d.model:GetPivot().Position + Vector3.new(0, 3, 0)
		d.removing = true
		if how == "destroy" then
			-- nổ tung: chớp, vỡ vụn, lửa khói, rung mạnh
			Fx.flare(self.folder, pos, Color3.fromRGB(255, 140, 60), 14, 0.5)
			Fx.shatter(self.folder, pos, d.slot and d.slot.color or THEIRS, 26, 26)
			Fx.blaze(self.folder, pos - Vector3.new(0, 2.5, 0), Color3.fromRGB(255, 110, 40), 0.6)
			Fx.burst(self.folder, pos, Color3.fromRGB(255, 170, 80), 90, { speed = NumberRange.new(14, 34), size = 1.1 })
			Fx.shockwave(self.folder, d.slot.pos * CFrame.new(0, 0.8, 0), Color3.fromRGB(255, 150, 70), 13, 0.5)
			Fx.sound("explode")
			Fx.sound("shatter", 1.1, 0.4)
			self:shake(0.9)
			fadeOut(d.model, 0.22)
		elseif how == "tribute" then
			-- linh hồn bay lên thành ánh sáng
			Fx.pillar(self.folder, d.slot.pos * CFrame.new(0, 0.6, 0), Color3.fromRGB(220, 200, 255), 50, 3, 0.9)
			Fx.burst(self.folder, pos, Color3.fromRGB(200, 180, 255), 60, { accel = Vector3.new(0, 30, 0), speed = NumberRange.new(2, 6), life = NumberRange.new(0.8, 1.4) })
			Fx.sound("charge", 1.2)
			local m, base = d.model, d.model:GetPivot()
			Fx.over(0.7, function(a)
				if m.Parent then
					m:PivotTo(base + Vector3.new(0, a * a * 14, 0))
					for _, p in ipairs(m:GetDescendants()) do
						if p:IsA("BasePart") then
							p.Transparency = math.max(p.Transparency, a)
						end
					end
				end
			end, function()
				m:Destroy()
			end)
		else
			self:burst(pos, Color3.fromRGB(255, 160, 90), 60)
			fadeOut(d.model, 0.5)
		end
	end
	for _, e in ipairs(d.extras or {}) do
		tween(e, 0.4, { Transparency = 1 })
		task.delay(0.5, function()
			e:Destroy()
		end)
	end
	if d.slot then
		cardOnPad(d.slot, nil)
	end
end

-- Lao lên tấn công rồi lùi về
function Board3D:lunge(d, isMe)
	if not d.model then
		return
	end
	d.lunging = true
	local fwd = self.cf:VectorToWorldSpace(Vector3.new(0, 0, isMe and -1 or 1))
	local start = os.clock()
	local conn
	conn = RunService.RenderStepped:Connect(function()
		local a = math.clamp((os.clock() - start) / 0.55, 0, 1)
		local k = math.sin(a * math.pi) * 9
		if d.model.Parent then
			d.model:PivotTo(d.base + fwd * k + Vector3.new(0, math.sin(a * math.pi) * 2, 0))
		end
		if a >= 1 then
			conn:Disconnect()
			d.lunging = false
			self:burst(d.base.Position + fwd * 9 + Vector3.new(0, 3, 0), Color3.fromRGB(255, 230, 160), 35)
		end
	end)
end

function Board3D:animate(dt)
	self.t += dt
	local cam = workspace.CurrentCamera
	if self.camBase and self.camReadyAt and os.clock() > self.camReadyAt then
		-- script camera mặc định của Roblox đôi khi giành lại camera: giữ góc nhìn bàn đấu
		if cam.CameraType ~= Enum.CameraType.Scriptable then
			cam.CameraType = Enum.CameraType.Scriptable
			cam.FieldOfView = 44
			cam.CFrame = self.camBase
		end
		if self.shakeAmp > 0.01 then
			local a = self.shakeAmp
			cam.CFrame = self.camBase
				* CFrame.new((math.random() - 0.5) * a, (math.random() - 0.5) * a, 0)
				* CFrame.Angles(0, 0, (math.random() - 0.5) * a * 0.03)
			self.shakeAmp = math.max(0, a - dt * 3.2)
			self.wasShaking = true
		elseif self.wasShaking then
			cam.CFrame = self.camBase
			self.wasShaking = false
		end
	end
	if self.sigil and self.sigil.part.Parent then
		self.sigil.part.CFrame = self.sigil.base * CFrame.Angles(0, self.t * 0.12, 0)
	end
	local pulse = (math.sin(self.t * 5) + 1) / 2
	for _, sideKey in ipairs({ "me", "opp" }) do
		for _, kind in ipairs({ "monsters", "spells" }) do
			for _, slot in ipairs(self.slots[sideKey][kind]) do
				local tr = slot.highlight and (0.05 + pulse * 0.3) or 0.35
				for _, b in ipairs(slot.bars) do
					b.Transparency = tr
				end
			end
		end
		for _, d in pairs(self.shown[sideKey].monsters) do
			if d and d.model and d.model.Parent and not d.lunging and not d.removing then
				-- nhấp nhô nhẹ cho có sức sống
				d.model:PivotTo(d.base * CFrame.new(0, math.sin(self.t * 1.6 + d.bob) * 0.15 + 0.15, 0))
			end
		end
	end
end

function Board3D:destroy()
	self.active = false
	for _, g in ipairs(self.hiddenSigns or {}) do
		if g.Parent then
			g.Enabled = true
		end
	end
	self.hiddenSigns = nil
	if self.inputConn then
		self.inputConn:Disconnect()
		self.inputConn = nil
	end
	if self.heartbeat then
		self.heartbeat:Disconnect()
		self.heartbeat = nil
	end
	if self.folder then
		self.folder:Destroy()
		self.folder = nil
	end
	self.slots = { me = { monsters = {}, spells = {} }, opp = { monsters = {}, spells = {} } }
	self.shown = { me = { monsters = {}, spells = {} }, opp = { monsters = {}, spells = {} } }
end

--- Kết thúc trận: dọn bàn, trả camera và vị trí nhân vật.
function Board3D:close()
	self:destroy()
	self:restoreCamera()
end

return Board3D
