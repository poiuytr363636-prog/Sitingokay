local library_url = "https://raw.githubusercontent.com/jaylensotufffff/aether-ui-release-v1.00/5b814b60a99ba5577690ceb307fcec99f0f40471/library.lua"
local relay_pattern = "https://aether%-chat%.j6n7%.workers%.dev"
local server_url = "https://project-monterey.vercel.app/api/chat"

local loaded, source = pcall(function() return game:HttpGet(library_url) end)
if not loaded or type(source) ~= "string" then
    warn("Orbit: не удалось загрузить Aether UI")
    return
end

local patched, relay_count = source:gsub(relay_pattern, function() return server_url end)
if relay_count == 0 then
    warn("Orbit: не удалось подключить чат к серверу Orbit")
    return
end

patched = patched:gsub("only you two see these", "visible to you two and the Orbit admin")
patched = patched:gsub("self%._typeFails>=3 and 10 or 1%.5", "self._typeFails>=3 and 10 or 3")

local compiled, library_loader = pcall(loadstring, patched)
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
    Chat = { Title = "Orbit Chat", PollInterval = 5, MaxLength = 500 },
    ESPPreview = false,
    Watermark = false,
    KeybindList = false,
})

local tab = window:AddTab("Orbit", "message-circle")
local about = tab:AddLeftGroupbox("О чате", { Icon = "info" })
about:AddParagraph("Orbit", "Администратор видит все сообщения, включая личные и групповые. На сервере хранится до 1000 сообщений и 10 фото в зашифрованном виде; данные подключения (IP, страна, устройство, имя и ID) — 3 дня.")

task.spawn(function()
    while not library.Unloaded and not (library.Toggles and library.Toggles.ShowChat) do
        task.wait(0.25)
    end

    if not library.Unloaded then library.Toggles.ShowChat:SetValue(true) end
end)
