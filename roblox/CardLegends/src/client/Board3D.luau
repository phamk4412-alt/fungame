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

local Board3D = {}
Board3D.__index = Board3D

local MINE = Color3.fromRGB(96, 190, 255)
local THEIRS = Color3.fromRGB(255, 120, 72)
local GOLD = Color3.fromRGB(255, 206, 92)

local MON = Vector3.new(7, 0, 9.6) -- kích thước ô quái vật (X, Z)
local SPL = Vector3.new(5, 0, 6.8) -- ô phép/bẫy
local MODEL_H = 7 -- chiều cao quái vật trên bàn (Huyền thoại cao hơn)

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
	local folder = Instance.new("Folder")
	folder.Name = "CardLegendsBoard"
	folder.Parent = workspace
	self.folder = folder

	-- Mặt bàn đá tối viền vàng
	part({
		Name = "Table", Size = Vector3.new(36, 0.5, 42), CFrame = cf * CFrame.new(0, 0.25, 0),
		Material = Enum.Material.Slate, Color = Color3.fromRGB(34, 36, 44), Parent = folder,
	})
	for _, x in ipairs({ -18.2, 18.2 }) do
		part({
			Size = Vector3.new(0.4, 0.62, 42.4), CFrame = cf * CFrame.new(x, 0.3, 0),
			Material = Enum.Material.SmoothPlastic, Color = Color3.fromRGB(176, 140, 72), Reflectance = 0.1, Parent = folder,
		})
	end
	for _, z in ipairs({ -21.2, 21.2 }) do
		part({
			Size = Vector3.new(36.8, 0.62, 0.4), CFrame = cf * CFrame.new(0, 0.3, z),
			Material = Enum.Material.SmoothPlastic, Color = Color3.fromRGB(176, 140, 72), Reflectance = 0.1, Parent = folder,
		})
	end
	-- Đường sáng chia đôi bàn
	local mid = part({
		Name = "MidLine", Size = Vector3.new(34, 0.06, 0.25), CFrame = cf * CFrame.new(0, 0.53, 0),
		Material = Enum.Material.Neon, Color = Color3.fromRGB(200, 220, 255), Transparency = 0.2, Parent = folder,
	})
	self.midLine = mid

	local function pad(sideKey, kind, i, size, z)
		local x = (i - 2) * (kind == "monsters" and 9.5 or 9.5)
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

	self.active = true
	self:bindInput()
	self:bindCamera(center, dir)
	self.heartbeat = RunService.RenderStepped:Connect(function(dt)
		self:animate(dt)
	end)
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
		local stand = center + dir * 27 + Vector3.new(0, 3, 0)
		root.CFrame = CFrame.lookAt(stand, Vector3.new(center.X, stand.Y, center.Z))
	end
	cam.CameraType = Enum.CameraType.Scriptable
	local target = CFrame.lookAt(center + dir * 26 + Vector3.new(0, 31, 0), center - dir * 1.5)
	cam.FieldOfView = 46
	tween(cam, 1.1, { CFrame = target }, Enum.EasingStyle.Sine)
end

function Board3D:restoreCamera()
	local cam = workspace.CurrentCamera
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
	local src = CardView.model(cardId)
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
	return m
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

function Board3D:summonFx(cf, color)
	-- cột sáng + vòng sóng lan
	local beam = part({
		Shape = Enum.PartType.Cylinder, Size = Vector3.new(30, 5, 5),
		CFrame = cf * CFrame.new(0, 15, 0) * CFrame.Angles(0, 0, math.rad(90)),
		Material = Enum.Material.Neon, Color = color, Transparency = 0.2, Parent = self.folder,
	})
	tween(beam, 0.7, { Transparency = 1, Size = Vector3.new(30, 0.4, 0.4) })
	local wave = part({
		Shape = Enum.PartType.Cylinder, Size = Vector3.new(0.1, 2, 2),
		CFrame = cf * CFrame.new(0, 0.8, 0) * CFrame.Angles(0, 0, math.rad(90)),
		Material = Enum.Material.Neon, Color = color, Transparency = 0.1, Parent = self.folder,
	})
	tween(wave, 0.6, { Transparency = 1, Size = Vector3.new(0.1, 16, 16) })
	self:burst(cf.Position + Vector3.new(0, 2, 0), color, 50)
	task.delay(0.8, function()
		beam:Destroy()
		wave:Destroy()
	end)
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
	if not cardId and not faceDown then
		return
	end
	local canvas = slot.gui.CanvasSize
	-- lá dọc (thế Công / bài úp) hoặc nằm ngang (thế Thủ)
	local long = (defPos and canvas.X or canvas.Y) * 0.92
	local short = (defPos and canvas.Y or canvas.X) * 0.92
	local ch = math.min(long, short * 1.4)
	local cw = ch / 1.4
	local size = Vector2.new(cw, ch)
	local g = faceDown and CardView.back(size) or CardView.create(cardId, { size = size })
	g.AnchorPoint = Vector2.new(0.5, 0.5)
	g.Position = UDim2.fromScale(0.5, 0.5)
	g.Rotation = defPos and 90 or 0
	g.Parent = slot.gui
end

--[[
	highlights = { me = { monsters = {[i] = Color3}, spells = {...} }, opp = {...} }
	— màu viền nhấp nháy cho ô đang chọn / chọn được làm mục tiêu.
]]
function Board3D:render(view, highlights)
	if not self.active then
		self:build(view)
	end
	highlights = highlights or {}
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
			if m and (not shown or shown.uid ~= m.uid) then
				if shown then
					self:removeMonster(shown)
				end
				self.shown[sideKey].monsters[i] = self:addMonster(slot, m, isMe)
			elseif not m and shown then
				self:removeMonster(shown)
				self.shown[sideKey].monsters[i] = nil
			elseif m and shown then
				if shown.position ~= m.position then
					shown.position = m.position
					self:poseMonster(shown, true)
					cardOnPad(slot, m.id, false, m.position == "DEF")
				end
				if m.attacked and not shown.attacked then
					self:lunge(shown, isMe)
				end
				shown.attacked = m.attacked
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
	-- đường giữa đổi màu theo lượt
	if self.midLine then
		self.midLine.Color = view.yourTurn and MINE or THEIRS
	end
end

function Board3D:addMonster(slot, m, isMe)
	local d = { uid = m.uid, id = m.id, position = m.position, attacked = m.attacked, slot = slot, isMe = isMe }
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
	d.model = makeMonster(m.id, legendary)
	d.model.Parent = self.folder
	self:poseMonster(d, false)
	growIn(d.model, 0.55)
	self:summonFx(slot.pos, slot.color)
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

function Board3D:removeMonster(d)
	if d.model then
		self:burst(d.model:GetPivot().Position + Vector3.new(0, 3, 0), Color3.fromRGB(255, 160, 90), 60)
		d.removing = true
		fadeOut(d.model, 0.5)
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
