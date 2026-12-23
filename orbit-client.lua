local http = game:GetService("HttpService")
local player = game:GetService("Players").LocalPlayer
local request_function = (syn and syn.request) or http_request or request
local endpoint = "https://project-monterey.vercel.app/api/messages"
local library_url = "https://raw.githubusercontent.com/jaylensotufffff/aether-ui-release-v1.00/5b814b60a99ba5577690ceb307fcec99f0f40471/library.lua"

local loaded, source = pcall(function() return game:HttpGet(library_url) end)
if not loaded or type(source) ~= "string" then
    warn("Orbit: не удалось загрузить Aether UI")
    return
end

local compiled, library_loader = pcall(loadstring, source)
if not compiled or type(library_loader) ~= "function" then
    warn("Orbit: не удалось открыть Aether UI")
    return
end

local started, library = pcall(library_loader)
if not started or type(library) ~= "table" then
    warn("Orbit: ошибка запуска Aether UI")
    return
end

local window = library:CreateWindow({
    Title = "Orbit",
    Subtitle = "Общий чат",
    Icon = "message-circle",
    Folder = "Orbit",
    EnvKey = "__OrbitUI",
    Chat = false,
    ESPPreview = false,
    Watermark = false,
    KeybindList = false,
})

local tab = window:AddTab("Общий чат", "message-circle")
local conversation = tab:AddLeftGroupbox("Переписка", { Icon = "messages-square" })
local composer = tab:AddRightGroupbox("Новое сообщение", { Icon = "send" })
local status = conversation:AddLabel("Подключение...")
local history = conversation:AddParagraph("Последние сообщения", "Загрузка...")
composer:AddParagraph("Публичный чат", "Сообщения и данные подключения (IP, страна, устройство, имя и ID) хранятся до трёх дней. Не отправляйте личные данные.")
local input = composer:AddInput("__OrbitMessage", { Text = "Сообщение", Placeholder = "Написать сообщение...", MaxLength = 2000, IgnoreConfig = true })
local last_response = ""
local sending = false
local access_key = composer:AddInput("__OrbitAccessKey", { Text = "Ключ доступа", Placeholder = "Получи ключ у администратора", MaxLength = 256, IgnoreConfig = true })

local function refresh_messages()
    if not request_function then
        status:SetText("HTTP-запросы не поддерживаются")
        return
    end

    if access_key.Value == "" then
        status:SetText("Введите ключ доступа")
        return
    end

    local success, response = pcall(request_function, { Url = endpoint .. "?playerId=" .. tostring(player.UserId) .. "&name=" .. http:UrlEncode(player.DisplayName), Method = "GET", Headers = { ["X-Orbit-Key"] = access_key.Value } })
    if not success or not response or response.StatusCode ~= 200 then
        status:SetText(response and response.StatusCode == 401 and "Неверный ключ доступа" or response and response.StatusCode == 403 and "Доступ заблокирован" or "Не удалось подключиться к чату")
        return
    end

    local decoded, data = pcall(function() return http:JSONDecode(response.Body) end)
    if not decoded or type(data) ~= "table" or type(data.messages) ~= "table" then
        status:SetText("Некорректный ответ сервера")
        return
    end

    status:SetText("На связи · последние 30 сообщений")
    if response.Body == last_response then return end
    last_response = response.Body

    local lines = {}
    for index = math.max(1, #data.messages - 29), #data.messages do
        local message = data.messages[index]
        if type(message) == "table" and type(message.name) == "string" and type(message.text) == "string" then
            table.insert(lines, message.name .. ": " .. message.text)
        end
    end
    history:SetText(#lines > 0 and table.concat(lines, "\n\n") or "Пока нет сообщений. Начните беседу!")
end

local function send_message()
    if sending or not request_function then return end

    local text = input.Value
    if type(text) ~= "string" or text:match("^%s*$") then return end
    if (utf8.len(text) or 501) > 500 then
        status:SetText("Сообщение слишком длинное")
        return
    end

    sending = true
    local success, response = pcall(request_function, {
        Url = endpoint,
        Method = "POST",
        Headers = { ["Content-Type"] = "application/json", ["X-Orbit-Key"] = access_key.Value },
        Body = http:JSONEncode({ name = player.DisplayName, playerId = player.UserId, text = text }),
    })
    sending = false

    if not success or not response or response.StatusCode ~= 201 then
        status:SetText(response and response.StatusCode == 401 and "Неверный ключ доступа" or response and response.StatusCode == 403 and "Доступ заблокирован" or "Не удалось отправить сообщение")
        return
    end

    if input.Value == text then input:SetValue("") end
    refresh_messages()
end

composer:AddButton({ Text = "Отправить", Icon = "send", Func = send_message })
composer:AddButton({ Text = "Обновить", Icon = "refresh-cw", Func = refresh_messages })

task.spawn(function()
    while not library.Unloaded do
        refresh_messages()
        task.wait(4)
    end
end)
