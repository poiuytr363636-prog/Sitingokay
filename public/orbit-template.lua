local players = game:GetService("Players")
local http = game:GetService("HttpService")
local player = players.LocalPlayer
local request_function = (syn and syn.request) or http_request or request
local endpoint = "__ORBIT_ORIGIN__/api/messages"

local screen = Instance.new("ScreenGui")
screen.Name = "OrbitChat"
screen.ResetOnSpawn = false
screen.Parent = player:WaitForChild("PlayerGui")

local window = Instance.new("Frame")
window.Size = UDim2.fromOffset(360, 430)
window.Position = UDim2.new(0.5, -180, 0.5, -215)
window.BackgroundColor3 = Color3.fromRGB(24, 26, 39)
window.BorderSizePixel = 0
window.Active = true
window.Draggable = true
window.Parent = screen
Instance.new("UICorner", window).CornerRadius = UDim.new(0, 12)

local title = Instance.new("TextLabel")
title.Size = UDim2.new(1, -48, 0, 52)
title.Position = UDim2.fromOffset(18, 0)
title.BackgroundTransparency = 1
title.Text = "✳  orbit  /  общий чат"
title.TextColor3 = Color3.fromRGB(239, 239, 255)
title.Font = Enum.Font.GothamBold
title.TextSize = 15
title.TextXAlignment = Enum.TextXAlignment.Left
title.Parent = window

local close = Instance.new("TextButton")
close.Size = UDim2.fromOffset(40, 40)
close.Position = UDim2.new(1, -44, 0, 6)
close.BackgroundTransparency = 1
close.Text = "×"
close.TextSize = 26
close.TextColor3 = Color3.fromRGB(150, 152, 177)
close.Parent = window
close.MouseButton1Click:Connect(function() screen:Destroy() end)

local status = Instance.new("TextLabel")
status.Size = UDim2.new(1, -36, 0, 20)
status.Position = UDim2.fromOffset(18, 49)
status.BackgroundTransparency = 1
status.Text = "Подключение..."
status.TextColor3 = Color3.fromRGB(155, 157, 183)
status.TextSize = 12
status.Font = Enum.Font.Gotham
status.TextXAlignment = Enum.TextXAlignment.Left
status.Parent = window

local list = Instance.new("ScrollingFrame")
list.Size = UDim2.new(1, -36, 1, -140)
list.Position = UDim2.fromOffset(18, 78)
list.BackgroundTransparency = 1
list.BorderSizePixel = 0
list.ScrollBarThickness = 3
list.AutomaticCanvasSize = Enum.AutomaticSize.Y
list.CanvasSize = UDim2.new()
list.Parent = window
local layout = Instance.new("UIListLayout", list)
layout.Padding = UDim.new(0, 8)

local input = Instance.new("TextBox")
input.Size = UDim2.new(1, -92, 0, 42)
input.Position = UDim2.new(0, 18, 1, -56)
input.BackgroundColor3 = Color3.fromRGB(36, 38, 54)
input.TextColor3 = Color3.fromRGB(245, 245, 255)
input.PlaceholderColor3 = Color3.fromRGB(135, 137, 160)
input.PlaceholderText = "Написать сообщение..."
input.Text = ""
input.Font = Enum.Font.Gotham
input.TextSize = 13
input.ClearTextOnFocus = false
input.Parent = window
Instance.new("UICorner", input).CornerRadius = UDim.new(0, 8)

local send = Instance.new("TextButton")
send.Size = UDim2.fromOffset(46, 42)
send.Position = UDim2.new(1, -64, 1, -56)
send.BackgroundColor3 = Color3.fromRGB(119, 105, 237)
send.Text = "➤"
send.TextColor3 = Color3.new(1, 1, 1)
send.TextSize = 18
send.Parent = window
Instance.new("UICorner", send).CornerRadius = UDim.new(0, 8)

local last_messages = ""
local function refresh()
    if not request_function then
        status.Text = "HTTP-запросы не поддерживаются"
        return
    end
    local success, response = pcall(request_function, { Url = endpoint, Method = "GET" })
    if not success or not response or response.StatusCode ~= 200 then
        status.Text = "Не удалось подключиться к чату"
        return
    end
    local decoded, data = pcall(function() return http:JSONDecode(response.Body) end)
    if not decoded or not data.messages then return end
    status.Text = "На связи · публичный чат"
    if response.Body == last_messages then return end
    last_messages = response.Body
    for _, child in ipairs(list:GetChildren()) do
        if child:IsA("TextLabel") then child:Destroy() end
    end
    for _, message in ipairs(data.messages) do
        local item = Instance.new("TextLabel")
        item.Size = UDim2.new(1, -8, 0, 0)
        item.AutomaticSize = Enum.AutomaticSize.Y
        item.BackgroundColor3 = Color3.fromRGB(36, 38, 54)
        item.TextColor3 = Color3.fromRGB(235, 235, 245)
        item.Font = Enum.Font.Gotham
        item.TextSize = 13
        item.TextWrapped = true
        item.TextXAlignment = Enum.TextXAlignment.Left
        item.Text = message.name .. ": " .. message.text
        item.Parent = list
        Instance.new("UICorner", item).CornerRadius = UDim.new(0, 6)
        local padding = Instance.new("UIPadding", item)
        padding.PaddingTop = UDim.new(0, 8)
        padding.PaddingBottom = UDim.new(0, 8)
        padding.PaddingLeft = UDim.new(0, 8)
        padding.PaddingRight = UDim.new(0, 8)
    end
    task.defer(function() list.CanvasPosition = Vector2.new(0, list.AbsoluteCanvasSize.Y) end)
end

local function send_message()
    local text = input.Text
    if not request_function or text:match("^%s*$") or (utf8.len(text) or 501) > 500 then return end
    local success, response = pcall(request_function, { Url = endpoint, Method = "POST", Headers = { ["Content-Type"] = "application/json" }, Body = http:JSONEncode({ name = player.DisplayName, text = text }) })
    if not success or not response or response.StatusCode ~= 201 then
        status.Text = "Не удалось отправить сообщение"
        return
    end
    input.Text = ""
    refresh()
end
send.MouseButton1Click:Connect(send_message)
input.FocusLost:Connect(function(enter_pressed) if enter_pressed then send_message() end end)
task.spawn(function()
    while screen.Parent do
        refresh()
        task.wait(4)
    end
end)
