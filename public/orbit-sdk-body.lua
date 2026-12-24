-- Orbit SDK: чат как сервис для своих скриптов.
-- Своя гуишка не обязательна: подключаете этот файл и рисуете как хотите.
--
--   local Orbit = loadstring(game:HttpGet("__ORBIT_SDK__"))()
--   local chat = Orbit.connect()
--   chat:OnMessage(function(message) print(message.name, message.text) end)
--   chat:Start()
--   chat:Send("привет")
--
-- Документация и список методов: __ORBIT_ORIGIN__/docs

local players = game:GetService("Players")
local local_player = players and players.LocalPlayer
local http = game:GetService("HttpService")
local request_function = (syn and syn.request) or http_request or request
local server_url = "__ORBIT_ORIGIN____ORBIT_BASE__/chat"
local user_id = local_player and tostring(local_player.UserId) or "0"
local space = "__ORBIT_SPACE__"
local auth_file = "Orbit/sdk" .. (space ~= "" and space or "main") .. ".json"

local function decode(body)
    local ok, data = pcall(http.JSONDecode, http, body)
    return ok and type(data) == "table" and data or nil
end

local function load_tokens()
    if not (isfile and readfile and isfile(auth_file)) then return {} end
    local ok, raw = pcall(readfile, auth_file)
    return ok and decode(raw) or {}
end

local tokens = load_tokens()

local function store_token(token)
    tokens[user_id] = token
    if not (writefile and makefolder) then return end
    if isfolder and not isfolder("Orbit") then makefolder("Orbit") end
    pcall(writefile, auth_file, http:JSONEncode(tokens))
end

local function use_space(id)
    if id == nil or id == "" then return end
    space = tostring(id)
    server_url = "__ORBIT_ORIGIN__/api/" .. space .. "/chat"
    auth_file = "Orbit/sdk" .. space .. ".json"
    tokens = load_tokens()
end

--@ORBIT_BLOCK@

local Orbit = {}
Orbit.__index = Orbit
Orbit.Version = "1.0"

local function wrap(data)
    if data and data.ok then return data end
    if data and data.auth == "key" then return nil, "нужен ключ доступа", data end
    if data and data.auth == "claimed" then return nil, "аккаунт привязан к другому устройству", data end
    return nil, (data and data.error) or "сервер недоступен", data
end

function Orbit.connect(options)
    local self = setmetatable({
        room = "global",
        interval = 4,
        listeners = {},
        rows = {},
        running = false,
        admin = false,
        last = {},
        version = Orbit.Version,
    }, Orbit)
    options = options or {}
    if options.space then use_space(options.space) end
    if options.room then self.room = options.room end
    if options.interval then self.interval = tonumber(options.interval) or 4 end
    if options.url then server_url = tostring(options.url) end
    if options.key then
        local ok, error = self:Login(options.key)
        self.key_error = error
    end
    return self
end

function Orbit:Call(path, query, body)
    return wrap(call(path, query, body))
end

function Orbit:Login(key)
    local data, error = self:Call("auth/key", nil, { key = key })
    if not data then return nil, error end
    store_token(data.token)
    return true
end

function Orbit:Register()
    local data, error = self:Call("auth/register", nil, {})
    if not data then return nil, error end
    store_token(data.token)
    return true
end

function Orbit:Ready()
    return tokens[user_id] ~= nil
end

function Orbit:Send(text, room)
    return self:Call("send", { room = room or self.room }, { text = tostring(text or "") })
end

function Orbit:SendImage(link, room)
    local image, error = self:Call("upload", { room = room or self.room }, { url = tostring(link) })
    if not image then return nil, error end
    return self:Call("send", { room = room or self.room }, { text = "", image = image.id })
end

function Orbit:Delete(id)
    return self:Call("delete", nil, { id = id })
end

function Orbit:React(id, emoji)
    return self:Call("react", nil, { id = id, emoji = emoji })
end

function Orbit:Edit(id, text)
    return self:Call("edit", nil, { id = id, text = text })
end

function Orbit:Poll(room)
    local data, error = self:Call("poll", { room = room or self.room, after = self.last[room or self.room] })
    if not data then return nil, error end
    if data.last then self.last[room or self.room] = data.last end
    self.admin = data.admin and true or self.admin
    return data
end

function Orbit:Players(query)
    local data, error = self:Call("users", query, nil)
    if not data then return nil, error end
    return data.users or {}
end

function Orbit:Friends()
    local data, error = self:Call("friends", nil, nil)
    if not data then return nil, error end
    return data
end

function Orbit:Search(term)
    local data, error = self:Call("searchall", { q = tostring(term or "") }, nil)
    if not data then return nil, error end
    return data.results or {}, data
end

function Orbit:Mute(uid, minutes)
    return self:Call("admin/mute", nil, { uid = tonumber(uid), minutes = math.floor(tonumber(minutes) or 0) })
end

function Orbit:Unmute(uid)
    return self:Call("admin/unmute", nil, { uid = tonumber(uid) })
end

function Orbit:Ban(uid, minutes)
    return self:Call("admin/ban", nil, { uid = tonumber(uid), minutes = math.floor(tonumber(minutes) or 0) })
end

function Orbit:Unban(uid)
    return self:Call("admin/unban", nil, { uid = tonumber(uid) })
end

function Orbit:Purge(uid)
    return self:Call("admin/purge", nil, { uid = tonumber(uid) })
end

function Orbit:RemoveMessage(id)
    return self:Call("delete", nil, { id = id })
end

function Orbit:IsAdmin()
    return self.admin
end

function Orbit:OnMessage(callback)
    table.insert(self.listeners, callback)
    return #self.listeners
end

function Orbit:OffMessage(callback)
    for index, listener in self.listeners do
        if listener == callback then table.remove(self.listeners, index) return end
    end
end

function Orbit:Step()
    local data, error = self:Poll()
    if not data then return nil, error end
    for _, entry in data.messages or {} do
        if entry.type == "msg" and self.rows[entry.id] == nil then
            self.rows[entry.id] = true
            for _, listener in self.listeners do
                local ok, problem = pcall(listener, entry, data)
                if not ok and warn then warn("Orbit SDK: обработчик упал — " .. tostring(problem)) end
            end
        end
    end
    return data
end

function Orbit:Start(interval)
    if self.running then return end
    self.running = true
    local delay_time = tonumber(interval) or self.interval
    task.spawn(function()
        while self.running and (not local_player or local_player.Parent) do
            self:Step()
            task.wait(delay_time)
        end
        self.running = false
    end)
end

function Orbit:Stop()
    self.running = false
end

function Orbit:Destroy()
    self:Stop()
    self.listeners = {}
end

Orbit.upgrade = upgrade_shield
Orbit.shielded = function() return shield_secret(tokens[user_id]) ~= nil end
Orbit.tamper = shield_flags

return Orbit
